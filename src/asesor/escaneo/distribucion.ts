// Reparto del espacio de la etapa de cámara (D-103, D-127). Lógica pura: la etapa no se desplaza; la
// vista previa ocupa lo que sobra conservando su proporción y la zona de controles tiene un alto que
// no cambia cuando cambian o desaparecen los textos. Con la fuente grande del sistema cada línea mide
// más: el alto se calcula con `fontScale`.
import { ASPECTO_VISTA } from './vista';

export interface Medidas {
  ancho: number;
  alto: number;
}

// Mayor vista previa con la proporción pedida (ancho/alto) que cabe en el espacio libre: se encoge
// por el alto o por el ancho, lo que primero se acabe.
export function medidasVista(espacio: Medidas, proporcion: number = ASPECTO_VISTA): Medidas {
  if (!(espacio.ancho > 0) || !(espacio.alto > 0) || !(proporcion > 0))
    return { ancho: 0, alto: 0 };
  const alto = Math.min(espacio.alto, espacio.ancho / proporcion);
  return { ancho: alto * proporcion, alto };
}

// Alto de `lineas` líneas de texto con el interlineado dado (dp) y la escala de fuente del sistema.
export function altoDeLineas(interlineado: number, lineas: number, escalaFuente: number): number {
  return Math.ceil(interlineado * Math.max(1, escalaFuente)) * lineas;
}

// Interlineados (dp, sin escalar) de los textos de la zona de controles.
export const INTERLINEADO_MENSAJE = 20; // tipografia.textoChicoFuerte
export const INTERLINEADO_APOYO = 16; // tipografia.ayuda
export const INTERLINEADO_NOTA = 16; // tipografia.ayuda
// Alto táctil mínimo (≥ 44 pt) de «Revisar mis fotos» y del disparador.
export const ALTO_ENLACE_MINIMO = 48;
export const ALTO_DISPARADOR = 76;
export const SEPARACION_ZONA = 8;
// Líneas que se reservan: ni la instrucción ni la línea de apoyo pasan de dos con la fuente grande.
export const LINEAS_RESERVADAS = 2;

// Alto reservado para la instrucción en vivo (hasta dos líneas).
export function altoMensajeGuia(escalaFuente: number): number {
  return altoDeLineas(INTERLINEADO_MENSAJE, LINEAS_RESERVADAS, escalaFuente);
}

// Alto reservado para la línea de apoyo, que a los 20 s cede su sitio a «Revisar mis fotos».
export function altoLineaApoyo(escalaFuente: number): number {
  return Math.max(
    ALTO_ENLACE_MINIMO,
    altoDeLineas(INTERLINEADO_APOYO, LINEAS_RESERVADAS, escalaFuente),
  );
}

// Alto total de la zona fija bajo la vista previa: instrucción, apoyo, la nota de privacidad (una
// línea) y el disparador, con la separación entre filas.
export function altoZonaControles(escalaFuente: number): number {
  return (
    altoMensajeGuia(escalaFuente) +
    altoLineaApoyo(escalaFuente) +
    altoDeLineas(INTERLINEADO_NOTA, 1, escalaFuente) +
    ALTO_DISPARADOR +
    3 * SEPARACION_ZONA
  );
}
