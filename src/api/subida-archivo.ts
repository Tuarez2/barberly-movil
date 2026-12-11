// Punto unico para armar FormData multipart de imagenes (asesor, Pruebatelo y foto de referencia).
// En Expo SDK 58 el runtime "winter" instala `expo/fetch` como `fetch` global, cuyo serializador
// (`convertFormDataAsync`) rechaza el objeto `{ uri, name, type }` del fetch clasico de React Native
// con `Unsupported FormDataPart implementation`. Acepta instancias con `bytes()` (como `File` de
// `expo-file-system` para archivos locales, o un objeto en memoria para URIs `data:` de Pruebatelo,
// que por RN-27 nunca se escriben a disco).
import { File } from 'expo-file-system';

export interface ArchivoEnMemoria {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  bytes: () => Promise<Uint8Array>;
}

export type ArchivoSubida = File | ArchivoEnMemoria;

const PATRON_DATA_URI = /^data:([^;,]+)?;base64,([\s\S]+)$/;

function decodificarBase64(base64: string): Uint8Array {
  const limpio = base64.replace(/\s+/g, '');
  const binario = globalThis.atob(limpio);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

export function crearArchivoSubida(uri: string, nombreArchivo = 'imagen.jpg'): ArchivoSubida {
  if (uri.startsWith('data:')) {
    const coincidencia = PATRON_DATA_URI.exec(uri);
    if (!coincidencia?.[2]) {
      throw new Error('Imagen en memoria invalida');
    }
    const tipoMime = coincidencia[1] ?? 'image/jpeg';
    const datos = decodificarBase64(coincidencia[2]);
    return {
      name: nombreArchivo,
      type: tipoMime,
      size: datos.byteLength,
      bytes: () => Promise.resolve(datos),
    };
  }
  return new File(uri);
}

// D-76: el análisis recibe de 1 a 3 fotos, cada una en su campo (frente, perfil, nuca).
export function crearFormularioFotos(
  fotos: readonly { campo: string; uri: string; nombreArchivo: string }[],
): FormData {
  const formulario = new FormData();
  for (const { campo, uri, nombreArchivo } of fotos) {
    formulario.append(campo, crearArchivoSubida(uri, nombreArchivo) as unknown as Blob);
  }
  return formulario;
}

export function crearFormularioImagen(
  uri: string,
  nombreArchivo = 'imagen.jpg',
  campos?: Record<string, string>,
): FormData {
  const formulario = new FormData();
  const archivo = crearArchivoSubida(uri, nombreArchivo);
  // `convertFormDataAsync` de expo/fetch lee `name`, `type` y `await entry.bytes()` en este objeto.
  formulario.append('imagen', archivo as unknown as Blob);
  if (campos) {
    for (const [clave, valor] of Object.entries(campos)) {
      formulario.append(clave, valor);
    }
  }
  return formulario;
}
