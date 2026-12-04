import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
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
export const ALTO_DIA = 79;
export const OPACIDAD_BLOQUEADO = 0.55;
const TAMANO_PUNTO = 6;

// Día del calendario de la reserva (App 2.0): día de la semana, número en Fraunces y un punto (libre en
// verde, elegido en rojo). D-26: baja a 0,97 con resorte firme y da un toque; con "reducir
// movimiento" no escala.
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
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  const colorSemana = seleccionado ? colores.colorFondo : colores.colorTextoSecundario;
  const colorNumero = seleccionado
    ? colores.colorFondo
    : disponible
      ? colores.colorTinta
      : colores.colorBorde;
  const colorPunto = seleccionado
    ? disponible
      ? colores.colorPrimario
      : colores.colorBorde
    : disponible
      ? colores.colorExito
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
            ? { backgroundColor: colores.colorTinta, borderColor: colores.colorTinta }
            : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          !disponible && !seleccionado && estilos.bloqueado,
        ]}
      >
        <Text style={[tipografia.ayuda, { color: colorSemana }]}>{diaSemana}</Text>
        <Text style={[tipografia.numeroDia, { color: colorNumero }]}>{dia}</Text>
        <View style={[estilos.punto, { backgroundColor: colorPunto }]} />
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
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
});
