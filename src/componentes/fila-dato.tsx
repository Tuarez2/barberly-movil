import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';

interface PropiedadesFilaDato {
  etiqueta: string;
  valor: string;
  // Reemplaza el texto del valor (por ejemplo, una EtiquetaEstado); el lector sigue leyendo `valor`.
  contenido?: ReactNode;
}

// Dato de solo lectura con su etiqueta a la izquierda (Figma 9:53): resumen y éxito de la reserva.
export function FilaDato({ etiqueta, valor, contenido }: PropiedadesFilaDato) {
  const { colores } = useTema();
  return (
    <View accessible accessibilityLabel={`${etiqueta}: ${valor}`} style={estilos.fila}>
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {etiqueta}
      </Text>
      {contenido ?? (
        <Text style={[tipografia.cuerpoFuerte, estilos.valor, { color: colores.colorTinta }]}>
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
    paddingVertical: espacios.espacio3,
  },
  valor: { flexShrink: 1, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
