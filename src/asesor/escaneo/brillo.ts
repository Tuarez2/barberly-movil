// Medición de luz del escaneo guiado (D-103, RN-27): de un fotograma solo sale UN número, el
// brillo medio dentro del óvalo. El fotograma no se copia, no se guarda ni se envía: se leen unos
// cientos de bytes de su plano de luminancia y se descarta. `brilloDelOvalo` corre en el hilo de
// la cámara (worklet), por eso solo usa lo que recibe y constantes locales.

// Fracción del cuadro (con el teléfono en vertical) que cubre el óvalo guía: coincide con el óvalo
// de 190×260 sobre el visor de la pantalla del asesor.
export const OVALO_FRACCION = { ancho: 0.5, alto: 0.5 } as const;

// Puntos por lado de la rejilla de muestreo: ~600 bytes dentro del óvalo, sin recorrer el cuadro.
export const MUESTRAS_POR_LADO = 28;

// Veces por segundo que se mide la luz (el resto de los cuadros se descartan sin leerse).
export const MEDICIONES_POR_SEGUNDO = 2;

// Respaldo con la exposición automática de la cámara: ISO alto o exposición larga = poca luz.
export const RESPALDO_EXPOSICION = { isoBajaDesde: 1600, duracionBajaDesde: 1 / 15 } as const;

// Una medición más vieja que esto se considera perdida (la cámara dejó de entregar cuadros).
export const BRILLO_CADUCA_MS = 2500;

// El detector entrega un resultado por cuadro: un rostro sin novedades en este tiempo está congelado.
export const ROSTRO_CADUCA_MS = 1000;

// El respaldo de exposición se lee cada 500 ms.
export const RESPALDO_CADUCA_MS = 2000;

// Brillo medio (0–255) de la luminancia dentro de la elipse centrada. `luminancia` es el plano Y
// del cuadro, `bytesPorFila` su zancada. La cámara frontal entrega el cuadro girado (más ancho que
// alto) con el teléfono en vertical: en ese caso los ejes del óvalo se intercambian.
export function brilloDelOvalo(
  luminancia: Uint8Array,
  ancho: number,
  alto: number,
  bytesPorFila: number,
): number | null {
  'worklet';
  if (ancho <= 0 || alto <= 0 || bytesPorFila < ancho) return null;
  const rotado = ancho > alto;
  // Mismas fracciones que OVALO_FRACCION y MUESTRAS_POR_LADO, escritas aquí porque un worklet solo
  // lleva consigo lo que usa: con el cuadro girado, el alto del óvalo cae sobre el ancho del cuadro.
  const fraccionAncho = 0.5;
  const fraccionAlto = 0.5;
  const lado = 28;
  const semiX = ((rotado ? fraccionAlto : fraccionAncho) / 2) * ancho;
  const semiY = ((rotado ? fraccionAncho : fraccionAlto) / 2) * alto;
  let suma = 0;
  let cuenta = 0;
  for (let i = 0; i < lado; i++) {
    const v = (i + 0.5) / lado; // 0..1 sobre la caja del óvalo
    const dy = (v - 0.5) * 2; // -1..1
    for (let j = 0; j < lado; j++) {
      const u = (j + 0.5) / lado;
      const dx = (u - 0.5) * 2;
      if (dx * dx + dy * dy > 1) continue; // fuera de la elipse
      const x = Math.floor(ancho / 2 + dx * semiX);
      const y = Math.floor(alto / 2 + dy * semiY);
      const indice = y * bytesPorFila + x;
      if (indice < 0 || indice >= luminancia.length) continue;
      suma += luminancia[indice] ?? 0;
      cuenta += 1;
    }
  }
  return cuenta === 0 ? null : suma / cuenta;
}

// Respaldo sin leer píxeles: ISO y duración de exposición que reporta el controlador. Las cámaras
// que no exponen estos valores devuelven 0: sin dato no se asume que hay luz.
export function luzDeExposicion(iso: number, duracion: number): 'suficiente' | 'baja' | null {
  if (!(iso > 0) || !(duracion > 0)) return null;
  if (
    iso >= RESPALDO_EXPOSICION.isoBajaDesde ||
    duracion >= RESPALDO_EXPOSICION.duracionBajaDesde
  ) {
    return 'baja';
  }
  return 'suficiente';
}
