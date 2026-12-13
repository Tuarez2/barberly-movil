import { Pressable, StyleSheet, Text, View } from 'react-native';

import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

export interface OpcionSegmentado<Clave extends string> {
  clave: Clave;
  etiqueta: string;
  icono?: NombreIcono;
  testID?: string;
}

interface PropiedadesSegmentado<Clave extends string> {
  opciones: readonly OpcionSegmentado<Clave>[];
  activa: Clave;
  alElegir: (clave: Clave) => void;
  etiquetaAccesible?: string;
  rolGrupo?: 'tablist' | 'radiogroup';
  anchoCompleto?: boolean;
  prefijoTestID?: string;
  testID?: string;
}

export const ALTO_SEGMENTADO = 44;
const TAMANO_ICONO = 16;

// Control segmentado único de Barlis (identidad-visual.md §4, E4B.P T8.58/T8.66): superficie con
// borde sutil y opción activa en tinta con texto/ícono en fondo. Usado en Detalle de barbería,
// Mis citas, Apariencia y Bloquear (Rango / Día completo).
export function Segmentado<Clave extends string>({
  opciones,
  activa,
  alElegir,
  etiquetaAccesible,
  rolGrupo = 'tablist',
  anchoCompleto = false,
  prefijoTestID = 'pestana-',
  testID,
}: PropiedadesSegmentado<Clave>) {
  const { colores } = useTema();
  const rolOpcion = rolGrupo === 'radiogroup' ? 'radio' : 'tab';

  return (
    <View
      accessibilityRole={rolGrupo}
      accessibilityLabel={etiquetaAccesible}
      style={[
        estilos.barra,
        anchoCompleto && estilos.anchoCompleto,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID={testID}
    >
      {opciones.map(({ clave, etiqueta, icono, testID: testIDOpcion }) => {
        const esActiva = clave === activa;
        const colorContenido = esActiva ? colores.colorFondo : colores.colorTextoSecundario;
        return (
          <View key={clave} style={estilos.celda}>
            <Pressable
              accessibilityRole={rolOpcion}
              accessibilityLabel={etiqueta}
              accessibilityState={
                rolOpcion === 'radio'
                  ? { selected: esActiva, checked: esActiva }
                  : { selected: esActiva }
              }
              testID={testIDOpcion ?? `${prefijoTestID}${clave}`}
              onPress={() => {
                if (esActiva) return;
                haptica.toque();
                alElegir(clave);
              }}
              style={[estilos.opcion, esActiva && { backgroundColor: colores.colorTinta }]}
            >
              {icono ? <Icono nombre={icono} color={colorContenido} tamano={TAMANO_ICONO} /> : null}
              <Text numberOfLines={1} style={[tipografia.pestana, { color: colorContenido }]}>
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
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio1,
    minHeight: ALTO_SEGMENTADO,
    padding: espacios.espacio1,
  },
  anchoCompleto: { width: '100%' },
  celda: { flex: 1 },
  opcion: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    flex: 1,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio2,
  },
});
