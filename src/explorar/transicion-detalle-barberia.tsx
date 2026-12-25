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

const DURACION_ENTRADA = 240;
// D-142: la salida es más corta que la entrada.
const DURACION_SALIDA = movimiento.duracionRapida;
const DESPLAZAMIENTO = espacios.espacio3;

// Una sola escena anima la portada y también los estados de carga y error.
export function TransicionDetalleBarberia({ children }: { children: ReactNode }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const progreso = useSharedValue(reducir ? 1 : 0);
  const repetirSalida = useRef<(() => void) | null>(null);
  const respaldo = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [salidaTerminada, setSalidaTerminada] = useState(false);

  usePreventRemove(!reducir && !salidaTerminada, ({ repeat }) => {
    // D-140: un segundo «atrás» no espera a la animación: nadie queda atrapado si se interrumpe.
    if (repetirSalida.current) {
      setSalidaTerminada(true);
      return;
    }
    repetirSalida.current = repeat;
    // Se sale también si la animación se corta antes de terminar.
    progreso.set(
      withTiming(0, { duration: DURACION_SALIDA, easing: movimiento.curvaSalida }, () => {
        scheduleOnRN(setSalidaTerminada, true);
      }),
    );
    respaldo.current = setTimeout(() => setSalidaTerminada(true), DURACION_SALIDA * 2);
  });

  useEffect(() => () => clearTimeout(respaldo.current), []);

  useLayoutEffect(() => {
    if (!salidaTerminada && !reducir) return;
    const repetir = repetirSalida.current;
    repetirSalida.current = null;
    repetir?.();
  }, [reducir, salidaTerminada]);

  useEffect(() => {
    if (!repetirSalida.current && !salidaTerminada) {
      progreso.set(
        reducir ? 1 : withTiming(1, { duration: DURACION_ENTRADA, easing: movimiento.curvaSalida }),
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
