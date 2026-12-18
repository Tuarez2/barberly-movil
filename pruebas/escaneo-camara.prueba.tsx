// T10.75: la foto de la cámara de escaneo cae en la caché de la app, donde `borrarTemporales` la
// borra (RN-27). vision-camera la escribe en la carpeta temporal del sistema, que no siempre es esa.
import { act, render } from '@testing-library/react-native';
import { createRef } from 'react';

import {
  CamaraEscaneo,
  type CamaraEscaneoRef,
  reiniciarNivelCamara,
} from '@/asesor/escaneo/camara-escaneo';
import { borrarTemporales } from '@/api/asesor';

import { sistema, URI_CACHE } from './archivos-simulados';

const mockCapturar = jest.fn();

const mockCamara = {
  props: null as null | { outputs: unknown[]; onError: (error: Error) => void },
  opcionesFoto: null as null | { targetResolution: unknown },
  opcionesAnalisis: null as null | { targetResolution: unknown },
};

jest.mock('react-native-vision-camera', () => ({
  Camera: (props: { outputs: unknown[]; onError: (error: Error) => void }) => {
    mockCamara.props = props;
    return null;
  },
  CommonResolutions: {
    VGA_4_3: { width: 480, height: 640 },
    HD_16_9: { width: 720, height: 1280 },
  },
  useCameraDevice: () => ({ id: 'frontal' }),
  usePhotoOutput: (opciones: { targetResolution: unknown }) => {
    mockCamara.opcionesFoto = opciones;
    return { tipo: 'foto', capturePhotoToFile: (...args: unknown[]) => mockCapturar(...args) };
  },
  useFrameOutput: (opciones: { targetResolution: unknown }) => {
    mockCamara.opcionesAnalisis = opciones;
    return { tipo: 'analisis' };
  },
}));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetector: () => ({ detectFaces: () => [] }),
}));
jest.mock('expo-file-system', () => require('./archivos-simulados').modulo);

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarNivelCamara();
  mockCamara.props = null;
  sistema.reiniciar();
});

const alSinAnalisis = jest.fn();

async function montar(opciones: { escaneo?: boolean; lado?: 'front' | 'back' } = {}) {
  const ref = createRef<CamaraEscaneoRef>();
  await render(
    <CamaraEscaneo
      ref={ref}
      accessibilityLabel="cámara"
      alDetener={() => undefined}
      alIniciar={() => undefined}
      alSinAnalisis={alSinAnalisis}
      escaneo={opciones.escaneo ?? false}
      flash="off"
      lado={opciones.lado ?? 'front'}
    />,
  );
  return ref;
}

const TMP = '/data/data/app.barlis/tmp/VisionCamera_1.jpg';
const TMP_URI = `file://${TMP}`;
const NOMBRE_UNICO = /^file:\/\/\/data\/user\/0\/app\.barlis\/cache\/asesor-\d+-[a-z0-9]+\.jpg$/;

