// D-133: la foto de frente o de lado se recorta a cabeza y hombros antes de revisarla, así revisar,
// analizar, simular y «Antes» usan la misma. Con cualquier duda o fallo se usa la foto completa, sin
// aviso. Las copias son archivos de la caché de la app que se borran aquí o con el intento; ni la
// foto, ni su ruta, ni las medidas del rostro van a logs (RN-27, RN-IA-B).
import { ImageManipulator, type ImageRef, SaveFormat } from 'expo-image-manipulator';
import {
  createImageFaceDetector,
  type ImageFaceDetector,
} from 'react-native-vision-camera-face-detector';

import { ANCHO_FOTO_ASESOR, borrarTemporales } from '@/api/asesor';

export interface CajaRostro {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Recorte {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

// Márgenes alrededor del rostro: en altos de cara arriba y abajo (hombros y cabello largo), y en
// anchos de cara a cada lado.
export const MARGEN_ARRIBA = 1;
export const MARGEN_ABAJO = 1.5;
export const MARGEN_LADO = 1;
// Ancho entre alto del recorte.
const PROPORCION = 3 / 4;
// Solo se recorta si deja fuera al menos el 25 % de la foto.
export const AREA_MAXIMA = 0.75;
// Con varios rostros, el principal mide al menos el doble de alto que cualquier otro.
export const VECES_PRINCIPAL = 2;
// D-141: dos cajas que comparten esta parte de la menor son la misma cara.
export const SOLAPE_MISMO_ROSTRO = 0.5;

// El rostro se busca en una copia reducida (la detección bloquea la interfaz) y desde el 5 % del
// ancho: con el 15 % por defecto se perderían las fotos de lejos, que son las que más ganan.
const ANCHO_DETECCION = 1024;
const ROSTRO_MINIMO = 0.05;

function seSolapan(a: CajaRostro, b: CajaRostro): boolean {
  const ancho = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const alto = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  const menor = Math.min(a.width * a.height, b.width * b.height);
  return ancho > 0 && alto > 0 && ancho * alto >= menor * SOLAPE_MISMO_ROSTRO;
}

// La caja que envuelve a las dos.
function unir(a: CajaRostro, b: CajaRostro): CajaRostro {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

// D-141: el detector puede dar dos cajas de una sola cara (de perfil pasa). Se unen antes de contar.
function unirSolapadas(rostros: readonly CajaRostro[]): CajaRostro[] {
  const cajas: CajaRostro[] = [];
  for (let caja of rostros) {
    // Al crecer puede alcanzar a otra ya contada.
    for (let i = 0; i < cajas.length; i += 1) {
      const otra = cajas[i]!;
      if (!seSolapan(caja, otra)) continue;
      caja = unir(caja, otra);
      cajas.splice(i, 1);
      i = -1;
    }
    cajas.push(caja);
  }
  return cajas;
}

function principal(rostros: readonly CajaRostro[]): CajaRostro | null {
  const [mayor, segundo] = unirSolapadas(rostros).sort((a, b) => b.height - a.height);
  if (!mayor || (segundo && mayor.height < segundo.height * VECES_PRINCIPAL)) return null;
  return mayor;
}

const entre = (valor: number, minimo: number, maximo: number) =>
  Math.min(Math.max(valor, minimo), maximo);

// En píxeles de una foto ya derecha. El recuadro se desplaza para caber, nunca se encoge: si no cabe
// entero o casi no quita nada, null y va la foto completa.
export function calcularRecorte(
  rostros: readonly CajaRostro[],
  ancho: number,
  alto: number,
): Recorte | null {
  const rostro = principal(rostros);
  if (!rostro || !(rostro.width > 0) || !(rostro.height > 0)) return null;
  const minimoAncho = rostro.width * (1 + 2 * MARGEN_LADO);
  const minimoAlto = rostro.height * (1 + MARGEN_ARRIBA + MARGEN_ABAJO);
  const anchoRecorte = Math.ceil(Math.max(minimoAncho, minimoAlto * PROPORCION));
  const altoRecorte = Math.ceil(anchoRecorte / PROPORCION);
  if (anchoRecorte > ancho || altoRecorte > alto) return null;
  if (anchoRecorte * altoRecorte > ancho * alto * AREA_MAXIMA) return null;
  const x = rostro.x + rostro.width / 2 - anchoRecorte / 2;
  // Lo que sobra de alto se reparte arriba y abajo.
  const y = rostro.y - rostro.height * MARGEN_ARRIBA - (altoRecorte - minimoAlto) / 2;
  return {
    originX: Math.floor(entre(x, 0, ancho - anchoRecorte)),
    originY: Math.floor(entre(y, 0, alto - altoRecorte)),
    width: anchoRecorte,
    height: altoRecorte,
  };
}

// D-136: lo que la revisión dice de una foto, con los rostros que ya se buscaron para el recorte.
export type EstadoFoto = 'bien' | 'caraCortada' | 'cabelloCortado' | 'variasPersonas' | 'sinRostro';

// Una caja a menos de este margen de un borde (en partes de la foto) está cortada.
export const MARGEN_BORDE = 0.01;
// Espacio mínimo sobre el rostro, en altos de cara, para que entre el cabello.
export const CABELLO_MINIMO = 0.15;

// En píxeles de la foto ya derecha, como el recorte.
export function estadoDeFoto(
  rostros: readonly CajaRostro[],
  ancho: number,
  alto: number,
): EstadoFoto {
  const rostro = principal(rostros);
  if (!rostro) return rostros.length > 1 ? 'variasPersonas' : 'sinRostro';
  if (!(rostro.width > 0) || !(rostro.height > 0)) return 'sinRostro';
  if (
    rostro.x <= ancho * MARGEN_BORDE ||
    rostro.y <= alto * MARGEN_BORDE ||
    rostro.x + rostro.width >= ancho * (1 - MARGEN_BORDE) ||
    rostro.y + rostro.height >= alto * (1 - MARGEN_BORDE)
  ) {
    return 'caraCortada';
  }
  return rostro.y < rostro.height * CABELLO_MINIMO ? 'cabelloCortado' : 'bien';
}

export interface FotoRecortada {
  uri: string;
  // null si no se pudo buscar el rostro: la revisión no dice nada.
  estado: EstadoFoto | null;
}

let detector: ImageFaceDetector | null = null;

// Síncrono.
function detectarCajas(uri: string): CajaRostro[] {
  const inicio = Date.now();
  try {
    detector ??= createImageFaceDetector({
      performanceMode: 'fast',
      minFaceSize: ROSTRO_MINIMO,
    });
    return detector.detectFaces(uri).map((rostro) => rostro.bounds);
  } finally {
    registrarDuracion('Detección para el recorte', inicio);
  }
}

// Solo duraciones, y solo en desarrollo.
function registrarDuracion(que: string, inicio: number): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log(`[asesor] ${que}: ${Date.now() - inicio} ms`);
  }
}

// Devuelve la foto recortada (y borra la original si está en la caché) o la misma que recibió, con
// lo que se vio en ella.
// `intento`: los archivos por borrar del intento. Cada uno se anota en cuanto existe, así salir o
// pasar a segundo plano lo borra sin esperar a que termine el recorte (RN-27).
export async function recortarACabeza(
  uri: string,
  intento: { current: string[] },
): Promise<FotoRecortada> {
  const inicio = Date.now();
  let estado: EstadoFoto | null = null;
  const abiertos: { release: () => void }[] = [];
  const temporales: string[] = [];
  // Los que dejan de estar pendientes al terminar: la recortada la anota quien la recibe.
  const anotados: string[] = [uri];
  const anotar = (archivo: string) => {
    anotados.push(archivo);
    intento.current.push(archivo);
  };
  intento.current.push(uri);
  const dibujar = async (contexto: ReturnType<typeof ImageManipulator.manipulate>) => {
    abiertos.push(contexto);
    const imagen: ImageRef = await contexto.renderAsync();
    abiertos.push(imagen);
    return imagen;
  };
  try {
    const original = await dibujar(ImageManipulator.manipulate(uri));
    const reducida =
      original.width > ANCHO_DETECCION
        ? await dibujar(ImageManipulator.manipulate(original).resize({ width: ANCHO_DETECCION }))
        : original;
    const copia = await reducida.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
    temporales.push(copia.uri);
    anotar(copia.uri);
    const escala = original.width / reducida.width;
    const rostros = detectarCajas(copia.uri).map((caja) => ({
      x: caja.x * escala,
      y: caja.y * escala,
      width: caja.width * escala,
      height: caja.height * escala,
    }));
    estado = estadoDeFoto(rostros, original.width, original.height);
    const recorte = calcularRecorte(rostros, original.width, original.height);
    if (!recorte) return { uri, estado };
    const contexto = ImageManipulator.manipulate(original).crop(recorte);
    // Nunca se agranda: solo se reduce lo que pasa de lo que se va a subir.
    if (recorte.width > ANCHO_FOTO_ASESOR) contexto.resize({ width: ANCHO_FOTO_ASESOR });
    const recortada = await dibujar(contexto);
    const guardada = await recortada.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
    anotar(guardada.uri);
    borrarTemporales([uri]);
    return { uri: guardada.uri, estado };
  } catch {
    return { uri, estado };
  } finally {
    borrarTemporales(temporales);
    intento.current = intento.current.filter((archivo) => !anotados.includes(archivo));
    for (const abierto of abiertos.reverse()) abierto.release();
    registrarDuracion('Recorte de la foto', inicio);
  }
}
