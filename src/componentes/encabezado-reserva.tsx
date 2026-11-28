import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Boton } from '@/componentes/boton';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

interface PropiedadesEncabezadoReserva {
  paso: number;
  total: number;
  titulo: string;
  subtitulo?: string;
  alVolver: () => void;
}

const ALTO_BARRA = 4;

// Encabezado de cada paso de la reserva (Figma 8:166): Volver, "Paso N de 4", barra de avance y
// título. D-26: la barra avanza desde el paso anterior con duracionBase ("cambiar de paso"); con
// "reducir movimiento" aparece ya llena.
export function EncabezadoReserva({
  paso,
  total,
  titulo,
  subtitulo,
  alVolver,
}: PropiedadesEncabezadoReserva) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const destino = paso / total;
  const avance = useSharedValue(reducir ? destino : (paso - 1) / total);

  useEffect(() => {
    avance.set(
      reducir
        ? destino
        : withTiming(destino, {
            duration: movimiento.duracionBase,
            easing: movimiento.curvaSalida,
          }),
    );
  }, [avance, destino, reducir]);

  const estiloAvance = useAnimatedStyle(() => ({ width: `${avance.get() * 100}%` }));
  const etiquetaPaso = textos.reserva.paso(paso, total);

  return (
    <View style={estilos.encabezado}>
      <View style={estilos.volver}>
        <Boton etiqueta={textos.volver} tipo="texto" alPresionar={alVolver} testID="boton-volver" />
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={etiquetaPaso}
        accessibilityValue={{ min: 1, max: total, now: paso }}
        style={estilos.avance}
        testID="indicador-pasos"
      >
        <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
          {etiquetaPaso}
        </Text>
        <View style={[estilos.barra, { backgroundColor: colores.colorBorde }]}>
          <Animated.View
            style={[estilos.relleno, { backgroundColor: colores.colorPrimario }, estiloAvance]}
          />
        </View>
      </View>
      <View style={estilos.textos}>
        <Text accessibilityRole="header" style={[tipografia.titulo, { color: colores.colorTinta }]}>
          {titulo}
        </Text>
        {subtitulo ? (
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {subtitulo}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacios.espacio4 },
  volver: {
    alignItems: 'flex-start',
    marginBottom: -espacios.espacio3,
    marginLeft: -espacios.espacio3,
  },
  avance: { gap: espacios.espacio2 },
  barra: { borderRadius: radios.radioTotal, height: ALTO_BARRA, overflow: 'hidden' },
  relleno: { borderRadius: radios.radioTotal, height: ALTO_BARRA },
  textos: { gap: espacios.espacio1 },
});
