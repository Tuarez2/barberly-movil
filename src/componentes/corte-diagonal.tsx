import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { movimiento, useTema } from '@/tema';

interface PropiedadesCorte {
  ancho?: number;
  retraso?: number;
  progresoExterno?: SharedValue<number>;
  // Sube hacia la derecha (por defecto) o baja, como el filo de la portada del detalle (56:192).
  sentido?: 'sube' | 'baja';
}

// El elemento firma: una diagonal fina de 9° que se dibuja de izquierda a derecha (identidad visual §6 y §6.1).
export function CorteDiagonal({
  ancho = 120,
  retraso = 0,
  sentido = 'sube',
  progresoExterno,
}: PropiedadesCorte) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const progreso = useSharedValue(reducir ? 1 : 0);

  useEffect(() => {
    if (reducir || progresoExterno) return;
    progreso.set(
      withDelay(
        retraso,
        withTiming(1, { duration: movimiento.duracionLenta, easing: movimiento.curvaSalida }),
      ),
    );
  }, [progreso, progresoExterno, reducir, retraso]);

  const estiloLinea = useAnimatedStyle(() => ({
    transform: [{ scaleX: reducir ? 1 : (progresoExterno ?? progreso).get() }],
  }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        estilos.contenedor,
        { width: ancho, transform: [{ rotate: sentido === 'sube' ? '-9deg' : '9deg' }] },
      ]}
    >
      <Animated.View
        style={[
          estilos.linea,
          { backgroundColor: colores.colorPrimario, width: ancho },
          estiloLinea,
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { height: 24, justifyContent: 'center' },
  linea: { height: 2, borderRadius: 1, transformOrigin: 'left center' },
});
