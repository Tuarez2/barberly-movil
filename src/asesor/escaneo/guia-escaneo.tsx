// Capa de guía del escaneo automático (D-103): lee las lecturas por un temporizador (no por el
// render de la cámara), decide con la lógica pura y muestra un anillo que SIGUE al rostro (estilo
// Face ID), la indicación y el avance. Solo este componente se renderiza con cada cambio de
// indicación; el anillo se mueve con valores compartidos de Reanimated, sin renderizar nada más ni
// la cámara. «Tomar las fotos manualmente» no se dibuja aquí (taparía la cara): este componente solo
// avisa cuándo ofrecerlo. No guarda nada (RN-27).
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';

import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import { type EstadoAnuncio, SIN_ANUNCIOS, siguienteAnuncio } from './anuncio';
import { anilloCompleto, ANILLO_EN_REPOSO, objetivoAnillo } from './anillo';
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

const t = textos.asesor;

// Cada cuánto se evalúa lo que ve la cámara. Distinto de los cuadros por segundo del detector.
export const EVALUAR_CADA_MS = 100;
// Suavizado del anillo al seguir al rostro (ms).
const SUAVIZADO_MS = 160;
const ALFA_VELO = 0.55;
const PASOS_AVANCE = 10;
const GROSOR_ANILLO = 4;
// Circunferencia del arco de avance (círculo de radio 48 en un lienzo de 100×100).
const RADIO_ARCO = 48;
const LARGO_ARCO = 2 * Math.PI * RADIO_ARCO;

interface Props {
  pose: PoseEscaneo;
  // Se escanea con la cámara trasera: el yaw no va en espejo y la flecha se invierte en pantalla.
  trasera: boolean;
  // Escaneo en marcha: cámara lista, sin modo manual ni captura en curso.
  activo: boolean;
  // Sube cuando una captura automática no entró: se reinicia la estabilidad pero no los 20 s del plan B.
  reinicio: number;
  alDisparar: () => void;
  // El lector de pantalla puede pasar al modo manual desde la indicación (acción de accesibilidad).
  alElegirManual: () => void;
  // A los 20 s sin captura se ofrece el modo manual: la pantalla dibuja el enlace fuera de la cámara.
  alOfrecerManual?: (ofrecer: boolean) => void;
}

// Con la trasera la instrucción va a quien sostiene el teléfono, no a quien posa (T10.80).
function textoDe(indicacion: Indicacion, trasera: boolean): string {
  return trasera ? t.escaneo.trasera[indicacion] : t.escaneo[indicacion];
}

// Flecha hacia donde va la cabeza EN LA PANTALLA: con la frontal (espejo) la izquierda de la persona
// está a la izquierda; con la trasera está a la derecha.
export function flechaDe(lado: LadoPerfil | null, trasera: boolean): string | null {
  if (!lado) return null;
  const haciaLaIzquierda = (lado === 'izquierda') !== trasera;
  return haciaLaIzquierda ? '←' : '→';
}

