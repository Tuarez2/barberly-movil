import { Pressable, StyleSheet, Text } from 'react-native';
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
  // Un día sin horario libre queda bloqueado (RES-03).
  disponible: boolean;
  alPresionar: () => void;
  testID?: string;
}

// Medidas del día (Figma 8:113); el esqueleto del calendario usa las mismas.
export const ANCHO_DIA = 56;
export const ALTO_DIA = 72;
export const OPACIDAD_BLOQUEADO = 0.45;

// Día del calendario de la reserva (Figma 8:113). D-26: baja a 0,97 con resorte firme y da un toque;
// con "reducir movimiento" no escala.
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

  const colorTexto = seleccionado
    ? colores.colorFondo
    : disponible
      ? colores.colorTinta
      : colores.colorTextoSecundario;

  return (
    <Animated.View style={estiloAnimado}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={disponible ? pista : undefined}
        accessibilityState={{ selected: seleccionado, disabled: !disponible }}
        disabled={!disponible}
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
          !disponible && estilos.bloqueado,
        ]}
      >
        <Text style={[tipografia.textoChico, { color: colorTexto }]}>{diaSemana}</Text>
        <Text
          style={[
            tipografia.cuerpoFuerte,
            estilos.numero,
            { color: colorTexto },
            !disponible && estilos.tachado,
          ]}
        >
          {dia}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  dia: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    gap: espacios.espacio1,
    height: ALTO_DIA,
    justifyContent: 'center',
    width: ANCHO_DIA,
  },
  bloqueado: { opacity: OPACIDAD_BLOQUEADO },
  numero: { fontVariant: ['tabular-nums'] },
  tachado: { textDecorationLine: 'line-through' },
});
