// Lecturas del escaneo guiado fuera del render de la cámara (D-103). El detector y la medición de
// luz publican números aquí; la pantalla los lee con `useLecturas` o por un temporizador, así la
// vista de la cámara no se vuelve a renderizar con cada fotograma (la librería recrea sus salidas
// cuando el padre se renderiza). Solo números: ni rostros nativos ni fotogramas ni fotos (RN-27).
import { useSyncExternalStore } from 'react';

import { BRILLO_CADUCA_MS, luzDeExposicion, RESPALDO_CADUCA_MS, ROSTRO_CADUCA_MS } from './brillo';
import type { LecturaEscaneo } from './logica';
import {
  type CajaVista,
  cajaAVista,
  centroDeCaja,
  type CuadroRostro,
  type OrientacionCuadro,
} from './vista';

export interface LecturasCrudas {
  rostros: number;
  yaw: number | null;
  pitch: number | null;
  roll: number | null;
  // Centro y alto del rostro como fracción de la VISTA PREVIA (ya convertidos, ver vista.ts).
  centroX: number | null;
  centroY: number | null;
  tamano: number | null;
  // Recuadro del rostro en la vista previa (fracciones): para el encaje en la guía y la depuración.
  vistaX: number | null;
  vistaY: number | null;
  vistaAncho: number | null;
  vistaAlto: number | null;
  // Dónde queda la nariz respecto al centro de la cara en la vista, como fracción del ancho de la
  // cara: negativo = hacia la izquierda de la pantalla. null si el detector no la entrega.
  narizDesvio: number | null;
  // Para el panel de desarrollo: la caja tal como la entrega el detector.
  cajaX: number | null;
  cajaY: number | null;
  cajaAncho: number | null;
  cajaAlto: number | null;
  cuadroAncho: number | null;
  cuadroAlto: number | null;
  cuadroOrientacion: OrientacionCuadro | null;
  cuadroEspejo: boolean | null;
  brillo: number | null;
  brilloEn: number;
  iso: number;
  exposicion: number;
  luzRespaldo: LecturaEscaneo['luzRespaldo'];
  exposicionEn: number;
  rostrosEn: number;
}

// Forma mínima de lo que se copia de cada rostro del detector (los objetos nativos no se retienen).
export interface RostroDetectado {
  yawAngle: number;
  pitchAngle: number;
  rollAngle: number;
  bounds: { x: number; y: number; width: number; height: number };
  frameWidth: number;
  frameHeight: number;
  // `Frame.orientation` e `isMirrored` del cuadro (T10.82); sin ellos se asume derecho y sin espejo.
  orientacion?: OrientacionCuadro;
  espejo?: boolean;
  // Base de la nariz en el sistema del cuadro (T10.83); sin ella el lado del giro sale del yaw.
  narizX?: number;
  narizY?: number;
}

const VACIAS: LecturasCrudas = {
  rostros: 0,
  yaw: null,
  pitch: null,
  roll: null,
  centroX: null,
  centroY: null,
  tamano: null,
  vistaX: null,
  vistaY: null,
  vistaAncho: null,
  vistaAlto: null,
  narizDesvio: null,
  cajaX: null,
  cajaY: null,
  cajaAncho: null,
  cajaAlto: null,
  cuadroAncho: null,
  cuadroAlto: null,
  cuadroOrientacion: null,
  cuadroEspejo: null,
  brillo: null,
  brilloEn: 0,
  iso: 0,
  exposicion: 0,
  luzRespaldo: null,
  exposicionEn: 0,
  rostrosEn: 0,
};

let actuales: LecturasCrudas = VACIAS;
const oyentes = new Set<() => void>();

function cambiar(cambios: Partial<LecturasCrudas>) {
  actuales = { ...actuales, ...cambios };
  for (const oyente of oyentes) oyente();
}

export function leerLecturas(): LecturasCrudas {
  return actuales;
}

export function limpiarLecturas() {
  actuales = VACIAS;
  for (const oyente of oyentes) oyente();
}

// Copia los números del primer rostro en el momento (los rostros son objetos nativos de la
// librería) y los pasa a fracciones del cuadro.
export function publicarRostros(rostros: readonly RostroDetectado[], ahora = Date.now()) {
  const primero = rostros[0];
  if (!primero) {
    cambiar({
      rostros: 0,
      yaw: null,
      pitch: null,
      roll: null,
      centroX: null,
      centroY: null,
      tamano: null,
      vistaX: null,
      vistaY: null,
      vistaAncho: null,
      vistaAlto: null,
      narizDesvio: null,
      cajaX: null,
      cajaY: null,
      cajaAncho: null,
      cajaAlto: null,
      rostrosEn: ahora,
    });
    return;
  }
  const caja = {
    x: primero.bounds.x,
    y: primero.bounds.y,
    width: primero.bounds.width,
    height: primero.bounds.height,
  };
  const ancho = primero.frameWidth;
  const alto = primero.frameHeight;
  const orientacion = primero.orientacion ?? 'up';
  const espejo = primero.espejo ?? false;
  // La caja del detector está en el sistema del cuadro: se convierte a la vista previa (vista.ts).
  const enVista = cajaAVista(caja, { ancho, alto, orientacion, espejo });
  const centro = enVista ? centroDeCaja(enVista) : { centroX: null, centroY: null };
  cambiar({
    rostros: rostros.length,
    yaw: primero.yawAngle,
    pitch: primero.pitchAngle,
    roll: primero.rollAngle,
    ...centro,
    tamano: enVista ? enVista.alto : null,
    vistaX: enVista ? enVista.x : null,
    vistaY: enVista ? enVista.y : null,
    vistaAncho: enVista ? enVista.ancho : null,
    vistaAlto: enVista ? enVista.alto : null,
    narizDesvio: desvioDeNariz(primero, enVista, { ancho, alto, orientacion, espejo }),
    cajaX: caja.x,
    cajaY: caja.y,
    cajaAncho: caja.width,
    cajaAlto: caja.height,
    cuadroAncho: ancho,
    cuadroAlto: alto,
    cuadroOrientacion: orientacion,
    cuadroEspejo: espejo,
    rostrosEn: ahora,
  });
}

