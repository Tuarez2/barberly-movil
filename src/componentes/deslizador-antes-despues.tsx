// Comparador de Pruébatelo (asesor.md, Pantallas; IA-10, D-36, RN-IA-B). Sin nodo de Figma: sigue el
// estilo de los Componentes 2.0 (esquinas de ticket, etiquetas sobre velo y el Aviso informativo).
// RN-27: las dos imágenes llegan como URI data: y solo viven en memoria; se pintan con el Image de
// React Native, que no las escribe en disco (sin expo-image ni caché).
// D-26: el divisor sigue al dedo; con el lector de pantalla se ajusta de a 10 % con una animación
// corta, o sin animación si el sistema pide reducir el movimiento.
import { useState } from 'react';
import {
  type AccessibilityActionEvent,
  Image,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

export const TEXTOS_DESLIZADOR = {
  antes: 'Antes',
  despues: 'Después',
  aviso: 'Imagen simulada por IA, el resultado real puede variar.',
  etiqueta: 'Comparar tu foto con la imagen simulada',
  pista: 'Desliza a la izquierda o a la derecha para ver más de cada imagen',
  valor: (antes: number) => `${antes} % antes, ${100 - antes} % después`,
} as const;

interface PropiedadesDeslizador {
  // URI data: de la foto original y de la imagen simulada (nunca rutas de archivo, RN-27).
  antes: string;
  despues: string;
  // Posición inicial del divisor, de 0 a 100 (por defecto, la mitad).
  inicial?: number;
  textos?: Partial<typeof TEXTOS_DESLIZADOR>;
  testID?: string;
}

// Proporción de retrato (3:4), como la selfie del asesor.
const PROPORCION = 3 / 4;
const PASO_ACCESIBLE = 10;
const TAMANO_ASA = 44;
const GROSOR_DIVISOR = 2;
const TAMANO_ICONO = 16;
const ALFA_VELO = 0.55;
// El gesto horizontal se activa a los 8 px; uno vertical deja pasar el scroll de la pantalla.
const ACTIVAR_X = movimiento.desplazamientoEntrada;
const FALLAR_Y = 12;

function acotar(valor: number): number {
  'worklet';
  return Math.min(Math.max(valor, 0), 100);
}

export function DeslizadorAntesDespues({
  antes,
  despues,
  inicial = 50,
  textos: textosPropios,
  testID = 'deslizador-antes-despues',
}: PropiedadesDeslizador) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const textos = { ...TEXTOS_DESLIZADOR, ...textosPropios };
  const [ancho, setAncho] = useState(0);
  // Porcentaje que muestra la foto original: shared value para el dibujo y estado para el lector.
  const [porcentaje, setPorcentaje] = useState(() => Math.round(acotar(inicial)));
  const posicion = useSharedValue(acotar(inicial));
  const anchoCompartido = useSharedValue(0);

  const alMedir = (evento: LayoutChangeEvent) => {
    const medido = evento.nativeEvent.layout.width;
    anchoCompartido.set(medido);
    setAncho(medido);
  };

  const gesto = usePanGesture({
    activeOffsetX: [-ACTIVAR_X, ACTIVAR_X],
    failOffsetY: [-FALLAR_Y, FALLAR_Y],
    onActivate: () => {
      'worklet';
      scheduleOnRN(haptica.toque);
    },
    onUpdate: (evento) => {
      'worklet';
      const total = anchoCompartido.get();
      if (total > 0) posicion.set(acotar((evento.x / total) * 100));
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(setPorcentaje, Math.round(posicion.get()));
    },
  });

  const ajustar = (evento: AccessibilityActionEvent) => {
    const signo = evento.nativeEvent.actionName === 'increment' ? 1 : -1;
    const siguiente = acotar(porcentaje + signo * PASO_ACCESIBLE);
    posicion.set(
      reducir ? siguiente : withTiming(siguiente, { duration: movimiento.duracionRapida }),
    );
    setPorcentaje(siguiente);
  };

  const estiloRecorte = useAnimatedStyle(() => ({ width: `${posicion.get()}%` }));
  const estiloDivisor = useAnimatedStyle(() => ({ left: `${posicion.get()}%` }));

  const entrada = reducir
    ? FadeIn.duration(movimiento.duracionRapida)
    : FadeInDown.duration(movimiento.duracionBase).withInitialValues({
        transform: [{ translateY: movimiento.desplazamientoEntrada }],
      });

  const estiloEtiqueta = [
    estilos.etiqueta,
    { backgroundColor: conAlfa(colores.colorVelo, ALFA_VELO) },
  ];

  return (
    <Animated.View entering={entrada} style={estilos.contenedor} testID={testID}>
      <GestureHandlerRootView>
        <GestureDetector gesture={gesto}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={textos.etiqueta}
            accessibilityHint={textos.pista}
            accessibilityValue={{
              text: textos.valor(porcentaje),
            }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={ajustar}
            onLayout={alMedir}
            style={[estilos.marco, { backgroundColor: colores.colorSuperficie }]}
            testID={`${testID}-marco`}
          >
            <Image
              source={{ uri: despues }}
              resizeMode="cover"
              style={StyleSheet.absoluteFill}
              testID={`${testID}-despues`}
            />
            <Animated.View style={[estilos.recorte, estiloRecorte]}>
              <Image
                source={{ uri: antes }}
                resizeMode="cover"
                style={[estilos.imagenAntes, { width: ancho }]}
                testID={`${testID}-antes`}
              />
            </Animated.View>
            <View style={[estiloEtiqueta, estilos.izquierda]}>
              <Text style={[tipografia.bloque, { color: colores.colorSobrePrimario }]}>
                {textos.antes}
              </Text>
            </View>
            <View style={[estiloEtiqueta, estilos.derecha]}>
              <Text style={[tipografia.bloque, { color: colores.colorSobrePrimario }]}>
                {textos.despues}
              </Text>
            </View>
            <Animated.View pointerEvents="none" style={[estilos.divisor, estiloDivisor]}>
              <View style={[estilos.linea, { backgroundColor: colores.colorSobrePrimario }]} />
              {/* D-134: el círculo es claro en los dos temas, así que las flechas y el borde usan el
                  velo, que es oscuro en los dos (colorTinta en oscuro es el mismo claro). */}
              <View
                style={[
                  estilos.asa,
                  { backgroundColor: colores.colorSobrePrimario, borderColor: colores.colorVelo },
                ]}
                testID={`${testID}-asa`}
              >
                <Icono nombre="atras" color={colores.colorVelo} tamano={TAMANO_ICONO} />
                <Icono nombre="siguiente" color={colores.colorVelo} tamano={TAMANO_ICONO} />
              </View>
            </Animated.View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      <Text
        style={[tipografia.ayuda, estilos.nota, { color: colores.colorTextoSecundario }]}
        testID={`${testID}-aviso`}
      >
        {textos.aviso}
      </Text>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacio2 },
  nota: { textAlign: 'center' },
  marco: {
    aspectRatio: PROPORCION,
    borderRadius: radios.radioTicket,
    overflow: 'hidden',
    width: '100%',
  },
  recorte: { bottom: 0, left: 0, overflow: 'hidden', position: 'absolute', top: 0 },
  imagenAntes: { height: '100%' },
  etiqueta: {
    borderRadius: radios.radioTotal,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
    position: 'absolute',
    top: espacios.espacio3,
  },
  izquierda: { left: espacios.espacio3 },
  derecha: { right: espacios.espacio3 },
  // Columna de 44 px centrada en la posición: la línea y el asa redonda.
  divisor: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    marginLeft: -TAMANO_ASA / 2,
    position: 'absolute',
    top: 0,
    width: TAMANO_ASA,
  },
  linea: { bottom: 0, position: 'absolute', top: 0, width: GROSOR_DIVISOR },
  asa: {
    alignItems: 'center',
    borderRadius: TAMANO_ASA / 2,
    borderWidth: 1,
    flexDirection: 'row',
    height: TAMANO_ASA,
    justifyContent: 'center',
    width: TAMANO_ASA,
  },
});
