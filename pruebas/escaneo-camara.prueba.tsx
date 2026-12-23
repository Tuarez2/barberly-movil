// T10.75: la foto de la cámara de escaneo cae en la caché de la app, donde `borrarTemporales` la
// borra (RN-27). vision-camera la escribe en la carpeta temporal del sistema, que no siempre es esa.
import { act, render } from '@testing-library/react-native';
import { createRef } from 'react';

import {
  CamaraEscaneo,
  type CamaraEscaneoRef,
  reiniciarNivelCamara,
} from '@/asesor/escaneo/camara-escaneo';
import { leerLecturas, publicarBrillo, publicarRostros } from '@/asesor/escaneo/lecturas';
import { borrarTemporales } from '@/api/asesor';

import { sistema, URI_CACHE } from './archivos-simulados';

const mockCapturar = jest.fn();

const mockCamara = {
  // Lo que expone el controlador de la cámara por la ref (null: todavía no hay controlador).
  controlador: null as null | { device: { id: string } },
  props: null as null | { outputs: unknown[]; onError: (error: Error) => void },
  opcionesFoto: null as null | { targetResolution: unknown },
  opcionesAnalisis: null as null | { targetResolution: unknown },
};

jest.mock('react-native-vision-camera', () => ({
  Camera: ({
    ref,
    ...props
  }: {
    ref?: unknown;
    outputs: unknown[];
    onError: (error: Error) => void;
  }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    mockCamara.props = props;
    React.useImperativeHandle(ref as never, () => ({
      get controller() {
        return mockCamara.controlador ?? undefined;
      },
    }));
    return null;
  },
  CommonResolutions: {
    VGA_4_3: { width: 480, height: 640 },
    HD_16_9: { width: 720, height: 1280 },
  },
  useCameraDevice: (lado: string) => ({ id: lado === 'back' ? 'trasera' : 'frontal' }),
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
  mockCamara.controlador = null;
  sistema.reiniciar();
});

const alSinAnalisis = jest.fn();

async function montar(
  opciones: { escaneo?: boolean; lado?: 'front' | 'back'; alIniciar?: () => void } = {},
) {
  const ref = createRef<CamaraEscaneoRef>();
  await render(
    <CamaraEscaneo
      ref={ref}
      accessibilityLabel="cámara"
      alDetener={() => undefined}
      alIniciar={opciones.alIniciar ?? (() => undefined)}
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

  it('sin escaneo solo se conecta la foto; con escaneo la trasera también conecta el análisis', async () => {
    await montar({ escaneo: false });
    expect(mockCamara.props?.outputs).toHaveLength(1);
    await montar({ escaneo: true, lado: 'back' });
    expect(mockCamara.props?.outputs).toHaveLength(2);
    expect(mockCamara.props?.outputs[1]).toEqual({ tipo: 'analisis' });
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
    expect(alSinAnalisis).toHaveBeenCalledWith('front');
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

  it('un error sin análisis conectado (manual) no baja el nivel', async () => {
    await montar({ escaneo: false });
    await fallar();
    await montar({ escaneo: true });
    expect(mockCamara.opcionesAnalisis?.targetResolution).toEqual({ width: 480, height: 640 });
    expect(alSinAnalisis).not.toHaveBeenCalled();
  });

  it('T10.80: el nivel se lleva por lado: si la frontal agota los niveles, la trasera aún los tiene', async () => {
    await montar({ escaneo: true, lado: 'front' });
    await fallar();
    await fallar();
    expect(alSinAnalisis).toHaveBeenCalledWith('front');
    alSinAnalisis.mockClear();

    await montar({ escaneo: true, lado: 'back' });

    expect(mockCamara.props?.outputs).toHaveLength(2);
    expect(mockCamara.opcionesAnalisis?.targetResolution).toEqual({ width: 480, height: 640 });
    expect(alSinAnalisis).not.toHaveBeenCalled();
    // Y la trasera baja sus propios niveles hasta el modo manual.
    await fallar();
    await fallar();
    expect(mockCamara.props?.outputs).toHaveLength(1);
    expect(alSinAnalisis).toHaveBeenCalledWith('back');
  });
});

describe('T10.80: cámara lista tras cambiar de lado', () => {
  it('avisa «lista» cuando el controlador ya es el del dispositivo, aunque onStarted no se repita', async () => {
    const alIniciar = jest.fn();
    await montar({ lado: 'back', alIniciar });
    // Todavía no hay controlador: no se avisa.
    await act(async () => new Promise((resolver) => setTimeout(resolver, 400)));
    expect(alIniciar).not.toHaveBeenCalled();

    // El controlador es de la otra cámara: tampoco.
    mockCamara.controlador = { device: { id: 'frontal' } };
    await act(async () => new Promise((resolver) => setTimeout(resolver, 400)));
    expect(alIniciar).not.toHaveBeenCalled();

    // Ya es el de la trasera: avisa una sola vez.
    mockCamara.controlador = { device: { id: 'trasera' } };
    await act(async () => new Promise((resolver) => setTimeout(resolver, 400)));
    expect(alIniciar).toHaveBeenCalledTimes(1);
    await act(async () => new Promise((resolver) => setTimeout(resolver, 400)));
    expect(alIniciar).toHaveBeenCalledTimes(1);
  });
});

describe('D-127: al cambiar de cámara no quedan lecturas de la otra', () => {
  it('con el escaneo en marcha, cambiar de lado borra lo que vio la cámara anterior', async () => {
    const vista = (lado: 'front' | 'back') => (
      <CamaraEscaneo
        accessibilityLabel="cámara"
        alDetener={() => undefined}
        alIniciar={() => undefined}
        alSinAnalisis={alSinAnalisis}
        escaneo
        flash="off"
        lado={lado}
      />
    );
    const pantalla = await render(vista('back'));
    publicarRostros([
      {
        yawAngle: 50,
        pitchAngle: 0,
        rollAngle: 0,
        bounds: { x: 375, y: 250, width: 250, height: 500 },
        frameWidth: 1000,
        frameHeight: 1000,
      },
    ]);
    publicarBrillo(130);
    expect(leerLecturas().rostros).toBe(1);

    await pantalla.rerender(vista('front'));

    expect(leerLecturas()).toMatchObject({ rostros: 0, yaw: null, brillo: null });
  });
});
