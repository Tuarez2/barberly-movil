import { Pressable, StyleSheet, Text, View } from 'react-native';

import { coloresDeSeleccion, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

export interface OpcionSegmentado<Clave extends string> {
  clave: Clave;
  etiqueta: string;
  icono?: NombreIcono;
  deshabilitada?: boolean;
  testID?: string;
}

interface PropiedadesSegmentado<Clave extends string> {
  opciones: readonly OpcionSegmentado<Clave>[];
  activa: Clave;
  alElegir: (clave: Clave) => void;
  etiquetaAccesible?: string;
  rolGrupo?: 'tablist' | 'radiogroup';
  anchoCompleto?: boolean;
  // Con 3 opciones en pantallas de 360 px reduce relleno lateral a 4 px y acota la escala de letra.
  compacta?: boolean;
  prefijoTestID?: string;
  testID?: string;
}

export const ALTO_SEGMENTADO = 44;
const TAMANO_ICONO = 16;

// Control segmentado de Detalle, Mis citas, Apariencia y Bloquear (identidad visual §4, D-100).
export function Segmentado<Clave extends string>({
  opciones,
  activa,
  alElegir,
  etiquetaAccesible,
  rolGrupo = 'tablist',
  anchoCompleto = false,
  compacta = false,
  prefijoTestID = 'pestana-',
  testID,
}: PropiedadesSegmentado<Clave>) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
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
      {opciones.map(({ clave, etiqueta, icono, deshabilitada, testID: testIDOpcion }) => {
        const esDeshabilitada = Boolean(deshabilitada);
        const esActiva = !esDeshabilitada && clave === activa;
        const colorContenido = esActiva ? seleccion.texto : colores.colorTextoSecundario;
        const estadoAccesible =
          rolOpcion === 'radio'
            ? {
                selected: esActiva,
                checked: esActiva,
                ...(esDeshabilitada ? { disabled: true } : {}),
              }
            : {
                selected: esActiva,
                ...(esDeshabilitada ? { disabled: true } : {}),
              };
        return (
          <View key={clave} style={estilos.celda}>
            <Pressable
              accessibilityRole={rolOpcion}
              accessibilityLabel={etiqueta}
              accessibilityState={estadoAccesible}
              disabled={esDeshabilitada || undefined}
              testID={testIDOpcion ?? `${prefijoTestID}${clave}`}
              onPress={() => {
                if (esActiva || esDeshabilitada) return;
                haptica.toque();
                alElegir(clave);
              }}
              style={[
                estilos.opcion,
                modo === 'claro' && estilos.opcionClara,
                compacta &&
                  (modo === 'claro' ? estilos.opcionCompactaClara : estilos.opcionCompacta),
                esActiva && { backgroundColor: seleccion.fondo, borderColor: seleccion.borde },
                esDeshabilitada && estilos.deshabilitada,
              ]}
            >
              {icono ? <Icono nombre={icono} color={colorContenido} tamano={TAMANO_ICONO} /> : null}
              <Text
                maxFontSizeMultiplier={compacta ? 1.2 : undefined}
                numberOfLines={1}
                style={[tipografia.pestana, { color: colorContenido }]}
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
  opcionClara: {
    borderColor: 'transparent',
    borderWidth: 1,
    paddingHorizontal: espacios.espacio2 - 1,
    paddingVertical: espacios.espacio2 - 1,
  },
  opcionCompacta: { paddingHorizontal: espacios.espacio1 },
  opcionCompactaClara: { paddingHorizontal: espacios.espacio1 - 1 },
  deshabilitada: { opacity: 0.45 },
});
