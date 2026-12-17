import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { coloresDeSeleccion, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesDiaCalendario {
  diaSemana: string;
  dia: string;
  etiqueta: string;
  pista?: string;
  seleccionado: boolean;
  // Un día sin horario libre se muestra apagado pero se puede tocar para la lista de espera (NOT-04).
  disponible: boolean;
  alPresionar: () => void;
  testID?: string;
}

// Medidas del día en la tira semanal (App 2.0, Figma 57:148); el esqueleto usa las mismas.
export const ANCHO_DIA = 47;
export const ALTO_DIA = 72;
export const OPACIDAD_BLOQUEADO = 0.55;

// Día de la tira semanal (Reserva y Bloquear, T8.58): día de la semana y número en Fraunces, sin
// puntos de color (la disponibilidad se comunica atenuando los días sin cupo). D-26: baja a 0,97
// con resorte firme y da un toque; con "reducir movimiento" no escala.
export function DiaCalendario({
  diaSemana,
  dia,
  etiqueta,
  pista,
  seleccionado,
  disponible,
  alPresionar,
  testID,
}: PropiedadesDiaCalendario) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  const colorSemana = seleccionado ? seleccion.texto : colores.colorTextoSecundario;
  const colorNumero = seleccionado
    ? seleccion.texto
    : disponible
      ? colores.colorTinta
      : colores.colorBorde;

  return (
    <Animated.View style={estiloAnimado}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={pista}
        accessibilityState={{ selected: seleccionado }}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.dia,
          seleccionado
            ? { backgroundColor: seleccion.fondo, borderColor: seleccion.borde }
            : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          !disponible && !seleccionado && estilos.bloqueado,
        ]}
      >
        <Text style={[tipografia.ayuda, { color: colorSemana }]}>{diaSemana}</Text>
        <Text style={[tipografia.numeroDia, { color: colorNumero }]}>{dia}</Text>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  dia: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio1,
    height: ALTO_DIA,
    justifyContent: 'center',
    width: ANCHO_DIA,
  },
  bloqueado: { opacity: OPACIDAD_BLOQUEADO },
});
