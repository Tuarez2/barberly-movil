import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { openBrowserAsync, warmUpAsync, coolDownAsync } from 'expo-web-browser';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { abrirAnticipo, centavos, claveCita, CLAVE_MIS_CITAS, textoDeCentavos } from '@/api/citas';
import { useEnLinea } from '@/api/conexion';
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

const t = textos.anticipo;

export function PagoAnticipo({ cita }: { cita: Cita }) {
  const { colores } = useTema();
  const consultas = useQueryClient();
  const enLinea = useEnLinea();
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
  const [acepto, cambiarAceptacion] = useState(false);
  const [ahora, actualizarHora] = useState(Date.now);
  const pendiente = cita.estado === 'PENDIENTE';
  const politica = cita.politicaAnticipo;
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
  });

  useEffect(() => {
    if (!pendiente) {
      void consultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      return;
    }
    const intervalo = setInterval(() => actualizarHora(Date.now()), 1000);
    const escucha = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        actualizarHora(Date.now());
        void consultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      }
    });
    return () => {
      clearInterval(intervalo);
      escucha.remove();
    };
  }, [pendiente, cita.id, consultas]);

  if (!politica) return null;
  const segundos = Math.ceil((Date.parse(politica.venceEn) - ahora) / 1000);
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
      {cita.anticipoAceptadoEn ? <Text style={estilo}>{t.aceptada}</Text> : null}
      {pendiente && segundos <= 0 ? <Aviso tipo="espera" mensaje={t.vencido} /> : null}
      {pendiente && segundos > 0 ? (
        <>
          <Aviso tipo="informacion" mensaje={t.prueba(Math.floor(segundos / 60), segundos % 60)} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acepto, disabled: pago.isPending }}
            disabled={pago.isPending}
            accessibilityLabel={t.acepto}
            onPress={() => {
              haptica.toque();
              cambiarAceptacion(!acepto);
            }}
            style={estilos.fila}
          >
            <CuadroCasilla marcado={acepto} />
            <Text
              style={[tipografia.detalleFuerte, estilos.etiqueta, { color: colores.colorTinta }]}
            >
              {t.acepto}
            </Text>
          </Pressable>
          <Boton
            etiqueta={t.pagar}
            cargando={pago.isPending}
            etiquetaEnCurso={textos.enCurso.abriendoPago}
            deshabilitado={!acepto || !enLinea}
            alPresionar={() => pago.mutate()}
          />
          {pago.error ? <Aviso mensaje={mensajeDeError(pago.error)} /> : null}
        </>
      ) : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  politica: { borderWidth: 1, borderRadius: radios.radioTarjeta, padding: espacios.espacio3 },
  fila: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espacios.espacio2 },
  etiqueta: { flexShrink: 1 },
});
