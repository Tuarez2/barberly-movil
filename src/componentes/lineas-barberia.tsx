// D-140: bajo el nombre de una barbería van siempre dos líneas de un solo renglón, para que todas las
// tarjetas midan lo mismo: calificación y precio, y la distancia o, sin ella, la dirección. Sin altos
// fijos: cada renglón mide lo que la letra del teléfono.
import { StyleSheet, Text, type StyleProp, type TextStyle, View } from 'react-native';

import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { lineasBarberia } from '@/explorar/tarjeta';
import { useTema } from '@/tema';

import { Esqueleto } from './esqueleto';

// Guarda el alto de un renglón que no tiene nada que decir.
const RENGLON_VACIO = '\u00A0';

export function LineasBarberia({
  barberia,
  estilo,
}: {
  barberia: BarberiaListada;
  estilo: StyleProp<TextStyle>;
}) {
  const { colores } = useTema();
  const { calificacion, lugar } = lineasBarberia(barberia);
  const { esNueva } = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);

  return (
    <>
      <Text
        testID="calificacion-barberia"
        numberOfLines={1}
        style={[estilo, { color: esNueva ? colores.colorTextoSecundario : colores.colorTinta }]}
      >
        {calificacion}
      </Text>
      <Text
        testID="lugar-barberia"
        numberOfLines={1}
        style={[estilo, { color: colores.colorTextoSecundario }]}
      >
        {lugar ?? RENGLON_VACIO}
      </Text>
    </>
  );
}

// Renglón de un esqueleto: toma el alto de la letra real (crece con ella) y la barra va encima.
export function RenglonEsqueleto({
  estilo,
  ancho,
  alto,
}: {
  estilo: StyleProp<TextStyle>;
  ancho: `${number}%`;
  alto: number;
}) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text numberOfLines={1} style={estilo} testID="renglon-esqueleto">
        {RENGLON_VACIO}
      </Text>
      <View style={estilos.barra}>
        <Esqueleto ancho={ancho} alto={alto} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
});
