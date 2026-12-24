// T10.74: medición de luz, lecturas fuera del render y panel de umbrales (D-103, RN-27).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  BRILLO_CADUCA_MS,
  brilloDelOvalo,
  luzDeExposicion,
  RESPALDO_CADUCA_MS,
  RESPALDO_EXPOSICION,
  ROSTRO_CADUCA_MS,
} from '@/asesor/escaneo/brillo';
import {
  aLecturaEscaneo,
  leerLecturas,
  limpiarLecturas,
  publicarBrillo,
  publicarExposicion,
  publicarMedidaFoto,
  rostroAlDisparar,
  publicarRostros,
  useLecturas,
} from '@/asesor/escaneo/lecturas';
import {
  CONFIG_ESCANEO,
  estadoInicial,
  evaluarEscaneo,
  restaurarUmbrales,
} from '@/asesor/escaneo/logica';
import { PanelUmbrales } from '@/asesor/escaneo/panel-umbrales';

const mockSalidas = {
  frame: null as null | { onFrame: (cuadro: unknown) => void; targetResolution: unknown },
  detectarRostros: jest.fn<unknown[], [unknown]>(() => []),
};

jest.mock('react-native-vision-camera', () => ({
  CommonResolutions: {
    VGA_4_3: { width: 480, height: 640 },
    HD_16_9: { width: 720, height: 1280 },
  },
  useFrameOutput: (opciones: { onFrame: (cuadro: unknown) => void; targetResolution: unknown }) => {
    mockSalidas.frame = opciones;
    return { tipo: 'analisis' };
  },
}));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetector: () => ({
    detectFaces: (cuadro: unknown) => mockSalidas.detectarRostros(cuadro),
  }),
}));
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
  scheduleOnRN: (funcion: (...args: unknown[]) => void, ...args: unknown[]) => funcion(...args),
}));

// Plano Y de prueba: todo del mismo valor, con un valor distinto en el centro.
function plano(ancho: number, alto: number, fondo: number, centro: number) {
  const bytes = new Uint8Array(ancho * alto).fill(fondo);
  for (let y = Math.floor(alto * 0.2); y < Math.floor(alto * 0.8); y++) {
    for (let x = Math.floor(ancho * 0.2); x < Math.floor(ancho * 0.8); x++) {
      bytes[y * ancho + x] = centro;
    }
  }
  return bytes;
}

beforeEach(() => {
  limpiarLecturas();
  mockSalidas.frame = null;
  mockSalidas.detectarRostros.mockReset();
  mockSalidas.detectarRostros.mockReturnValue([]);
});

describe('T10.74: brillo dentro del óvalo', () => {
  it('mide el centro del cuadro, no los bordes', () => {
    const bytes = plano(640, 480, 10, 200);
    expect(brilloDelOvalo(bytes, 640, 480, 640)).toBeCloseTo(200, 0);
  });

  it('un cuadro oscuro da brillo bajo y uno claro, alto', () => {
    expect(brilloDelOvalo(new Uint8Array(640 * 480).fill(20), 640, 480, 640)).toBe(20);
    expect(brilloDelOvalo(new Uint8Array(640 * 480).fill(180), 640, 480, 640)).toBe(180);
  });

  it('contraluz: rostro oscuro con fondo claro mide poco aunque el cuadro sea brillante', () => {
    const bytes = plano(640, 480, 230, 25);
    expect(brilloDelOvalo(bytes, 640, 480, 640)).toBeLessThan(40);
  });

  it('cuadro vertical o girado: lee el centro en ambos', () => {
    expect(brilloDelOvalo(plano(480, 640, 10, 150), 480, 640, 480)).toBeCloseTo(150, 0);
    expect(brilloDelOvalo(plano(640, 480, 10, 150), 640, 480, 640)).toBeCloseTo(150, 0);
  });

  it('respeta la zancada de cada fila', () => {
    const ancho = 100;
    const alto = 80;
    const zancada = 128;
    const bytes = new Uint8Array(zancada * alto).fill(90);
    expect(brilloDelOvalo(bytes, ancho, alto, zancada)).toBe(90);
  });

  it('lee unos cientos de bytes, no el cuadro entero', () => {
    let lecturas = 0;
    const bytes = new Proxy(
      { length: 640 * 480 },
      {
        get(objetivo, propiedad) {
          if (propiedad === 'length') return objetivo.length;
          lecturas += 1;
          return 100;
        },
      },
    ) as unknown as Uint8Array;
    brilloDelOvalo(bytes, 640, 480, 640);
    expect(lecturas).toBeGreaterThan(300);
    expect(lecturas).toBeLessThan(800);
  });

  it('datos inválidos devuelven null en vez de un número inventado', () => {
    expect(brilloDelOvalo(new Uint8Array(0), 0, 0, 0)).toBeNull();
    expect(brilloDelOvalo(new Uint8Array(10), 640, 480, 640)).toBeNull();
  });
});

