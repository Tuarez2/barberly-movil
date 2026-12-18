// Conversión de las coordenadas del detector de rostro a la vista previa (D-103, T10.82). Lógica
// pura, sin cámara: se prueba con datos simulados. El detector corre con `autoMode: false`, así que
// sus recuadros no vienen en la vista previa sino en el sistema del cuadro de la cámara: hay que
// aplicar la orientación y el espejo del cuadro y el recorte `cover` de la vista. Solo números (RN-27).

export type OrientacionCuadro = 'up' | 'right' | 'left' | 'down';

export interface CuadroRostro {
  // Tamaño del cuadro tal como lo reporta el detector.
  ancho: number;
  alto: number;
  // `Frame.orientation` e `isMirrored` del cuadro del que salió el rostro.
  orientacion: OrientacionCuadro;
  espejo: boolean;
}

export interface CajaPixeles {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Recuadro como fracción de la vista previa (0–1), con el origen arriba a la izquierda.
export interface CajaVista {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

// Ancho entre alto de la vista previa del asesor (la misma proporción de la pantalla, `PROPORCION_CAMARA`).
export const ASPECTO_VISTA = 0.7;

export interface CalibracionVista {
  // 'vertical': la caja ya viene girada a vertical (el detector recibió la orientación del cuadro).
  // 'buffer': la caja viene en el buffer del sensor y hay que girarla según la orientación.
  cajaEn: 'vertical' | 'buffer';
  // Invierte el espejo que indica el cuadro (para calibrar en el teléfono).
  invertirEspejo: boolean;
}

// Solo el panel de desarrollo los cambia, para calibrar la conversión en el teléfono.
export const CALIBRACION_VISTA: CalibracionVista = { cajaEn: 'vertical', invertirEspejo: false };

export function restaurarCalibracionVista(): void {
  CALIBRACION_VISTA.cajaEn = 'vertical';
  CALIBRACION_VISTA.invertirEspejo = false;
}

export function cambiarCalibracionVista(cambios: Partial<CalibracionVista>): void {
  if (!__DEV__) return;
  Object.assign(CALIBRACION_VISTA, cambios);
}

// Caja del detector → fracciones de la vista previa. null si el cuadro no tiene tamaño.
// `aspecto` es ancho/alto de la vista; la vista recorta el cuadro con `cover` (se ve el centro).
export function cajaAVista(
  caja: CajaPixeles,
  cuadro: CuadroRostro,
  aspecto: number = ASPECTO_VISTA,
  calibracion: CalibracionVista = CALIBRACION_VISTA,
): CajaVista | null {
  const { ancho, alto, orientacion } = cuadro;
  if (!(ancho > 0) || !(alto > 0) || !(aspecto > 0)) return null;

  // 1. La caja en el cuadro «derecho» (vertical, como se ve la vista), con su tamaño W×H.
  let x: number;
  let y: number;
  let w: number;
  let h: number;
  let anchoDerecho: number;
  let altoDerecho: number;
  if (calibracion.cajaEn === 'vertical') {
    // La app va fija en vertical: el cuadro derecho es siempre el más alto que ancho.
    anchoDerecho = Math.min(ancho, alto);
    altoDerecho = Math.max(ancho, alto);
    ({ x, y, width: w, height: h } = caja);
  } else if (orientacion === 'right') {
    // Datos girados +90°: se contragira −90° (la derecha del buffer pasa a ser arriba).
    anchoDerecho = alto;
    altoDerecho = ancho;
    x = caja.y;
    y = ancho - (caja.x + caja.width);
    w = caja.height;
    h = caja.width;
  } else if (orientacion === 'left') {
    anchoDerecho = alto;
    altoDerecho = ancho;
    x = alto - (caja.y + caja.height);
    y = caja.x;
    w = caja.height;
    h = caja.width;
  } else if (orientacion === 'down') {
    anchoDerecho = ancho;
    altoDerecho = alto;
    x = ancho - (caja.x + caja.width);
    y = alto - (caja.y + caja.height);
    w = caja.width;
    h = caja.height;
  } else {
    anchoDerecho = ancho;
    altoDerecho = alto;
    ({ x, y, width: w, height: h } = caja);
  }

  // 2. Espejo (la frontal se ve como un espejo): se voltea en horizontal.
  if (cuadro.espejo !== calibracion.invertirEspejo) x = anchoDerecho - (x + w);

  // 3. A fracciones del cuadro derecho y recorte `cover` hacia la proporción de la vista.
  let fx = x / anchoDerecho;
  let fy = y / altoDerecho;
  let fw = w / anchoDerecho;
  let fh = h / altoDerecho;
  const aspectoCuadro = anchoDerecho / altoDerecho;
  if (aspectoCuadro > aspecto) {
    // El cuadro es más ancho que la vista: se recortan los lados.
    const factor = aspectoCuadro / aspecto;
    fx = (fx - 0.5) * factor + 0.5;
    fw *= factor;
  } else if (aspectoCuadro < aspecto) {
    // El cuadro es más estrecho: se recortan arriba y abajo.
    const factor = aspecto / aspectoCuadro;
    fy = (fy - 0.5) * factor + 0.5;
    fh *= factor;
  }
  return { x: fx, y: fy, ancho: fw, alto: fh };
}

export function centroDeCaja(caja: CajaVista): { centroX: number; centroY: number } {
  return { centroX: caja.x + caja.ancho / 2, centroY: caja.y + caja.alto / 2 };
}
