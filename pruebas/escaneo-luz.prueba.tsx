// T10.74: medición de luz, lecturas fuera del render y panel de umbrales (D-103, RN-27).
import { act, render, screen } from '@testing-library/react-native';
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
  publicarRostros,
  useLecturas,
} from '@/asesor/escaneo/lecturas';
import { evaluarEscaneo, estadoInicial } from '@/asesor/escaneo/logica';
import { PanelUmbrales } from '@/asesor/escaneo/panel-umbrales';

const mockSalidas = {
  frame: null as null | { onFrame: (cuadro: unknown) => void },
  detector: null as null | { onFacesDetected: (rostros: unknown[]) => void; onError: () => void },
};

jest.mock('react-native-vision-camera', () => ({
  CommonResolutions: { VGA_4_3: { width: 480, height: 640 } },
  useFrameOutput: (opciones: { onFrame: (cuadro: unknown) => void }) => {
    mockSalidas.frame = opciones;
    return { tipo: 'luz' };
  },
}));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetectorOutput: (opciones: {
    onFacesDetected: (rostros: unknown[]) => void;
    onError: () => void;
  }) => {
    mockSalidas.detector = opciones;
    return { tipo: 'detector' };
  },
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
  mockSalidas.detector = null;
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
    expect(leerLecturas()).toMatchObject({
      rostros: 2,
      yaw: 4,
      centroX: 0.5,
      centroY: 0.6,
      tamano: 0.4,
    });
    // Solo números (o null): ni un rostro nativo, ni un fotograma, ni una foto (RN-27).
    for (const valor of Object.values(leerLecturas())) {
      expect(valor === null || typeof valor === 'number' || typeof valor === 'string').toBe(true);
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

describe('T10.74: salidas de la cámara', () => {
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

  async function montarSalidas() {
    const { useSalidasEscaneo } = require('@/asesor/escaneo/salidas');
    function Prueba() {
      useSalidasEscaneo();
      return null;
    }
    await render(<Prueba />);
  }

  it('publica un solo número por medición, espaciadas, y siempre libera el cuadro', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    await montarSalidas();
    const primero = cuadroDe(150);
    await act(async () => mockSalidas.frame?.onFrame(primero.cuadro));
    expect(leerLecturas().brillo).toBeCloseTo(150, 0);
    expect(primero.liberados.n).toBe(1);

    publicarBrillo(null, 0);
    const pronto = cuadroDe(40);
    reloj.mockReturnValue(10_100);
    await act(async () => mockSalidas.frame?.onFrame(pronto.cuadro));
    expect(leerLecturas().brillo).toBeNull(); // dentro del intervalo: no se lee
    expect(pronto.liberados.n).toBe(1);

    const despues = cuadroDe(40);
    reloj.mockReturnValue(10_700);
    await act(async () => mockSalidas.frame?.onFrame(despues.cuadro));
    expect(leerLecturas().brillo).toBeCloseTo(40, 0);
    expect(despues.liberados.n).toBe(1);
    reloj.mockRestore();
  });

  it('libera el cuadro aunque falle la lectura, no publica nada y no lanza', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(50_000);
    await montarSalidas();
    const roto = cuadroDe(10);
    roto.cuadro.getPlanes = () => {
      throw new Error('cuadro inválido');
    };
    await act(async () => mockSalidas.frame?.onFrame(roto.cuadro));
    expect(roto.liberados.n).toBe(1);
    expect(leerLecturas().brillo).toBeNull();
    reloj.mockRestore();
  });

  it('un cuadro sin planos no publica brillo', async () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(90_000);
    await montarSalidas();
    const sinPlanos = cuadroDe(10, false);
    await act(async () => mockSalidas.frame?.onFrame(sinPlanos.cuadro));
    expect(leerLecturas().brillo).toBeNull();
    expect(sinPlanos.liberados.n).toBe(1);
    reloj.mockRestore();
  });

  it('el detector publica el rostro y, si falla, lo borra', async () => {
    await montarSalidas();
    mockSalidas.detector?.onFacesDetected([
      {
        yawAngle: 12,
        pitchAngle: 0,
        rollAngle: 0,
        bounds: { x: 0, y: 0, width: 10, height: 10 },
        frameWidth: 100,
        frameHeight: 100,
      },
    ]);
    expect(leerLecturas().yaw).toBe(12);
    mockSalidas.detector?.onError();
    expect(leerLecturas()).toMatchObject({ rostros: 0, yaw: null });
  });
});

describe('T10.74: panel de umbrales (solo desarrollo)', () => {
  const diagnostico = {
    indicacion: 'sinLuz',
    disparar: false,
    ofrecerManual: false,
    progreso: 0,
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
    await render(<PanelUmbrales pose="perfil" lado="izquierda" diagnostico={diagnostico} />);
    expect(screen.getByTestId('panel-umbrales')).toBeTruthy();
    expect(screen.getByTestId('panel-umbrales-yaw').props.children.join('')).toContain('7.5°');
    expect(screen.getByTestId('panel-umbrales-brillo').props.children.join('')).toContain('64');
    expect(screen.getByTestId('panel-umbrales-exposicion').props.children.join('')).toContain(
      '800',
    );
    expect(screen.getByTestId('panel-umbrales-estado').props.children).toContain('sinLuz');
  });

  it('en producción no se renderiza nada', async () => {
    const anterior = (globalThis as { __DEV__?: boolean }).__DEV__;
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    try {
      await render(<PanelUmbrales pose="frente" lado="izquierda" diagnostico={null} />);
      expect(screen.queryByTestId('panel-umbrales')).toBeNull();
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = anterior;
    }
  });
});
