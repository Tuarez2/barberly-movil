// Capa de guía del escaneo automático (D-103, D-127): lee las lecturas por un temporizador (no por el
// render de la cámara), decide con la lógica pura y dibuja la guía fija de la pose, verde cuando todo
// se cumple. El avance de la estabilidad va en un valor compartido al anillo del disparador: con
// «reducir movimiento» avanza por pasos y sin animar. La instrucción vive en la zona fija bajo la
// vista previa (mensaje-guia.tsx). No guarda nada (RN-27).
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { type SharedValue, useReducedMotion, withTiming } from 'react-native-reanimated';

import { haptica } from '@/utilidades/haptica';

import { GuiaPose } from '../silueta-pose';
import { aLecturaEscaneo, leerLecturas, useLecturas } from './lecturas';
import {
  type Diagnostico,
  esMedioLado,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  type Indicacion,
  type LadoPerfil,
  type PoseEscaneo,
} from './logica';
import { PanelUmbrales } from './panel-umbrales';

// Cada cuánto se evalúa lo que ve la cámara. Distinto de los cuadros por segundo del detector.
export const EVALUAR_CADA_MS = 100;
// Pasos del anillo con «reducir movimiento».
export const PASOS_SIN_MOVIMIENTO = 4;

// La guía está completa mientras se cuenta la estabilidad y al disparar.
export function guiaCompleta(indicacion: Indicacion): boolean {
  return indicacion === 'quieto' || indicacion === 'listo';
}

interface Props {
  pose: PoseEscaneo;
  // Se escanea con la cámara trasera: el yaw no va en espejo y quien posa no ve la pantalla.
  trasera: boolean;
  // Escaneo en marcha: cámara lista y sin captura en curso.
  activo: boolean;
  // Sube cuando una captura no entró: se reinicia la estabilidad pero no los 10 s.
  reinicio: number;
  // Avance de la estabilidad (0–1) para el anillo del disparador.
  progreso: SharedValue<number>;
  alDisparar: () => void;
  // A los 10 s sin captura la pantalla puede ofrecer «Revisar mis fotos».
  alOfrecerRevisar?: (ofrecer: boolean) => void;
  // La pantalla muestra el mensaje en su zona fija: aquí solo se avisa qué indicación toca.
  alCambiarIndicacion?: (indicacion: Indicacion | null) => void;
  // Solo desarrollo: panel con los umbrales (se abre con pulsación larga sobre el mensaje).
  panel?: boolean;
}

export function GuiaEscaneo({
  pose,
  trasera,
  activo,
  reinicio,
  progreso,
  alDisparar,
  alOfrecerRevisar,
  alCambiarIndicacion,
  panel = false,
}: Props) {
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
    revisar: boolean;
    lado: LadoPerfil | null;
  } | null>(null);

  const alMedir = (evento: LayoutChangeEvent) =>
    setVista({
      ancho: evento.nativeEvent.layout.width,
      alto: evento.nativeEvent.layout.height,
    });

  // El padre monta esta capa con una `key` por pose y lado: cada una cuenta sus propios 10 s. Un
  // `reinicio` (la foto no entró) vuelve a empezar la estabilidad sin reiniciar esos 10 s ni voltear
  // la silueta.
  useEffect(() => {
    const ahora = Date.now();
    estado.current = {
      ...estadoInicial(pose, ahora, trasera),
      desde: estado.current?.desde ?? ahora,
      ladoGuia: estado.current?.ladoGuia ?? null,
    };
    progreso.set(0);
  }, [pose, trasera, reinicio, progreso]);

  // Al desmontar (otra pose u otra cámara) la pantalla deja de mostrar la indicación y el avance.
  useEffect(
    () => () => {
      progreso.set(0);
      alCambiarRef.current?.(null);
    },
    [progreso],
  );

  useEffect(() => {
    if (!activo) return undefined;
    const temporizador = setInterval(() => {
      const ahora = Date.now();
      const actual = estado.current ?? estadoInicial(pose, ahora, trasera);
      const salida = evaluarEscaneo(actual, aLecturaEscaneo(leerLecturas(), ahora), ahora);
      estado.current = salida.estado;
      const nuevo = salida.diagnostico;

      // El avance no pasa por el estado de React: nada se vuelve a renderizar con cada lectura.
      if (reducirMovimiento) {
        progreso.set(Math.floor(nuevo.progreso * PASOS_SIN_MOVIMIENTO) / PASOS_SIN_MOVIMIENTO);
      } else {
        progreso.set(withTiming(nuevo.progreso, { duration: EVALUAR_CADA_MS }));
      }

      const previo = anterior.current;
      // Solo se renderiza cuando algo visible cambió: indicación, el lado o «Revisar mis fotos».
      if (
        !previo ||
        previo.indicacion !== nuevo.indicacion ||
        previo.revisar !== nuevo.ofrecerRevisar ||
        previo.lado !== nuevo.ladoGiro
      ) {
        // Un toque suave cuando se cumplen todas las condiciones y empieza la cuenta de estabilidad.
        if (nuevo.indicacion === 'quieto' && previo?.indicacion !== 'quieto') haptica.toque();
        if (previo?.indicacion !== nuevo.indicacion) alCambiarRef.current?.(nuevo.indicacion);
        anterior.current = {
          indicacion: nuevo.indicacion,
          revisar: nuevo.ofrecerRevisar,
          lado: nuevo.ladoGiro,
        };
        setDiagnostico(nuevo);
      }
      if (nuevo.disparar) alDispararRef.current();
    }, EVALUAR_CADA_MS);
    return () => clearInterval(temporizador);
  }, [activo, pose, trasera, reducirMovimiento, progreso]);

  const ofrecer = diagnostico?.ofrecerRevisar ?? false;
  useEffect(() => {
    alOfrecerRevisar?.(ofrecer);
    return () => alOfrecerRevisar?.(false);
  }, [ofrecer, alOfrecerRevisar]);

  const indicacion = diagnostico?.indicacion ?? 'sinRostro';
  return (
    <>
      <View onLayout={alMedir} pointerEvents="none" style={estilos.capa} testID="escaneo-capa">
        <GuiaPose
          completa={guiaCompleta(indicacion)}
          lado={diagnostico?.ladoGiro ?? null}
          medioLado={esMedioLado(pose, trasera)}
          pose={pose}
        />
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
  cajaDepuracion: { borderColor: '#ff3b30', borderWidth: 2, position: 'absolute' },
});
