import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesChip {
  etiqueta: string;
  seleccionado: boolean;
  alPresionar: () => void;
  testID?: string;
}

export const ALTURA_CHIP = 44;
// Borde del chip activo (App 2.0, Figma 3:27).
const BORDE_ACTIVO = 1.5;

// Filtro que se activa y desactiva (App 2.0, Figma 3:25 y 3:27): el activo lleva borde de tinta. D-26: baja a 0,97 con resorte firme y da un toque.
export function Chip({ etiqueta, seleccionado, alPresionar, testID }: PropiedadesChip) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  return (
    <Animated.View style={estiloAnimado}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ selected: seleccionado }}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.chip,
          { backgroundColor: colores.colorSuperficie },
          seleccionado
            ? { borderColor: colores.colorTinta, borderWidth: BORDE_ACTIVO }
            : { borderColor: colores.colorBorde, borderWidth: 1 },
        ]}
      >
        <Text
          style={[
            tipografia.textoChico,
            { color: seleccionado ? colores.colorTinta : colores.colorTextoSecundario },
          ]}
        >
          {etiqueta}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    height: ALTURA_CHIP,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
});
