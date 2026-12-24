// Geometría única de las guías del asesor (D-127): de aquí salen el dibujo (silueta-pose.tsx) y las
// reglas de captura (logica.ts), para que quien encaja en la guía tenga la foto aceptada. Todo va en
// fracciones de la vista previa (0–1), que mide ASPECTO_VISTA de ancho por 1 de alto. Lógica pura.
import { ASPECTO_VISTA } from './vista';

export type PoseEscaneo = 'frente' | 'perfil';
// Lado de la PANTALLA hacia donde mira la nariz.
export type LadoPerfil = 'izquierda' | 'derecha';

export interface CajaGuia {
  cx: number;
  cy: number;
  ancho: number;
  alto: number;
}

// Óvalo de frente: la cabeza con su cabello (ancho/alto real ≈ 0,70, como una cabeza).
export const OVALO_FRENTE: CajaGuia = { cx: 0.5, cy: 0.47, ancho: 0.68, alto: 0.68 };
// Silueta de lado: el mismo alto y algo más ancha (nariz y nuca), dentro de la franja de la foto.
export const CAJA_SILUETA: CajaGuia = { cx: 0.5, cy: 0.47, ancho: 0.72, alto: 0.68 };
// Centro del recuadro de la CARA en la silueta que mira a la izquierda: queda hacia la nariz. Mirando
// a la derecha es el reflejo (1 − x).
export const CENTRO_ROSTRO_SILUETA_X = 0.42;

// La cámara pide la foto en 16:9 (ancho/alto en vertical), más estrecha que la vista previa.
export const ASPECTO_FOTO = 9 / 16;
// Lo mínimo que se reserva a cada costado: el recorte real de cada cámara no se conoce con certeza.
export const MARGEN_FOTO_MINIMO = 0.1;

// Fracción de la vista que, a cada costado, no sale en la foto. Suponiendo que foto y vista abarcan
// el mismo alto, la foto recoge aspectoFoto / aspectoVista del ancho visible.
export function margenLateralFoto(
  aspectoFoto: number = ASPECTO_FOTO,
  aspectoVista: number = ASPECTO_VISTA,
): number {
  if (!(aspectoFoto > 0) || !(aspectoVista > 0)) return MARGEN_FOTO_MINIMO;
  return Math.max(MARGEN_FOTO_MINIMO, (1 - Math.min(1, aspectoFoto / aspectoVista)) / 2);
}

// El rostro que llena el óvalo: con su margen de cabello ocupa todo el alto de la guía.
export function rostroIdeal(margenCabello: number): { cy: number; alto: number } {
  const alto = OVALO_FRENTE.alto / (1 + margenCabello);
  const arriba = OVALO_FRENTE.cy - OVALO_FRENTE.alto / 2;
  return { alto, cy: arriba + margenCabello * alto + alto / 2 };
}

// Dónde debe caer el centro de la cara a lo ancho. De lado sin saber aún hacia dónde mira la nariz
// no hay un centro: vale todo lo que iría de un lado al otro.
export function franjaCentroX(
  pose: PoseEscaneo,
  lado: LadoPerfil | null,
  tolerancia: number,
): { minimo: number; maximo: number } {
  const mitad = tolerancia / 2;
  const izquierda = CENTRO_ROSTRO_SILUETA_X;
  const derecha = 1 - CENTRO_ROSTRO_SILUETA_X;
  if (pose === 'frente')
    return { minimo: OVALO_FRENTE.cx - mitad, maximo: OVALO_FRENTE.cx + mitad };
  if (lado === 'izquierda') return { minimo: izquierda - mitad, maximo: izquierda + mitad };
  if (lado === 'derecha') return { minimo: derecha - mitad, maximo: derecha + mitad };
  return { minimo: izquierda - mitad, maximo: derecha + mitad };
}

export interface RostroEnVista {
  cx: number;
  cy: number;
  // Alto y ancho del recuadro del detector; el ancho puede faltar.
  alto: number;
  ancho: number | null;
}

