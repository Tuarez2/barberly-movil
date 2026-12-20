// Constantes de tiempos, geometría única y medidas de la animación de arranque "El corte".
// El ángulo de 9° es la firma de la marca (api/docs/identidad-visual.md §1 y §5).
import { Easing } from 'react-native-reanimated';

export const ANGULO_CORTE = 9;
export const RADIANES_CORTE = (ANGULO_CORTE * Math.PI) / 180;
export const SENO_CORTE = Math.sin(RADIANES_CORTE);
export const COSENO_CORTE = Math.cos(RADIANES_CORTE);
export const TANGENTE_CORTE = Math.tan(RADIANES_CORTE);

// Tope máximo esperando la promesa de SplashScreen.hideAsync() antes de continuar.
export const ESPERA_MAXIMA_OCULTAR_NATIVO = 500;

// Bandera de desarrollo para probar la animación completa sin borrar datos del teléfono.
// Solo tiene efecto cuando __DEV__ es true; en producción siempre se ignora.
export const FORZAR_VERSION_COMPLETA = false;

// Versión completa — Etapa 1: pausa inicial + línea + brillo dorado.
export const PAUSA_INICIAL = 300;
export const DURACION_LINEA = 600;
export const DURACION_BRILLO = 700;

// Versión completa — Fase de cortina (T=0 al terminar el brillo):
//   0–300      PAUSA_TRAS_BRILLO (todo quieto con la línea roja)
//   300–1300   cortina abriéndose en perpendicular (DURACION_CORTINA 1000); en los primeros
//              150 ms (DURACION_RELEVO_FILOS) la línea se apaga y aparecen los filos
//   500–1300   vuelo del wordmark (RETARDO_VUELO 200 tras iniciar cortina, DURACION_VUELO 800)
//   desde 700  contenido destino entra escalonado (RETARDO_ENTRADA_CONTENIDO 400 tras cortina)
export const PAUSA_TRAS_BRILLO = 300;
export const DURACION_CORTINA = 1000;
export const DURACION_RELEVO_FILOS = 150;
export const RETARDO_VUELO = 200;
export const DURACION_VUELO = 800;
export const RETARDO_ENTRADA_CONTENIDO = 400;
export const DURACION_FASE_CORTINA_COMPLETA =
  PAUSA_TRAS_BRILLO + Math.max(DURACION_CORTINA, RETARDO_VUELO + DURACION_VUELO);
export const DURACION_COMPLETA_TOTAL =
  PAUSA_INICIAL + DURACION_LINEA + DURACION_BRILLO + DURACION_FASE_CORTINA_COMPLETA;

// Versión corta (mismo concepto, sin brillo): línea 400 -> cortina 600 + vuelo 600 en paralelo.
export const PAUSA_INICIAL_CORTA = 200;
export const DURACION_LINEA_CORTA = 400;
export const DURACION_CORTINA_CORTA = 600;
export const DURACION_VUELO_CORTA = 600;
export const RETARDO_ENTRADA_CONTENIDO_CORTA = 200;
export const DURACION_CORTA_TOTAL =
  PAUSA_INICIAL_CORTA +
  DURACION_LINEA_CORTA +
  Math.max(DURACION_CORTINA_CORTA, DURACION_VUELO_CORTA);

// Con "reducir movimiento" activo: solo un fundido de 250 ms, sin vibración.
export const DURACION_REDUCIDA = 250;

// Seguro: si en 8 s no se ocultó el splash o la animación no terminó, se fuerza el cierre.
export const DURACION_SEGURO_SPLASH = 8000;

// Filos de marca en el borde interior de cada mitad de la cortina (paralelos a la línea de 9°).
export const GROSOR_FILO_PRIMARIO = 6;
export const GROSOR_FILO_ACENTO = 2;
export const GROSOR_LINEA_CORTE = 2;

// Entrada del contenido de Bienvenida/Explorar cuando la pantalla viene del splash.
export const ESCALONADO_INICIO = 80;
export const DURACION_ENTRADA_INICIO = 400;

// Curvas de animación (el hilo de UI evalúa el worklet de Reanimated).
export const CURVA_CORTE = Easing.out(Easing.cubic);
export const CURVA_BRILLO = Easing.inOut(Easing.quad);
export const CURVA_TRANSICION = Easing.inOut(Easing.cubic);

// Medidas del splash nativo (app.json: imageWidth 200 sobre splash-*.png de 800×216).
export const ANCHO_WORDMARK_SPLASH = 200;
export const ALTO_WORDMARK_SPLASH = 54;

