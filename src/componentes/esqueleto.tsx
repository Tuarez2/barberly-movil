import { useEffect } from 'react';
import type { DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { movimiento, radios, useTema } from '@/tema';

interface PropiedadesEsqueleto {
  ancho?: DimensionValue;
  alto: number;
  radio?: number;
}

const OPACIDAD_MINIMA = 0.45;

// Bloque de carga con un brillo suave en lugar de un spinner (identidad visual §6.1, D-26).
// Con "reducir movimiento" queda quieto.
export function Esqueleto({
  ancho = '100%',
  alto,
  radio = radios.radioChico,
}: PropiedadesEsqueleto) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const opacidad = useSharedValue(1);

  useEffect(() => {
    if (reducir) return;
    opacidad.set(
      withRepeat(
        withTiming(OPACIDAD_MINIMA, {
          duration: movimiento.duracionLenta * 2,
          easing: movimiento.curvaSalida,
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacidad);
  }, [opacidad, reducir]);

  const estiloAnimado = useAnimatedStyle(() => ({ opacity: opacidad.get() }));

  return (
    <Animated.View
      style={[
        { backgroundColor: colores.colorBorde, borderRadius: radio, height: alto, width: ancho },
        estiloAnimado,
      ]}
    />
  );
}
