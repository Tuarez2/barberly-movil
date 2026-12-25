import { StyleSheet, Text } from 'react-native';

import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Presionable, TonoPresion, usePresion } from './presion';

interface PropiedadesChip {
  etiqueta: string;
  seleccionado: boolean;
  alPresionar: () => void;
  testID?: string;
  // Cuando la etiqueta visible no se entiende leída («4+»).
  etiquetaAccesible?: string;
}

export const ALTURA_CHIP = 44;
// Borde del chip activo (App 2.0, Figma 3:27).
const BORDE_ACTIVO = 1.5;

// Filtro que se activa y desactiva (App 2.0, Figma 3:25 y 3:27): el activo lleva borde de tinta. D-26: baja a 0,97 con resorte firme y da un toque.
export function Chip({
  etiqueta,
  seleccionado,
  alPresionar,
  testID,
  etiquetaAccesible,
}: PropiedadesChip) {
  const { colores } = useTema();
  const presion = usePresion();
  const colorActivo = colores.colorTinta;

  return (
    <Presionable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible ?? etiqueta}
      accessibilityState={{ selected: seleccionado }}
      testID={testID}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      estiloPresion={presion.estilo}
      estilo={[
        estilos.chip,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: seleccionado ? colorActivo : colores.colorBorde,
          borderWidth: seleccionado ? BORDE_ACTIVO : 1,
        },
      ]}
    >
      <TonoPresion presion={presion} radio={radios.radioChico} />
      <Text
        style={[
          tipografia.textoChico,
          { color: seleccionado ? colorActivo : colores.colorTextoSecundario },
        ]}
      >
        {etiqueta}
      </Text>
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    justifyContent: 'center',
    // Crece con la letra grande en vez de recortar la etiqueta.
    minHeight: ALTURA_CHIP,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioIcono,
  },
});
