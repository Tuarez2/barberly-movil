import { StyleSheet, View } from 'react-native';

import { espacios, useTema } from '@/tema';

const DIAMETRO_MUESCA = 24;
const RADIO_MUESCA = DIAMETRO_MUESCA / 2;

// Línea punteada que separa las partes de un ticket (App 2.0, Figma 70:450 y 70:573; D-110 suma
// muescas semicirculares laterales opcionales para el ticket del Resumen Premium).
export function Perforado({ color, conMuescas = false }: { color?: string; conMuescas?: boolean }) {
  const { colores } = useTema();
  const colorLinea = color ?? colores.colorBorde;

  if (!conMuescas) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[estilos.perforado, { borderColor: colorLinea }]}
      />
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.contenedorMuescas}
    >
      <View style={[estilos.perforado, estilos.lineaMuescas, { borderColor: colorLinea }]} />
      <View
        style={[
          estilos.muesca,
          estilos.muescaIzquierda,
          { backgroundColor: colores.colorFondo, borderColor: colorLinea },
        ]}
      />
      <View
        style={[
          estilos.muesca,
          estilos.muescaDerecha,
          { backgroundColor: colores.colorFondo, borderColor: colorLinea },
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  perforado: { borderStyle: 'dashed', borderTopWidth: 1 },
  contenedorMuescas: {
    height: DIAMETRO_MUESCA,
    justifyContent: 'center',
    position: 'relative',
  },
  lineaMuescas: {
    marginHorizontal: RADIO_MUESCA + espacios.espacio2,
  },
  muesca: {
    borderRadius: RADIO_MUESCA,
    borderWidth: 1,
    height: DIAMETRO_MUESCA,
    position: 'absolute',
    width: DIAMETRO_MUESCA,
  },
  muescaIzquierda: { left: -RADIO_MUESCA },
  muescaDerecha: { right: -RADIO_MUESCA },
});
