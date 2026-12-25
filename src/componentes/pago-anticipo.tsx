import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { openBrowserAsync, warmUpAsync, coolDownAsync } from 'expo-web-browser';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { abrirAnticipo, centavos, claveCita, CLAVE_MIS_CITAS, textoDeCentavos } from '@/api/citas';
import type { Cita } from '@/api/contrato';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { cuandoLocal } from '@/utilidades/fechas';

import { haptica } from '@/utilidades/haptica';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { CuadroCasilla } from './casilla-terminos';
import { Icono } from './icono';
import { Tarjeta } from './tarjeta';
import { TextoConReloj } from './texto-con-reloj';

const t = textos.anticipo;
const TAMANO_RELOJ = 14;
const TAMANO_ALERTA = 14;

// Plazo y pago del anticipo de una cita (PAG-02, D-89, D-143). `vigente`: aún se puede pagar.
export function useAnticipo(cita: Cita) {
  const { colores } = useTema();
  const consultas = useQueryClient();
  // Lo aceptado vale solo para la fecha límite de devolución que se veía al marcar: si cambia (al
  // reprogramar), se vuelve a pedir.
  const limiteDevolucion = cita.politicaAnticipo?.devolucionHastaEn ?? null;
  const [aceptadoPara, setAceptadoPara] = useState<string | null>(null);
  const acepto = aceptadoPara !== null && aceptadoPara === limiteDevolucion;
  const [sinAceptar, setSinAceptar] = useState(false);
  const [ahora, setAhora] = useState(Date.now);
  const pendiente = cita.estado === 'PENDIENTE';
  const tienePolitica = Boolean(cita.politicaAnticipo);
  const venceMs = cita.politicaAnticipo ? Date.parse(cita.politicaAnticipo.venceEn) : null;
  const vigente = pendiente && venceMs !== null && venceMs > ahora;
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const pago = useMutation({
    mutationFn: async () => {
      const prepararNavegador =
        Platform.OS === 'android' ? warmUpAsync().catch(() => undefined) : null;
      try {
        const { url } = await abrirAnticipo(cita.id);
        await openBrowserAsync(url, { toolbarColor: colores.colorFondo, showTitle: true });
      } finally {
        if (prepararNavegador)
          void prepararNavegador.then(() => coolDownAsync()).catch(() => undefined);
      }
    },
    gcTime: 0,
    retry: false,
    onSettled: () => {
      enviando.current = false;
    },
  });

  useEffect(() => {
    if (!tienePolitica) return;
    if (!pendiente) {
      void consultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      return;
    }
    const falta = venceMs === null ? 0 : venceMs - Date.now();
    // Con margen: un temporizador puede dispararse un instante antes.
    const temporizador = falta > 0 ? setTimeout(() => setAhora(Date.now()), falta + 50) : undefined;
    const escucha = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        setAhora(Date.now());
        void consultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      }
    });
    return () => {
      clearTimeout(temporizador);
      escucha.remove();
    };
  }, [tienePolitica, pendiente, venceMs, cita.id, consultas]);

  const alternar = () => {
    haptica.toque();
    setSinAceptar(false);
    setAceptadoPara(acepto ? null : limiteDevolucion);
  };
  // El botón no nace apagado: sin aceptar no paga y lo señala en la casilla.
  const pagar = () => {
    if (!acepto) {
      haptica.error();
      setSinAceptar(true);
      return;
    }
    if (enviando.current) return;
    enviando.current = true;
    pago.mutate();
  };

  return { pendiente, vigente, venceMs, acepto, sinAceptar, alternar, pagar, pago };
}

export type Anticipo = ReturnType<typeof useAnticipo>;

// Cuenta regresiva aparte: solo ella se redibuja cada segundo.
function TiempoParaPagar({ venceMs }: { venceMs: number }) {
  const { colores } = useTema();
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, []);
  const segundos = Math.max(0, Math.ceil((venceMs - ahora) / 1000));
  const reloj = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
  return (
    <TextoConReloj
      frase={t.teQuedan}
      reloj={reloj}
      estilo={[tipografia.detalleFuerte, { color: colores.colorTinta }]}
      icono={<Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />}
      contenedor={estilos.tiempo}
      testID="tiempo-para-pagar"
    />
  );
}

