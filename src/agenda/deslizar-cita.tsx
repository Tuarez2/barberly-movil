import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { textos } from '@/textos';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { type AccionCita, accionPorDeslizamiento, UMBRAL_GESTO_CITA } from './acciones-cita';

const ACTIVAR_HORIZONTAL = 16;
const FALLAR_VERTICAL = 12;
const RECORRIDO_MAXIMO = UMBRAL_GESTO_CITA + espacios.espacio5;
const OPACIDAD_FONDO_COMPLETAR = 0.12;
const t = textos.agenda.premium;

export function DeslizarCita({
  children,
  alAccionar,
}: {
  children: ReactNode;
  alAccionar: (accion: AccionCita) => void;
}) {
  const reducir = useReducedMotion();
  const { colores } = useTema();
  const desplazamiento = useSharedValue(0);
  const vibrado = useSharedValue(false);
  const gesto = usePanGesture({
    activeOffsetX: [-ACTIVAR_HORIZONTAL, ACTIVAR_HORIZONTAL],
    failOffsetY: [-FALLAR_VERTICAL, FALLAR_VERTICAL],
    onActivate: () => {
      'worklet';
      vibrado.set(false);
    },
    onUpdate: ({ translationX }) => {
      'worklet';
      desplazamiento.set(Math.max(-RECORRIDO_MAXIMO, Math.min(translationX, RECORRIDO_MAXIMO)));
      if (!vibrado.get() && accionPorDeslizamiento(translationX)) {
        vibrado.set(true);
        scheduleOnRN(haptica.toque);
      }
    },
    onDeactivate: ({ translationX, canceled }) => {
      'worklet';
      const accion = canceled ? null : accionPorDeslizamiento(translationX);
      if (accion) scheduleOnRN(alAccionar, accion);
    },
    onFinalize: () => {
      'worklet';
      desplazamiento.set(reducir ? 0 : withTiming(0, { duration: movimiento.duracionRapida }));
    },
  });

  const estiloFrente = useAnimatedStyle(() => ({
    transform: [{ translateX: reducir ? 0 : desplazamiento.get() }],
  }));
  const completa = useAnimatedStyle(() => ({ opacity: desplazamiento.get() > 0 ? 1 : 0 }));
  const ausente = useAnimatedStyle(() => ({ opacity: desplazamiento.get() < 0 ? 1 : 0 }));
  return (
    <GestureDetector gesture={gesto}>
      <View style={estilos.marco}>
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Animated.View
            style={[
              estilos.accion,
              estilos.izquierda,
              completa,
              { backgroundColor: conAlfa(colores.colorExito, OPACIDAD_FONDO_COMPLETAR) },
            ]}
          >
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
              {t.completar}
            </Text>
          </Animated.View>
          <Animated.View
            style={[
              estilos.accion,
              estilos.derecha,
              ausente,
              { backgroundColor: colores.colorSuperficie },
            ]}
          >
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorError }]}>{t.ausente}</Text>
          </Animated.View>
        </View>
        <Animated.View style={[estilos.frente, estiloFrente]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const estilos = StyleSheet.create({
  marco: { flex: 1, overflow: 'hidden', borderRadius: radios.radioHora },
  frente: { flex: 1 },
  accion: {
    width: RECORRIDO_MAXIMO,
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  izquierda: { left: 0 },
  derecha: { right: 0 },
});