describe('T10.74: respaldo con ISO y exposición', () => {
  it('ISO alto o exposición larga es poca luz; valores moderados, suficiente', () => {
    expect(luzDeExposicion(RESPALDO_EXPOSICION.isoBajaDesde, 0.01)).toBe('baja');
    expect(luzDeExposicion(200, RESPALDO_EXPOSICION.duracionBajaDesde)).toBe('baja');
    expect(luzDeExposicion(200, 0.01)).toBe('suficiente');
  });

  it('sin datos (cámara que no los expone) no asume que hay luz', () => {
    expect(luzDeExposicion(0, 0)).toBeNull();
    expect(luzDeExposicion(Number.NaN, 0.01)).toBeNull();
  });
});

describe('T10.74: lecturas fuera del render', () => {
  const rostro = {
    yawAngle: 4,
    pitchAngle: 1,
    rollAngle: -2,
    bounds: { x: 300, y: 400, width: 200, height: 400 },
    frameWidth: 800,
    frameHeight: 1000,
  };

  it('copia solo números del primer rostro y los pasa a fracciones del cuadro', () => {
    publicarRostros([rostro, { ...rostro, yawAngle: 50 }], 1000);
    expect(leerLecturas()).toMatchObject({ rostros: 2, yaw: 4 });
    // Convertido a la vista previa (T10.82): centro y alto como fracción de la vista.
    expect(leerLecturas().centroX).toBeCloseTo(0.5, 5);
    expect(leerLecturas().centroY).toBeCloseTo(0.6, 5);
    expect(leerLecturas().tamano).toBeCloseTo(0.4, 5);
    // Solo números (o null): ni un rostro nativo, ni un fotograma, ni una foto (RN-27).
    for (const valor of Object.values(leerLecturas())) {
      expect(
        valor === null ||
          typeof valor === 'number' ||
          typeof valor === 'string' ||
          typeof valor === 'boolean',
      ).toBe(true);
    }
  });

  it('sin rostros borra lo del rostro pero conserva la luz', () => {
    publicarBrillo(120, 1000);
    publicarRostros([rostro], 1000);
    publicarRostros([], 1100);
    expect(leerLecturas()).toMatchObject({ rostros: 0, yaw: null, tamano: null, brillo: 120 });
  });

  it('un brillo viejo se descarta y vale el respaldo de exposición', () => {
    publicarBrillo(120, 1000);
    publicarExposicion(3200, 0.05);
    const vigente = aLecturaEscaneo(leerLecturas(), 1000 + BRILLO_CADUCA_MS);
    const vencida = aLecturaEscaneo(leerLecturas(), 1000 + BRILLO_CADUCA_MS + 1);
    expect(vigente.brillo).toBe(120);
    expect(vencida).toMatchObject({ brillo: null, luzRespaldo: 'baja' });
  });

  it('un rostro congelado caduca: con la cámara en pausa no queda un yaw que parezca estable', () => {
    publicarRostros([rostro], 1000);
    publicarBrillo(120, 1000);
    const vigente = aLecturaEscaneo(leerLecturas(), 1000 + ROSTRO_CADUCA_MS);
    const vencida = aLecturaEscaneo(leerLecturas(), 1000 + ROSTRO_CADUCA_MS + 1);
    expect(vigente).toMatchObject({ rostros: 1, yaw: 4 });
    expect(vencida).toMatchObject({ rostros: 0, yaw: null, centroX: null, tamano: null });
  });

  it('el respaldo de exposición también caduca', () => {
    publicarExposicion(200, 0.01, 1000);
    expect(aLecturaEscaneo(leerLecturas(), 1000 + RESPALDO_CADUCA_MS).luzRespaldo).toBe(
      'suficiente',
    );
    expect(aLecturaEscaneo(leerLecturas(), 1000 + RESPALDO_CADUCA_MS + 1).luzRespaldo).toBeNull();
  });

  it('sin brillo ni respaldo la lógica no dispara (no hay comprobación de luz)', () => {
    publicarRostros([{ ...rostro, yawAngle: 0 }], 1000);
    let estado = estadoInicial('frente', 0);
    let disparo = false;
    for (let tiempo = 0; tiempo <= 3000; tiempo += 100) {
      const salida = evaluarEscaneo(estado, aLecturaEscaneo(leerLecturas(), tiempo), tiempo);
      estado = salida.estado;
      disparo = disparo || salida.diagnostico.disparar;
    }
    expect(disparo).toBe(false);
  });

  it('un componente suscrito se actualiza con cada lectura sin renderizar al padre', async () => {
    let rendersPadre = 0;
    function Hijo() {
      const { yaw } = useLecturas();
      return <Text testID="yaw">{String(yaw)}</Text>;
    }
    function Padre() {
      rendersPadre += 1;
      return <Hijo />;
    }
    await render(<Padre />);
    expect(rendersPadre).toBe(1);
    await act(async () => publicarRostros([rostro], 1000));
    await act(async () => publicarRostros([{ ...rostro, yawAngle: 9 }], 1100));
    expect(screen.getByTestId('yaw').props.children).toBe('9');
    expect(rendersPadre).toBe(1);
  });
});

