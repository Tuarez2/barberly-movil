import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { movimiento } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesFilaPresionable {
  etiqueta: string;
  pista?: string;
  alPresionar?: () => void;
  testID?: string;
  estilo?: StyleProp<ViewStyle>;
  // Filas elegibles (D-122): `button` con estado seleccionado (detalle) o `radio` (pasos de reserva).
  rol?: 'button' | 'radio';
  seleccionada?: boolean;
  children: ReactNode;
}

// Fila de lista que se anuncia como un solo elemento. Con `alPresionar` es un botón: baja a 0,97
// con resorte firme y da un toque (D-26); sin él, solo se lee.
export function FilaPresionable({
  etiqueta,
  pista,
  alPresionar,
  testID,
  estilo,
  rol = 'button',
  seleccionada,
  children,
}: PropiedadesFilaPresionable) {
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  if (!alPresionar) {
    return (
      <View accessible accessibilityLabel={etiqueta} testID={testID} style={estilo}>
        {children}
      </View>
    );
  }

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  return (
    <Animated.View style={estiloAnimado}>
      <Pressable
        accessibilityRole={rol}
        accessibilityLabel={etiqueta}
        accessibilityHint={pista}
        accessibilityState={
          seleccionada === undefined
            ? undefined
            : rol === 'radio'
              ? { checked: seleccionada, selected: seleccionada }
              : { selected: seleccionada }
        }
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={estilo}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
