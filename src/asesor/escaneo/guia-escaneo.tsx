// Capa de guía del escaneo automático (D-103, T10.83): lee las lecturas por un temporizador (no por
// el render de la cámara), decide con la lógica pura y dibuja cuatro esquinas en L —la forma de las
// del borde de la cámara— que SIGUEN al rostro. Latón mientras falta algo, verde cuando se cumple
// todo. El progreso de la estabilidad es la diagonal de 9° del logo, que barre de arriba abajo
// dentro de las esquinas; al capturar da un barrido rápido. Con «reducir movimiento» no hay barrido:
// las esquinas se llenan de color y la guía salta sin animar. Las esquinas se mueven con valores
// compartidos de Reanimated: no se renderiza la cámara. El mensaje vive en la zona fija bajo la vista
// previa (mensaje-guia.tsx) y «Tomar las fotos manualmente» lo dibuja la pantalla, fuera de la
// cámara. No guarda nada (RN-27).
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { aLecturaEscaneo, leerLecturas, useLecturas } from './lecturas';
import {
  type Diagnostico,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  type Indicacion,
  type LadoPerfil,
  type PoseEscaneo,
} from './logica';
import { PanelUmbrales } from './panel-umbrales';
import { objetivoRecuadro, RECUADRO_EN_REPOSO, recuadroCompleto } from './recuadro';

// Cada cuánto se evalúa lo que ve la cámara. Distinto de los cuadros por segundo del detector.
export const EVALUAR_CADA_MS = 100;
// Suavizado de las esquinas al seguir al rostro (ms).
const SUAVIZADO_MS = 160;
// Barrido rápido de la diagonal al capturar (ms).
const BARRIDO_CAPTURA_MS = 220;
const PASOS_AVANCE = 10;
// Misma forma que las esquinas del borde de la cámara (pantalla-asesor): brazo de 28 y grosor de 3.
const LARGO_ESQUINA = 28;
const GROSOR_ESQUINA = 3;
const GROSOR_DIAGONAL = 2;
// La diagonal del logo (identidad-visual.md §5): 9°.
export const ANGULO_DIAGONAL = '9deg';
const MARGEN_DIAGONAL = 1.2;
const SEPARACION_FLECHA = 6;

interface Props {
  pose: PoseEscaneo;
  // Se escanea con la cámara trasera: el yaw no va en espejo y quien posa no ve la pantalla.
  trasera: boolean;
  // Escaneo en marcha: cámara lista, sin modo manual ni captura en curso.
  activo: boolean;
  // Sube cuando una captura automática no entró: se reinicia la estabilidad pero no los 20 s del plan B.
  reinicio: number;
  // Sube con cada foto tomada: la diagonal da un barrido rápido.
  disparo: number;
  alDisparar: () => void;
  // Pasar al modo manual sin esperar el plan B (la capa de pruebas sin guía real lo usa; la guía real
  // lo ofrece con `alOfrecerManual`).
  alElegirManual?: () => void;
  // A los 20 s sin captura se ofrece el modo manual: la pantalla dibuja el enlace fuera de la cámara.
  alOfrecerManual?: (ofrecer: boolean) => void;
  // La pantalla muestra el mensaje en su zona fija: aquí solo se avisa qué indicación toca.
  alCambiarIndicacion?: (indicacion: Indicacion | null) => void;
  // Solo desarrollo: panel con los umbrales (se abre con pulsación larga sobre el mensaje).
  panel?: boolean;
}

// Flecha hacia donde mira la nariz EN LA PANTALLA: `ladoGiro` ya viene en coordenadas de pantalla,
// con la frontal y con la trasera (logica.ts).
export function flechaDe(lado: LadoPerfil | null): string | null {
  if (!lado) return null;
  return lado === 'izquierda' ? '←' : '→';
}

