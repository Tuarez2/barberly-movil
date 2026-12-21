// Par de horas seleccionables en grande (D-113, T10.137 y T10.139): dos valores con `horaRango`
// separados por una flecha y la duración calculada. Cada lado abre `HojaSelectorHora`.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icono } from '@/componentes/icono';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export interface PropiedadesParHoras {
  etiquetaInicio: string;
  valorInicio: string;
  esPlaceholderInicio?: boolean;
  etiquetaAccesibleInicio: string;
  alPresionarInicio: () => void;
  etiquetaFin: string;
  valorFin: string;
  esPlaceholderFin?: boolean;
  etiquetaAccesibleFin: string;
  alPresionarFin: () => void;
  duracionTexto?: string | null;
  deshabilitadoInicio?: boolean;
  deshabilitadoFin?: boolean;
  testID?: string;
  testIDInicio?: string;
  testIDValorInicio?: string;
  testIDFin?: string;
  testIDValorFin?: string;
  testIDDuracion?: string;
}

const TAMANO_CHEVRON = 14;
const TAMANO_FLECHA = 14;
const ALTO_MINIMO_LADO = 68;
const ESCALA_MAXIMA_HORA = 1.15;

export function ParHoras({
  etiquetaInicio,
  valorInicio,
  esPlaceholderInicio = false,
  etiquetaAccesibleInicio,
  alPresionarInicio,
  etiquetaFin,
  valorFin,
  esPlaceholderFin = false,
  etiquetaAccesibleFin,
  alPresionarFin,
  duracionTexto = null,
  deshabilitadoInicio = false,
  deshabilitadoFin = false,
  testID,
  testIDInicio,
  testIDValorInicio,
  testIDFin,
  testIDValorFin,
  testIDDuracion,
}: PropiedadesParHoras) {
  const { colores } = useTema();

  return (
    <View style={estilos.fila} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesibleInicio}
        accessibilityState={{ disabled: deshabilitadoInicio }}
        disabled={deshabilitadoInicio}
        onPress={() => {
          haptica.toque();
          alPresionarInicio();
        }}
        style={({ pressed }) => [
          estilos.lado,
          pressed && !deshabilitadoInicio && { backgroundColor: colores.colorFondo },
          deshabilitadoInicio && estilos.deshabilitado,
        ]}
        testID={testIDInicio}
      >
        <View style={estilos.encabezadoLado}>
          <Text
            numberOfLines={1}
            style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
          >
            {etiquetaInicio}
          </Text>
          <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={TAMANO_CHEVRON} />
        </View>
        <Text
          adjustsFontSizeToFit
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA}
          minimumFontScale={0.72}
          numberOfLines={1}
          style={[
            tipografia.horaRango,
            {
              color: esPlaceholderInicio ? colores.colorTextoSecundario : colores.colorTinta,
            },
          ]}
          testID={testIDValorInicio}
        >
          {valorInicio}
        </Text>
      </Pressable>

      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={estilos.centro}
      >
        <Icono nombre="flechaDerecha" color={colores.colorAcentoTexto} tamano={TAMANO_FLECHA} />
        {duracionTexto ? (
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            style={[tipografia.ayuda, estilos.duracion, { color: colores.colorAcentoTexto }]}
            testID={testIDDuracion}
          >
            {duracionTexto}
          </Text>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesibleFin}
        accessibilityState={{ disabled: deshabilitadoFin }}
        disabled={deshabilitadoFin}
        onPress={() => {
          haptica.toque();
          alPresionarFin();
        }}
        style={({ pressed }) => [
          estilos.lado,
          pressed && !deshabilitadoFin && { backgroundColor: colores.colorFondo },
          deshabilitadoFin && estilos.deshabilitado,
        ]}
        testID={testIDFin}
      >
        <View style={estilos.encabezadoLado}>
          <Text
            numberOfLines={1}
            style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
          >
            {etiquetaFin}
          </Text>
          <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={TAMANO_CHEVRON} />
        </View>
        <Text
          adjustsFontSizeToFit
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA}
          minimumFontScale={0.72}
          numberOfLines={1}
          style={[
            tipografia.horaRango,
            {
              color: esPlaceholderFin ? colores.colorTextoSecundario : colores.colorTinta,
            },
          ]}
          testID={testIDValorFin}
        >
          {valorFin}
        </Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
  },
  lado: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    flex: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_LADO,
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio1,
  },
  encabezadoLado: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
    justifyContent: 'center',
  },
  centro: {
    alignItems: 'center',
    gap: 2,
    justifyContent: 'center',
    minWidth: 36,
    paddingHorizontal: 2,
  },
  duracion: {
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  deshabilitado: { opacity: 0.45 },
});
