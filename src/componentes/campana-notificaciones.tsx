// Campana de notificaciones con punto rojo de no leídas (App 2.0, 56:20; E4B.D, D-54, T8.10).
// Se usa en Explorar (cliente) y en Hoy (barbero). Al volver a enfocarse, refresca el contador.
import { useQueryClient } from '@tanstack/react-query';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useFreno } from '@/utilidades/freno';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { movimiento, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';
import { Presionable } from './presion';

interface PropiedadesCampanaNotificaciones {
  destino: Href;
  testID?: string;
}

const TAMANO = 44;
const TAMANO_ICONO = 20;
const TAMANO_PUNTO = 10;
// 44 px de círculo + 2 por lado = 48 px de área táctil (accesibilidad).
const MARGEN_TACTIL = 2;

export function CampanaNotificaciones({
  destino,
  testID = 'boton-notificaciones',
}: PropiedadesCampanaNotificaciones) {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const { perfil } = useSesion();
  const clienteConsultas = useQueryClient();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const primerEnfoque = useRef(true);

  const noLeidas = perfil?.notificacionesNoLeidas ?? 0;

  // Al regresar desde la bandeja (o cambiar de pestaña), refresca el contador del perfil.
  useFocusEffect(
    useCallback(() => {
      if (primerEnfoque.current) {
        primerEnfoque.current = false;
        return;
      }
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    }, [clienteConsultas]),
  );

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  return (
    <Presionable
      estiloZona={estilos.zona}
      estiloPresion={estiloAnimado}
      accessibilityRole="button"
      accessibilityLabel={textos.notificaciones.campanaEtiqueta(noLeidas)}
      hitSlop={MARGEN_TACTIL}
      testID={testID}
      onPressIn={() => animarA(movimiento.escalaPresionado)}
      onPressOut={() => animarA(1)}
      onPress={() => {
        haptica.toque();
        frenar(() => router.push(destino));
      }}
      estilo={({ pressed }) => [
        estilos.boton,
        {
          backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
          borderColor: colores.colorBorde,
        },
      ]}
    >
      <Icono nombre="campana" color={colores.colorTinta} tamano={TAMANO_ICONO} />
      {noLeidas > 0 ? (
        <View
          style={[
            estilos.punto,
            {
              backgroundColor: colores.colorPrimario,
              borderColor: colores.colorSuperficie,
            },
          ]}
          testID="punto-notificaciones"
        />
      ) : null}
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  zona: { height: TAMANO, width: TAMANO },
  boton: {
    alignItems: 'center',
    borderRadius: TAMANO / 2,
    borderWidth: 1,
    height: TAMANO,
    justifyContent: 'center',
    width: TAMANO,
  },
  punto: {
    borderRadius: TAMANO_PUNTO / 2,
    borderWidth: 2,
    height: TAMANO_PUNTO,
    position: 'absolute',
    right: 9,
    top: 9,
    width: TAMANO_PUNTO,
  },
});
