// D-133: recorte a cabeza y hombros (RN-27). Se simulan la compresión de imágenes, el detector de
// rostro y el sistema de archivos: aquí se prueba la geometría y qué archivos quedan.
import {
  calcularRecorte,
  type CajaRostro,
  estadoDeFoto,
  recortarACabeza,
} from '@/asesor/recortar-foto';

const mockBorrados: string[] = [];
const mockRecortes = jest.fn();
const mockReducciones = jest.fn();
const mockGuardar = jest.fn<Promise<{ uri: string }>, [string]>();
const mockDetectar = jest.fn<{ bounds: unknown }[], [string]>();
const mockCrearDetector = jest.fn();
let mockOriginal = { width: 3000, height: 4000 };

jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    exists = true;
    size = 100_000;
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (fuente: unknown) => {
      let medidas =
        typeof fuente === 'string' ? mockOriginal : (fuente as { width: number; height: number });
      let paso = 'original';
      const contexto = {
        crop: (recorte: { width: number; height: number }) => {
          mockRecortes(recorte);
          medidas = recorte;
          paso = 'recortada';
          return contexto;
        },
        resize: ({ width }: { width: number }) => {
          mockReducciones(paso, width);
          medidas = { width, height: (medidas.height * width) / medidas.width };
          if (paso === 'original') paso = 'reducida';
          return contexto;
        },
        renderAsync: () => {
          const { width, height } = medidas;
          const nombre = paso;
          return Promise.resolve({
            width,
            height,
            saveAsync: () => mockGuardar(nombre),
            release: () => undefined,
          });
        },
        release: () => undefined,
      };
      return contexto;
    },
  },
}));

jest.mock('react-native-vision-camera-face-detector', () => ({
  createImageFaceDetector: (opciones: unknown) => {
    mockCrearDetector(opciones);
    return { detectFaces: (uri: string) => mockDetectar(uri) };
  },
}));

const GALERIA = 'file:///cache/ImagePicker/elegida.jpg';
const REDUCIDA = 'file:///cache/ImageManipulator/reducida.jpg';
const RECORTADA = 'file:///cache/ImageManipulator/recortada.jpg';

// Cara de 300 × 360 en una foto de 3000 × 4000: el recorte mide 945 × 1260.
const rostro = (x: number, y: number, width = 300, height = 360): CajaRostro => ({
  x,
  y,
  width,
  height,
});

// La cabeza y los hombros que pide el recorte quedan dentro, salvo lo que ya no está en la foto.
function cubre(
  recorte: ReturnType<typeof calcularRecorte>,
  cara: CajaRostro,
  ancho = 3000,
  alto = 4000,
) {
  if (!recorte) throw new Error('Sin recorte');
  const { originX, originY, width, height } = recorte;
  expect(originX).toBeGreaterThanOrEqual(0);
  expect(originY).toBeGreaterThanOrEqual(0);
  expect(originX + width).toBeLessThanOrEqual(ancho);
  expect(originY + height).toBeLessThanOrEqual(alto);
  expect(width / height).toBeCloseTo(3 / 4, 2);
  expect(originX).toBeLessThanOrEqual(Math.max(0, cara.x - cara.width));
  expect(originX + width).toBeGreaterThanOrEqual(Math.min(ancho, cara.x + 2 * cara.width));
  expect(originY).toBeLessThanOrEqual(Math.max(0, cara.y - cara.height));
  expect(originY + height).toBeGreaterThanOrEqual(Math.min(alto, cara.y + 2.5 * cara.height));
}

