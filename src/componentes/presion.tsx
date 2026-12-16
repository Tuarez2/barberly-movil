import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { movimiento, useTema } from '@/tema';

export const PresionableAnimado = Animated.createAnimatedComponent(Pressable);

export function usePresion() {
  const reducir = useReducedMotion();
  const progreso = useSharedValue(0);

  const estilo = useAnimatedStyle(() => ({
    transform: [{ scale: reducir ? 1 : 1 - (1 - movimiento.escalaPresionado) * progreso.get() }],
  }));
  const tono = useAnimatedStyle(() => ({
    opacity: movimiento.opacidadPresionado * progreso.get(),
  }));
  const actualizar = (destino: number) => {
    progreso.set(reducir ? destino : withTiming(destino, { duration: movimiento.duracionRapida }));
  };

  return { estilo, tono, alEntrar: () => actualizar(1), alSalir: () => actualizar(0) };
}

export function TonoPresion({
  presion,
  inverso = false,
  radio = 0,
}: {
  presion: ReturnType<typeof usePresion>;
  inverso?: boolean;
  radio?: number;
}) {
  const { colores } = useTema();
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radio, backgroundColor: inverso ? colores.colorVelo : colores.colorTinta },
        presion.tono,
      ]}
    />
  );
}
