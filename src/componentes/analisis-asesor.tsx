// Animación "Analizando tu foto" del asesor (App 2.0, nodo 73:791; T5.4, D-26). Es una ilustración:
// no muestra la foto del cliente (RN-27). Una línea recorre la guía del rostro y los pasos avanzan
// con el tiempo, porque la API responde una sola vez. Con movimiento reducido todo queda quieto.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';

// Medidas del diseño (73:791): guía de 230 × 290 con borde punteado y un rostro de 206 × 266.
const GUIA = { ancho: 230, alto: 290 } as const;
const ROSTRO = { ancho: 206, alto: 266 } as const;
const TAMANO_PUNTO = 6;
const TAMANO_PASO = 20;
const ALFA_ROSTRO = 0.12;
// Ritmo de la animación: la línea baja en 1,6 s y cada paso dura 1,8 s.
const DURACION_BARRIDO = movimiento.duracionLenta * 4;
const DURACION_PASO = 1800;
// Puntos de referencia del rostro (fracciones del óvalo), como en el diseño.
const PUNTOS = [
  [0.38, 0.4],
  [0.62, 0.4],
  [0.3, 0.52],
  [0.5, 0.54],
  [0.7, 0.52],
  [0.42, 0.66],
  [0.58, 0.66],
  [0.5, 0.82],
] as const;

interface PropiedadesAnalisis {
  titulo: readonly [string, string];
  detalle: string;
  pasos: readonly string[];
  etiquetaPaso: {
    hecho: (paso: string) => string;
    enCurso: (paso: string) => string;
    pendiente: (paso: string) => string;
  };
}

export function AnalisisAsesor({ titulo, detalle, pasos, etiquetaPaso }: PropiedadesAnalisis) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const barrido = useSharedValue(0);
  const [actual, setActual] = useState(0);

  useEffect(() => {
    if (reducir) {
      barrido.set(0.5);
      return;
    }
    barrido.set(withRepeat(withTiming(1, { duration: DURACION_BARRIDO }), -1, true));
    return () => cancelAnimation(barrido);
  }, [barrido, reducir]);

  // El último paso queda "en curso" hasta que responda la API.
  useEffect(() => {
    const intervalo = setInterval(
      () => setActual((paso) => Math.min(paso + 1, pasos.length - 1)),
      DURACION_PASO,
    );
    return () => clearInterval(intervalo);
  }, [pasos.length]);

  const estiloLinea = useAnimatedStyle(() => ({
    transform: [{ translateY: barrido.get() * ROSTRO.alto }],
  }));

  return (
    <View style={estilos.contenedor} testID="asesor-analizando">
      <View style={[estilos.guia, { borderColor: colores.colorAcento }]}>
        <View
          style={[estilos.rostro, { backgroundColor: conAlfa(colores.colorAcento, ALFA_ROSTRO) }]}
        >
          {PUNTOS.map(([x, y]) => (
            <View
              key={`${x}-${y}`}
              style={[
                estilos.punto,
                {
                  backgroundColor: colores.colorTinta,
                  left: x * ROSTRO.ancho - TAMANO_PUNTO / 2,
                  top: y * ROSTRO.alto - TAMANO_PUNTO / 2,
                },
              ]}
            />
          ))}
          <Animated.View
            style={[estilos.linea, { backgroundColor: colores.colorAcento }, estiloLinea]}
          />
        </View>
      </View>
      <View accessibilityLiveRegion="polite" style={estilos.textos}>
        <TituloDestacado tramos={[titulo[0], { texto: titulo[1] }]} />
        <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
          {detalle}
        </Text>
      </View>
      <View style={[estilos.pasos, { backgroundColor: colores.colorSuperficie }]}>
        {pasos.map((paso, indice) => {
          const hecho = indice < actual;
          const enCurso = indice === actual;
          const etiqueta = hecho
            ? etiquetaPaso.hecho(paso)
            : enCurso
              ? etiquetaPaso.enCurso(paso)
              : etiquetaPaso.pendiente(paso);
          return (
            <View
              key={paso}
              accessible
              accessibilityLabel={etiqueta}
              style={estilos.paso}
              testID={`paso-analisis-${indice}`}
            >
              <View
                style={[
                  estilos.marca,
                  hecho
                    ? { backgroundColor: colores.colorExito, borderColor: colores.colorExito }
                    : enCurso
                      ? { borderColor: colores.colorAcento, borderStyle: 'dashed' }
                      : { borderColor: colores.colorBorde },
                ]}
              >
                {hecho ? <Icono nombre="check" color={colores.colorFondo} tamano={12} /> : null}
              </View>
              <Text
                style={[
                  enCurso ? tipografia.textoChicoFuerte : tipografia.textoChicoMedio,
                  { color: indice > actual ? colores.colorTextoSecundario : colores.colorTinta },
                ]}
              >
                {paso}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { alignItems: 'stretch', gap: espacios.espacio5 },
  guia: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: GUIA.ancho / 2,
    borderStyle: 'dotted',
    borderWidth: 2,
    height: GUIA.alto,
    justifyContent: 'center',
    width: GUIA.ancho,
  },
  rostro: {
    borderRadius: ROSTRO.ancho / 2,
    height: ROSTRO.alto,
    overflow: 'hidden',
    width: ROSTRO.ancho,
  },
  punto: {
    borderRadius: TAMANO_PUNTO / 2,
    height: TAMANO_PUNTO,
    position: 'absolute',
    width: TAMANO_PUNTO,
  },
  linea: { height: 2, left: 0, position: 'absolute', right: 0, top: 0 },
  textos: { alignItems: 'center', gap: espacios.espacio2 },
  pasos: {
    borderRadius: radios.radioTarjeta,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio4,
  },
  paso: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  marca: {
    alignItems: 'center',
    borderRadius: TAMANO_PASO / 2,
    borderWidth: 1.5,
    height: TAMANO_PASO,
    justifyContent: 'center',
    width: TAMANO_PASO,
  },
});
