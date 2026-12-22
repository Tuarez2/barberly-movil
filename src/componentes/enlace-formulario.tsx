// Enlace suelto dentro de un formulario (D-117), p. ej. «¿Olvidaste tu contraseña?»: `colorTinta`,
// subrayado y un área táctil de 44 puntos como mínimo, alineado a la derecha del campo que acompaña.
import { Pressable, StyleSheet, Text } from 'react-native';

import { tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesEnlaceFormulario {
  etiqueta: string;
  alPresionar: () => void;
  deshabilitado?: boolean;
  // Acción en curso: se anuncia como ocupado y se atenúa.
  ocupado?: boolean;
  testID?: string;
}

export const ALTO_MINIMO_ENLACE_FORMULARIO = 44;

export function EnlaceFormulario({
  etiqueta,
  alPresionar,
  deshabilitado = false,
  ocupado = false,
  testID,
}: PropiedadesEnlaceFormulario) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado, busy: ocupado }}
      disabled={deshabilitado}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={({ pressed }) => [estilos.enlace, (ocupado || pressed) && estilos.atenuado]}
      testID={testID}
    >
      <Text style={[tipografia.enlace, estilos.texto, { color: colores.colorTinta }]}>
        {etiqueta}
      </Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  enlace: {
    alignSelf: 'flex-end',
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_ENLACE_FORMULARIO,
  },
  atenuado: { opacity: 0.72 },
  texto: { textDecorationLine: 'underline' },
});