// Solo desarrollo: medidas de la última foto de la cámara y lo que se veía del rostro al dispararla,
// para calibrar el encuadre desde el panel (D-136). Solo números en memoria; ni la foto ni su ruta se
// guardan, y nada de esto se registra (RN-27).
export interface RostroAlDisparar {
  yaw: number | null;
  tamano: number | null;
  centroX: number | null;
  centroY: number | null;
  anchoCara: number | null;
  narizDesvio: number | null;
  trasera: boolean;
}

export interface MedidaFoto {
  ancho: number;
  alto: number;
  rostro: RostroAlDisparar | null;
}

export function rostroAlDisparar(trasera: boolean, ahora = Date.now()): RostroAlDisparar | null {
  if (!__DEV__) return null;
  const lectura = aLecturaEscaneo(leerLecturas(), ahora);
  return {
    yaw: lectura.yaw,
    tamano: lectura.tamano,
    centroX: lectura.centroX,
    centroY: lectura.centroY,
    anchoCara: lectura.anchoCara ?? null,
    narizDesvio: lectura.narizDesvio ?? null,
    trasera,
  };
}

let medidaFoto: MedidaFoto | null = null;

export function publicarMedidaFoto(
  ancho: number,
  alto: number,
  rostro: RostroAlDisparar | null = null,
) {
  if (!__DEV__ || !(ancho > 0) || !(alto > 0)) return;
  medidaFoto = { ancho, alto, rostro };
  for (const oyente of oyentes) oyente();
}

export function leerMedidaFoto(): MedidaFoto | null {
  return medidaFoto;
}

export function publicarBrillo(brillo: number | null, ahora = Date.now()) {
  cambiar({ brillo, brilloEn: ahora });
}

export function publicarExposicion(iso: number, exposicion: number, ahora = Date.now()) {
  cambiar({
    iso,
    exposicion,
    luzRespaldo: luzDeExposicion(iso, exposicion),
    exposicionEn: ahora,
  });
}

// Lo que consume la lógica pura. Una lectura vieja se descarta: si la cámara dejó de entregar
// cuadros, no queda un rostro congelado que parezca estable; vale el respaldo de exposición si está
// vigente y, sin él, no se dispara.
// Posición de la nariz respecto al centro de la cara en la vista previa, como fracción del ancho de
// la cara (convertida igual que la caja: orientación, espejo y recorte). null si falta la nariz.
function desvioDeNariz(
  rostro: RostroDetectado,
  enVista: CajaVista | null,
  cuadro: CuadroRostro,
): number | null {
  if (!enVista || enVista.ancho <= 0) return null;
  if (typeof rostro.narizX !== 'number' || typeof rostro.narizY !== 'number') return null;
  const punto = cajaAVista({ x: rostro.narizX, y: rostro.narizY, width: 0, height: 0 }, cuadro);
  if (!punto) return null;
  return (punto.x - (enVista.x + enVista.ancho / 2)) / enVista.ancho;
}

export function aLecturaEscaneo(lecturas: LecturasCrudas, ahora = Date.now()): LecturaEscaneo {
  const brilloVigente =
    lecturas.brillo !== null && ahora - lecturas.brilloEn <= BRILLO_CADUCA_MS
      ? lecturas.brillo
      : null;
  const rostroVigente = ahora - lecturas.rostrosEn <= ROSTRO_CADUCA_MS;
  const respaldoVigente = ahora - lecturas.exposicionEn <= RESPALDO_CADUCA_MS;
  return {
    rostros: rostroVigente ? lecturas.rostros : 0,
    yaw: rostroVigente ? lecturas.yaw : null,
    centroX: rostroVigente ? lecturas.centroX : null,
    centroY: rostroVigente ? lecturas.centroY : null,
    tamano: rostroVigente ? lecturas.tamano : null,
    anchoCara: rostroVigente ? lecturas.vistaAncho : null,
    inclinacion: rostroVigente ? lecturas.roll : null,
    narizDesvio: rostroVigente ? lecturas.narizDesvio : null,
    brillo: brilloVigente,
    luzRespaldo: respaldoVigente ? lecturas.luzRespaldo : null,
  };
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function useLecturas(): LecturasCrudas {
  return useSyncExternalStore(suscribir, leerLecturas, leerLecturas);
}

export function useMedidaFoto(): MedidaFoto | null {
  return useSyncExternalStore(suscribir, leerMedidaFoto, leerMedidaFoto);
}
