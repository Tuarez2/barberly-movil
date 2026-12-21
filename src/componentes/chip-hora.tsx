import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { coloresDeSeleccion, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export type EstadoChipHora = 'libre' | 'seleccionada' | 'ocupada' | 'actual' | 'tu-cita';

interface PropiedadesChipHora {
  hora: string;
  estado: EstadoChipHora;
  alPresionar: () => void;
  testID?: string;
}

export const ALTO_CHIP_HORA = 48;
const OPACIDAD_OCUPADA = 0.45;
const OPACIDAD_ACTUAL = 0.65;

// Horario de la reserva (App 2.0, Figma 53:37, RES-04; T10.123 agrega «Actual» en reprogramar con
// el mismo barbero; D-112 agrega «Tu cita» cuando se cruza con otra cita activa del cliente).
// D-26: baja a 0,97 con resorte firme y da un toque háptico.
export function ChipHora({ hora, estado, alPresionar, testID }: PropiedadesChipHora) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const ocupada = estado === 'ocupada';
  const actual = estado === 'actual';
  const tuCita = estado === 'tu-cita';
  const conMarca = actual || tuCita;
  const deshabilitada = ocupada || conMarca;
  const seleccionada = estado === 'seleccionada';

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir && !deshabilitada) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  const etiquetaAccesible = actual
    ? textos.horaActualAccesible(hora)
    : tuCita
      ? textos.horaTuCitaAccesible(hora)
      : ocupada
        ? `${hora}, ${textos.horaOcupada}`
        : hora;

  return (
    <Animated.View style={[estilos.envoltorio, estiloAnimado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesible}
        accessibilityState={{ selected: seleccionada, disabled: deshabilitada }}
        disabled={deshabilitada}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          if (deshabilitada) return;
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.chip,
          seleccionada
            ? { backgroundColor: seleccion.fondo, borderColor: seleccion.borde }
            : conMarca
              ? { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde }
              : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ocupada && estilos.ocupada,
          conMarca && estilos.actual,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            tipografia.hora,
            {
              color: seleccionada
                ? seleccion.texto
                : deshabilitada
                  ? colores.colorTextoSecundario
                  : colores.colorTinta,
            },
            ocupada && estilos.tachada,
          ]}
        >
          {hora}
        </Text>
        {conMarca ? (
          <Text
            numberOfLines={1}
            style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          >
            {actual ? textos.horaActual : textos.horaTuCita}
          </Text>
        ) : null}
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
    flex: 1,
    justifyContent: 'center',
    minHeight: ALTO_CHIP_HORA,
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio1,
  },
  ocupada: { opacity: OPACIDAD_OCUPADA },
  actual: { opacity: OPACIDAD_ACTUAL },
  tachada: { textDecorationLine: 'line-through' },
});
