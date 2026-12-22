// Enlace de dos tonos de las pantallas de acceso (D-116): la pregunta en gris y la acción en
// `colorTextoPrimario` y negrita. Se usa en Bienvenida, Registro e Iniciar sesión.
import { Pressable, StyleSheet, Text } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesEnlaceDosTonos {
  pregunta: string;
  accion: string;
  alPresionar: () => void;
  // Texto que lee el lector de pantalla; por defecto, la pregunta y la acción juntas.
  etiquetaAccesible?: string;
  deshabilitado?: boolean;
  testID?: string;
}

const ALTO_MINIMO = 44;

export function EnlaceDosTonos({
  pregunta,
  accion,
  alPresionar,
  etiquetaAccesible,
  deshabilitado = false,
  testID,
}: PropiedadesEnlaceDosTonos) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible ?? `${pregunta}${accion}`}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={estilos.enlace}
      testID={testID}
    >
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {pregunta}
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTextoPrimario }]}>
          {accion}
        </Text>
      </Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  enlace: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: ALTO_MINIMO,
    paddingHorizontal: espacios.espacio3,
  },
});