export function GuiaEscaneo({
  pose,
  trasera,
  activo,
  reinicio,
  alDisparar,
  alElegirManual,
  alOfrecerManual,
}: Props) {
  const { colores } = useTema();
  const reducirMovimiento = useReducedMotion();
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null);
  const [panel, setPanel] = useState(false);
  const [vista, setVista] = useState({ ancho: 0, alto: 0 });
  const [anuncio, setAnuncio] = useState('');
  // Se crea al montar (efecto de abajo): `Date.now()` no se llama durante el render.
  const estado = useRef<EstadoEscaneo | null>(null);
  const alDispararRef = useRef(alDisparar);
  const estadoAnuncio = useRef<EstadoAnuncio>(SIN_ANUNCIOS);
  useEffect(() => {
    alDispararRef.current = alDisparar;
  }, [alDisparar]);
  const anterior = useRef<{
    indicacion: Indicacion;
    paso: number;
    manual: boolean;
    lado: LadoPerfil | null;
  } | null>(null);

  // Anillo: valores compartidos (se mueven en el hilo de la interfaz, sin renderizar).
  const cx = useSharedValue<number>(ANILLO_EN_REPOSO.cx);
  const cy = useSharedValue<number>(ANILLO_EN_REPOSO.cy);
  const ancho = useSharedValue<number>(ANILLO_EN_REPOSO.ancho);
  const alto = useSharedValue<number>(ANILLO_EN_REPOSO.alto);
  const completo = useSharedValue(0);
  const colorFalta = colores.colorAcento;
  const colorCumple = colores.colorExito;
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

  useEffect(() => {
    if (!activo) return undefined;
    const mover = (valor: { value: number }, objetivo: number) => {
      // Con «reducir movimiento» el anillo salta sin animar.
      valor.value = reducirMovimiento ? objetivo : withTiming(objetivo, { duration: SUAVIZADO_MS });
    };
    const temporizador = setInterval(() => {
      const ahora = Date.now();
      const actual = estado.current ?? estadoInicial(pose, ahora, trasera);
      const crudas = leerLecturas();
      const salida = evaluarEscaneo(actual, aLecturaEscaneo(crudas, ahora), ahora);
      estado.current = salida.estado;
      const nuevo = salida.diagnostico;

      // El anillo sigue al rostro y cambia de color, sin render.
      const objetivo = objetivoAnillo(crudas, ahora);
      mover(cx, objetivo.cx);
      mover(cy, objetivo.cy);
      mover(ancho, objetivo.ancho);
      mover(alto, objetivo.alto);
      mover(completo, anilloCompleto(nuevo.indicacion) ? 1 : 0);

      // Al lector de pantalla: el mensaje nuevo, sin repetir y como máximo cada ~1,5 s.
      const mensaje = textoDe(nuevo.indicacion, trasera);
      const anunciado = siguienteAnuncio(estadoAnuncio.current, mensaje, ahora);
      estadoAnuncio.current = anunciado.estado;
      if (anunciado.anunciar !== null) setAnuncio(anunciado.anunciar);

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
  }, [activo, pose, trasera, reducirMovimiento, cx, cy, ancho, alto, completo]);

  // La pantalla dibuja «Tomar las fotos manualmente» fuera de la vista previa.
  const ofrecer = diagnostico?.ofrecerManual ?? false;
  useEffect(() => {
    alOfrecerManual?.(ofrecer);
    return () => alOfrecerManual?.(false);
  }, [ofrecer, alOfrecerManual]);

  const estiloAnillo = useAnimatedStyle(() => ({
    left: (cx.value - ancho.value / 2) * vista.ancho,
    top: (cy.value - alto.value / 2) * vista.alto,
    width: ancho.value * vista.ancho,
    height: alto.value * vista.alto,
    borderColor: interpolateColor(completo.value, [0, 1], [colorFalta, colorCumple]),
  }));

  const indicacion = diagnostico?.indicacion ?? 'sinRostro';
  const aviso = indicacion === 'sinLuz';
  const flecha = pose === 'perfil' ? flechaDe(diagnostico?.ladoGiro ?? null, trasera) : null;
  const progreso = diagnostico?.progreso ?? 0;
  return (
    <>
      <View onLayout={alMedir} pointerEvents="box-none" style={estilos.capa} testID="escaneo-capa">
        <Animated.View
          pointerEvents="none"
          style={[estilos.anillo, estiloAnillo]}
          testID="escaneo-anillo"
        >
          <Svg height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" width="100%">
            <Ellipse
              cx={50}
              cy={50}
              fill="none"
              rx={RADIO_ARCO}
              ry={RADIO_ARCO}
              stroke={colorCumple}
              strokeDasharray={[progreso * LARGO_ARCO, LARGO_ARCO]}
              strokeLinecap="round"
              strokeWidth={GROSOR_ANILLO}
              transform="rotate(-90 50 50)"
            />
          </Svg>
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
        <View
          accessible
          accessibilityActions={[{ name: 'manual', label: t.escaneo.manual }]}
          accessibilityHint={t.escaneo.pistaManual}
          // Cada cambio de mensaje se anuncia por `escaneo-anuncio`, con límite de ritmo.
          accessibilityLabel={textoDe(indicacion, trasera)}
          accessibilityRole="text"
          onAccessibilityAction={(evento) => {
            if (evento.nativeEvent.actionName === 'manual') alElegirManual();
          }}
          style={[estilos.pistaFila]}
        >
          <Text
            // Solo en desarrollo: una pulsación larga abre el panel con los umbrales.
            onLongPress={__DEV__ ? () => setPanel((actual) => !actual) : undefined}
            style={[estilos.pista, { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO) }]}
            testID="escaneo-indicacion"
          >
            <Text
              style={[
                tipografia.ayudaFuerte,
                { color: aviso ? colores.colorAcento : colores.colorTinta },
              ]}
            >
              {textoDe(indicacion, trasera)}
            </Text>
          </Text>
        </View>
        <Text accessibilityLiveRegion="polite" style={estilos.anuncio} testID="escaneo-anuncio">
          {anuncio}
        </Text>
        <View
          accessibilityLabel={t.escaneo.progreso}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progreso * 100) }}
          style={[estilos.riel, { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO) }]}
          testID="escaneo-progreso"
        >
          <View
            style={[
              estilos.avance,
              { backgroundColor: colores.colorExito, width: `${Math.round(progreso * 100)}%` },
            ]}
          />
        </View>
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
  capa: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: espacios.espacio5,
    gap: espacios.espacio2,
  },
  anillo: {
    borderRadius: '50%',
    borderWidth: GROSOR_ANILLO,
    position: 'absolute',
  },
  flecha: { fontSize: 34, fontWeight: '700', position: 'absolute', top: '38%' },
  flechaIzquierda: { left: -40 },
  flechaDerecha: { right: -40 },
  pistaFila: { alignItems: 'center', maxWidth: '92%' },
  pista: {
    borderRadius: radios.radioHora,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    textAlign: 'center',
  },
  // Invisible: solo lo lee el lector de pantalla (región en vivo con límite de ritmo).
  anuncio: { height: 1, opacity: 0, position: 'absolute', width: 1 },
  riel: { borderRadius: 3, height: 6, overflow: 'hidden', width: '56%' },
  avance: { borderRadius: 3, height: 6 },
  cajaDepuracion: { borderColor: '#ff3b30', borderWidth: 2, position: 'absolute' },
});