describe('D-133: el recorte, sobre la foto ya derecha', () => {
  it('rostro centrado: 3:4, centrado en la cara, con margen arriba y hombros', () => {
    const cara = rostro(1350, 1500);
    const recorte = calcularRecorte([cara], 3000, 4000);
    cubre(recorte, cara);
    expect(recorte).toEqual({ originX: 1027, originY: 1140, width: 945, height: 1260 });
  });

  it.each([
    ['la izquierda', rostro(20, 1500)],
    ['la derecha', rostro(2680, 1500)],
    ['arriba', rostro(1350, 30)],
    ['abajo', rostro(1350, 3400)],
  ])('pegado a %s se desplaza sin encoger', (_borde, cara) => {
    const recorte = calcularRecorte([cara], 3000, 4000);
    cubre(recorte, cara);
    expect(recorte).toMatchObject({ width: 945, height: 1260 });
  });

  it('rostro pequeño: recorta a su medida, sin agrandar', () => {
    const cara = rostro(1400, 900, 100, 120);
    const recorte = calcularRecorte([cara], 3000, 4000);
    cubre(recorte, cara);
    expect(recorte).toMatchObject({ width: 315, height: 420 });
  });

  it('rostro grande: va la foto completa', () => {
    expect(calcularRecorte([rostro(900, 1000, 1200, 1400)], 3000, 4000)).toBeNull();
    // Quitaría menos del 25 %.
    expect(calcularRecorte([rostro(1050, 1200, 880, 1000)], 3000, 4000)).toBeNull();
    // Un poco menor ya quita más.
    expect(calcularRecorte([rostro(1050, 1200, 860, 980)], 3000, 4000)).not.toBeNull();
  });

  it('de lado (caja angosta): el margen se mide sobre todo por el alto', () => {
    const cara = rostro(1400, 1500, 220, 360);
    const recorte = calcularRecorte([cara], 3000, 4000);
    cubre(recorte, cara);
    // 3,5 altos de cara en 3:4 pide más ancho que 3 cajas.
    expect(recorte).toMatchObject({ width: 945, height: 1260 });
  });

  it('foto horizontal: recorta en 3:4 alrededor de la cara', () => {
    const cara = rostro(2500, 900);
    const recorte = calcularRecorte([cara], 4000, 3000);
    cubre(recorte, cara, 4000, 3000);
  });

  it('si en 3:4 no cabe entero, va la foto completa', () => {
    expect(calcularRecorte([rostro(1900, 700, 800, 960)], 4000, 3000)).toBeNull();
  });

  it('sin rostro, o con una caja vacía, va la foto completa', () => {
    expect(calcularRecorte([], 3000, 4000)).toBeNull();
    expect(calcularRecorte([rostro(10, 10, 0, 0)], 3000, 4000)).toBeNull();
  });

  it('dos rostros de tamaño parecido: va la foto completa', () => {
    const dos = [rostro(500, 1500), rostro(2000, 1500, 260, 300)];
    expect(calcularRecorte(dos, 3000, 4000)).toBeNull();
  });

  it('un rostro al menos el doble de alto que los demás: recorta alrededor de él', () => {
    const principal = rostro(1350, 1500);
    const lejanos = [rostro(100, 200, 90, 110), rostro(2800, 300, 150, 180)];
    const recorte = calcularRecorte([...lejanos, principal], 3000, 4000);
    expect(recorte).toEqual(calcularRecorte([principal], 3000, 4000));
  });
});

describe('D-136: cómo salió la foto (3000 × 4000, cara de 300 × 360)', () => {
  const estado = (...rostros: CajaRostro[]) => estadoDeFoto(rostros, 3000, 4000);

  it('centrada y con sitio arriba: se ve bien', () => {
    expect(estado(rostro(1350, 1500))).toBe('bien');
  });

  // El margen de un borde es el 1 %: 30 px de ancho y 40 px de alto.
  it.each([
    ['la izquierda', rostro(30, 1500), rostro(31, 1500)],
    ['la derecha', rostro(2670, 1500), rostro(2669, 1500)],
    ['abajo', rostro(1350, 3600), rostro(1350, 3599)],
  ])('cara pegada a %s: cortada; un píxel adentro, no', (_borde, fuera, dentro) => {
    expect(estado(fuera)).toBe('caraCortada');
    expect(estado(dentro)).toBe('bien');
  });

  it('una caja que se sale de la foto es cara cortada, antes que cabello cortado', () => {
    expect(estado(rostro(-20, 1500))).toBe('caraCortada');
    expect(estado(rostro(1350, 40))).toBe('caraCortada');
    expect(estado(rostro(1350, -5))).toBe('caraCortada');
  });

  // 0,15 de 360 px de cara son 54 px sobre ella.
  it('con menos de 0,15 del alto de la cara arriba, el cabello sale cortado', () => {
    expect(estado(rostro(1350, 53))).toBe('cabelloCortado');
    expect(estado(rostro(1350, 54))).toBe('bien');
  });

  it('dos caras parecidas: más de una persona, antes que cualquier corte', () => {
    expect(estado(rostro(500, 1500), rostro(2000, 1500, 260, 300))).toBe('variasPersonas');
    expect(estado(rostro(0, 0), rostro(2000, 1500, 260, 300))).toBe('variasPersonas');
  });

  // D-141: el detector puede devolver dos cajas de una sola cara.
  it.each([
    ['una dentro de otra', rostro(1350, 1500), rostro(1400, 1560, 200, 240)],
    ['la mitad de la menor', rostro(1350, 1500), rostro(1500, 1500)],
    ['casi encima', rostro(1350, 1500), rostro(1380, 1520)],
  ])('dos cajas solapadas (%s) son una sola persona', (_, una, otra) => {
    expect(estado(una, otra)).toBe('bien');
    expect(estado(otra, una)).toBe('bien');
    expect(calcularRecorte([una, otra], 3000, 4000)).not.toBeNull();
  });

  it('con menos de la mitad compartida siguen siendo dos', () => {
    expect(estado(rostro(1350, 1500), rostro(1501, 1500))).toBe('variasPersonas');
    expect(calcularRecorte([rostro(1350, 1500), rostro(1501, 1500)], 3000, 4000)).toBeNull();
  });

  it('las cajas solapadas en cadena cuentan como una', () => {
    const cadena = [rostro(1200, 1500), rostro(1500, 1500), rostro(1350, 1500)];
    expect(estado(...cadena)).toBe('bien');
  });

  it('una cara partida en dos cajas y otra persona aparte: siguen siendo dos', () => {
    expect(estado(rostro(500, 1500), rostro(520, 1520), rostro(2000, 1500))).toBe('variasPersonas');
  });

  it('una cara lejana mucho más pequeña no cuenta como otra persona', () => {
    expect(estado(rostro(1350, 1500), rostro(100, 200, 90, 110))).toBe('bien');
  });

  it('sin cara, o con una caja vacía: no se ve la cara', () => {
    expect(estado()).toBe('sinRostro');
    expect(estado(rostro(10, 10, 0, 0))).toBe('sinRostro');
  });
});

