// Salidas de la cámara del escaneo guiado (D-103): detector de rostro en el teléfono (ML Kit, sin
// red) y medición de luz por cuadro. Ambas solo publican números en `lecturas.ts`; no guardan
// cuadros, video ni fotos (RN-27). Se llama desde un componente que NO se renderiza por lectura.
import { useEffect } from 'react';
import {
  type CameraOutput,
  type CameraRef,
  type Constraint,
  CommonResolutions,
  useFrameOutput,
} from 'react-native-vision-camera';
import { useFaceDetectorOutput } from 'react-native-vision-camera-face-detector';
import { scheduleOnRN } from 'react-native-worklets';
import { useSharedValue } from 'react-native-reanimated';

import { brilloDelOvalo, MEDICIONES_POR_SEGUNDO } from './brillo';
import { publicarBrillo, publicarExposicion, publicarRostros } from './lecturas';

// Cuadros por segundo de la sesión: el detector va en modo rápido y la cámara no pasa de aquí, para
// cuidar batería y temperatura. Se baja o sube con las pruebas en el teléfono.
export const CUADROS_POR_SEGUNDO = 15;

// Se pasa a `<Camera constraints={...}>`: limita la sesión completa (vista previa, detector y luz).
export const RESTRICCIONES_CAMARA: Constraint[] = [{ fps: CUADROS_POR_SEGUNDO }];

// Cada cuánto se lee ISO y exposición del controlador (respaldo de la luz).
const EXPOSICION_CADA_MS = 500;

const OPCIONES_DETECTOR = {
  performanceMode: 'fast',
  classificationMode: 'none',
  landmarkMode: 'none',
  contourMode: 'none',
} as const;

export function useSalidasEscaneo(): [CameraOutput, CameraOutput] {
  const detector = useFaceDetectorOutput({
    ...OPCIONES_DETECTOR,
    onFacesDetected(rostros) {
      publicarRostros(rostros);
    },
    onError() {
      publicarRostros([]);
    },
  });

  // Hora del último cuadro leído, compartida con el hilo de la cámara para espaciar las lecturas.
  const ultimaLectura = useSharedValue(0);
  const luz = useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: CommonResolutions.VGA_4_3,
    dropFramesWhileBusy: true,
    onFrame(cuadro) {
      'worklet';
      try {
        const ahora = Date.now();
        if (ahora - ultimaLectura.value < 1000 / MEDICIONES_POR_SEGUNDO) return;
        ultimaLectura.value = ahora;
        const planos = cuadro.isPlanar ? cuadro.getPlanes() : [];
        const luminancia = planos[0];
        if (!luminancia) return;
        const bytes = new Uint8Array(luminancia.getPixelBuffer());
        const brillo = brilloDelOvalo(
          bytes,
          luminancia.width,
          luminancia.height,
          luminancia.bytesPerRow,
        );
        scheduleOnRN(publicarBrillo, brillo);
      } catch {
        // Un cuadro ilegible no publica nada; la luz queda como estaba y caduca sola.
      } finally {
        cuadro.dispose();
      }
    },
  });

  return [detector, luz];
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
