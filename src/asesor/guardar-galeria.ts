// Guardado explícito de una imagen en la galería del teléfono (D-72, IA-10, RN-27; también el QR
// del barbero, D-109): pide permiso de solo escritura al tocar, escribe un archivo en Paths.cache,
// crea el asset con expo-media-library y borra el archivo temporal siempre en finally.
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

import { borrarTemporales } from '@/api/asesor';
import { generarUuid } from '@/utilidades/uuid';

export type ResultadoGuardarGaleria = 'guardada' | 'sin-permiso';

function extensionDeMime(tipoMime: string): 'png' | 'jpg' {
  return tipoMime.toLowerCase().includes('png') ? 'png' : 'jpg';
}

// Escribe una imagen en base64 dentro de la caché temporal y devuelve su URI file://.
export async function escribirImagenTemporal(
  base64: string,
  tipoMime: string,
  prefijo = 'barlis-pruebatelo',
): Promise<string> {
  const nombre = `${prefijo}-${generarUuid()}.${extensionDeMime(tipoMime)}`;
  const archivo = new File(Paths.cache, nombre);
  await archivo.write(base64, { encoding: 'base64' });
  return archivo.uri;
}

// `obtenerBase64` se llama solo con el permiso concedido: sin él no se genera ninguna imagen.
export async function guardarImagenEnGaleria(
  prefijo: string,
  tipoMime: string,
  obtenerBase64: () => Promise<string>,
): Promise<ResultadoGuardarGaleria> {
  const permiso = await MediaLibrary.requestPermissionsAsync(true);
  if (!permiso.granted) return 'sin-permiso';

  let uriTemporal: string | null = null;
  try {
    uriTemporal = await escribirImagenTemporal(await obtenerBase64(), tipoMime, prefijo);
    await MediaLibrary.Asset.create(uriTemporal);
    return 'guardada';
  } finally {
    if (uriTemporal) borrarTemporales([uriTemporal]);
  }
}

export function guardarSimulacionEnGaleria(
  base64: string,
  tipoMime: string,
): Promise<ResultadoGuardarGaleria> {
  return guardarImagenEnGaleria('barlis-pruebatelo', tipoMime, async () => base64);
}
