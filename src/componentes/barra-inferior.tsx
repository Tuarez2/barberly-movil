import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { espacios, tipografia, useTema } from '@/tema';

interface PropiedadesBarraInferior {
  // Dato a la izquierda del botón ("Desde $8,00", "Tu barbero Andrés"); sin él, el botón ocupa
  // todo el ancho.
  etiqueta?: string;
  lineasEtiqueta?: number;
  valor?: string;
  // Texto corto encima del botón (política de cancelación del resumen).
  nota?: ReactNode;
  compacta?: boolean;
  children: ReactNode;
  testID?: string;
}

const ALTO_BARRA = 96;

// Barra fija de abajo de la App 2.0 (Figma 56:184, 69:335 y 70:479): superficie con borde arriba,
// el dato que se está eligiendo y la acción principal.
export function BarraInferior({
  etiqueta,
  lineasEtiqueta,
  valor,
  nota,
  compacta = false,
  children,
  testID,
}: PropiedadesBarraInferior) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();

  return (
    <View
      style={[
        estilos.barra,
        {
          backgroundColor: colores.colorSuperficie,
          borderTopColor: colores.colorBorde,
          paddingBottom: margenes.bottom + espacios.espacio3,
        },
        compacta && {
          minHeight: 0,
          paddingLeft: margenes.left + espacios.espacio5,
          paddingRight: margenes.right + espacios.espacio5,
        },
      ]}
      testID={testID}
    >
      {nota}
      <View style={estilos.fila}>
        {valor !== undefined ? (
          <View
            accessible
            accessibilityLabel={
              lineasEtiqueta ? [etiqueta, valor].filter(Boolean).join(', ') : undefined
            }
            style={estilos.dato}
          >
            {etiqueta ? (
              <Text
                numberOfLines={lineasEtiqueta}
                style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
              >
                {etiqueta}
              </Text>
            ) : null}
            <Text
              numberOfLines={2}
              style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
            >
              {valor}
            </Text>
          </View>
        ) : null}
        <View
          style={
            valor === undefined
              ? estilos.accion
              : compacta
                ? estilos.accionCompacta
                : estilos.accionConDato
          }
        >
          {children}
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    borderTopWidth: 1,
    gap: espacios.espacioCompacto,
    minHeight: ALTO_BARRA,
    paddingLeft: espacios.espacio5,
    paddingRight: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio4 },
  dato: { flex: 1 },
  accion: { flex: 1 },
  accionConDato: { flexShrink: 0, minWidth: 140 },
  accionCompacta: { flex: 1.5 },
});
