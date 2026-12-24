// «Analizando tu estilo» (D-129): la foto de frente del propio cliente en un óvalo, con una línea que
// la recorre y los puntos de su rostro real; en el segundo paso, si hay foto de lado, el óvalo pasa a
// ella con un fundido y sin puntos (D-136). Las fotos se pintan sin ninguna copia en disco (RN-27).
// Los pasos avanzan con el tiempo, porque la API responde una sola vez.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { detectarRostro, puntosEnOvalo, type RostroDetectado } from '@/asesor/puntos-rostro';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

const t = textos.asesor;

// Proporción del óvalo del diseño (230 × 290) y los límites de su alto según la pantalla.
const PROPORCION = 230 / 290;
const ALTO_OVALO = { minimo: 170, maximo: 300, fraccion: 0.4, porLetra: 100 } as const;
const BORDE = 2;
const ALTO_LINEA = 2;
const TAMANO_PUNTO = 6;
const TAMANO_PASO = 20;
const DURACION_BARRIDO = movimiento.duracionLenta * 4;
export const DURACION_PASO_MS = 2500;
// Desde los cuántos segundos cambia el texto de espera.
export const DEMORAS_MS = [8_000, 20_000] as const;
// La detección es síncrona: se hace con la foto ya pintada y el envío ya en camino.
export const ESPERA_DETECCION_MS = 600;

export interface PropiedadesAnalizando {
  // Archivo temporal de la foto de frente, o null si ya no se debe pintar (ni sus puntos).
  foto: string | null;
  // La de lado, o null si no la hay o ya no se debe pintar.
  fotoLado: string | null;
  // Copia comprimida que ya se está enviando, o null si aún no salió.
  enviada: string | null;
  pasos: readonly string[];
  // Llegó la respuesta: se marcan todos los pasos.
  listo: boolean;
}

