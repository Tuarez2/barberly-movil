import { StyleSheet, Text } from 'react-native';

import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { PresionableAnimado, TonoPresion, usePresion } from './presion';

interface PropiedadesChip {
  etiqueta: string;
  seleccionado: boolean;
  alPresionar: () => void;
  acento?: boolean;
  testID?: string;
}

export const ALTURA_CHIP = 44;
// Borde del chip activo (App 2.0, Figma 3:27).
const BORDE_ACTIVO = 1.5;

// Filtro que se activa y desactiva (App 2.0, Figma 3:25 y 3:27): el activo lleva borde de tinta. D-26: baja a 0,97 con resorte firme y da un toque.
export function Chip({
  etiqueta,
  seleccionado,
  alPresionar,
  acento = false,
  testID,
}: PropiedadesChip) {
  const { colores } = useTema();
  const presion = usePresion();
  const colorActivo = acento ? colores.colorAcentoTexto : colores.colorTinta;

  return (
    <PresionableAnimado
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: seleccionado }}
      testID={testID}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[
        estilos.chip,
        presion.estilo,
        acento && estilos.compacto,
        {
          backgroundColor:
            acento && seleccionado ? conAlfa(colores.colorAcento, 0.12) : colores.colorSuperficie,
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
    </PresionableAnimado>
  );
}

const estilos = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    height: ALTURA_CHIP,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
  compacto: {
    height: 'auto',
    minHeight: ALTURA_CHIP,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioIcono,
  },
});
