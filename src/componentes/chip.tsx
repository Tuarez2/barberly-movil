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

export const ALTURA_CHIP = 36;
// Alcanza los 44 pt tactiles sin agrandar el chip.
const MARGEN_TACTIL = (44 - ALTURA_CHIP) / 2;

// Filtro que se activa y desactiva (Figma 3:29). D-26: baja a 0,97 con resorte firme y da un toque.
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
        hitSlop={{ top: MARGEN_TACTIL, bottom: MARGEN_TACTIL }}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.chip,
          seleccionado
            ? { backgroundColor: colores.colorTinta, borderColor: colores.colorTinta }
            : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        <Text
          style={[
            tipografia.textoChico,
            { color: seleccionado ? colores.colorFondo : colores.colorTinta },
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
    borderWidth: 1,
    height: ALTURA_CHIP,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio3,
  },
});
