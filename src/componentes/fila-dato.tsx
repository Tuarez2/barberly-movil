import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';

interface PropiedadesFilaDato {
  etiqueta: string;
  valor: string;
  // Reemplaza el texto del valor (por ejemplo, una EtiquetaEstado); el lector sigue leyendo `valor`.
  contenido?: ReactNode;
  // El precio del ticket va en Fraunces (App 2.0, 70:465).
  destacado?: boolean;
}

// Dato de solo lectura con su etiqueta a la izquierda (App 2.0, Figma 70:451): filas del ticket del
// resumen.
export function FilaDato({ etiqueta, valor, contenido, destacado = false }: PropiedadesFilaDato) {
  const { colores } = useTema();
  return (
    <View accessible accessibilityLabel={`${etiqueta}: ${valor}`} style={estilos.fila}>
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {etiqueta}
      </Text>
      {contenido ?? (
        <Text
          style={[
            destacado ? tipografia.tituloSeccion : tipografia.textoChicoFuerte,
            estilos.valor,
            { color: colores.colorTinta },
          ]}
        >
          {valor}
        </Text>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    paddingVertical: espacios.espacio1,
  },
  valor: { flexShrink: 1, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
