import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTema } from '@/tema';

// Franja sólida del color de fondo del tema detrás de la barra de estado (alto = inset superior)
// para que el contenido de las pantallas con desplazamiento no pase por detrás de la hora ni los
// íconos del sistema (D-100, D-110, T10.124).
export function FondoBarraEstado() {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={{ backgroundColor: colores.colorFondo, height: margenes.top }}
      testID="fondo-barra-estado"
    />
  );
}
