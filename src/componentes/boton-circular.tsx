import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { movimiento, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

interface PropiedadesBotonCircular {
  icono: NombreIcono;
  // Lo que lee el lector de pantalla ("Cómo llegar", "Llamar a la barbería").
  etiqueta: string;
  alPresionar: () => void;
  deshabilitado?: boolean;
  testID?: string;
}

const TAMANO = 40;
const TAMANO_ICONO = 18;
// 40 px de círculo + 2 por lado = 44 px de área táctil.
const MARGEN_TACTIL = 2;

// Acción redonda de solo icono (App 2.0, 72:668 y 72:670: "Cómo llegar" y "Llamar" en el detalle de
// una cita). D-26: baja a escala 0,97 con resorteFirme y da un toque háptico, como Boton.
export function BotonCircular({
  icono,
  etiqueta,
  alPresionar,
  deshabilitado = false,
  testID,
}: PropiedadesBotonCircular) {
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
        accessibilityState={{ disabled: deshabilitado }}
        disabled={deshabilitado}
        hitSlop={MARGEN_TACTIL}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={({ pressed }) => [
          estilos.boton,
          {
            backgroundColor: pressed ? colores.colorSuperficie : colores.colorFondo,
            borderColor: colores.colorBorde,
          },
          deshabilitado && estilos.inactivo,
        ]}
      >
        <Icono nombre={icono} color={colores.colorTinta} tamano={TAMANO_ICONO} />
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  boton: {
    alignItems: 'center',
    borderRadius: TAMANO / 2,
    borderWidth: 1,
    height: TAMANO,
    justifyContent: 'center',
    width: TAMANO,
  },
  inactivo: { opacity: 0.5 },
});