describe('T10.75/T10.78: temporal de la foto de la cámara (RN-27)', () => {
  it('mueve la foto a la caché con nombre único y espera a que termine', async () => {
    sistema.archivos.add(TMP_URI);
    mockCapturar.mockResolvedValue({ filePath: TMP });
    const ref = await montar();

    const foto = await ref.current?.tomarFoto();

    // La URI devuelta apunta a la caché, con nombre propio (no el de la librería) y ya existe.
    expect(foto?.uri).toMatch(NOMBRE_UNICO);
    expect(foto?.uri.startsWith(URI_CACHE)).toBe(true);
    expect(foto?.uri).not.toContain('VisionCamera');
    expect(sistema.archivos.has(foto?.uri ?? '')).toBe(true);
    // El original ya no está en la carpeta temporal del sistema.
    expect(sistema.archivos.has(TMP_URI)).toBe(false);
    // Y desde la caché `borrarTemporales` sí la reconoce y la borra.
    borrarTemporales([foto?.uri ?? '']);
    expect(sistema.archivos.size).toBe(0);
  });

  it('dos fotos seguidas con el mismo nombre de origen no chocan', async () => {
    mockCapturar.mockResolvedValue({ filePath: TMP });
    const ref = await montar();
    sistema.archivos.add(TMP_URI);
    const primera = await ref.current?.tomarFoto();
    // La librería reutiliza el mismo nombre de archivo temporal.
    sistema.archivos.add(TMP_URI);
    const segunda = await ref.current?.tomarFoto();

    expect(primera?.uri).toMatch(NOMBRE_UNICO);
    expect(segunda?.uri).toMatch(NOMBRE_UNICO);
    expect(segunda?.uri).not.toBe(primera?.uri);
    expect(sistema.archivos.size).toBe(2);
  });

  it('si el destino ya existe, la captura falla limpia y la foto anterior queda intacta', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    const azar = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    mockCapturar.mockResolvedValue({ filePath: TMP });
    const ref = await montar();
    sistema.archivos.add(TMP_URI);
    const primera = await ref.current?.tomarFoto();
    sistema.archivos.add(TMP_URI);

    await expect(ref.current?.tomarFoto()).rejects.toThrow('Destination already exists');

    // El original se borró en el acto y no queda nada fuera de la caché.
    expect(sistema.archivos.has(TMP_URI)).toBe(false);
    expect([...sistema.archivos]).toEqual([primera?.uri]);
    reloj.mockRestore();
    azar.mockRestore();
  });

  it('si no se puede mover borra el original en el acto y la captura falla sin dejar rastro', async () => {
    sistema.archivos.add(TMP_URI);
    sistema.fallarMover = true;
    mockCapturar.mockResolvedValue({ filePath: TMP });
    const ref = await montar();

    await expect(ref.current?.tomarFoto()).rejects.toThrow('disco lleno');

    expect(sistema.borrados).toEqual([TMP_URI]);
    expect(sistema.archivos.size).toBe(0);
  });

  it('si el original ya no existe, no intenta borrarlo y rechaza con el error del movimiento', async () => {
    // El original no está (otro proceso lo borró): `delete` no se llama y no se enmascara el error.
    sistema.fallarMover = true;
    mockCapturar.mockResolvedValue({ filePath: TMP });
    const ref = await montar();

    await expect(ref.current?.tomarFoto()).rejects.toThrow('disco lleno');
    expect(sistema.borrados).toEqual([]);
  });

  it('pasa el flash solo con la trasera y sin ubicación', async () => {
    sistema.archivos.add('file:///tmp/VisionCamera_3.jpg');
    mockCapturar.mockResolvedValue({ filePath: '/tmp/VisionCamera_3.jpg' });
    const ref = await montar();
    await ref.current?.tomarFoto();
    expect(mockCapturar).toHaveBeenCalledWith({ flashMode: 'off' }, {});
  });
});

describe('T10.77: un análisis, resoluciones moderadas y respaldo en niveles (D-103)', () => {
  const error = new Error('No supported surface combination is found for camera device - Id : 1.');
  const fallar = (mensaje = error) => act(async () => mockCamara.props?.onError(mensaje));

  it('nivel 0: foto de ~1280×720 y un solo análisis (detector y luz) junto a la foto', async () => {
    await montar({ escaneo: true });

    expect(mockCamara.opcionesFoto?.targetResolution).toEqual({ width: 720, height: 1280 });
    expect(mockCamara.opcionesAnalisis?.targetResolution).toEqual({ width: 480, height: 640 });
    expect(mockCamara.props?.outputs).toHaveLength(2);
    expect(mockCamara.props?.outputs[1]).toEqual({ tipo: 'analisis' });
  });

  it('sin escaneo (o con la trasera) solo se conecta la foto', async () => {
    await montar({ escaneo: false });
    expect(mockCamara.props?.outputs).toHaveLength(1);
    await montar({ escaneo: true, lado: 'back' });
    expect(mockCamara.props?.outputs).toHaveLength(1);
  });

  it('si la cámara rechaza la combinación baja al nivel 1 (análisis más liviano) sin avisar todavía', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await montar({ escaneo: true });

    await fallar();

    expect(mockCamara.props?.outputs).toHaveLength(2);
    expect(mockCamara.opcionesAnalisis?.targetResolution).toEqual({ width: 240, height: 320 });
    expect(alSinAnalisis).not.toHaveBeenCalled();
    // El error de la combinación no sale a la consola (no hay «error rojo»).
    expect(consola).not.toHaveBeenCalled();
  });

  it('si tampoco acepta el nivel 1 quita el análisis y avisa para pasar al modo manual', async () => {
    await montar({ escaneo: true });

    await fallar();
    await fallar();

    expect(mockCamara.props?.outputs).toHaveLength(1);
    expect(alSinAnalisis).toHaveBeenCalledTimes(1);
  });

  it('el nivel alcanzado se recuerda: la siguiente apertura ya va sin análisis y sin volver a fallar', async () => {
    await montar({ escaneo: true });
    await fallar();
    await fallar();
    alSinAnalisis.mockClear();

    await montar({ escaneo: true });

    expect(mockCamara.props?.outputs).toHaveLength(1);
    expect(alSinAnalisis).toHaveBeenCalledTimes(1);
  });

  it('un error sin análisis conectado (manual o trasera) no baja el nivel', async () => {
    await montar({ escaneo: false });
    await fallar();
    await montar({ escaneo: true, lado: 'back' });
    await fallar();
    await montar({ escaneo: true });
    expect(mockCamara.opcionesAnalisis?.targetResolution).toEqual({ width: 480, height: 640 });
    expect(alSinAnalisis).not.toHaveBeenCalled();
  });
});