export interface ReglasEncuadre {
  // Cuánto puede moverse el centro (ancho total de la zona): de frente, a lo ancho y a lo alto.
  zonaCentral: number;
  // De lado, a lo ancho.
  zonaCentralLado: number;
  // Margen sobre la cara para el cabello, proporcional a su alto.
  margenCabello: number;
  // Parte del ancho del recuadro que puede salirse a cada costado (el detector incluye fondo).
  toleranciaCostado: number;
  // De lado, espacio mínimo tras la cara para la nuca (fracción del ancho).
  espacioNuca: number;
  // Margen del centro a lo alto, hacia cada lado; sin él, la mitad de `zonaCentral`.
  margenAlto?: number;
}

// Sitio libre, dentro de la franja que sale en la foto, a cada costado de la cara ya descontada la
// tolerancia del recuadro. Negativo = se sale.
export function espaciosLibres(
  cx: number,
  ancho: number,
  toleranciaCostado: number,
): { util: number; izquierda: number; derecha: number } {
  const margen = margenLateralFoto();
  const util = ancho * Math.max(0, 1 - 2 * toleranciaCostado);
  return { util, izquierda: cx - util / 2 - margen, derecha: 1 - margen - (cx + util / 2) };
}

export type FallaEncuadre = 'alejar' | 'cabello' | 'centrar';

const HOLGURA_DECIMAL = 1e-9;

// Qué falta para que la cara quepa en la guía y en la foto; null si ya cabe. Se comprueba el centro
// y después los bordes: cabello, mentón, costados y nuca.
export function fallaDeEncuadre(
  rostro: RostroEnVista,
  pose: PoseEscaneo,
  lado: LadoPerfil | null,
  reglas: ReglasEncuadre,
): FallaEncuadre | null {
  const { cx, cy, alto, ancho } = rostro;
  const ideal = rostroIdeal(reglas.margenCabello);
  const enX = franjaCentroX(
    pose,
    lado,
    pose === 'frente' ? reglas.zonaCentral : reglas.zonaCentralLado,
  );
  const margenAlto = reglas.margenAlto ?? reglas.zonaCentral / 2;
  if (
    Math.abs(cy - ideal.cy) > margenAlto + HOLGURA_DECIMAL ||
    cx < enX.minimo - HOLGURA_DECIMAL ||
    cx > enX.maximo + HOLGURA_DECIMAL
  ) {
    return 'centrar';
  }
  if (cy - alto / 2 - reglas.margenCabello * alto < -HOLGURA_DECIMAL) return 'cabello';
  // Mentón fuera: si en el sitio ideal cabría, el problema es la posición; si no, la distancia.
  if (cy + alto / 2 > 1 + HOLGURA_DECIMAL) {
    const cabria = ideal.cy + alto / 2 <= 1 && ideal.cy - (0.5 + reglas.margenCabello) * alto >= 0;
    return cabria ? 'centrar' : 'alejar';
  }
  if (ancho === null) return null;

  const margen = margenLateralFoto();
  const {
    util,
    izquierda: libreIzquierda,
    derecha: libreDerecha,
  } = espaciosLibres(cx, ancho, reglas.toleranciaCostado);
  const atras = pose === 'perfil' && lado !== null ? reglas.espacioNuca : 0;
  // Ni centrada cabría (con su nuca): hay que alejarse.
  if (util + atras > 1 - 2 * margen + HOLGURA_DECIMAL) return 'alejar';
  // Mirando a la izquierda la nuca queda a la derecha, y al revés.
  const minimoIzquierda = lado === 'derecha' ? atras : 0;
  const minimoDerecha = lado === 'izquierda' ? atras : 0;
  if (
    libreIzquierda < minimoIzquierda - HOLGURA_DECIMAL ||
    libreDerecha < minimoDerecha - HOLGURA_DECIMAL
  ) {
    return 'centrar';
  }
  return null;
}