export function GuiaEscaneo({
  pose,
  trasera,
  activo,
  reinicio,
  disparo,
  alDisparar,
  alOfrecerManual,
  alCambiarIndicacion,
  panel = false,
}: Props) {
  const { colores } = useTema();
  const reducirMovimiento = useReducedMotion();
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null);
  const [vista, setVista] = useState({ ancho: 0, alto: 0 });
  // Se crea al montar (efecto de abajo): `Date.now()` no se llama durante el render.
  const estado = useRef<EstadoEscaneo | null>(null);
  const alDispararRef = useRef(alDisparar);
  const alCambiarRef = useRef(alCambiarIndicacion);
  useEffect(() => {
    alDispararRef.current = alDisparar;
    alCambiarRef.current = alCambiarIndicacion;
  }, [alDisparar, alCambiarIndicacion]);
  const anterior = useRef<{
    indicacion: Indicacion;
    paso: number;
    manual: boolean;
    lado: LadoPerfil | null;
  } | null>(null);

  // Recuadro de las esquinas y barrido: valores compartidos (se mueven en el hilo de la interfaz).
  const cx = useSharedValue<number>(RECUADRO_EN_REPOSO.cx);
  const cy = useSharedValue<number>(RECUADRO_EN_REPOSO.cy);
  const ancho = useSharedValue<number>(RECUADRO_EN_REPOSO.ancho);
  const alto = useSharedValue<number>(RECUADRO_EN_REPOSO.alto);
  // Posición de la diagonal dentro del recuadro (0 = arriba, 1 = abajo).
  const barrido = useSharedValue(0);
  const alMedir = (evento: LayoutChangeEvent) =>
    setVista({
      ancho: evento.nativeEvent.layout.width,
      alto: evento.nativeEvent.layout.height,
    });

  // El padre monta esta capa con una `key` por pose y lado: cada una cuenta sus propios 20 s. Un
  // `reinicio` (la foto automática no entró) vuelve a empezar la estabilidad sin reiniciar esos 20 s.
  useEffect(() => {
    const ahora = Date.now();
    estado.current = {
      ...estadoInicial(pose, ahora, trasera),
      desde: estado.current?.desde ?? ahora,
    };
  }, [pose, trasera, reinicio]);

  // Al desmontar (otra pose, modo manual) la pantalla deja de mostrar la indicación.
  useEffect(() => () => alCambiarRef.current?.(null), []);

  useEffect(() => {
    if (!activo) return undefined;
    const mover = (valor: { value: number }, objetivo: number) => {
      // Con «reducir movimiento» las esquinas saltan sin animar.
      valor.value = reducirMovimiento ? objetivo : withTiming(objetivo, { duration: SUAVIZADO_MS });
    };
    const temporizador = setInterval(() => {
      const ahora = Date.now();
      const actual = estado.current ?? estadoInicial(pose, ahora, trasera);
      const crudas = leerLecturas();
      const salida = evaluarEscaneo(actual, aLecturaEscaneo(crudas, ahora), ahora);
      estado.current = salida.estado;
      const nuevo = salida.diagnostico;

      // Las esquinas siguen al rostro y la diagonal avanza con la estabilidad, sin render.
      const objetivo = objetivoRecuadro(crudas, ahora);
      mover(cx, objetivo.cx);
      mover(cy, objetivo.cy);
      mover(ancho, objetivo.ancho);
      mover(alto, objetivo.alto);
      if (!reducirMovimiento && !nuevo.disparar) {
        barrido.set(withTiming(nuevo.progreso, { duration: EVALUAR_CADA_MS }));
      }

      const paso = Math.floor(nuevo.progreso * PASOS_AVANCE);
      const previo = anterior.current;
      // Solo se renderiza cuando algo visible cambió: indicación, un paso del avance, el lado o el enlace.
      if (
        !previo ||
        previo.indicacion !== nuevo.indicacion ||
        previo.paso !== paso ||
        previo.manual !== nuevo.ofrecerManual ||
        previo.lado !== nuevo.ladoGiro
      ) {
        // Un toque suave cuando se cumplen todas las condiciones y empieza la cuenta de estabilidad.
        if (nuevo.indicacion === 'quieto' && previo?.indicacion !== 'quieto') haptica.toque();
        if (previo?.indicacion !== nuevo.indicacion) alCambiarRef.current?.(nuevo.indicacion);
        anterior.current = {
          indicacion: nuevo.indicacion,
          paso,
          manual: nuevo.ofrecerManual,
          lado: nuevo.ladoGiro,
        };
        setDiagnostico(nuevo);
      }
      if (nuevo.disparar) alDispararRef.current();
    }, EVALUAR_CADA_MS);
    return () => clearInterval(temporizador);
  }, [activo, pose, trasera, reducirMovimiento, cx, cy, ancho, alto, barrido]);

  // Al capturar: barrido rápido de la diagonal (sin barrido con «reducir movimiento»).
  useEffect(() => {
    if (disparo <= 0 || reducirMovimiento) return;
    barrido.set(
      withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: BARRIDO_CAPTURA_MS })),
    );
  }, [disparo, reducirMovimiento, barrido]);

  // La pantalla dibuja «Tomar las fotos manualmente» fuera de la vista previa.
  const ofrecer = diagnostico?.ofrecerManual ?? false;
  useEffect(() => {
    alOfrecerManual?.(ofrecer);
    return () => alOfrecerManual?.(false);
  }, [ofrecer, alOfrecerManual]);

  const estiloRecuadro = useAnimatedStyle(() => ({
    left: (cx.value - ancho.value / 2) * vista.ancho,
    top: (cy.value - alto.value / 2) * vista.alto,
    width: ancho.value * vista.ancho,
    height: alto.value * vista.alto,
  }));
  // La diagonal recorre el alto del recuadro; se sale un poco por los lados (la recorta el contenedor).
  const estiloDiagonal = useAnimatedStyle(() => {
    const altoRecuadro = alto.value * vista.alto;
    return {
      width: ancho.value * vista.ancho * MARGEN_DIAGONAL,
      transform: [{ translateY: barrido.value * altoRecuadro }, { rotate: ANGULO_DIAGONAL }],
    };
  });

  const indicacion = diagnostico?.indicacion ?? 'sinRostro';
  const completo = recuadroCompleto(indicacion);
  const color = completo ? colores.colorExito : colores.colorAcento;
  const flecha = pose === 'perfil' ? flechaDe(diagnostico?.ladoGiro ?? null) : null;
  const progreso = diagnostico?.progreso ?? 0;
  // Con «reducir movimiento» el progreso llena los brazos de las esquinas, por pasos y sin animar.
  const relleno = reducirMovimiento ? Math.floor(progreso * PASOS_AVANCE) / PASOS_AVANCE : 0;
  const largoRelleno = LARGO_ESQUINA * relleno;
  const esquinas = [
    { arriba: true, izquierda: true },
    { arriba: true, izquierda: false },
    { arriba: false, izquierda: true },
    { arriba: false, izquierda: false },
  ] as const;
  return (
    <>
      <View onLayout={alMedir} pointerEvents="none" style={estilos.capa} testID="escaneo-capa">
        <Animated.View
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progreso * 100) }}
          importantForAccessibility="no-hide-descendants"
          style={[estilos.recuadro, estiloRecuadro]}
          testID="escaneo-esquinas"
        >
          {esquinas.map(({ arriba, izquierda }) => {
            const lugar = {
              [arriba ? 'top' : 'bottom']: 0,
              [izquierda ? 'left' : 'right']: 0,
            };
            const clave = `${arriba ? 'arriba' : 'abajo'}-${izquierda ? 'izquierda' : 'derecha'}`;
            return (
              <View key={clave} style={estilos.esquina} testID={`escaneo-esquina-${clave}`}>
                <View
                  style={[estilos.brazoH, lugar, { backgroundColor: color }]}
                  testID={`escaneo-brazo-${clave}`}
                />
                <View style={[estilos.brazoV, lugar, { backgroundColor: color }]} />
                {relleno > 0 ? (
                  <>
                    <View
                      style={[
                        estilos.brazoH,
                        lugar,
                        { backgroundColor: colores.colorExito, width: largoRelleno },
                      ]}
                      testID={`escaneo-relleno-${clave}`}
                    />
                    <View
                      style={[
                        estilos.brazoV,
                        lugar,
                        { backgroundColor: colores.colorExito, height: largoRelleno },
                      ]}
                    />
                  </>
                ) : null}
              </View>
            );
          })}
          {reducirMovimiento ? null : (
            <View pointerEvents="none" style={estilos.recorte}>
              <Animated.View
                style={[estilos.diagonal, { backgroundColor: colores.colorAcento }, estiloDiagonal]}
                testID="escaneo-diagonal"
              />
            </View>
          )}
          {flecha ? (
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[
                estilos.flecha,
                flecha === '←' ? estilos.flechaIzquierda : estilos.flechaDerecha,
                { color: colores.colorTinta },
              ]}
              testID="escaneo-flecha"
            >
              {flecha}
            </Text>
          ) : null}
        </Animated.View>
        {__DEV__ && panel ? <CajaDepuracion ancho={vista.ancho} alto={vista.alto} /> : null}
      </View>
      {__DEV__ && panel ? (
        <PanelUmbrales pose={pose} trasera={trasera} diagnostico={diagnostico} />
      ) : null}
    </>
  );
}

