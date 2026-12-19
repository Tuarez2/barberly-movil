import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

interface PropiedadesEncabezadoPaso {
  paso: number;
  total: number;
  alVolver: () => void;
  alCerrar?: () => void;
  // Lo que lee el lector de pantalla en la X; por defecto «Cerrar reserva».
  etiquetaCerrar?: string;
  // Mientras se guarda (crear la cita, subir la foto) no se puede volver ni cerrar.
  deshabilitado?: boolean;
}

const TAMANO_ATRAS = 40;
const ALTO_BARRA = 10;
// Rayas de "poste de barbero" (Figma 65:314): 6 de ancho, una cada 16, inclinadas 35°.
const ANCHO_RAYA = 6;
const PASO_RAYA = 16;
const ALTO_RAYA = 30;
const GIRO_RAYA = '35deg';

// Encabezado de cada paso de la reserva (App 2.0, Figma 65:314): Volver redondo, "Paso N de 4" y la
// barra con rayas. D-26: la barra avanza desde el paso anterior con duracionBase; con "reducir
// movimiento" aparece ya llena.
export function EncabezadoPaso({
  paso,
  total,
  alVolver,
  alCerrar,
  etiquetaCerrar = textos.reserva.salir.cerrar,
  deshabilitado = false,
}: PropiedadesEncabezadoPaso) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const destino = paso / total;
  const avance = useSharedValue(reducir ? destino : (paso - 1) / total);
  const [ancho, setAncho] = useState(0);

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
  // Rayas suficientes para cubrir la barra completa; el avance las recorta.
  const rayas = Math.ceil((ancho + ALTO_RAYA) / PASO_RAYA);

  return (
    <View style={estilos.encabezado}>
      <View style={estilos.fila}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          accessibilityState={{ disabled: deshabilitado }}
          disabled={deshabilitado}
          hitSlop={2}
          testID="boton-volver"
          onPress={() => {
            haptica.toque();
            alVolver();
          }}
          style={({ pressed }) => [
            estilos.atras,
            deshabilitado ? estilos.inactivo : null,
            {
              backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
              borderColor: colores.colorBorde,
            },
          ]}
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <Text
          // La barra de progreso ya lo anuncia.
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[
            tipografia.detalleFuerte,
            estilos.paso,
            alCerrar ? estilos.pasoCentrado : null,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {etiquetaPaso}
        </Text>
        {alCerrar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={etiquetaCerrar}
            accessibilityState={{ disabled: deshabilitado }}
            disabled={deshabilitado}
            hitSlop={2}
            testID="boton-cerrar-reserva"
            onPress={() => {
              haptica.toque();
              alCerrar();
            }}
            style={({ pressed }) => [
              estilos.atras,
              deshabilitado ? estilos.inactivo : null,
              {
                backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
                borderColor: colores.colorBorde,
              },
            ]}
          >
            <Icono nombre="cerrar" color={colores.colorTinta} tamano={20} />
          </Pressable>
        ) : null}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={etiquetaPaso}
        accessibilityValue={{ min: 1, max: total, now: paso }}
        onLayout={(evento: LayoutChangeEvent) => setAncho(evento.nativeEvent.layout.width)}
        style={[
          estilos.barra,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="indicador-pasos"
      >
        <Animated.View
          style={[estilos.relleno, { backgroundColor: colores.colorPrimario }, estiloAvance]}
          testID="avance-pasos"
        >
          {Array.from({ length: rayas }, (_, indice) => (
            <View
              key={indice}
              style={[
                estilos.raya,
                {
                  backgroundColor: colores.colorSobrePrimario,
                  left: indice * PASO_RAYA - ALTO_RAYA / 2,
                },
              ]}
            />
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacios.espacio4 },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    borderWidth: 1,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  inactivo: { opacity: 0.5 },
  paso: { flex: 1, textAlign: 'right' },
  pasoCentrado: { textAlign: 'center' },
  barra: {
    borderRadius: ALTO_BARRA / 2,
    borderWidth: 1,
    height: ALTO_BARRA,
    overflow: 'hidden',
  },
  relleno: {
    borderRadius: ALTO_BARRA / 2,
    height: ALTO_BARRA,
    left: -1,
    overflow: 'hidden',
    position: 'absolute',
    top: -1,
  },
  raya: {
    height: ALTO_RAYA,
    position: 'absolute',
    top: (ALTO_BARRA - ALTO_RAYA) / 2,
    transform: [{ rotate: GIRO_RAYA }],
    width: ANCHO_RAYA,
  },
});
