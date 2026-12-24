// D-138: tamaño del nombre en la cabecera de Perfil, para que ninguna palabra se parta. Se calcula
// con los anchos de avance de Fraunces 600, recta y cursiva, en milésimas de em (sin kerning, que
// solo estrecha).
import { espacios, tipografia } from '@/tema';

export const LADO_AVATAR_CABECERA = 64;
export const LADO_BOTON_CABECERA = 44;
export const TAMANO_MINIMO_NOMBRE = 24;

const TAMANO_BASE = tipografia.tituloDetalle.fontSize;
export const INTERLINEADO_NOMBRE = tipografia.tituloDetalle.lineHeight / TAMANO_BASE;
export const ESPACIADO_NOMBRE = tipografia.tituloDetalle.letterSpacing / TAMANO_BASE;

// Lo que no es nombre: márgenes, avatar, dos separaciones y el lápiz. Con 2 de holgura.
const ANCHO_OCUPADO =
  2 * espacios.espacio5 + LADO_AVATAR_CABECERA + 2 * espacios.espacio3 + LADO_BOTON_CABECERA;
const HOLGURA = 2;
const ANCHO_DESCONOCIDO = 750;

type Tabla = ReadonlyMap<string, number>;

const tabla = (grupos: Readonly<Record<number, string>>): Tabla =>
  new Map(
    Object.entries(grupos).flatMap(([ancho, letras]) =>
      [...letras].map((letra) => [letra, Number(ancho)] as const),
    ),
  );

const RECTA = tabla({
  178: "'",
  218: ' ',
  270: '.',
  315: 'í',
  317: 'ij',
  319: 'l',
  389: 't',
  395: 'f',
  408: 'IÍ',
  410: '-',
  478: 'r',
  488: 's',
  492: 'z',
  512: 'J',
  524: 'c',
  533: 'eé',
  552: 'x',
  560: 'avá',
  570: 'y',
  578: 'g',
  596: 'oó',
  608: 'S',
  610: 'bq',
  614: 'F',
  616: 'k',
  622: 'd',
  625: 'p',
  628: 'uúü',
  632: 'L',
  638: 'nñ',
  639: 'h',
  644: 'Z',
  660: 'EÉ',
  690: 'Y',
  698: 'PT',
  704: 'C',
  709: 'B',
  719: 'V',
  732: 'X',
  736: 'AÁ',
  750: 'UÚÜ',
  752: 'R',
  766: 'G',
  774: 'NÑ',
  794: 'K',
  797: 'OÓ',
  798: 'Q',
  799: 'D',
  835: 'w',
  852: 'H',
  926: 'M',
  956: 'm',
  1060: 'W',
});

const CURSIVA = tabla({
  184: "'",
  200: ' ',
  262: '.',
  318: 'j',
  330: 'l',
  333: 'í',
  334: 'i',
  344: 'f',
  384: '-',
  390: 'J',
  392: 't',
  398: 'IÍ',
  464: 's',
  480: 'c',
  498: 'r',
  510: 'eé',
  532: 'z',
  535: 'y',
  544: 'g',
  552: 'oó',
  556: 'q',
  570: 'b',
  574: 'p',
  576: 'aká',
  583: 'L',
  585: 'd',
  593: 'S',
  594: 'h',
  597: 'v',
  606: 'Yx',
  612: 'T',
  613: 'uúü',
  615: 'nñ',
  616: 'F',
  630: 'Z',
  645: 'EÉ',
  655: 'V',
  656: 'C',
  662: 'AÁ',
  674: 'X',
  680: 'P',
  689: 'B',
  714: 'R',
  716: 'UÚÜ',
  718: 'Ñ',
  719: 'N',
  722: 'G',
  741: 'K',
  766: 'D',
  772: 'OQÓ',
  807: 'H',
  866: 'w',
  880: 'M',
  885: 'm',
  990: 'W',
});

export function anchoDePalabra(palabra: string, tamano: number, cursiva = false): number {
  const anchos = cursiva ? CURSIVA : RECTA;
  const letras = [...palabra.normalize('NFC')];
  const em = letras.reduce(
    (suma, letra) => suma + (anchos.get(letra) ?? ANCHO_DESCONOCIDO) / 1000 + ESPACIADO_NOMBRE,
    0,
  );
  return em * tamano;
}

/**
 * Tamaño final en puntos, ya con la escala de letra del teléfono (se dibuja sin volver a escalar).
 * Baja lo justo para que quepa la palabra más larga, con mínimo 24; una palabra que ni así quepa baja
 * más, porque no cortarla pesa más que el mínimo.
 */
export function tamanoNombre(nombre: string, anchoVentana: number, escala: number): number {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const disponible = anchoVentana - ANCHO_OCUPADO - HOLGURA;
  // Con más de una palabra la última va en cursiva (`partirNombrePerfil`).
  const mayor = Math.max(
    0,
    ...palabras.map((palabra, i) =>
      anchoDePalabra(palabra, 1, palabras.length > 1 && i === palabras.length - 1),
    ),
  );
  const cabe = mayor > 0 ? Math.floor(disponible / mayor) : Infinity;
  if (cabe < TAMANO_MINIMO_NOMBRE) return cabe;
  return Math.max(TAMANO_MINIMO_NOMBRE, Math.min(Math.floor(TAMANO_BASE * escala), cabe));
}
