// D-142: una lista que ya no corresponde a lo pedido sigue a la vista mientras llega la nueva,
// atenuada y sin poder tocarla. No declara flex ni alto.
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { movimiento } from '@/tema';

export function Atenuado({
  activo,
  estilo,
  children,
}: {
  activo: boolean;
  estilo?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View
      pointerEvents={activo ? 'none' : 'auto'}
      // El lector de pantalla tampoco puede activar lo que está por cambiar.
      accessibilityElementsHidden={activo}
      importantForAccessibility={activo ? 'no-hide-descendants' : 'auto'}
      style={[estilo, activo && estilos.atenuado]}
      testID={activo ? 'lista-atenuada' : undefined}
    >
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({ atenuado: { opacity: movimiento.opacidadAtenuada } });
