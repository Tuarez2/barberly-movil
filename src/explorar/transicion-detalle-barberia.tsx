import { usePreventRemove } from 'expo-router';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { espacios, movimiento, useTema } from '@/tema';

const DURACION = 240;
const DESPLAZAMIENTO = espacios.espacio3;

// Una sola escena anima la portada y también los estados de carga y error.
export function TransicionDetalleBarberia({ children }: { children: ReactNode }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const progreso = useSharedValue(reducir ? 1 : 0);
  const repetirSalida = useRef<(() => void) | null>(null);
  const [salidaTerminada, setSalidaTerminada] = useState(false);

  usePreventRemove(!reducir && !salidaTerminada, ({ repeat }) => {
    if (repetirSalida.current) return;
    repetirSalida.current = repeat;
    progreso.set(
      withTiming(0, { duration: DURACION, easing: movimiento.curvaSalida }, (termino) => {
        if (termino) scheduleOnRN(setSalidaTerminada, true);
      }),
    );
  });

  useLayoutEffect(() => {
    if (!salidaTerminada && !reducir) return;
    const repetir = repetirSalida.current;
    repetirSalida.current = null;
    repetir?.();
  }, [reducir, salidaTerminada]);

  useEffect(() => {
    if (!repetirSalida.current && !salidaTerminada) {
      progreso.set(
        reducir ? 1 : withTiming(1, { duration: DURACION, easing: movimiento.curvaSalida }),
      );
    }
    return () => cancelAnimation(progreso);
  }, [progreso, reducir, salidaTerminada]);

  const estilo = useAnimatedStyle(() => ({
    opacity: reducir ? 1 : progreso.get(),
    transform: [{ translateX: reducir ? 0 : (1 - progreso.get()) * DESPLAZAMIENTO }],
  }));

  return (
    <Animated.View style={[estilos.escena, { backgroundColor: colores.colorFondo }, estilo]}>
      {children}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({ escena: { flex: 1 } });
