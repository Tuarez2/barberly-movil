import { Image } from 'expo-image';
import { type DimensionValue, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { PortadaVacia } from './fila-barberia';
import { Icono } from './icono';

interface PropiedadesTarjetaBarberia {
  barberia: BarberiaListada;
  alPresionar: () => void;
  ancho?: DimensionValue;
}

export const ANCHO_TARJETA_BARBERIA = 240;
const ALTO_FOTO = 150;
const TAMANO_PUNTO = 6;
// Corte diagonal de 9° sobre la foto (Figma 53:40).
const CORTE = { alto: 60, ancho: 320, izquierda: -17, arriba: 125, giro: '-9deg' } as const;

// Barbería en Explorar (App 2.0, Figma 53:38, BUS-01): foto con el corte diagonal de 9°, insignia de
// estado y la dirección. La API no entrega calificación, distancia ni próximo horario libre, así que
// la insignia muestra si está abierta y la línea de abajo la dirección.
export function TarjetaBarberia({
  barberia,
  alPresionar,
  ancho = ANCHO_TARJETA_BARBERIA,
}: PropiedadesTarjetaBarberia) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estado = barberia.abierta ? textos.explorar.abierta : textos.explorar.cerrada;
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return (
    <Animated.View style={[{ width: ancho }, estiloAnimado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={textos.explorar.etiquetaFila(
          barberia.nombre,
          barberia.direccion,
          estado,
        )}
        accessibilityHint={textos.explorar.pistaFila}
        testID={`tarjeta-barberia-${barberia.id}`}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.tarjeta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        <View style={estilos.foto}>
          {barberia.urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: barberia.urlPortada }}
              contentFit="cover"
              transition={reducir ? 0 : movimiento.duracionBase}
              style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorFondo }]}
              testID="portada-barberia"
            />
          ) : (
            <PortadaVacia alto={ALTO_FOTO} />
          )}
          <View style={[estilos.corte, { backgroundColor: colores.colorSuperficie }]} />
          <View style={[estilos.insignia, { backgroundColor: colores.colorTinta }]}>
            <View
              style={[
                estilos.punto,
                {
                  backgroundColor: barberia.abierta
                    ? colores.colorExito
                    : colores.colorTextoSecundario,
                },
              ]}
            />
            <Text style={[tipografia.ayuda, estilos.textoInsignia, { color: colores.colorFondo }]}>
              {estado}
            </Text>
          </View>
        </View>
        <View style={estilos.info}>
          <View style={estilos.cabeceraInfo}>
            <Text
              numberOfLines={1}
              style={[tipografia.tituloTarjeta, estilos.nombre, { color: colores.colorTinta }]}
            >
              {barberia.nombre}
            </Text>
            <Text
              testID="calificacion-barberia"
              style={[
                tipografia.ayudaFuerte,
                estilos.calificacion,
                {
                  color: calificacion.esNueva ? colores.colorTextoSecundario : colores.colorTinta,
                },
              ]}
            >
              {calificacion.texto}
            </Text>
          </View>
          <View style={estilos.meta}>
            <Icono nombre="ubicacion" color={colores.colorAcentoTexto} tamano={14} />
            <Text
              numberOfLines={1}
              style={[
                tipografia.detalle,
                estilos.direccion,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {barberia.direccion}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// Misma forma que la tarjeta mientras carga (D-26).
export function EsqueletoTarjetaBarberia({
  ancho = ANCHO_TARJETA_BARBERIA,
}: {
  ancho?: DimensionValue;
}) {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.tarjeta,
        { width: ancho, backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID="esqueleto-tarjeta-barberia"
    >
      <Esqueleto alto={ALTO_FOTO} radio={0} />
      <View style={estilos.info}>
        <Esqueleto ancho="70%" alto={20} />
        <Esqueleto ancho="50%" alto={14} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, borderWidth: 1, overflow: 'hidden' },
  foto: { height: ALTO_FOTO, overflow: 'hidden', width: '100%' },
  corte: {
    height: CORTE.alto,
    left: CORTE.izquierda,
    position: 'absolute',
    top: CORTE.arriba,
    transform: [{ rotate: CORTE.giro }],
    width: CORTE.ancho,
  },
  insignia: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: 'absolute',
    top: espacios.espacio3,
  },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  textoInsignia: { fontFamily: tipografia.detalleFuerte.fontFamily },
  info: {
    gap: espacios.espacio1,
    paddingBottom: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio1,
  },
  cabeceraInfo: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  nombre: { flex: 1 },
  calificacion: { fontVariant: ['tabular-nums'] },
  meta: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  direccion: { flexShrink: 1, fontFamily: tipografia.ayuda.fontFamily },
});