export function PantallaAnalizando({
  foto,
  fotoLado,
  enviada,
  pasos,
  listo,
}: PropiedadesAnalizando) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const ventana = useWindowDimensions();
  const barrido = useSharedValue(0);
  const [actual, setActual] = useState(0);
  const [demora, setDemora] = useState(0);
  const [pintada, setPintada] = useState(false);
  const [rostro, setRostro] = useState<RostroDetectado | null>(null);

  const alto = Math.round(
    Math.min(
      ALTO_OVALO.maximo,
      Math.max(
        ALTO_OVALO.minimo,
        ventana.height * ALTO_OVALO.fraccion - (ventana.fontScale - 1) * ALTO_OVALO.porLetra,
      ),
    ),
  );
  const ancho = Math.round(alto * PROPORCION);
  const interior = { ancho: ancho - BORDE * 2, alto: alto - BORDE * 2 };
  const recorrido = interior.alto - ALTO_LINEA;
  // Desde el segundo paso se ve la de lado, si la hay.
  const deLado = fotoLado !== null && (listo || actual >= 1);
  const opacidadLado = useSharedValue(0);

  useEffect(() => {
    if (!deLado) return;
    opacidadLado.set(reducir ? 1 : withTiming(1, { duration: movimiento.duracionLenta }));
  }, [deLado, opacidadLado, reducir]);

  useEffect(() => {
    if (reducir) {
      barrido.set(0.5);
      return;
    }
    barrido.set(0);
    barrido.set(
      withRepeat(withTiming(1, { duration: DURACION_BARRIDO, easing: Easing.linear }), -1, false),
    );
    return () => cancelAnimation(barrido);
  }, [barrido, reducir]);

  // El último paso queda «en curso» hasta que responda la API.
  useEffect(() => {
    const intervalo = setInterval(
      () => setActual((paso) => Math.min(paso + 1, pasos.length - 1)),
      DURACION_PASO_MS,
    );
    return () => clearInterval(intervalo);
  }, [pasos.length]);

  useEffect(() => {
    const esperas = DEMORAS_MS.map((ms, indice) => setTimeout(() => setDemora(indice + 1), ms));
    return () => esperas.forEach(clearTimeout);
  }, []);

  // Si se cancela o falla antes, la pantalla se desmonta y no se detecta nada.
  useEffect(() => {
    if (!pintada || !enviada) return;
    const espera = setTimeout(() => setRostro(detectarRostro(enviada)), ESPERA_DETECCION_MS);
    return () => clearTimeout(espera);
  }, [enviada, pintada]);

  const textoDemora = t.analizandoDemora[demora] ?? t.analizandoDemora[0];
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t.analizando.join(''));
  }, []);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(textoDemora);
  }, [textoDemora]);

  const estiloLinea = useAnimatedStyle(() => ({
    transform: [{ translateY: barrido.get() * recorrido }],
  }));
  const estiloLado = useAnimatedStyle(() => ({ opacity: opacidadLado.get() }));

  return (
    <View style={estilos.contenedor} testID="asesor-analizando">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          estilos.ovalo,
          {
            backgroundColor: colores.colorSuperficie,
            borderColor: colores.colorBorde,
            borderRadius: ancho / 2,
            height: alto,
            width: ancho,
          },
        ]}
        testID="ovalo-analisis"
      >
        {foto ? (
          <Image
            cachePolicy="none"
            contentFit="cover"
            onDisplay={() => setPintada(true)}
            source={{ uri: foto }}
            style={StyleSheet.absoluteFill}
            testID="foto-analisis"
            transition={0}
          />
        ) : null}
        {/* Montada desde el principio y transparente, para que ya esté pintada al fundir. */}
        {fotoLado ? (
          <Animated.View style={[StyleSheet.absoluteFill, estiloLado]} testID="capa-lado">
            <Image
              cachePolicy="none"
              contentFit="cover"
              source={{ uri: fotoLado }}
              style={StyleSheet.absoluteFill}
              testID="foto-analisis-lado"
              transition={0}
            />
          </Animated.View>
        ) : null}
        {foto && rostro && !deLado
          ? puntosEnOvalo(rostro, interior.ancho, interior.alto).map((punto, indice) => (
              <View
                key={indice}
                style={[
                  estilos.punto,
                  {
                    backgroundColor: colores.colorAcento,
                    left: punto.x - TAMANO_PUNTO / 2,
                    top: punto.y - TAMANO_PUNTO / 2,
                  },
                ]}
                testID={`punto-rostro-${indice}`}
              />
            ))
          : null}
        <Animated.View
          style={[estilos.linea, { backgroundColor: colores.colorAcento }, estiloLinea]}
          testID="linea-analisis"
        />
      </View>
      <View style={estilos.textos}>
        <TituloDestacado
          tramos={[t.analizando[0], { texto: t.analizando[1] }]}
          estilo={estilos.centrado}
        />
        {/* El texto más largo reserva el alto: al cambiar no se mueve nada. */}
        <View style={estilos.demora}>
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[tipografia.cuerpoMedio, estilos.centrado, estilos.reserva]}
          >
            {t.analizandoDemora[t.analizandoDemora.length - 1]}
          </Text>
          <Text
            style={[
              tipografia.cuerpoMedio,
              estilos.centrado,
              estilos.encima,
              { color: colores.colorTextoSecundario },
            ]}
            testID="texto-demora"
          >
            {textoDemora}
          </Text>
        </View>
      </View>
      <View style={[estilos.pasos, { backgroundColor: colores.colorSuperficie }]}>
        {pasos.map((paso, indice) => {
          const hecho = listo || indice < actual;
          const enCurso = !hecho && indice === actual;
          const etiqueta = hecho
            ? t.pasoHecho(paso)
            : enCurso
              ? t.pasoEnCurso(paso)
              : t.pasoPendiente(paso);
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
                  // El estilo del borde se dice siempre: Android conserva el punteado si se omite.
                  hecho
                    ? { borderColor: colores.colorTinta, borderStyle: 'solid' }
                    : enCurso
                      ? { borderColor: colores.colorAcento, borderStyle: 'dashed' }
                      : { borderColor: colores.colorBorde, borderStyle: 'solid' },
                ]}
              >
                {hecho ? <Icono nombre="check" color={colores.colorTinta} tamano={12} /> : null}
              </View>
              <Text
                style={[
                  estilos.textoPaso,
                  enCurso ? tipografia.textoChicoFuerte : tipografia.textoChicoMedio,
                  {
                    color: hecho || enCurso ? colores.colorTinta : colores.colorTextoSecundario,
                  },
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
  contenedor: { alignItems: 'stretch', gap: espacios.espacio4 },
  ovalo: { alignSelf: 'center', borderWidth: BORDE, overflow: 'hidden' },
  punto: {
    borderRadius: TAMANO_PUNTO / 2,
    height: TAMANO_PUNTO,
    position: 'absolute',
    width: TAMANO_PUNTO,
  },
  linea: { height: ALTO_LINEA, left: 0, position: 'absolute', right: 0, top: 0 },
  textos: { alignItems: 'stretch', gap: espacios.espacio2 },
  centrado: { textAlign: 'center' },
  demora: { alignSelf: 'stretch' },
  reserva: { opacity: 0 },
  encima: { left: 0, position: 'absolute', right: 0, top: 0 },
  pasos: {
    borderRadius: radios.radioTarjeta,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio4,
  },
  paso: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  textoPaso: { flex: 1 },
  marca: {
    alignItems: 'center',
    borderRadius: TAMANO_PASO / 2,
    borderWidth: 1.5,
    height: TAMANO_PASO,
    justifyContent: 'center',
    width: TAMANO_PASO,
  },
});
