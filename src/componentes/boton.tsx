import { type ReactNode, useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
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

const ALTURA_BOTON = espacios.espacio7;
const OPACIDAD_PULSO_CARGA = 0.45;
const OPACIDAD_CARGA_ESTATICA = 0.7;

// Figma 8:77 (App 2.0): primario, secundario, peligro y texto. D-26: baja a escala 0,97 con resorte
// firme y da un toque háptico. En carga mantiene el mismo texto y ancho con pulsación suave (sin spinner).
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
  const opacidadCarga = useSharedValue(1);
  const inactivo = deshabilitado || cargando;
  const esPrimario = tipo === 'primario';

  useEffect(() => {
    if (!cargando) {
      cancelAnimation(opacidadCarga);
      opacidadCarga.set(1);
      return;
    }
    if (reducir) {
      opacidadCarga.set(OPACIDAD_CARGA_ESTATICA);
      return;
    }
    opacidadCarga.set(
      withRepeat(
        withTiming(OPACIDAD_PULSO_CARGA, {
          duration: movimiento.duracionLenta,
          easing: movimiento.curvaSalida,
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacidadCarga);
  }, [cargando, opacidadCarga, reducir]);

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const estiloCarga = useAnimatedStyle(() => ({ opacity: opacidadCarga.get() }));

  const animarA = (valor: number) => {
    if (!reducir && !inactivo) escala.set(withSpring(valor, movimiento.resorteFirme));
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
          if (inactivo) return;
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
        <Animated.View style={[estilos.contenido, estiloCarga]}>
          {iconoIzquierdo}
          <Text
            numberOfLines={unaLinea ? 1 : undefined}
            ellipsizeMode={unaLinea ? 'tail' : undefined}
            style={[tipografia.cuerpoFuerte, { color: colorTexto }]}
          >
            {etiqueta}
          </Text>
        </Animated.View>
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
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  botonTexto: {
    alignSelf: 'center',
    minHeight: ALTURA_BOTON,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioCompacto,
  },
  inactivo: { opacity: 0.5 },
});