describe('T10.77: un solo flujo de análisis (D-103)', () => {
  function cuadroDe(brillo: number, planar = true) {
    const liberados = { n: 0 };
    return {
      liberados,
      cuadro: {
        isPlanar: planar,
        getPlanes: () => [
          {
            width: 640,
            height: 480,
            bytesPerRow: 640,
            getPixelBuffer: () => new Uint8Array(640 * 480).fill(brillo).buffer,
          },
        ],
        dispose: () => {
          liberados.n += 1;
        },
      },
    };
  }

  const rostroNativo = (yaw: number) => ({
    yawAngle: yaw,
    pitchAngle: 0,
    rollAngle: 0,
    bounds: { x: 300, y: 400, width: 200, height: 400 },
    frameWidth: 800,
    frameHeight: 1000,
    // Un objeto nativo trae más cosas que los números: no deben llegar al almacén.
    landmarks: { ojo: { x: 1, y: 2 } },
  });

  async function montar(nivel: 0 | 1 | 2 = 0) {
    const { useAnalisisEscaneo } = require('@/asesor/escaneo/salidas');
    function Prueba() {
      useAnalisisEscaneo(nivel);
      return null;
    }
    await render(<Prueba />);
  }

  const alimentar = (cuadro: unknown) => act(async () => mockSalidas.frame?.onFrame(cuadro));

  it('el detector y el brillo salen del mismo cuadro: una sola salida de análisis', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    mockSalidas.detectarRostros.mockReturnValue([rostroNativo(12)]);
    await montar();
    const uno = cuadroDe(150);

    await alimentar(uno.cuadro);

    expect(mockSalidas.detectarRostros).toHaveBeenCalledTimes(1);
    expect(mockSalidas.detectarRostros).toHaveBeenCalledWith(uno.cuadro);
    expect(leerLecturas()).toMatchObject({ rostros: 1, yaw: 12 });
    expect(leerLecturas().centroX).toBeCloseTo(0.5, 5);
    expect(leerLecturas().centroY).toBeCloseTo(0.6, 5);
    expect(leerLecturas().brillo).toBeCloseTo(150, 0);
    expect(uno.liberados.n).toBe(1);
    reloj.mockRestore();
  });

  it('el detector va a ~10 por segundo y el brillo a ~2: los cuadros intermedios solo se liberan', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    await montar();
    const cuadros = [
      cuadroDe(150),
      cuadroDe(60),
      cuadroDe(60),
      cuadroDe(60),
      cuadroDe(60),
      cuadroDe(40),
    ];
    const tiempos = [10_000, 10_030, 10_100, 10_200, 10_400, 10_500];
    for (const [indice, cuadro] of cuadros.entries()) {
      reloj.mockReturnValue(tiempos[indice] ?? 0);
      await alimentar(cuadro.cuadro);
    }

    // 10 000, 10 100, 10 200, 10 400 y 10 500 detectan; 10 030 se descarta.
    expect(mockSalidas.detectarRostros).toHaveBeenCalledTimes(5);
    // El brillo se mide en 10 000 y en 10 500 (cada ≥ 500 ms): el último cuadro trae 40.
    expect(leerLecturas().brillo).toBeCloseTo(40, 0);
    expect(cuadros.every((c) => c.liberados.n === 1)).toBe(true);
    reloj.mockRestore();
  });

  it('en el nivel 1 solo detecta (sin leer píxeles) y con menor resolución', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    mockSalidas.detectarRostros.mockReturnValue([rostroNativo(3)]);
    await montar(1);
    const uno = cuadroDe(150);
    uno.cuadro.getPlanes = jest.fn(uno.cuadro.getPlanes);

    await alimentar(uno.cuadro);

    expect(leerLecturas()).toMatchObject({ rostros: 1, yaw: 3 });
    expect(leerLecturas().brillo).toBeNull();
    expect(uno.cuadro.getPlanes).not.toHaveBeenCalled();
    expect(mockSalidas.frame?.targetResolution).toEqual({ width: 240, height: 320 });
    reloj.mockRestore();
  });

  it('en el nivel 0 el análisis es de ~640×480', async () => {
    await montar(0);
    expect(mockSalidas.frame?.targetResolution).toEqual({ width: 480, height: 640 });
  });

  it('solo llegan números al almacén, nunca el rostro nativo', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    mockSalidas.detectarRostros.mockReturnValue([rostroNativo(5)]);
    await montar();
    await alimentar(cuadroDe(150).cuadro);
    for (const valor of Object.values(leerLecturas())) {
      expect(
        valor === null ||
          typeof valor === 'number' ||
          typeof valor === 'string' ||
          typeof valor === 'boolean',
      ).toBe(true);
    }
    reloj.mockRestore();
  });

  it('si el detector falla no lanza, no publica y libera el cuadro', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(50_000);
    mockSalidas.detectarRostros.mockImplementation(() => {
      throw new Error('detector caído');
    });
    await montar();
    const roto = cuadroDe(10);
    await alimentar(roto.cuadro);
    expect(roto.liberados.n).toBe(1);
    expect(leerLecturas().rostros).toBe(0);
    expect(leerLecturas().brillo).toBeNull();
    reloj.mockRestore();
  });

  it('libera el cuadro aunque falle la lectura de píxeles, sin lanzar', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(60_000);
    await montar();
    const roto = cuadroDe(10);
    roto.cuadro.getPlanes = () => {
      throw new Error('cuadro inválido');
    };
    await alimentar(roto.cuadro);
    expect(roto.liberados.n).toBe(1);
    expect(leerLecturas().brillo).toBeNull();
    reloj.mockRestore();
  });

  it('un cuadro sin planos no publica brillo', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(90_000);
    await montar();
    const sinPlanos = cuadroDe(10, false);
    await alimentar(sinPlanos.cuadro);
    expect(leerLecturas().brillo).toBeNull();
    expect(sinPlanos.liberados.n).toBe(1);
    reloj.mockRestore();
  });
});

