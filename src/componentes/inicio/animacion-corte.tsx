// Animación de arranque de marca "El corte" — concepto cortina (solo arranque en frío).
// Cuadro 0 idéntico al splash nativo (wordmark Barlis de 200 px centrado sobre colorFondo),
// línea de 9° alargándose desde el corte del wordmark, brillo dorado sobre el wordmark y
// apertura de dos mitades de cortina con filo de marca (6 px primario + 2 px acento) mediante
// traslaciones puras en dirección perpendicular, sin recortes ni contenedores girados.
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Polygon } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { espacios, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { almacenInicio, detectarEntradaExterna } from './almacen-inicio';
import {
  ALTO_WORDMARK_SPLASH,
  ANCHO_WORDMARK_SPLASH,
  calcularGeometriaCorte,
  COSENO_CORTE,
  CURVA_BRILLO,
  CURVA_CORTE,
  CURVA_TRANSICION,
  DURACION_BRILLO,
  DURACION_CORTINA,
  DURACION_CORTINA_CORTA,
  DURACION_LINEA,
  DURACION_LINEA_CORTA,
  DURACION_REDUCIDA,
  DURACION_RELEVO_FILOS,
  DURACION_SEGURO_SPLASH,
  DURACION_VUELO,
  DURACION_VUELO_CORTA,
  ESPERA_MAXIMA_OCULTAR_NATIVO,
  FORZAR_VERSION_COMPLETA,
  GEOMETRIA_WORDMARK,
  GROSOR_LINEA_CORTE,
  PAUSA_INICIAL,
  PAUSA_INICIAL_CORTA,
  PAUSA_TRAS_BRILLO,
  RETARDO_ENTRADA_CONTENIDO,
  RETARDO_ENTRADA_CONTENIDO_CORTA,
  RETARDO_VUELO,
  SENO_CORTE,
} from './constantes-corte';
import type { DestinoInicio, MarcoVentana } from './contexto-inicio';
import { WordmarkBarlis } from './wordmark-barlis';

const LineaAnimada = Animated.createAnimatedComponent(Line);

type ModoSecuencia = 'completa' | 'corta' | 'reducida';

const ESPERA_MAXIMA_MEDICION_LOGO_MS = 120;
const ESCALA_WORDMARK_EXPLORAR = 0.56;

export interface PropiedadesAnimacionCorte {
  appLista: boolean;
  destino: DestinoInicio;
  marcoLogoDestino?: MarcoVentana | null;
  alPintarPrimerCuadro?: () => Promise<void> | void;
  alIniciarTransicion?: () => void;
  alTerminar: () => void;
  // Permite fijar en pruebas si el arranque vino de una notificación o enlace profundo.
  entradaExternaInicial?: boolean;
  // Permite controlar en pruebas la bandera FORZAR_VERSION_COMPLETA sin depender de su valor en dev.
  forzarCompleta?: boolean;
}

export function AnimacionCorte({
  appLista,
  destino,
  marcoLogoDestino = null,
  alPintarPrimerCuadro,
  alIniciarTransicion,
  alTerminar,
  entradaExternaInicial,
  forzarCompleta = FORZAR_VERSION_COMPLETA,
}: PropiedadesAnimacionCorte) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
  const ventana = useWindowDimensions();

  const overlayRef = useRef<ComponentRef<typeof View>>(null);
  const [medidas, setMedidas] = useState<{ ancho: number; alto: number } | null>(null);
  const [origenOverlay, setOrigenOverlay] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [nativoOculto, setNativoOculto] = useState(false);
  const [pausaInicialCumplida, setPausaInicialCumplida] = useState(false);
  const [configuracion, setConfiguracion] = useState<{
    modo: ModoSecuencia;
    entradaExterna: boolean;
  } | null>(null);
  const [preTransicionLista, setPreTransicionLista] = useState(false);
  const [esperaLogoAgotada, setEsperaLogoAgotada] = useState(false);
  const [desmontado, setDesmontado] = useState(false);

  const montadoRef = useRef(true);
  const confirmacionIniciadaRef = useRef(false);
  const promesaOcultarNativoRef = useRef<Promise<void> | null>(null);
  const temporizadorTopeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const etapaUnoIniciadaRef = useRef(false);
  const cortinaIniciadaRef = useRef(false);
  const vueloTerminadoRef = useRef(false);
  const cortinaTerminadaRef = useRef(false);
  const terminadoRef = useRef(false);

  // Valores compartidos (hilo de UI): solo traslaciones puras, brillo y relevo de filos.
  const progresoLinea = useSharedValue(0);
  const progresoBrillo = useSharedValue(0);
  const progresoFilos = useSharedValue(0);
  const progresoCortina = useSharedValue(0);
  const progresoVuelo = useSharedValue(0);
  const opacidadReducida = useSharedValue(1);

  const ancho = medidas?.ancho ?? ventana.width;
  const alto = medidas?.alto ?? ventana.height;

  const ocultarNativoUnaVez = useCallback((): Promise<void> => {
    if (!promesaOcultarNativoRef.current) {
      promesaOcultarNativoRef.current = Promise.resolve()
        .then(() => alPintarPrimerCuadro?.())
        .then(() => undefined)
        .catch(() => undefined);
    }
    return promesaOcultarNativoRef.current;
  }, [alPintarPrimerCuadro]);

  const completarYDesmontar = useCallback(() => {
    if (terminadoRef.current) return;
    terminadoRef.current = true;
    setDesmontado(true);
    alTerminar();
  }, [alTerminar]);

  const marcarVueloTerminado = useCallback(() => {
    vueloTerminadoRef.current = true;
    if (cortinaTerminadaRef.current) completarYDesmontar();
  }, [completarYDesmontar]);

  const marcarCortinaTerminada = useCallback(() => {
    cortinaTerminadaRef.current = true;
    if (vueloTerminadoRef.current) completarYDesmontar();
  }, [completarYDesmontar]);

  const dispararHapticaCorte = useCallback(() => {
    if (reducir) return;
    haptica.toque();
  }, [reducir]);

  const marcarPreTransicionLista = useCallback(() => {
    setPreTransicionLista(true);
  }, []);

  // Seguro de 8 s: nunca deja la app bloqueada si algo impide ocultar el nativo o resolver appLista.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      if (terminadoRef.current) return;
      if (__DEV__) {
        console.warn(
          '[inicio] Seguro de 8 s activado: se oculta el splash y se desmonta el overlay.',
        );
      }
      void ocultarNativoUnaVez();
      completarYDesmontar();
    }, DURACION_SEGURO_SPLASH);
    return () => clearTimeout(temporizador);
  }, [completarYDesmontar, ocultarNativoUnaVez]);

  // Cancelación de animaciones y limpieza al desmontar.
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      if (temporizadorTopeRef.current !== null) {
        clearTimeout(temporizadorTopeRef.current);
        temporizadorTopeRef.current = null;
      }
      cancelAnimation(progresoLinea);
      cancelAnimation(progresoBrillo);
      cancelAnimation(progresoFilos);
      cancelAnimation(progresoCortina);
      cancelAnimation(progresoVuelo);
      cancelAnimation(opacidadReducida);
    };
  }, [
    opacidadReducida,
    progresoBrillo,
    progresoCortina,
    progresoFilos,
    progresoLinea,
    progresoVuelo,
  ]);

  // Lectura inicial de bandera de primera vez y detección de apertura por notificación o enlace.
  useEffect(() => {
    let activo = true;
    void (async () => {
      const [visto, entradaExterna] = await Promise.all([
        almacenInicio.fueVisto(),
        entradaExternaInicial !== undefined
          ? Promise.resolve(entradaExternaInicial)
          : detectarEntradaExterna(),
      ]);
      if (!activo) return;
      if (reducir) {
        setConfiguracion({ modo: 'reducida', entradaExterna });
        return;
      }
      const aplicarForzado = __DEV__ && forzarCompleta && !entradaExterna;
      if (!aplicarForzado && (entradaExterna || visto)) {
        setConfiguracion({ modo: 'corta', entradaExterna });
        return;
      }
      setConfiguracion({ modo: 'completa', entradaExterna: false });
      if (!visto) void almacenInicio.marcarVisto();
    })();
    return () => {
      activo = false;
    };
  }, [entradaExternaInicial, forzarCompleta, reducir]);

  // Al pintarse el primer cuadro, ocultamos el splash nativo y esperamos su promesa con un tope
  // de ESPERA_MAXIMA_OCULTAR_NATIVO (500 ms) para no arrancar detrás del fade nativo.
  const confirmarPrimerCuadro = useCallback(() => {
    if (confirmacionIniciadaRef.current) return;
    confirmacionIniciadaRef.current = true;
    overlayRef.current?.measureInWindow?.((x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        setOrigenOverlay({ x, y });
      }
    });
    const tope = new Promise<void>((resolver) => {
      temporizadorTopeRef.current = setTimeout(() => {
        temporizadorTopeRef.current = null;
        resolver();
      }, ESPERA_MAXIMA_OCULTAR_NATIVO);
    });
    void Promise.race([ocultarNativoUnaVez(), tope]).finally(() => {
      if (temporizadorTopeRef.current !== null) {
        clearTimeout(temporizadorTopeRef.current);
        temporizadorTopeRef.current = null;
      }
      if (montadoRef.current && !terminadoRef.current) {
        setNativoOculto(true);
      }
    });
  }, [ocultarNativoUnaVez]);

  const alMedirContenedor = useCallback(
    (evento: LayoutChangeEvent) => {
      const { width, height } = evento.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setMedidas((actual) =>
          actual && Math.abs(actual.ancho - width) < 0.5 && Math.abs(actual.alto - height) < 0.5
            ? actual
            : { ancho: width, alto: height },
        );
      }
      requestAnimationFrame(confirmarPrimerCuadro);
    },
    [confirmarPrimerCuadro],
  );

  useEffect(() => {
    const id = requestAnimationFrame(confirmarPrimerCuadro);
    return () => cancelAnimationFrame(id);
  }, [confirmarPrimerCuadro]);

  // Pausa inicial con el wordmark quieto después de desaparecer el splash nativo.
  useEffect(() => {
    if (!nativoOculto || !configuracion || configuracion.modo === 'reducida') return;
    const pausa = configuracion.modo === 'corta' ? PAUSA_INICIAL_CORTA : PAUSA_INICIAL;
    const temporizador = setTimeout(() => {
      setPausaInicialCumplida(true);
    }, pausa);
    return () => clearTimeout(temporizador);
  }, [configuracion, nativoOculto]);

  // Etapa 1: corre en paralelo mientras cargan fuentes y sesión (nunca bloquea la carga).
  useEffect(() => {
    if (!pausaInicialCumplida || !configuracion || etapaUnoIniciadaRef.current) return;
    etapaUnoIniciadaRef.current = true;

    if (configuracion.modo === 'reducida') {
      return;
    }

    if (configuracion.modo === 'corta') {
      progresoLinea.set(
        withTiming(1, { duration: DURACION_LINEA_CORTA, easing: CURVA_CORTE }, (terminado) => {
          if (terminado) {
            scheduleOnRN(dispararHapticaCorte);
            scheduleOnRN(marcarPreTransicionLista);
          }
        }),
      );
      return;
    }

    // Versión completa: línea (0-600) + háptica -> brillo dorado (600-1300).
    progresoLinea.set(
      withTiming(1, { duration: DURACION_LINEA, easing: CURVA_CORTE }, (terminado) => {
        if (terminado) scheduleOnRN(dispararHapticaCorte);
      }),
    );
    progresoBrillo.set(
      withDelay(
        DURACION_LINEA,
        withTiming(1, { duration: DURACION_BRILLO, easing: CURVA_BRILLO }, (terminado) => {
          if (terminado) scheduleOnRN(marcarPreTransicionLista);
        }),
      ),
    );
  }, [
    configuracion,
    dispararHapticaCorte,
    marcarPreTransicionLista,
    pausaInicialCumplida,
    progresoBrillo,
    progresoLinea,
  ]);

  const etapaUnoCompleta =
    preTransicionLista || (nativoOculto && configuracion?.modo === 'reducida');

  // En Bienvenida damos un breve margen para recibir la medición de <LogoBarberly /> tras cargar
  // las fuentes; si ya llegó o vence el margen, la transición continúa sin esperar de más.
  const necesitaMedirLogo =
    configuracion !== null &&
    configuracion.modo !== 'reducida' &&
    !configuracion.entradaExterna &&
    destino === 'bienvenida';

  useEffect(() => {
    if (!etapaUnoCompleta || !appLista || !necesitaMedirLogo || marcoLogoDestino) return;
    const temporizador = setTimeout(
      () => setEsperaLogoAgotada(true),
      ESPERA_MAXIMA_MEDICION_LOGO_MS,
    );
    return () => clearTimeout(temporizador);
  }, [appLista, etapaUnoCompleta, marcoLogoDestino, necesitaMedirLogo]);

  const listoParaCortina =
    etapaUnoCompleta &&
    appLista &&
    (!necesitaMedirLogo || marcoLogoDestino !== null || esperaLogoAgotada);

  // Disparo sincronizado de las entradas escalonadas del contenido destino:
  // completa = 400 ms después de iniciar la cortina (300 + 400 = 700 ms); corta = 200 ms.
  useEffect(() => {
    if (!listoParaCortina || !configuracion || configuracion.modo === 'reducida') return;
    const retardoContenido =
      configuracion.modo === 'corta'
        ? RETARDO_ENTRADA_CONTENIDO_CORTA
        : PAUSA_TRAS_BRILLO + RETARDO_ENTRADA_CONTENIDO;
    const temporizador = setTimeout(() => {
      alIniciarTransicion?.();
    }, retardoContenido);
    return () => clearTimeout(temporizador);
  }, [alIniciarTransicion, configuracion, listoParaCortina]);

  // Etapa 2 (Cortina):
  // - Completa: 0-300 pausa -> 300-1300 cortina (relevo suave de filos en primeros 150 ms) +
  //   500-1300 vuelo del wordmark -> desmontaje al terminar ambos.
  // - Corta: cortina 600 + vuelo 600 en paralelo (relevo suave en primeros 150 ms) -> desmontaje.
  // - Reducida: fundido 250 ms sin vibración.
  useEffect(() => {
    if (!listoParaCortina || !configuracion || cortinaIniciadaRef.current) return;
    cortinaIniciadaRef.current = true;

    if (configuracion.modo === 'reducida') {
      alIniciarTransicion?.();
      opacidadReducida.set(
        withTiming(0, { duration: DURACION_REDUCIDA }, (terminado) => {
          if (terminado) scheduleOnRN(completarYDesmontar);
        }),
      );
      return;
    }

    if (configuracion.modo === 'corta') {
      progresoFilos.set(withTiming(1, { duration: DURACION_RELEVO_FILOS, easing: CURVA_CORTE }));
      progresoCortina.set(
        withTiming(
          1,
          { duration: DURACION_CORTINA_CORTA, easing: CURVA_TRANSICION },
          (terminado) => {
            if (terminado) scheduleOnRN(marcarCortinaTerminada);
          },
        ),
      );
      progresoVuelo.set(
        withTiming(1, { duration: DURACION_VUELO_CORTA, easing: CURVA_TRANSICION }, (terminado) => {
          if (terminado) scheduleOnRN(marcarVueloTerminado);
        }),
      );
      return;
    }

    progresoFilos.set(
      withDelay(
        PAUSA_TRAS_BRILLO,
        withTiming(1, { duration: DURACION_RELEVO_FILOS, easing: CURVA_CORTE }),
      ),
    );
    progresoCortina.set(
      withDelay(
        PAUSA_TRAS_BRILLO,
        withTiming(1, { duration: DURACION_CORTINA, easing: CURVA_TRANSICION }, (terminado) => {
          if (terminado) scheduleOnRN(marcarCortinaTerminada);
        }),
      ),
    );
    progresoVuelo.set(
      withDelay(
        PAUSA_TRAS_BRILLO + RETARDO_VUELO,
        withTiming(1, { duration: DURACION_VUELO, easing: CURVA_TRANSICION }, (terminado) => {
          if (terminado) scheduleOnRN(marcarVueloTerminado);
        }),
      ),
    );
  }, [
    alIniciarTransicion,
    completarYDesmontar,
    configuracion,
    listoParaCortina,
    marcarCortinaTerminada,
    marcarVueloTerminado,
    opacidadReducida,
    progresoCortina,
    progresoFilos,
    progresoVuelo,
  ]);

  // Única geometría compartida para línea, bordes interiores, filos paralelos y corte del wordmark.
  const geometria = useMemo(() => calcularGeometriaCorte(ancho, alto), [alto, ancho]);

  // Destino exacto del wordmark al encogerse (compensando márgenes internos de ambos PNG).
  const objetivoWordmark = useMemo(() => {
    const esFundidoDirecto = configuracion?.entradaExterna === true;
    if (esFundidoDirecto) {
      return { tx: 0, ty: 0, escala: 1, modoDesvanecido: 'cortina' as const };
    }

    if (destino === 'bienvenida' && marcoLogoDestino) {
      const relX = marcoLogoDestino.x - origenOverlay.x;
      const relY = marcoLogoDestino.y - origenOverlay.y;
      const escalaFinal =
        (marcoLogoDestino.ancho * GEOMETRIA_WORDMARK.fraccionAnchoLogo) /
        GEOMETRIA_WORDMARK.anchoVisibleSplash;
      const destinoCentroX = relX + marcoLogoDestino.ancho * GEOMETRIA_WORDMARK.fraccionCentroLogoX;
      const destinoCentroY = relY + marcoLogoDestino.alto * GEOMETRIA_WORDMARK.fraccionCentroLogoY;

      return {
        tx: destinoCentroX - ancho / 2 - GEOMETRIA_WORDMARK.desfaseCentroSplashX * escalaFinal,
        ty: destinoCentroY - alto / 2 - GEOMETRIA_WORDMARK.desfaseCentroSplashY * escalaFinal,
        escala: escalaFinal,
        modoDesvanecido: 'ninguno' as const,
      };
    }

    // Explorar / Hoy u otro destino: encoge y viaja arriba a la izquierda desvaneciéndose en la
    // segunda mitad del vuelo.
    const destinoX =
      espacios.espacio5 + margenes.left + (ANCHO_WORDMARK_SPLASH * ESCALA_WORDMARK_EXPLORAR) / 2;
    const destinoY =
      margenes.top + espacios.espacio5 + (ALTO_WORDMARK_SPLASH * ESCALA_WORDMARK_EXPLORAR) / 2;
    return {
      tx: destinoX - ancho / 2,
      ty: destinoY - alto / 2,
      escala: ESCALA_WORDMARK_EXPLORAR,
      modoDesvanecido: 'segunda-mitad-vuelo' as const,
    };
  }, [
    alto,
    ancho,
    configuracion?.entradaExterna,
    destino,
    marcoLogoDestino,
    margenes.left,
    margenes.top,
    origenOverlay.x,
    origenOverlay.y,
  ]);

  // Durante los primeros 150 ms de la cortina, la línea de 2 px se apaga suavemente mientras los
  // filos de cada mitad (6 px rojo + 2 px latón) aparecen con la misma curva.
  const propsRayoArriba = useAnimatedProps(() => ({
    strokeDashoffset: geometria.largoArriba * (1 - progresoLinea.get()),
    opacity: 1 - progresoFilos.get(),
  }));

  const propsRayoAbajo = useAnimatedProps(() => ({
    strokeDashoffset: geometria.largoAbajo * (1 - progresoLinea.get()),
    opacity: 1 - progresoFilos.get(),
  }));

  const estiloFilos = useAnimatedStyle(() => ({
    opacity: progresoFilos.get(),
  }));

  const estiloMitadIzquierda = useAnimatedStyle(() => {
    const distancia = progresoCortina.get() * geometria.distanciaCortina;
    return {
      transform: [
        { translateX: -distancia * COSENO_CORTE },
        { translateY: -distancia * SENO_CORTE },
      ],
    };
  });

  const estiloMitadDerecha = useAnimatedStyle(() => {
    const distancia = progresoCortina.get() * geometria.distanciaCortina;
    return {
      transform: [{ translateX: distancia * COSENO_CORTE }, { translateY: distancia * SENO_CORTE }],
    };
  });

  const estiloWordmark = useAnimatedStyle(() => {
    const vuelo = progresoVuelo.get();
    const cortina = progresoCortina.get();
    const tx = interpolate(vuelo, [0, 1], [0, objetivoWordmark.tx], Extrapolation.CLAMP);
    const ty = interpolate(vuelo, [0, 1], [0, objetivoWordmark.ty], Extrapolation.CLAMP);
    const escala = interpolate(vuelo, [0, 1], [1, objetivoWordmark.escala], Extrapolation.CLAMP);
    const opacidad =
      objetivoWordmark.modoDesvanecido === 'cortina'
        ? 1 - cortina
        : objetivoWordmark.modoDesvanecido === 'segunda-mitad-vuelo'
          ? interpolate(vuelo, [0.5, 1], [1, 0], Extrapolation.CLAMP)
          : 1;
    return {
      opacity: opacidad,
      transform: [{ translateX: tx }, { translateY: ty }, { scale: escala }],
    };
  });

  const estiloReducido = useAnimatedStyle(() => ({
    opacity: opacidadReducida.get(),
  }));

  if (desmontado) return null;

  const modoActual = configuracion?.modo ?? (reducir ? 'reducida' : 'completa');

  // Variante de accesibilidad ("reducir movimiento"): solo el wordmark sobre colorFondo y fundido 250 ms.
  if (reducir) {
    return (
      <Animated.View
        onLayout={alMedirContenedor}
        pointerEvents={listoParaCortina ? 'none' : 'auto'}
        style={[
          StyleSheet.absoluteFill,
          estilos.capa,
          { backgroundColor: colores.colorFondo },
          estiloReducido,
        ]}
        testID="splash-corte-reducido"
      >
        <View style={estilos.centrado}>
          <WordmarkBarlis progresoBrillo={progresoBrillo} />
        </View>
      </Animated.View>
    );
  }

  const marcoMitad = {
    width: geometria.anchoSvgMitad,
    height: geometria.altoSvgMitad,
    left: -geometria.margenX,
    top: -geometria.margenY,
  };

  return (
    <View
      ref={overlayRef}
      collapsable={false}
      onLayout={alMedirContenedor}
      pointerEvents="auto"
      style={[StyleSheet.absoluteFill, estilos.capa]}
      testID="splash-corte"
      accessibilityLabel={`splash-${modoActual}`}
    >
      {/* Mitad izquierda de la cortina (sin fondo propio en el overlay: detrás está la pantalla destino). */}
      <Animated.View
        pointerEvents="none"
        style={[estilos.capaMitad, marcoMitad, estiloMitadIzquierda]}
        testID="cortina-izquierda"
      >
        <Svg width={geometria.anchoSvgMitad} height={geometria.altoSvgMitad}>
          <Polygon points={geometria.puntosIzquierda} fill={colores.colorFondo} />
        </Svg>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, estiloFilos]}
          testID="filos-izquierda"
        >
          <Svg width={geometria.anchoSvgMitad} height={geometria.altoSvgMitad}>
            <Polygon points={geometria.puntosFiloPrimarioIzq} fill={colores.colorPrimario} />
            <Polygon points={geometria.puntosFiloAcentoIzq} fill={colores.colorAcento} />
          </Svg>
        </Animated.View>
      </Animated.View>

      {/* Mitad derecha de la cortina con su filo paralelo (6 px primario + 2 px acento). */}
      <Animated.View
        pointerEvents="none"
        style={[estilos.capaMitad, marcoMitad, estiloMitadDerecha]}
        testID="cortina-derecha"
      >
        <Svg width={geometria.anchoSvgMitad} height={geometria.altoSvgMitad}>
          <Polygon points={geometria.puntosDerecha} fill={colores.colorFondo} />
        </Svg>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, estiloFilos]}
          testID="filos-derecha"
        >
          <Svg width={geometria.anchoSvgMitad} height={geometria.altoSvgMitad}>
            <Polygon points={geometria.puntosFiloPrimarioDer} fill={colores.colorPrimario} />
            <Polygon points={geometria.puntosFiloAcentoDer} fill={colores.colorAcento} />
          </Svg>
        </Animated.View>
      </Animated.View>

      {/* Línea de 2 px que nace exacta en el corte del wordmark y cede suavemente ante los filos. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={ancho} height={alto} testID="linea-corte-svg">
          <LineaAnimada
            animatedProps={propsRayoArriba}
            x1={geometria.ax}
            y1={geometria.ay}
            x2={geometria.arribaX}
            y2={geometria.arribaY}
            stroke={colores.colorPrimario}
            strokeWidth={GROSOR_LINEA_CORTE}
            strokeDasharray={[geometria.largoArriba, geometria.largoArriba]}
            strokeLinecap="butt"
          />
          <LineaAnimada
            animatedProps={propsRayoAbajo}
            x1={geometria.bx}
            y1={geometria.by}
            x2={geometria.abajoX}
            y2={geometria.abajoY}
            stroke={colores.colorPrimario}
            strokeWidth={GROSOR_LINEA_CORTE}
            strokeDasharray={[geometria.largoAbajo, geometria.largoAbajo]}
            strokeLinecap="butt"
          />
        </Svg>
      </View>

      {/* Wordmark Barlis siempre por encima de las mitades y sin partirse. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.centrado]}>
        <Animated.View style={estiloWordmark}>
          <WordmarkBarlis progresoBrillo={progresoBrillo} />
        </Animated.View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  capa: {
    overflow: 'hidden',
    zIndex: 999,
  },
  capaMitad: {
    position: 'absolute',
  },
  centrado: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
});
