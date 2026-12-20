import { type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { movimiento } from '@/tema';

interface PropiedadesEntrada {
  indice?: number;
  // Para que la entrada ocupe su lugar en una fila (por ejemplo, una celda de la grilla de horas).
  estilo?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// Entrada en cascada: desvanece y sube 8 px, 40 ms despues del anterior (identidad visual §6.1).
// Usa valores compartidos en lugar de animaciones de layout (entering), que en web dejan
// position: absolute sobre el contenedor. Con "reducir movimiento" aparece inmediatamente.
export function Entrada({ indice = 0, estilo, children }: PropiedadesEntrada) {
  const reducir = useReducedMotion();
  const progreso = useSharedValue(reducir ? 1 : 0);

  useEffect(() => {
    if (reducir) {
      cancelAnimation(progreso);
      progreso.set(1);
      return;
    }
    const retraso = Math.max(0, indice) * movimiento.escalonado;
    const animacion = withTiming(1, { duration: movimiento.duracionBase });
    progreso.set(retraso > 0 ? withDelay(retraso, animacion) : animacion);
    return () => cancelAnimation(progreso);
  }, [indice, progreso, reducir]);

  const estiloAnimado = useAnimatedStyle(() => {
    const valor = reducir ? 1 : progreso.get();
    return {
      opacity: valor,
      transform: [{ translateY: (1 - valor) * movimiento.desplazamientoEntrada }],
    };
  });

  return <Animated.View style={[estilo, estiloAnimado]}>{children}</Animated.View>;
}