describe('T10.74: panel de umbrales (solo desarrollo)', () => {
  const diagnostico = {
    indicacion: 'sinLuz',
    disparar: false,
    ofrecerRevisar: false,
    progreso: 0,
    ladoGiro: null,
  } as const;

  it('en desarrollo muestra yaw, brillo, ISO, exposición y los umbrales', async () => {
    publicarRostros(
      [
        {
          yawAngle: 7.5,
          pitchAngle: 1,
          rollAngle: 2,
          bounds: { x: 300, y: 400, width: 200, height: 400 },
          frameWidth: 800,
          frameHeight: 1000,
        },
      ],
      1000,
    );
    publicarBrillo(64, Date.now());
    publicarExposicion(800, 0.02);
    await render(<PanelUmbrales pose="perfil" trasera={false} diagnostico={diagnostico} />);
    expect(screen.getByTestId('panel-umbrales')).toBeTruthy();
    expect(screen.getByTestId('panel-umbrales-yaw').props.children.join('')).toContain('7.5°');
    expect(screen.getByTestId('panel-umbrales-brillo').props.children.join('')).toContain('64');
    expect(screen.getByTestId('panel-umbrales-exposicion').props.children.join('')).toContain(
      '800',
    );
    expect(screen.getByTestId('panel-umbrales-estado').props.children).toContain('sinLuz');
  });

  it('D-127: muestra las medidas de la última foto, solo números (RN-27)', async () => {
    await render(<PanelUmbrales pose="frente" trasera={false} diagnostico={null} />);
    expect(screen.getByTestId('panel-umbrales-foto')).toHaveTextContent(/Última foto —/);
    await act(async () => publicarMedidaFoto(2160, 3840));
    expect(screen.getByTestId('panel-umbrales-foto')).toHaveTextContent(
      /Última foto 2160×3840 \(0\.56\) · margen por costado 0\.10/,
    );
  });

  it('D-136: muestra con qué giro, tamaño, centro y sitio libre se disparó la última foto', async () => {
    await render(<PanelUmbrales pose="perfil" trasera={false} diagnostico={null} />);
    const ultima = () => screen.getByTestId('panel-umbrales-ultima');
    await act(async () =>
      publicarMedidaFoto(2160, 3840, {
        yaw: 38,
        tamano: 0.52,
        centroX: 0.47,
        centroY: 0.56,
        anchoCara: 0.7,
        narizDesvio: -0.2,
        trasera: false,
      }),
    );
    // Mirando a la izquierda: delante 0,47 − 0,28 − 0,10 y detrás 0,90 − 0,47 − 0,28.
    expect(ultima()).toHaveTextContent(
      'Al disparar: giro 38.0° · tamaño 0.52 · centro 0.47, 0.56 · libre delante 0.09 detrás 0.15',
    );
    await act(async () =>
      publicarMedidaFoto(2160, 3840, {
        yaw: 2,
        tamano: 0.5,
        centroX: 0.5,
        centroY: 0.55,
        anchoCara: 0.7,
        narizDesvio: null,
        trasera: false,
      }),
    );
    expect(ultima()).toHaveTextContent(/libre izq\. 0\.12 der\. 0\.12/);
  });

  it('D-136: al disparar se anota solo lo que dicen las lecturas vigentes', () => {
    publicarRostros(
      [
        {
          yawAngle: 30,
          pitchAngle: 0,
          rollAngle: 0,
          bounds: { x: 375, y: 250, width: 250, height: 500 },
          frameWidth: 1000,
          frameHeight: 1000,
        },
      ],
      1000,
    );
    expect(rostroAlDisparar(true, 1000)).toMatchObject({ yaw: 30, centroX: 0.5, trasera: true });
    for (const valor of Object.values(rostroAlDisparar(false, 1000) ?? {})) {
      expect(valor === null || ['number', 'boolean'].includes(typeof valor)).toBe(true);
    }
    expect(rostroAlDisparar(false, 60_000)).toMatchObject({ yaw: null, centroX: null });
  });

  it('T10.79: los botones ± cambian el umbral y se reflejan en el panel', async () => {
    restaurarUmbrales();
    await render(<PanelUmbrales pose="perfil" trasera={false} diagnostico={null} />);
    expect(screen.getByTestId('panel-ajuste-perfilGiroMinimo')).toHaveTextContent(
      'Trasera lado desde 35°',
    );
    await fireEvent.press(screen.getByTestId('panel-ajuste-perfilGiroMinimo-menos'));
    expect(screen.getByTestId('panel-ajuste-perfilGiroMinimo')).toHaveTextContent(
      'Trasera lado desde 34°',
    );
    expect(CONFIG_ESCANEO.perfil.giroMinimo).toBe(34);
    await fireEvent.press(screen.getByTestId('panel-ajuste-estableMs-mas'));
    expect(screen.getByTestId('panel-ajuste-estableMs')).toHaveTextContent(/Estable 700 ms/);
    await fireEvent.press(screen.getByTestId('panel-ajuste-restaurar'));
    expect(CONFIG_ESCANEO.perfil.giroMinimo).toBe(35);
    expect(CONFIG_ESCANEO.estableMs).toBe(600);
  });

  it('T10.79: la trasera se ve en el panel con el signo contrario', async () => {
    await render(<PanelUmbrales pose="perfil" trasera diagnostico={null} />);
    expect(screen.getByTestId('panel-umbrales-rostro')).toHaveTextContent(/trasera/);
    expect(screen.getByTestId('panel-umbrales-yaw').props.children.join('')).toContain(
      'signo izq. -1',
    );
  });

  it('en producción no se renderiza nada', async () => {
    const anterior = (globalThis as { __DEV__?: boolean }).__DEV__;
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    try {
      await render(<PanelUmbrales pose="frente" trasera={false} diagnostico={null} />);
      expect(screen.queryByTestId('panel-umbrales')).toBeNull();
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = anterior;
    }
  });
});