// Proporción del contenido visible en splash-*.png (503×158 dentro de 800×216, bbox 149..652, 12..170)
// y en logo-*.png (@3x: 302×99 dentro de 318×129, bbox 0..302, 5..104). Permite compensar los
// márgenes internos de ambos PNG para que el cuadro 0 coincida con el splash nativo y el aterrizaje
// coincida al píxel con <LogoBarberly />.
export const GEOMETRIA_WORDMARK = {
  // viewBox del SVG extendido para igualar exactamente el margen lateral de splash-*.png (800×216).
  viewBoxMinX: -113.07,
  viewBoxMinY: 1.96,
  viewBoxAncho: 772.3,
  viewBoxAlto: 208.52,
  // Escala desde unidades del SVG al cuadro de 200×54 en pantalla.
  escalaSplash: ANCHO_WORDMARK_SPLASH / 772.3,
  // Extremos exactos del trazo de corte en el SVG de Barlis (api/assets/marca/logo-barberly-*.svg).
  corteSvgX1: 338.27,
  corteSvgY1: 13.96,
  corteSvgX2: 314.37,
  corteSvgY2: 164.8,
  grosorCorteSvg: 4.8,
  // Centro del contenido visible respecto al centro de la caja 200×54 del splash.
  desfaseCentroSplashX: ANCHO_WORDMARK_SPLASH * ((149 + 652) / 2 / 800 - 0.5),
  desfaseCentroSplashY: ALTO_WORDMARK_SPLASH * ((12 + 170) / 2 / 216 - 0.5),
  // Ancho visible del wordmark dentro de la caja 200×54 del splash.
  anchoVisibleSplash: ANCHO_WORDMARK_SPLASH * (503 / 800),
  // Fracción del ancho visible y centro del contenido dentro de <LogoBarberly /> (logo@3x: 318×129).
  fraccionAnchoLogo: 302 / 318,
  fraccionCentroLogoX: 151 / 318,
  fraccionCentroLogoY: 54.5 / 129,
} as const;

const MARGEN_RAYO = 24;
const MARGEN_SALIDA_CORTINA = 40;
const MARGEN_HORIZONTAL_MITAD = 48;

export interface GeometriaCorte {
  // Punto central del corte del wordmark en pantalla (fuente única de verdad).
  centroCorteX: number;
  centroCorteY: number;
  // Extremos del corte dentro del wordmark en pantalla.
  ax: number;
  ay: number;
  bx: number;
  by: number;
  // Extremos de la línea extendida hasta los bordes superior e inferior de la pantalla.
  arribaX: number;
  arribaY: number;
  abajoX: number;
  abajoY: number;
  largoArriba: number;
  largoAbajo: number;
  // Distancia perpendicular suficiente para que ambas mitades salgan por completo de la pantalla.
  distanciaCortina: number;
  // Medidas y márgenes del SVG sobredimensionado de cada mitad.
  margenX: number;
  margenY: number;
  anchoSvgMitad: number;
  altoSvgMitad: number;
  // Polígonos de cada hoja de cortina y sus filos interiores paralelos (6 px primario + 2 px acento).
  puntosIzquierda: string;
  puntosDerecha: string;
  puntosFiloPrimarioIzq: string;
  puntosFiloAcentoIzq: string;
  puntosFiloPrimarioDer: string;
  puntosFiloAcentoDer: string;
}

