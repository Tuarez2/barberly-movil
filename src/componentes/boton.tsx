import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesBoton {
  etiqueta: string;
  tipo?: 'primario' | 'secundario' | 'peligro' | 'texto';
  cargando?: boolean;
  deshabilitado?: boolean;
  unaLinea?: boolean;
  iconoIzquierdo?: ReactNode;
  alPresionar: () => void;
  testID?: string;
}

const ALTURA_BOTON = 48;
// Figma 8:77 (App 2.0): primario, secundario y peligro. D-26: baja a escala 0,97 con resorte firme y da un toque haptico.
export function Boton({
  etiqueta,
  tipo = 'primario',
  cargando = false,
  deshabilitado = false,
  unaLinea = false,
  iconoIzquierdo,
  alPresionar,
  testID,
}: PropiedadesBoton) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const inactivo = deshabilitado || cargando;
  const esPrimario = tipo === 'primario';

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  const colorTexto = esPrimario
    ? colores.colorSobrePrimario
    : tipo === 'texto'
      ? colores.colorTextoPrimario
      : tipo === 'peligro'
        ? colores.colorError
        : colores.colorTinta;

  return (
    <Animated.View
      style={[estilos.envoltorio, tipo === 'texto' && estilos.envoltorioTexto, estiloAnimado]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ disabled: inactivo, busy: cargando }}
        disabled={inactivo}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={({ pressed }) => [
          estilos.boton,
          tipo === 'texto' && estilos.botonTexto,
          esPrimario && {
            backgroundColor: pressed ? colores.colorPrimarioPresionado : colores.colorPrimario,
          },
          (tipo === 'secundario' || tipo === 'peligro') && {
            borderColor: tipo === 'peligro' ? colores.colorError : colores.colorTinta,
            borderWidth: 1,
          },
          inactivo && !cargando && estilos.inactivo,
        ]}
      >
        {cargando ? (
          <ActivityIndicator color={colorTexto} />
        ) : iconoIzquierdo ? (
          <View style={estilos.contenido}>
            {iconoIzquierdo}
            <Text
              numberOfLines={unaLinea ? 1 : undefined}
              ellipsizeMode={unaLinea ? 'tail' : undefined}
              style={[tipografia.cuerpoFuerte, { color: colorTexto }]}
            >
              {etiqueta}
            </Text>
          </View>
        ) : (
          <Text
            numberOfLines={unaLinea ? 1 : undefined}
            ellipsizeMode={unaLinea ? 'tail' : undefined}
            style={[tipografia.cuerpoFuerte, { color: colorTexto }]}
          >
            {etiqueta}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  envoltorio: { alignSelf: 'stretch' },
  envoltorioTexto: { alignSelf: 'center' },
  contenido: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
  },
  boton: {
    alignItems: 'center',
    alignSelf: 'stretch',
    borderRadius: radios.radioBoton,
    justifyContent: 'center',
    minHeight: ALTURA_BOTON,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  botonTexto: {
    alignSelf: 'center',
    minHeight: ALTURA_BOTON,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inactivo: { opacity: 0.5 },
});
