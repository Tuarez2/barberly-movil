// Pruebas de subida multipart (SEG-14, RN-27, IA-02, IA-10, RES-14):
// En Expo SDK 58 `expo/fetch` es el fetch global y rechaza `{ uri, name, type }` en FormData con
// `Unsupported FormDataPart implementation`. Todas las subidas pasan por `crearFormularioImagen`:
// - URI local (`file://...`): usa `File` de `expo-file-system` (con `bytes()`, `name`, `type`).
// - URI en memoria (`data:...;base64,...`, Pruébatelo): decodifica bytes en memoria sin tocar disco.
import { File } from 'expo-file-system';

import { consultarEstilo, consultarEstiloApp, generarPruebatelo } from '@/api/asesor';
import { subirFotoReferencia } from '@/api/citas';
import {
  crearArchivoSubida,
  crearFormularioFotos,
  crearFormularioImagen,
} from '@/api/subida-archivo';

const BYTES_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const BASE64_JPEG = btoa(String.fromCharCode(...BYTES_JPEG));
const DATA_URI_JPEG = `data:image/jpeg;base64,${BASE64_JPEG}`;
const URI_LOCAL = 'file:///cache/ImageManipulator/comprimida.jpg';

function bytesATextoLatin1(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
}

function contieneSecuencia(pajar: Uint8Array, aguja: Uint8Array): boolean {
  for (let i = 0; i <= pajar.length - aguja.length; i += 1) {
    let coincide = true;
    for (let j = 0; j < aguja.length; j += 1) {
      if (pajar[i + j] !== aguja[j]) {
        coincide = false;
        break;
      }
    }
    if (coincide) return true;
  }
  return false;
}

const mockConstructorFile = jest.fn();

jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class MockFile {
    readonly uri: string;
    readonly name: string;
    readonly type = 'image/jpeg';
    readonly size = 6;
    constructor(uri: string) {
      mockConstructorFile(uri);
      this.uri = uri;
      this.name = uri.split('/').pop() ?? 'archivo.jpg';
    }
    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
    }
  },
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(),
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  deleteItemAsync: jest.fn(),
}));

const { convertFormDataAsync } = jest.requireActual<{
  convertFormDataAsync: (
    formData: FormData,
    boundary?: string,
  ) => Promise<{ body: Uint8Array; boundary: string }>;
}>('expo/build/winter/fetch/convertFormData');
const { installFormDataPatch } = jest.requireActual<{
  installFormDataPatch: (clase: unknown) => new () => FormData;
}>('expo/build/winter/FormData');
const moduloRnFormData = jest.requireActual<{ default?: unknown }>(
  'react-native/Libraries/Network/FormData',
);
const RNFormData = moduloRnFormData.default ?? moduloRnFormData;
const ExpoFormData = installFormDataPatch(RNFormData);

const fetchSimulado = jest.fn();

function respuestaOk(datos: unknown) {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos }),
  } as Response);
}

describe('subida-archivo: FormData compatible con expo/fetch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('para una URI local usa File de expo-file-system y pasa convertFormDataAsync de expo/fetch', async () => {
    const FormDataOriginal = globalThis.FormData;
    globalThis.FormData = ExpoFormData as unknown as typeof FormData;
    try {
      const formulario = crearFormularioImagen(URI_LOCAL, 'rostro.jpg');
      const archivo = formulario.get('imagen') as unknown;

      expect(mockConstructorFile).toHaveBeenCalledWith(URI_LOCAL);
      expect(archivo).toBeInstanceOf(File);
      expect(typeof (archivo as { bytes?: unknown }).bytes).toBe('function');

      const { body } = await convertFormDataAsync(formulario, '----LimitePrueba');
      const texto = bytesATextoLatin1(body);
      expect(texto).toContain(
        'content-disposition: form-data; name="imagen"; filename="comprimida.jpg"',
      );
      expect(texto).toContain('content-type: image/jpeg');
      expect(contieneSecuencia(body, BYTES_JPEG)).toBe(true);
    } finally {
      globalThis.FormData = FormDataOriginal;
    }
  });

  it('para una URI data: (Pruébatelo, RN-27) arma el archivo en memoria sin tocar disco y pasa convertFormDataAsync', async () => {
    const FormDataOriginal = globalThis.FormData;
    globalThis.FormData = ExpoFormData as unknown as typeof FormData;
    try {
      const formulario = crearFormularioImagen(DATA_URI_JPEG, 'rostro.jpg', {
        estilo: 'fade-bajo',
      });

      expect(mockConstructorFile).not.toHaveBeenCalled();

      const { body } = await convertFormDataAsync(formulario, '----LimitePrueba');
      const texto = bytesATextoLatin1(body);
      expect(texto).toContain(
        'content-disposition: form-data; name="imagen"; filename="rostro.jpg"',
      );
      expect(texto).toContain('content-type: image/jpeg');
      expect(texto).toContain('content-disposition: form-data; name="estilo"\r\n\r\nfade-bajo');
      expect(contieneSecuencia(body, BYTES_JPEG)).toBe(true);
    } finally {
      globalThis.FormData = FormDataOriginal;
    }
  });

  it('rechaza una URI data: malformada', () => {
    expect(() => crearArchivoSubida('data:image/jpeg;sin-base64')).toThrow(
      'Imagen en memoria invalida',
    );
  });

  it('todas las subidas (asesor, Pruébatelo y foto de referencia) anexan objetos con bytes()', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    try {
      fetchSimulado
        .mockReturnValueOnce(respuestaOk({ id: 'c1' }))
        .mockReturnValueOnce(respuestaOk({ id: 'c2' }))
        .mockReturnValueOnce(respuestaOk({ imagen: BASE64_JPEG }))
        .mockReturnValueOnce(respuestaOk({ id: 'cita-1' }));

      // D-76: el análisis lleva un campo por pose (frente, perfil, nuca).
      await consultarEstilo(
        'barberia-1',
        crearFormularioFotos([{ campo: 'frente', uri: URI_LOCAL, nombreArchivo: 'frente.jpg' }]),
      );
      await consultarEstiloApp(
        crearFormularioFotos([
          { campo: 'frente', uri: URI_LOCAL, nombreArchivo: 'frente.jpg' },
          { campo: 'perfil', uri: URI_LOCAL, nombreArchivo: 'perfil.jpg' },
          { campo: 'nuca', uri: URI_LOCAL, nombreArchivo: 'nuca.jpg' },
        ]),
      );
      await generarPruebatelo('fade-bajo', DATA_URI_JPEG);
      await subirFotoReferencia('cita-1', URI_LOCAL);

      const partesFotos = anexar.mock.calls.filter(([campo]) =>
        ['frente', 'perfil', 'nuca'].includes(campo),
      );
      expect(partesFotos.map(([campo]) => campo)).toEqual(['frente', 'frente', 'perfil', 'nuca']);
      const partesImagen = anexar.mock.calls.filter(([campo]) => campo === 'imagen');
      expect(partesImagen).toHaveLength(2);
      for (const [, valor] of [...partesFotos, ...partesImagen]) {
        expect(typeof (valor as { bytes?: unknown }).bytes).toBe('function');
      }
      for (const [, valor] of partesFotos) expect(valor).toBeInstanceOf(File);
      expect(partesImagen[0]?.[1]).not.toBeInstanceOf(File);
      expect(partesImagen[1]?.[1]).toBeInstanceOf(File);
    } finally {
      anexar.mockRestore();
    }
  });
});
