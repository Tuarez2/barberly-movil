// T10.75: la foto de la cámara de escaneo cae en la caché de la app, donde `borrarTemporales` la
// borra (RN-27). vision-camera la escribe en la carpeta temporal del sistema, que no siempre es esa.
import { render } from '@testing-library/react-native';
import { createRef } from 'react';

import { CamaraEscaneo, type CamaraEscaneoRef } from '@/asesor/escaneo/camara-escaneo';
import { borrarTemporales } from '@/api/asesor';

const mockCapturar = jest.fn();
const mockMoverFalla = { activo: false };
const mockBorrados: string[] = [];
const mockMovidos: { de: string; a: string }[] = [];

jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  CommonResolutions: { VGA_4_3: { width: 480, height: 640 } },
  useCameraDevice: () => ({ id: 'frontal' }),
  usePhotoOutput: () => ({ capturePhotoToFile: (...args: unknown[]) => mockCapturar(...args) }),
  useFrameOutput: () => ({}),
}));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetectorOutput: () => ({}),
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
  mockBorrados.length = 0;
  mockMovidos.length = 0;
  mockMoverFalla.activo = false;
});

async function montar() {
  const ref = createRef<CamaraEscaneoRef>();
  await render(
    <CamaraEscaneo
      ref={ref}
      accessibilityLabel="cámara"
      alDetener={() => undefined}
      alIniciar={() => undefined}
      escaneo={false}
      flash="off"
      lado="front"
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