describe('D-133, RN-27: qué archivos quedan al recortar', () => {
  const intento = { current: [] as string[] };

  beforeEach(() => {
    jest.clearAllMocks();
    intento.current = [];
    mockBorrados.length = 0;
    mockOriginal = { width: 3000, height: 4000 };
    mockGuardar.mockImplementation((paso) =>
      Promise.resolve({ uri: paso === 'recortada' ? RECORTADA : REDUCIDA }),
    );
    // En píxeles de la copia de 1024 de ancho.
    mockDetectar.mockReturnValue([{ bounds: rostro(461, 512, 102.4, 123) }]);
  });

  it('devuelve la recortada y borra la copia de detección y la original', async () => {
    await expect(recortarACabeza(GALERIA, intento)).resolves.toEqual({
      uri: RECORTADA,
      estado: 'bien',
    });
    // D-136: el estado sale de la misma búsqueda del recorte.
    expect(mockDetectar).toHaveBeenCalledTimes(1);

    expect(mockDetectar).toHaveBeenCalledWith(REDUCIDA);
    // Las cajas vuelven a píxeles de la original.
    expect(mockRecortes).toHaveBeenCalledWith(
      expect.objectContaining({ width: 946, height: 1262 }),
    );
    expect(mockBorrados).toEqual([GALERIA, REDUCIDA]);
  });

  it('busca rostros desde el 5 % del ancho', async () => {
    await recortarACabeza(GALERIA, intento);
    // El detector se crea una vez y se reutiliza.
    for (const [opciones] of mockCrearDetector.mock.calls) {
      expect(opciones).toMatchObject({ minFaceSize: 0.05 });
    }
  });

  it('nunca agranda: solo reduce un recorte de más de 1024 px', async () => {
    await recortarACabeza(GALERIA, intento);
    expect(mockReducciones.mock.calls).toEqual([['original', 1024]]);

    mockReducciones.mockClear();
    mockOriginal = { width: 6000, height: 8000 };
    await recortarACabeza(GALERIA, intento);
    expect(mockReducciones.mock.calls).toEqual([
      ['original', 1024],
      ['recortada', 1024],
    ]);
  });

  it('sin rostro devuelve la original, que no se borra', async () => {
    mockDetectar.mockReturnValue([]);
    await expect(recortarACabeza(GALERIA, intento)).resolves.toEqual({
      uri: GALERIA,
      estado: 'sinRostro',
    });
    expect(mockBorrados).toEqual([REDUCIDA]);
  });

  it('si el detector falla devuelve la original sin decir nada y borra la copia', async () => {
    mockDetectar.mockImplementation(() => {
      throw new Error('sin detector');
    });
    await expect(recortarACabeza(GALERIA, intento)).resolves.toEqual({
      uri: GALERIA,
      estado: null,
    });
    expect(mockBorrados).toEqual([REDUCIDA]);
  });

  it('si falla al guardar el recorte devuelve la original y borra la copia', async () => {
    mockGuardar.mockImplementation((paso) =>
      paso === 'recortada'
        ? Promise.reject(new Error('sin espacio'))
        : Promise.resolve({ uri: REDUCIDA }),
    );
    await expect(recortarACabeza(GALERIA, intento)).resolves.toMatchObject({ uri: GALERIA });
    expect(mockBorrados).toEqual([REDUCIDA]);
  });

  it('nunca borra un archivo de fuera de la caché de la app', async () => {
    const deLaGaleria = 'file:///storage/emulated/0/DCIM/yo.jpg';
    await expect(recortarACabeza(deLaGaleria, intento)).resolves.toMatchObject({
      uri: RECORTADA,
    });
    expect(mockBorrados).toEqual([REDUCIDA]);
  });

  it('cada archivo está anotado en el intento mientras existe, y al terminar no queda ninguno', async () => {
    const anotados: string[][] = [];
    mockDetectar.mockImplementation(() => {
      anotados.push([...intento.current]);
      return [{ bounds: rostro(461, 512, 102.4, 123) }];
    });
    intento.current = ['file:///cache/Camera/antes.jpg'];

    await recortarACabeza(GALERIA, intento);

    expect(anotados).toEqual([['file:///cache/Camera/antes.jpg', GALERIA, REDUCIDA]]);
    expect(intento.current).toEqual(['file:///cache/Camera/antes.jpg']);
  });
});
