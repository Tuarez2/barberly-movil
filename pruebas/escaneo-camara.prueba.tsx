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

const mockCapturar = jest.fn();
const mockMoverFalla = { activo: false };
const mockBorrados: string[] = [];
const mockMovidos: { de: string; a: string }[] = [];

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
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///data/user/0/app.barlis/cache/' } },
  File: class {
    uri: string;
    exists = true;
    constructor(uri: string) {
      this.uri = uri;
    }
    move(destino: { uri: string }) {
      if (mockMoverFalla.activo) throw new Error('no se pudo mover');
      const nombre = this.uri.split('/').pop() ?? '';
      mockMovidos.push({ de: this.uri, a: `${destino.uri}${nombre}` });
      this.uri = `${destino.uri}${nombre}`;
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarNivelCamara();
  mockCamara.props = null;
  mockBorrados.length = 0;
  mockMovidos.length = 0;
  mockMoverFalla.activo = false;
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

describe('T10.75: temporal de la foto de la cámara (RN-27)', () => {
  it('mueve la foto de la carpeta temporal del sistema a la caché de la app', async () => {
    mockCapturar.mockResolvedValue({ filePath: '/data/data/app.barlis/tmp/VisionCamera_1.jpg' });
    const ref = await montar();

    const foto = await ref.current?.tomarFoto();

    expect(mockMovidos).toEqual([
      {
        de: 'file:///data/data/app.barlis/tmp/VisionCamera_1.jpg',
        a: 'file:///data/user/0/app.barlis/cache/VisionCamera_1.jpg',
      },
    ]);
    expect(foto?.uri).toBe('file:///data/user/0/app.barlis/cache/VisionCamera_1.jpg');
    // Y desde ahí `borrarTemporales` sí la reconoce y la borra.
    borrarTemporales([foto?.uri ?? '']);
    expect(mockBorrados).toEqual(['file:///data/user/0/app.barlis/cache/VisionCamera_1.jpg']);
  });

  it('si no se puede mover borra el original en el acto y falla la captura', async () => {
    mockMoverFalla.activo = true;
    mockCapturar.mockResolvedValue({ filePath: '/private/tmp/VisionCamera_2.jpg' });
    const ref = await montar();

    await expect(ref.current?.tomarFoto()).rejects.toThrow('no se pudo mover');

    expect(mockBorrados).toEqual(['file:///private/tmp/VisionCamera_2.jpg']);
  });

  it('pasa el flash solo con la trasera y sin ubicación', async () => {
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
