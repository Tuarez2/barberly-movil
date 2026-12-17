import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { coloresDeSeleccion, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export type EstadoChipHora = 'libre' | 'seleccionada' | 'ocupada';

interface PropiedadesChipHora {
  hora: string;
  estado: EstadoChipHora;
  alPresionar: () => void;
  testID?: string;
}

export const ALTO_CHIP_HORA = 48;
const OPACIDAD_OCUPADA = 0.45;

// Horario de la reserva (App 2.0, Figma 53:37, RES-04): libre, seleccionada u ocupada
// (tachada, no se puede elegir). D-26: baja a 0,97 con resorte firme y da un toque háptico.
export function ChipHora({ hora, estado, alPresionar, testID }: PropiedadesChipHora) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const ocupada = estado === 'ocupada';
  const seleccionada = estado === 'seleccionada';

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  return (
    <Animated.View style={[estilos.envoltorio, estiloAnimado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ocupada ? `${hora}, ${textos.horaOcupada}` : hora}
        accessibilityState={{ selected: seleccionada, disabled: ocupada }}
        disabled={ocupada}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.chip,
          seleccionada
            ? { backgroundColor: seleccion.fondo, borderColor: seleccion.borde }
            : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ocupada && estilos.ocupada,
        ]}
      >
        <Text
          style={[
            tipografia.hora,
            {
              color: seleccionada
                ? seleccion.texto
                : ocupada
                  ? colores.colorTextoSecundario
                  : colores.colorTinta,
            },
            ocupada && estilos.tachada,
          ]}
        >
          {hora}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  envoltorio: { flex: 1 },
  chip: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    height: ALTO_CHIP_HORA,
    justifyContent: 'center',
  },
  ocupada: { opacity: OPACIDAD_OCUPADA },
  tachada: { textDecorationLine: 'line-through' },
});
