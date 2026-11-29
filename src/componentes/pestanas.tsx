import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesPestanas<Clave extends string> {
  opciones: readonly { clave: Clave; etiqueta: string }[];
  activa: Clave;
  alElegir: (clave: Clave) => void;
  testID?: string;
}

export const ALTO_PESTANAS = 44;
const ALTO = ALTO_PESTANAS;
const RELLENO = 4;

// Pestañas segmentadas de la App 2.0 (Figma 56:155): fondo de superficie y la activa en tinta.
// D-26: cambiar de pestaña da un toque háptico; el contenido nuevo entra con Entrada.
export function Pestanas<Clave extends string>({
  opciones,
  activa,
  alElegir,
  testID,
}: PropiedadesPestanas<Clave>) {
  const { colores } = useTema();

  return (
    <View
      accessibilityRole="tablist"
      style={[estilos.barra, { backgroundColor: colores.colorSuperficie }]}
      testID={testID}
    >
      {opciones.map(({ clave, etiqueta }) => {
        const esActiva = clave === activa;
        return (
          <View key={clave} style={estilos.celda}>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={etiqueta}
              accessibilityState={{ selected: esActiva }}
              testID={`pestana-${clave}`}
              onPress={() => {
                if (esActiva) return;
                haptica.toque();
                alElegir(clave);
              }}
              style={[estilos.pestana, esActiva && { backgroundColor: colores.colorTinta }]}
            >
              <Text
                numberOfLines={1}
                style={[
                  tipografia.pestana,
                  { color: esActiva ? colores.colorFondo : colores.colorTextoSecundario },
                ]}
              >
                {etiqueta}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    borderRadius: ALTO / 2,
    flexDirection: 'row',
    gap: RELLENO,
    height: ALTO,
    padding: RELLENO,
  },
  celda: { flex: 1 },
  pestana: {
    alignItems: 'center',
    borderRadius: (ALTO - RELLENO * 2) / 2,
    flex: 1,
    justifyContent: 'center',
  },
});
