import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import type { CitaEnCache } from '@/api/citas';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { colorDeTono } from '@/componentes/etiqueta-estado';
import { tonoEstadoCita } from '@/componentes/fila-cita';
import { FilaDato } from '@/componentes/fila-dato';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { Perforado } from '@/componentes/perforado';
import { filasPago, textoFilasPago } from './pago-ticket';
import { textos } from '@/textos';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.reserva.exito;
const RADIO_MUESCA = radios.radioTicket;
const ALTO_CAIDA = espacios.espacio5;
const ALFA_BORDE_LATON = 0.6;

// Ticket de Cita lista (70:556). La variante "detalle" (D-101, 72:590) es la misma ficha quieta: sin
// línea diagonal, sin animaciones ni vibración ni resplandor de latón, con el pago, el sello según el
// estado (D-120: la tabla única de estados) y, si la cita está cancelada, la fecha tachada.
export function TicketConfirmado({
  cita,
  zona,
  variante = 'exito',
  falta = null,
}: {
  cita: CitaEnCache;
  zona: string;
  variante?: 'exito' | 'detalle';
  // Detalle: "Mañana", "En 2 h"… junto a la fecha; lo calcula tiempoQueFalta.
  falta?: string | null;
}) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const enDetalle = variante === 'detalle';
  const quieto = reducir || enDetalle;
  const [ancho, setAncho] = useState(0);
  const entrada = useSharedValue(0);
  const corte = useSharedValue(0);
  const sello = useSharedValue(0);
  const confirmado = cita.estado === 'CONFIRMADA';
  const vibrado = useRef(false);
  const montado = useRef(false);

  const vibrar = useCallback(() => {
    if (!montado.current || vibrado.current) return;
    vibrado.current = true;
    haptica.exito();
  }, []);

  useEffect(() => {
    if (enDetalle) return;
    montado.current = true;
    if (reducir) {
      if (confirmado) vibrar();
    } else {
      entrada.set(
        withSpring(1, movimiento.resorteSuave, (termino) => {
          if (!termino) return;
          corte.set(
            withTiming(
              1,
              {
                duration: movimiento.duracionLenta,
                easing: movimiento.curvaSalida,
              },
              (dibujado) => {
                if (!dibujado || !confirmado) return;
                sello.set(
                  withTiming(
                    1,
                    {
                      duration: movimiento.duracionRapida,
                      easing: movimiento.curvaSalida,
                    },
                    (impacto) => {
                      if (impacto) scheduleOnRN(vibrar);
                    },
                  ),
                );
              },
            ),
          );
        }),
      );
    }
    return () => {
      montado.current = false;
      cancelAnimation(entrada);
      cancelAnimation(corte);
      cancelAnimation(sello);
    };
  }, [confirmado, corte, enDetalle, entrada, reducir, sello, vibrar]);

  const estiloEntrada = useAnimatedStyle(() => {
    const avance = quieto ? 1 : entrada.get();
    return {
      opacity: Math.min(avance * 2, 1),
      transform: [
        { perspective: movimiento.perspectivaTicket },
        { translateY: (1 - avance) * espacios.espacio6 },
        { rotateX: `${(1 - avance) * movimiento.giroTicket}deg` },
      ],
    };
  });
  const estiloSello = useAnimatedStyle(() => {
    const avance = quieto ? 1 : sello.get();
    return {
      opacity: avance,
      transform: [
        { translateY: (avance - 1) * ALTO_CAIDA },
        { rotate: movimiento.giroSello },
        { scale: 1 + (1 - avance) * (movimiento.escalaEntradaSello - 1) },
      ],
    };
  });

  const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
  const fecha = t.diaLargo(partes.diaSemanaLargo, partes.dia, partes.mesCorto);
  const hora = horaLocal(cita.iniciaEn, zona);
  const detalle = t.detalle(
    cita.servicio.nombre,
    cita.barbero.nombreVisible,
    textos.detalleBarberia.duracion(cita.duracionReserva),
  );
  const estado = t.estadosCliente[cita.estado];
  const pago = enDetalle ? filasPago(cita) : [];
  const etiqueta = t.etiquetaTicket(estado, t.cuando(fecha, hora), detalle);
  // Detalle: el sello es el estado y usa la tabla única (D-120). «Cita lista»: RESERVADO es el sello de
  // la reserva, no un estado, y conserva el rojo de marca.
  const colorSello = enDetalle
    ? colorDeTono(tonoEstadoCita(cita.estado), colores)
    : colores.colorPrimario;
  const colorTextoSello = enDetalle ? colorSello : colores.colorTextoPrimario;
  const tachada = enDetalle && cita.estado === 'CANCELADA';
  const colorFecha = tachada ? colores.colorTextoSecundario : colores.colorTinta;

  return (
    <View>
      {enDetalle ? null : (
        <View pointerEvents="none" style={estilos.resplandor} testID="resplandor-ticket">
          <Svg width="100%" height="100%" accessible={false}>
            <Defs>
              <RadialGradient id="laton-ticket" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={colores.colorAcento} stopOpacity={0.24} />
                <Stop offset="1" stopColor={colores.colorAcento} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#laton-ticket)" />
          </Svg>
        </View>
      )}
      <Animated.View
        accessible
        // En el detalle el ticket es el encabezado de la pantalla.
        accessibilityRole={enDetalle ? 'header' : undefined}
        accessibilityLabel={
          enDetalle ? [etiqueta, textoFilasPago(pago), falta].filter(Boolean).join(', ') : etiqueta
        }
        onLayout={({ nativeEvent }) => setAncho(nativeEvent.layout.width)}
        style={[
          estilos.ticket,
          estiloEntrada,
          {
            backgroundColor: colores.colorSuperficie,
            // D-137: «Cita lista» lleva el borde en latón; el detalle, neutro.
            borderColor: enDetalle
              ? colores.colorBorde
              : conAlfa(colores.colorAcentoTexto, ALFA_BORDE_LATON),
          },
        ]}
        testID="ticket-cita"
      >
        <View style={estilos.informacion}>
          <View style={estilos.fecha}>
            <Text
              style={[
                tipografia.textoChicoFuerte,
                estilos.textoFecha,
                { color: colores.colorTextoSecundario },
                tachada && estilos.tachada,
              ]}
              testID="fecha-ticket"
            >
              {fecha}
            </Text>
            {falta ? (
              <Text
                style={[
                  tipografia.textoChicoFuerte,
                  estilos.textoFecha,
                  { color: colores.colorAcentoTexto },
                ]}
                testID="falta-ticket"
              >
                {falta}
              </Text>
            ) : null}
          </View>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[tipografia.horaTicket, { color: colorFecha }, tachada && estilos.tachada]}
            testID="hora-ticket"
          >
            {hora}
          </Text>
          {enDetalle ? null : (
            <View style={estilos.filo}>
              <CorteDiagonal
                ancho={ancho ? ancho - espacios.espacio6 : 0}
                progresoExterno={corte}
              />
            </View>
          )}
          <Text style={[tipografia.titulo, { color: colores.colorTinta }]}>
            {cita.barberia.nombre}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {textos.detalleBarberia.precioDuracion(
              cita.servicio.nombre,
              textos.detalleBarberia.duracion(cita.duracionReserva),
            )}
          </Text>
          {pago.map((fila) =>
            fila.valor ? (
              <FilaDato key={fila.etiqueta} etiqueta={fila.etiqueta} valor={fila.valor} />
            ) : (
              <Text
                key={fila.etiqueta}
                style={[tipografia.textoChicoFuerte, { color: colores.colorTextoSecundario }]}
                testID="pago-completo"
              >
                {fila.etiqueta}
              </Text>
            ),
          )}
        </View>

        <View>
          <Perforado />
          <View
            pointerEvents="none"
            style={[estilos.muesca, estilos.izquierda, { backgroundColor: colores.colorFondo }]}
          />
          <View
            pointerEvents="none"
            style={[estilos.muesca, estilos.derecha, { backgroundColor: colores.colorFondo }]}
          />
        </View>

        <View style={estilos.pie}>
          <FotoTarjeta
            urls={[cita.barbero.urlFoto]}
            estilo={estilos.avatar}
            testID="foto-barbero-ticket"
            respaldo={
              <View
                style={[estilos.avatar, estilos.inicial, { backgroundColor: colores.colorFondo }]}
              >
                <Text style={[tipografia.inicial, { color: colores.colorTinta }]}>
                  {cita.barbero.nombreVisible.charAt(0).toUpperCase()}
                </Text>
              </View>
            }
          />
          <Text style={[tipografia.tituloTarjeta, estilos.barbero, { color: colores.colorTinta }]}>
            {cita.barbero.nombreVisible}
          </Text>
          {confirmado || enDetalle ? (
            <Animated.View
              accessible={false}
              style={[estilos.sello, estiloSello, { borderColor: colorSello }]}
              testID="sello-cita"
            >
              <Text style={[tipografia.etiqueta, { color: colorTextoSello }]}>
                {enDetalle ? estado : t.sello}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  resplandor: { position: 'absolute', inset: -espacios.espacio5 },
  ticket: { borderRadius: radios.radioTicket, borderWidth: 1, overflow: 'hidden' },
  informacion: { gap: espacios.espacio2, padding: espacios.espacio5 },
  tachada: { textDecorationLine: 'line-through' },
  // Con letra grande la fecha y «Mañana» pasan a dos líneas sin cortarse.
  textoFecha: { flexShrink: 1 },
  fecha: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: espacios.espacio3,
  },
  filo: { height: espacios.espacio4, justifyContent: 'center', alignSelf: 'center' },
  muesca: {
    position: 'absolute',
    top: -RADIO_MUESCA,
    width: RADIO_MUESCA * 2,
    height: RADIO_MUESCA * 2,
    borderRadius: RADIO_MUESCA,
  },
  izquierda: { left: -RADIO_MUESCA },
  derecha: { right: -RADIO_MUESCA },
  pie: {
    padding: espacios.espacio5,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: espacios.espacio3,
  },
  avatar: {
    width: espacios.espacio7,
    height: espacios.espacio7,
    aspectRatio: 1,
    borderRadius: radios.radioTotal,
  },
  inicial: { alignItems: 'center', justifyContent: 'center' },
  barbero: { flex: 1, minWidth: espacios.espacio7 },
  sello: { borderWidth: 2, borderRadius: radios.radioChico, padding: espacios.espacio2 },
});
