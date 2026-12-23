// D-129: puntos del rostro que se pintan sobre la foto mientras se analiza. Solo en memoria: ni la
// foto, ni su ruta, ni los puntos van a logs, caché o almacenamiento (RN-27, RN-IA-B).
import {
  createImageFaceDetector,
  type ImageFaceDetector,
  type Landmarks,
} from 'react-native-vision-camera-face-detector';

// Ojos, nariz, boca y mejillas.
const PUNTOS: readonly (keyof Landmarks)[] = [
  'LEFT_EYE',
  'RIGHT_EYE',
  'NOSE_BASE',
  'MOUTH_LEFT',
  'MOUTH_RIGHT',
  'MOUTH_BOTTOM',
  'LEFT_CHEEK',
  'RIGHT_CHEEK',
];

export interface Punto {
  x: number;
  y: number;
}

// Medidas de la imagen y puntos en sus píxeles.
export interface RostroDetectado {
  ancho: number;
  alto: number;
  puntos: readonly Punto[];
}

let detector: ImageFaceDetector | null = null;

// Síncrono. Con un fallo, sin rostro o con varios devuelve null: nunca se inventan puntos.
export function detectarRostro(uri: string): RostroDetectado | null {
  const inicio = Date.now();
  try {
    detector ??= createImageFaceDetector({
      performanceMode: 'fast',
      runLandmarks: true,
      runContours: false,
      runClassifications: false,
      trackingEnabled: false,
    });
    const rostros = detector.detectFaces(uri);
    const rostro = rostros.length === 1 ? rostros[0] : undefined;
    if (!rostro?.landmarks) return null;
    const { landmarks, frameWidth: ancho, frameHeight: alto } = rostro;
    const puntos = PUNTOS.flatMap((nombre) => {
      const punto = landmarks[nombre];
      return punto ? [{ x: punto.x, y: punto.y }] : [];
    });
    return ancho > 0 && alto > 0 && puntos.length > 0 ? { ancho, alto, puntos } : null;
  } catch {
    return null;
  } finally {
    // Solo la duración, y solo en desarrollo: si en el teléfono pasa de 300 ms, se revisa.
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.log(`[asesor] Detección del rostro: ${Date.now() - inicio} ms`);
    }
  }
}

// De píxeles de la imagen a la vista que la recorta a `cover`, centrada. Lo que queda fuera del
// óvalo no se pinta.
export function puntosEnOvalo(rostro: RostroDetectado, ancho: number, alto: number): Punto[] {
  const escala = Math.max(ancho / rostro.ancho, alto / rostro.alto);
  const desplazarX = (ancho - rostro.ancho * escala) / 2;
  const desplazarY = (alto - rostro.alto * escala) / 2;
  const radio = ancho / 2;
  return rostro.puntos.flatMap((punto) => {
    const x = punto.x * escala + desplazarX;
    const y = punto.y * escala + desplazarY;
    // Óvalo: dos medios círculos de radio `ancho / 2` unidos por lados rectos.
    const centroY = Math.min(Math.max(y, radio), alto - radio);
    return Math.hypot(x - radio, y - centroY) <= radio ? [{ x, y }] : [];
  });
}