// Plazo, casilla y botón de la barra inferior (D-143).
export function AccionesAnticipo({
  anticipo,
  monto,
  enLinea,
}: {
  anticipo: Anticipo;
  monto: string;
  enLinea: boolean;
}) {
  const { colores } = useTema();
  const { venceMs, acepto, sinAceptar, alternar, pagar, pago } = anticipo;
  return (
    <View style={estilos.acciones} testID="acciones-anticipo">
      {venceMs !== null ? <TiempoParaPagar venceMs={venceMs} /> : null}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acepto, disabled: pago.isPending }}
        disabled={pago.isPending}
        accessibilityLabel={t.acepto}
        onPress={alternar}
        style={estilos.fila}
      >
        <CuadroCasilla marcado={acepto} error={sinAceptar} />
        <Text style={[tipografia.detalleFuerte, estilos.etiqueta, { color: colores.colorTinta }]}>
          {t.acepto}
        </Text>
      </Pressable>
      {sinAceptar ? (
        <View accessibilityLiveRegion="polite" style={estilos.error}>
          <Icono nombre="alerta" color={colores.colorError} tamano={TAMANO_ALERTA} />
          <Text style={[tipografia.ayuda, estilos.etiqueta, { color: colores.colorError }]}>
            {t.faltaAceptar}
          </Text>
        </View>
      ) : null}
      <Boton
        etiqueta={t.pagar(monto)}
        cargando={pago.isPending}
        etiquetaEnCurso={textos.enCurso.abriendoPago}
        deshabilitado={!enLinea}
        alPresionar={pagar}
        testID="boton-pagar-anticipo"
      />
      {pago.error ? <Aviso mensaje={mensajeDeError(pago.error)} /> : null}
    </View>
  );
}

// Tarjeta del anticipo: montos, devolución y condiciones. El pago está en la barra inferior.
export function PagoAnticipo({
  cita,
  anticipo,
}: {
  cita: Cita & { anticipoPagado?: string | null };
  anticipo: Anticipo;
}) {
  const { colores } = useTema();
  const [expandida, setExpandida] = useState(false);
  const reducir = useReducedMotion();
  const chevron = useAnimatedStyle(() => {
    const giro = expandida ? '180deg' : '0deg';
    return {
      transform: [
        { rotate: reducir ? giro : withTiming(giro, { duration: movimiento.duracionRapida }) },
      ],
    };
  }, [expandida, reducir]);
  const politica = cita.politicaAnticipo;

  if (!politica) return null;
  const limite = cuandoLocal(politica.devolucionHastaEn, politica.zonaHoraria);
  const saldo = textoDeCentavos(
    Math.max(0, centavos(cita.precioReserva) - centavos(politica.monto)),
  );
  const estilo = [tipografia.detalle, { color: colores.colorTinta }];
  return (
    <Tarjeta estilo={{ gap: espacios.espacio3 }}>
      <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
        {t.titulo(politica.monto)}
      </Text>
      <View
        style={[
          estilos.politica,
          { borderColor: colores.colorBorde, backgroundColor: colores.colorFondo },
        ]}
      >
        <Text style={estilo}>{t.resumenPago(politica.monto, saldo)}</Text>
        <Text style={estilo}>{t.resumenDevolucion(limite.dia, limite.hora)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandida }}
          onPress={() => {
            haptica.toque();
            setExpandida(!expandida);
          }}
          style={estilos.fila}
        >
          <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
            {expandida ? t.ocultarCondiciones : t.verCondiciones}
          </Text>
          <Animated.View style={chevron}>
            <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={16} />
          </Animated.View>
        </Pressable>
        {expandida ? <Text style={estilo}>{politica.condiciones}</Text> : null}
      </View>
      {/* Mientras se puede pagar manda la casilla de la barra; esto sale cuando ya se pagó. */}
      {cita.anticipoAceptadoEn && cita.anticipoPagado ? (
        <Text style={estilo}>{t.aceptada}</Text>
      ) : null}
      {anticipo.pendiente && !anticipo.vigente ? <Aviso tipo="espera" mensaje={t.vencido} /> : null}
      {anticipo.vigente ? <Aviso tipo="informacion" mensaje={t.prueba} /> : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  politica: { borderWidth: 1, borderRadius: radios.radioTarjeta, padding: espacios.espacio3 },
  fila: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espacios.espacio2 },
  etiqueta: { flexShrink: 1 },
  acciones: { gap: espacios.espacio2 },
  tiempo: { alignSelf: 'stretch', justifyContent: 'center' },
  error: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
});