// Solo desarrollo: dibuja en rojo el recuadro del rostro ya convertido a la vista previa, para
// comprobar en el teléfono que la conversión de coordenadas coincide con la cara.
function CajaDepuracion({ ancho, alto }: { ancho: number; alto: number }) {
  const lecturas = useLecturas();
  if (
    !__DEV__ ||
    lecturas.vistaX === null ||
    lecturas.vistaY === null ||
    lecturas.vistaAncho === null ||
    lecturas.vistaAlto === null
  ) {
    return null;
  }
  return (
    <View
      pointerEvents="none"
      style={[
        estilos.cajaDepuracion,
        {
          left: lecturas.vistaX * ancho,
          top: lecturas.vistaY * alto,
          width: lecturas.vistaAncho * ancho,
          height: lecturas.vistaAlto * alto,
        },
      ]}
      testID="escaneo-caja-depuracion"
    />
  );
}

const estilos = StyleSheet.create({
  capa: { ...StyleSheet.absoluteFill },
  recuadro: { position: 'absolute' },
  // Cada esquina ocupa todo el recuadro y dibuja sus brazos en su vértice.
  esquina: { ...StyleSheet.absoluteFill },
  brazoH: { height: GROSOR_ESQUINA, position: 'absolute', width: LARGO_ESQUINA },
  brazoV: { height: LARGO_ESQUINA, position: 'absolute', width: GROSOR_ESQUINA },
  // Recorta la diagonal a lo que enmarcan las esquinas.
  recorte: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  diagonal: { height: GROSOR_DIAGONAL, left: 0, position: 'absolute', top: 0 },
  flecha: { fontSize: 34, fontWeight: '700', position: 'absolute', top: 0 },
  flechaIzquierda: { right: '100%', marginRight: SEPARACION_FLECHA },
  flechaDerecha: { left: '100%', marginLeft: SEPARACION_FLECHA },
  cajaDepuracion: { borderColor: '#ff3b30', borderWidth: 2, position: 'absolute' },
});
