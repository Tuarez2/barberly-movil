// Salidas de la cámara del escaneo guiado (D-103): UN solo flujo de análisis por compatibilidad (muchas
// frontales solo admiten Preview + captura + 1 análisis). El detector de rostro (ML Kit, sin red) y la
// medición de luz trabajan sobre el mismo cuadro y solo publican números en `lecturas.ts`: no se
// guardan cuadros, video ni fotos (RN-27). Se usa desde un componente que NO se renderiza por lectura.
import { useEffect } from 'react';
import {
  type CameraOutput,
  type CameraRef,
  CommonResolutions,
  type Constraint,
  useFrameOutput,
} from 'react-native-vision-camera';
import { useFaceDetector } from 'react-native-vision-camera-face-detector';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { brilloDelOvalo, MEDICIONES_POR_SEGUNDO } from './brillo';
import { publicarBrillo, publicarExposicion, publicarRostros } from './lecturas';

// Niveles del respaldo progresivo cuando la cámara rechaza la combinación de usos:
// 0 detector y brillo · 1 solo detector, a menor resolución (la luz queda en ISO y exposición) ·
// 2 sin análisis: modo manual.
export type NivelAnalisis = 0 | 1 | 2;

// Resoluciones moderadas (D-103): la foto de ~1280×720 (la app sube hasta 1024 px y no agranda) y el análisis de
// ~640×480 admiten más combinaciones en frontales de gama baja que el valor por defecto de la librería.
export const RESOLUCION_FOTO = CommonResolutions.HD_16_9;
export const RESOLUCION_ANALISIS = CommonResolutions.VGA_4_3;
export const RESOLUCION_ANALISIS_REDUCIDA = { width: 240, height: 320 } as const;

// Cuadros por segundo de la sesión: el detector va en modo rápido y la cámara no pasa de aquí, para
// cuidar batería y temperatura. Se baja o sube con las pruebas en el teléfono.
export const CUADROS_POR_SEGUNDO = 15;

// Veces por segundo que se detecta el rostro (el resto de los cuadros se descartan sin analizarse).
export const DETECCIONES_POR_SEGUNDO = 10;

// Se pasa a `<Camera constraints={...}>`: limita la sesión completa (vista previa, análisis y foto).
export const RESTRICCIONES_CAMARA: Constraint[] = [{ fps: CUADROS_POR_SEGUNDO }];

// Cada cuánto se lee ISO y exposición del controlador (respaldo de la luz).
const EXPOSICION_CADA_MS = 500;

const OPCIONES_DETECTOR = {
  performanceMode: 'fast',
  classificationMode: 'none',
  // Solo se usa la base de la nariz: dice hacia dónde mira la cara, sin depender del signo del yaw.
  landmarkMode: 'all',
  contourMode: 'none',
} as const;

// El único flujo de análisis: detector (~10 por segundo) y, en el nivel 0, brillo (~2 por segundo)
// sobre el mismo cuadro. Siempre se crea; la cámara solo lo conecta si el nivel es menor que 2.
export function useAnalisisEscaneo(nivel: NivelAnalisis): CameraOutput {
  const detector = useFaceDetector(OPCIONES_DETECTOR);
  const ultimaDeteccion = useSharedValue(0);
  const ultimoBrillo = useSharedValue(0);
  const conBrillo = useSharedValue(nivel === 0);
  useEffect(() => {
    conBrillo.value = nivel === 0;
  }, [nivel, conBrillo]);

  return useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: nivel === 0 ? RESOLUCION_ANALISIS : RESOLUCION_ANALISIS_REDUCIDA,
    dropFramesWhileBusy: true,
    onFrame(cuadro) {
      'worklet';
      try {
        const ahora = Date.now();
        // El cuadro se descarta sin leerse si no toca analizar (ver `finally`).
        if (ahora - ultimaDeteccion.value < 1000 / DETECCIONES_POR_SEGUNDO) return;
        ultimaDeteccion.value = ahora;
        // Se copian solo números: los rostros son objetos nativos de la librería.
        const rostros = detector.detectFaces(cuadro).map((rostro) => ({
          yawAngle: rostro.yawAngle,
          pitchAngle: rostro.pitchAngle,
          rollAngle: rostro.rollAngle,
          bounds: {
            x: rostro.bounds.x,
            y: rostro.bounds.y,
            width: rostro.bounds.width,
            height: rostro.bounds.height,
          },
          frameWidth: rostro.frameWidth,
          frameHeight: rostro.frameHeight,
          // Base de la nariz en el sistema del cuadro (solo dos números; puede faltar en perfiles extremos).
          narizX: rostro.landmarks?.NOSE_BASE?.x,
          narizY: rostro.landmarks?.NOSE_BASE?.y,
          // Para convertir la caja a la vista previa (vista.ts): solo un texto y un booleano.
          orientacion: cuadro.orientation,
          espejo: cuadro.isMirrored,
        }));
        scheduleOnRN(publicarRostros, rostros);
        if (conBrillo.value && ahora - ultimoBrillo.value >= 1000 / MEDICIONES_POR_SEGUNDO) {
          ultimoBrillo.value = ahora;
          const planos = cuadro.isPlanar ? cuadro.getPlanes() : [];
          const luminancia = planos[0];
          if (luminancia) {
            const bytes = new Uint8Array(luminancia.getPixelBuffer());
            scheduleOnRN(
              publicarBrillo,
              brilloDelOvalo(bytes, luminancia.width, luminancia.height, luminancia.bytesPerRow),
            );
          }
        }
      } catch {
        // Un cuadro ilegible o un fallo del detector no publica nada: las lecturas caducan solas.
      } finally {
        cuadro.dispose();
      }
    },
  });
}

// Lee ISO y exposición del controlador de la cámara mientras el escaneo está activo.
export function useRespaldoExposicion(camara: { current: CameraRef | null }, activo: boolean) {
  useEffect(() => {
    if (!activo) return undefined;
    const temporizador = setInterval(() => {
      const controlador = camara.current?.controller;
      if (controlador) publicarExposicion(controlador.iso, controlador.exposureDuration);
    }, EXPOSICION_CADA_MS);
    return () => clearInterval(temporizador);
  }, [camara, activo]);
}
