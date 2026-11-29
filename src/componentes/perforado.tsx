import { StyleSheet, View } from 'react-native';

import { useTema } from '@/tema';

// Línea punteada que separa las partes de un ticket (App 2.0, Figma 70:450 y 70:573).
export function Perforado({ color }: { color?: string }) {
  const { colores } = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[estilos.perforado, { borderColor: color ?? colores.colorBorde }]}
    />
  );
}

const estilos = StyleSheet.create({
  perforado: { borderStyle: 'dashed', borderTopWidth: 1 },
});
