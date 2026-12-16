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
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { Perforado } from '@/componentes/perforado';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.reserva.exito;
const RADIO_MUESCA = radios.radioTicket;
const ALTO_CAIDA = espacios.espacio5;

export function TicketConfirmado({ cita, zona }: { cita: CitaEnCache; zona: string }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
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
  }, [confirmado, corte, entrada, reducir, sello, vibrar]);

  const estiloEntrada = useAnimatedStyle(() => {
    const avance = reducir ? 1 : entrada.get();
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
    const avance = reducir ? 1 : sello.get();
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
  const fecha = t.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto);
  const hora = horaLocal(cita.iniciaEn, zona);
  const detalle = t.detalle(
    cita.servicio.nombre,
    cita.barbero.nombreVisible,
    textos.detalleBarberia.duracion(cita.duracionReserva),
  );

  return (
    <View>
      <View pointerEvents="none" style={estilos.resplandor}>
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
      <Animated.View
        accessible
        accessibilityLabel={t.etiquetaTicket(
          t.estados[cita.estado],
          t.cuando(fecha, hora),
          detalle,
        )}
        onLayout={({ nativeEvent }) => setAncho(nativeEvent.layout.width)}
        style={[
          estilos.ticket,
          estiloEntrada,
          {
            backgroundColor: colores.colorSuperficie,
            borderColor: colores.colorBorde,
          },
        ]}
        testID="ticket-cita"
      >
        <View style={estilos.informacion}>
          <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
            {fecha}
          </Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[tipografia.horaTicket, { color: colores.colorTinta }]}
            testID="hora-ticket"
          >
            {hora}
          </Text>
          <View style={estilos.filo}>
            <CorteDiagonal ancho={ancho ? ancho - espacios.espacio6 : 0} progresoExterno={corte} />
          </View>
          <Text style={[tipografia.titulo, { color: colores.colorTinta }]}>
            {cita.barberia.nombre}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {textos.detalleBarberia.precioDuracion(
              cita.servicio.nombre,
              textos.detalleBarberia.duracion(cita.duracionReserva),
            )}
          </Text>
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
          {confirmado ? (
            <Animated.View
              accessible={false}
              style={[estilos.sello, estiloSello, { borderColor: colores.colorPrimario }]}
              testID="sello-cita"
            >
              <Text style={[tipografia.etiqueta, { color: colores.colorTextoPrimario }]}>
                {t.sello}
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
