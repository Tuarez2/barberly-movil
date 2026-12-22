import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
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

// Respuesta al tacto de las tarjetas con foto: se encogen con resorte (D-26).
export function useEscalaResorte() {
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return {
    estilo,
    alEntrar: () => animarA(movimiento.escalaPresionado),
    alSalir: () => animarA(1),
  };
}

export function TonoPresion({
  presion,
  inverso = false,
  color,
  radio = 0,
}: {
  presion: ReturnType<typeof usePresion>;
  inverso?: boolean;
  // Tono propio cuando ni la tinta ni el velo se distinguen del fondo del botón (Boton `tinta`).
  color?: string;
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
        {
          borderRadius: radio,
          backgroundColor: color ?? (inverso ? colores.colorVelo : colores.colorTinta),
        },
        presion.tono,
      ]}
    />
  );
}
