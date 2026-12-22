import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { espacios, tipografia, useTema } from '@/tema';

export type VarianteValorBarra = 'normal' | 'marca' | 'total';
export type EstiloEtiquetaBarra = 'ayuda' | 'bloque';

interface PropiedadesBarraInferior {
  // Dato a la izquierda del botón ("Desde $8,00", "Tu barbero Andrés"); sin él, el botón ocupa
  // todo el ancho.
  etiqueta?: string;
  estiloEtiqueta?: EstiloEtiquetaBarra;
  lineasEtiqueta?: number;
  valor?: string;
  varianteValor?: VarianteValorBarra;
  valorAtenuado?: boolean;
  // Texto corto encima del botón (política de cancelación del resumen).
  nota?: ReactNode;
  compacta?: boolean;
  // El dato ocupa solo su ancho natural y la acción principal ocupa el resto (Resumen, D-110).
  accionExpandida?: boolean;
  children: ReactNode;
  testID?: string;
}

export const ALTO_BARRA_INFERIOR = 96;

const ESTILO_VALOR = {
  normal: tipografia.tituloEstado,
  marca: tipografia.valorCita,
  total: tipografia.totalBarra,
} as const;

// Barra fija de abajo de la App 2.0 (Figma 56:184, 69:335 y 70:479): superficie con borde arriba,
// el dato que se está eligiendo y la acción principal.
export function BarraInferior({
  etiqueta,
  estiloEtiqueta = 'ayuda',
  lineasEtiqueta,
  valor,
  varianteValor = 'normal',
  valorAtenuado = false,
  nota,
  compacta = false,
  accionExpandida = false,
  children,
  testID,
}: PropiedadesBarraInferior) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const tipografiaEtiqueta = estiloEtiqueta === 'bloque' ? tipografia.bloque : tipografia.ayuda;
  const tipografiaValor = ESTILO_VALOR[varianteValor];
  const colorValor = valorAtenuado ? colores.colorTextoSecundario : colores.colorTinta;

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
              lineasEtiqueta || estiloEtiqueta === 'bloque'
                ? [etiqueta, valor].filter(Boolean).join(', ')
                : undefined
            }
            style={accionExpandida ? estilos.datoAjustado : estilos.dato}
          >
            {etiqueta ? (
              <Text
                numberOfLines={lineasEtiqueta}
                style={[tipografiaEtiqueta, { color: colores.colorTextoSecundario }]}
              >
                {etiqueta}
              </Text>
            ) : null}
            <Text numberOfLines={2} style={[tipografiaValor, { color: colorValor }]}>
              {valor}
            </Text>
          </View>
        ) : null}
        <View
          style={
            valor === undefined || accionExpandida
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
    minHeight: ALTO_BARRA_INFERIOR,
    // Mismos márgenes laterales que el contenido de la pantalla (D-119).
    paddingLeft: espacios.espacio5,
    paddingRight: espacios.espacio5,
    paddingTop: espacios.espacio3,
  },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio4 },
  dato: { flex: 1 },
  datoAjustado: { flexShrink: 0 },
  accion: { flex: 1 },
  accionConDato: { flexShrink: 0, minWidth: 140 },
  accionCompacta: { flex: 1.5 },
});
