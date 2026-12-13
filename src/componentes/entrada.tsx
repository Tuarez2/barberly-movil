import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { movimiento } from '@/tema';

interface PropiedadesEntrada {
  indice?: number;
  // Para que la entrada ocupe su lugar en una fila (por ejemplo, una celda de la grilla de horas).
  estilo?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// Entrada en cascada: desvanece y sube 8 px, 40 ms despues del anterior (identidad visual §6.1).
// Con "reducir movimiento" usa un desvanecido simple de duracionRapida (150 ms).
export function Entrada({ indice = 0, estilo, children }: PropiedadesEntrada) {
  const reducir = useReducedMotion();
  const animacion = reducir
    ? FadeIn.duration(movimiento.duracionRapida)
    : FadeInDown.duration(movimiento.duracionBase)
        .delay(indice * movimiento.escalonado)
        .withInitialValues({ transform: [{ translateY: movimiento.desplazamientoEntrada }] });

  return (
    <Animated.View entering={animacion} style={estilo}>
      {children}
    </Animated.View>
  );
}
