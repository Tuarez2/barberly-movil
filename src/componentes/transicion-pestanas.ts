// D-142 (T10.318): la pestaña que sale se queda opaca y la que entra aparece encima, así nunca se ve
// lo que hay detrás. La comparten las pestañas del cliente y del barbero.
//
// La pestaña enfocada sale de useSegments, que cambia en el mismo dibujado que el navegador;
// navigation.isFocused() y getState() dan el dato anterior mientras se dibuja.
import { useSegments } from 'expo-router';
import type { Animated } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { movimiento } from '@/tema';

// 0 es la pestaña en pantalla; -1 y 1, a un lado y al otro.
const opacidad =
  (salida: [number, number, number]) =>
  ({ current }: { current: { progress: Animated.Value } }) => ({
    sceneStyle: {
      opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: salida }),
    },
  });
export const aparecer = opacidad([0, 1, 0]);
// También es una interpolación: cambiar a un número suelto podría dejar la opacidad nativa anterior.
export const quieta = opacidad([1, 1, 1]);

export function useTransicionPestanas() {
  const reducir = useReducedMotion();
  const segmentos: string[] = useSegments();
  const enfocada = segmentos[segmentos.indexOf('(pestanas)') + 1];

  return (nombre: string) =>
    reducir
      ? { animation: 'none' as const }
      : {
          animation: 'fade' as const,
          transitionSpec: {
            animation: 'timing' as const,
            config: { duration: movimiento.duracionRapida },
          },
          sceneStyleInterpolator: nombre === enfocada ? aparecer : quieta,
        };
}