// Única fuente de geometría para la línea de corte, los bordes interiores de ambas mitades,
// sus filos paralelos y la posición del corte del wordmark: todo deriva del mismo punto y ángulo.
export function calcularGeometriaCorte(ancho: number, alto: number): GeometriaCorte {
  const cajaX = ancho / 2 - ANCHO_WORDMARK_SPLASH / 2;
  const cajaY = alto / 2 - ALTO_WORDMARK_SPLASH / 2;
  const escala = GEOMETRIA_WORDMARK.escalaSplash;

  const ax = cajaX + (GEOMETRIA_WORDMARK.corteSvgX1 - GEOMETRIA_WORDMARK.viewBoxMinX) * escala;
  const ay = cajaY + (GEOMETRIA_WORDMARK.corteSvgY1 - GEOMETRIA_WORDMARK.viewBoxMinY) * escala;
  const bx = cajaX + (GEOMETRIA_WORDMARK.corteSvgX2 - GEOMETRIA_WORDMARK.viewBoxMinX) * escala;
  const by = cajaY + (GEOMETRIA_WORDMARK.corteSvgY2 - GEOMETRIA_WORDMARK.viewBoxMinY) * escala;

  const centroCorteX = (ax + bx) / 2;
  const centroCorteY = (ay + by) / 2;

  // Ecuación única de la recta del corte a 9° respecto a la vertical.
  const xEnY = (y: number) => centroCorteX - (y - centroCorteY) * TANGENTE_CORTE;

  const arribaY = -MARGEN_RAYO;
  const arribaX = xEnY(arribaY);
  const abajoY = alto + MARGEN_RAYO;
  const abajoX = xEnY(abajoY);
  const largoArriba = Math.max(1, Math.hypot(arribaX - ax, arribaY - ay));
  const largoAbajo = Math.max(1, Math.hypot(abajoX - bx, abajoY - by));

  // Distancia perpendicular con signo desde la línea del corte a cada esquina de la pantalla.
  const esquinas = [
    [0, 0],
    [ancho, 0],
    [0, alto],
    [ancho, alto],
  ] as const;
  let maxDistanciaPerpendicular = 0;
  for (const [ex, ey] of esquinas) {
    const distancia = Math.abs(
      (ex - centroCorteX) * COSENO_CORTE + (ey - centroCorteY) * SENO_CORTE,
    );
    if (distancia > maxDistanciaPerpendicular) maxDistanciaPerpendicular = distancia;
  }
  const distanciaCortina = Math.ceil(maxDistanciaPerpendicular) + MARGEN_SALIDA_CORTINA;

  // Sobredimensionado para que al trasladarse ±distanciaCortina en dirección perpendicular nunca
  // quede un borde descubierto en ninguno de los cuatro lados de la pantalla.
  const margenX = MARGEN_HORIZONTAL_MITAD;
  const margenY = Math.ceil(distanciaCortina * SENO_CORTE) + MARGEN_HORIZONTAL_MITAD;
  const anchoSvgMitad = ancho + 2 * margenX;
  const altoSvgMitad = alto + 2 * margenY;

  // Borde interior de ambas mitades en el sistema local del SVG sobredimensionado.
  const xBordeSup = xEnY(-margenY) + margenX;
  const xBordeInf = xEnY(alto + margenY) + margenX;

  // Solape de 0.5 px en el centro cerrado para evitar cualquier costura de subpíxel en cuadro 0.
  const puntosIzquierda = `0,0 ${xBordeSup + 0.5},0 ${xBordeInf + 0.5},${altoSvgMitad} 0,${altoSvgMitad}`;
  const puntosDerecha = `${xBordeSup - 0.5},0 ${anchoSvgMitad},0 ${anchoSvgMitad},${altoSvgMitad} ${xBordeInf - 0.5},${altoSvgMitad}`;

  // Filos paralelos al borde interior (proyección horizontal = grosor perpendicular / cos 9°).
  const dxPrimario = GROSOR_FILO_PRIMARIO / COSENO_CORTE;
  const dxAcento = GROSOR_FILO_ACENTO / COSENO_CORTE;

  // Mitad izquierda: 6 px primario pegado al corte + 2 px acento por fuera (hacia la hoja).
  const puntosFiloPrimarioIzq = `${xBordeSup - dxPrimario},0 ${xBordeSup},0 ${xBordeInf},${altoSvgMitad} ${xBordeInf - dxPrimario},${altoSvgMitad}`;
  const puntosFiloAcentoIzq = `${xBordeSup - dxPrimario - dxAcento},0 ${xBordeSup - dxPrimario},0 ${xBordeInf - dxPrimario},${altoSvgMitad} ${xBordeInf - dxPrimario - dxAcento},${altoSvgMitad}`;

  // Mitad derecha: 6 px primario pegado al corte + 2 px acento por fuera (hacia la hoja).
  const puntosFiloPrimarioDer = `${xBordeSup},0 ${xBordeSup + dxPrimario},0 ${xBordeInf + dxPrimario},${altoSvgMitad} ${xBordeInf},${altoSvgMitad}`;
  const puntosFiloAcentoDer = `${xBordeSup + dxPrimario},0 ${xBordeSup + dxPrimario + dxAcento},0 ${xBordeInf + dxPrimario + dxAcento},${altoSvgMitad} ${xBordeInf + dxPrimario},${altoSvgMitad}`;

  return {
    centroCorteX,
    centroCorteY,
    ax,
    ay,
    bx,
    by,
    arribaX,
    arribaY,
    abajoX,
    abajoY,
    largoArriba,
    largoAbajo,
    distanciaCortina,
    margenX,
    margenY,
    anchoSvgMitad,
    altoSvgMitad,
    puntosIzquierda,
    puntosDerecha,
    puntosFiloPrimarioIzq,
    puntosFiloAcentoIzq,
    puntosFiloPrimarioDer,
    puntosFiloAcentoDer,
  };
}
