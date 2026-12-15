import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { urlArchivo } from '@/api/cliente';
import { movimiento, useTema } from '@/tema';

import { ALTO_PORTADA, type MarcoPortada } from './transicion-portada';

export function PortadaExpandida({
  origen,
  url,
  alTerminar,
}: {
  origen: MarcoPortada;
  url: string;
  alTerminar: () => void;
}) {
  const { colores } = useTema();
  const { width: ancho } = useWindowDimensions();
  const progreso = useSharedValue(0);

  useEffect(() => {
    progreso.set(
      withTiming(
        1,
        { duration: movimiento.duracionLenta, easing: movimiento.curvaSalida },
        (termino) => {
          if (termino) scheduleOnRN(alTerminar);
        },
      ),
    );
    return () => cancelAnimation(progreso);
  }, [alTerminar, progreso]);

  const estilo = useAnimatedStyle(() => {
    const pendiente = 1 - progreso.get();
    return {
      transform: [
        { translateX: origen.x * pendiente },
        { translateY: origen.y * pendiente },
        { scaleX: 1 + (origen.ancho / ancho - 1) * pendiente },
        { scaleY: 1 + (origen.alto / ALTO_PORTADA - 1) * pendiente },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[estilos.marco, { backgroundColor: colores.colorFondo }, estilo]}
      testID="portada-expandida"
    >
      <Image
        source={{ uri: urlArchivo(url) }}
        contentFit="cover"
        cachePolicy="disk"
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  marco: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: ALTO_PORTADA,
    transformOrigin: 'top left',
    overflow: 'hidden',
    zIndex: 20,
  },
});
