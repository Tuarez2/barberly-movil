// Las dos barritas del encabezado de la cámara (D-127): la del paso activo es más larga y dorada (el
// único dorado de la cámara). Sin pasos (nuca o repetir una foto) reservan su alto para que la vista
// previa no se mueva.
import { StyleSheet, View } from 'react-native';

import { espacios, useTema } from '@/tema';

const ALTO = 4;
const ANCHO_ACTIVA = 28;
const ANCHO_INACTIVA = 14;

export function BarrasPaso({ activa }: { activa: 1 | 2 | null }) {
  const { colores } = useTema();
  return (
    // El texto «Paso 1 de 2» ya lo dice: las barritas no se anuncian.
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.fila}
      testID="barras-paso"
    >
      {activa === null
        ? null
        : ([1, 2] as const).map((paso) => (
            <View
              key={paso}
              style={[
                estilos.barra,
                {
                  backgroundColor: paso === activa ? colores.colorAcento : colores.colorBorde,
                  width: paso === activa ? ANCHO_ACTIVA : ANCHO_INACTIVA,
                },
              ]}
              testID={`barra-paso-${paso}`}
            />
          ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    gap: espacios.espacio1,
    height: ALTO,
    marginTop: espacios.espacio1,
  },
  barra: { borderRadius: ALTO / 2, height: ALTO },
});
