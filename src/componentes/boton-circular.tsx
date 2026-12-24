import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { espacios, movimiento, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';
import { LogoWhatsapp } from './logo-whatsapp';

interface PropiedadesBotonCircular {
  icono: NombreIcono | 'whatsapp';
  // Lo que lee el lector de pantalla ("Cómo llegar", "Llamar a la barbería").
  etiqueta: string;
  // Etiqueta corta opcional visible bajo el círculo ("Mapa", "Llamar", "Calendario").
  etiquetaVisible?: string;
  alPresionar: () => void;
  deshabilitado?: boolean;
  tamano?: number;
  colorIcono?: string;
  // Relleno de tarjeta en reposo, como la campana que va a su lado (D-138).
  sobreSuperficie?: boolean;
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
  etiquetaVisible,
  alPresionar,
  deshabilitado = false,
  tamano = TAMANO,
  colorIcono,
  sobreSuperficie = false,
  testID,
}: PropiedadesBotonCircular) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const dimensiones = { borderRadius: tamano / 2, height: tamano, width: tamano };
  const dibujo =
    icono === 'whatsapp' ? (
      <LogoWhatsapp color={colorIcono ?? colores.colorTinta} tamano={TAMANO_ICONO} />
    ) : (
      <Icono nombre={icono} color={colorIcono ?? colores.colorTinta} tamano={TAMANO_ICONO} />
    );

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  if (!etiquetaVisible) {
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
            dimensiones,
            {
              backgroundColor:
                pressed !== sobreSuperficie ? colores.colorSuperficie : colores.colorFondo,
              borderColor: colores.colorBorde,
            },
            deshabilitado && estilos.inactivo,
          ]}
        >
          {dibujo}
        </Pressable>
      </Animated.View>
    );
  }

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
        style={estilos.contenedor}
      >
        {({ pressed }) => (
          <>
            <View
              style={[
                estilos.boton,
                dimensiones,
                {
                  backgroundColor: pressed ? colores.colorSuperficie : colores.colorFondo,
                  borderColor: colores.colorBorde,
                },
                deshabilitado && estilos.inactivo,
              ]}
            >
              {dibujo}
            </View>
            <Text
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            >
              {etiquetaVisible}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    alignItems: 'center',
    gap: espacios.espacio1,
  },
  boton: {
    alignItems: 'center',
    borderWidth: 1,
    justifyContent: 'center',
  },
  inactivo: { opacity: 0.5 },
});
