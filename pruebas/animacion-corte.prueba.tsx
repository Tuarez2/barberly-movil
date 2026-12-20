import { act, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { processColor } from 'react-native';
import { withDelay, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CLAVE_SPLASH_VISTO, esEnlaceProfundoInicial } from '@/componentes/inicio/almacen-inicio';
import { AnimacionCorte } from '@/componentes/inicio/animacion-corte';
import {
  calcularGeometriaCorte,
  COSENO_CORTE,
  DURACION_BRILLO,
  DURACION_CORTINA,
  DURACION_CORTINA_CORTA,
  DURACION_LINEA,
  DURACION_LINEA_CORTA,
  DURACION_REDUCIDA,
  DURACION_RELEVO_FILOS,
  DURACION_SEGURO_SPLASH,
  DURACION_VUELO,
  DURACION_VUELO_CORTA,
  ESPERA_MAXIMA_OCULTAR_NATIVO,
  PAUSA_INICIAL,
  PAUSA_INICIAL_CORTA,
  PAUSA_TRAS_BRILLO,
  RETARDO_ENTRADA_CONTENIDO,
  RETARDO_ENTRADA_CONTENIDO_CORTA,
  RETARDO_VUELO,
  SENO_CORTE,
  TANGENTE_CORTE,
} from '@/componentes/inicio/constantes-corte';
import { colores, ForzarModo } from '@/tema';
import { haptica } from '@/utilidades/haptica';

let mockReducir = false;

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReducir,
    withTiming: jest.fn(actual.withTiming),
    withDelay: jest.fn(actual.withDelay),
  };
});

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(async () => null),
  parse: jest.fn((url: string) => {
    const sinEsquema = url.replace(/^[a-z]+:\/\//i, '');
    const sinQuery = sinEsquema.split('?')[0] ?? '';
    const partes = sinQuery.split('/');
    const path = partes.length > 1 ? partes.slice(1).join('/') : '';
    return { path };
  }),
}));

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  getLastNotificationResponseAsync: jest.fn(async () => null),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const METRICAS_SEGURAS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function envolver(elemento: React.ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICAS_SEGURAS}>{elemento}</SafeAreaProvider>;
}

async function avanzar(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('AnimacionCorte ("El corte" — cortina)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockReducir = false;
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    jest.mocked(SecureStore.setItemAsync).mockResolvedValue();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('calcularGeometriaCorte alinea línea, bordes de mitades y filos sobre la misma recta de 9°', () => {
    const ancho = 390;
    const alto = 844;
    const g = calcularGeometriaCorte(ancho, alto);

    // La línea extendida pasa exactamente por el centro del corte del wordmark con pendiente tan(9°).
    const xEsperadaArriba = g.centroCorteX - (g.arribaY - g.centroCorteY) * TANGENTE_CORTE;
    const xEsperadaAbajo = g.centroCorteX - (g.abajoY - g.centroCorteY) * TANGENTE_CORTE;
    expect(g.arribaX).toBeCloseTo(xEsperadaArriba, 5);
    expect(g.abajoX).toBeCloseTo(xEsperadaAbajo, 5);

    // La distancia de apertura supera la esquina más lejana de la pantalla en perpendicular al corte.
    const esquinas = [
      [0, 0],
      [ancho, 0],
      [0, alto],
      [ancho, alto],
    ] as const;
    for (const [ex, ey] of esquinas) {
      const dist = Math.abs(
        (ex - g.centroCorteX) * COSENO_CORTE + (ey - g.centroCorteY) * SENO_CORTE,
      );
      expect(g.distanciaCortina).toBeGreaterThan(dist);
    }

    // El sobredimensionado vertical cubre el desplazamiento vertical al abrir toda la cortina.
    expect(g.margenY).toBeGreaterThan(g.distanciaCortina * SENO_CORTE);
  });

  it('con reducir movimiento renderiza fundido de 250 ms sin vibración y desmonta el overlay', async () => {
    mockReducir = true;
    const alTerminar = jest.fn();
    const alPintar = jest.fn(async () => undefined);

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="bienvenida"
          alPintarPrimerCuadro={alPintar}
          alTerminar={alTerminar}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    expect(screen.getByTestId('splash-corte-reducido')).toBeTruthy();

    await avanzar(50);
    expect(alPintar).toHaveBeenCalledTimes(1);
    expect(withTiming).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ duration: DURACION_REDUCIDA }),
      expect.any(Function),
    );

    await avanzar(DURACION_REDUCIDA + 100);
    expect(haptica.toque).not.toHaveBeenCalled();
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('splash-corte-reducido')).toBeNull();
  });

  it('versión completa: línea 600 -> brillo 700 -> pausa 300 -> cortina 1000 con relevo 150 + vuelo 800 y desmontaje', async () => {
    const alTerminar = jest.fn();
    const alIniciarTransicion = jest.fn();
    const alPintar = jest.fn(async () => undefined);

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="explorar"
          alPintarPrimerCuadro={alPintar}
          alIniciarTransicion={alIniciarTransicion}
          alTerminar={alTerminar}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    expect(screen.getByTestId('splash-corte')).toBeTruthy();
    expect(screen.getByTestId('cortina-izquierda')).toBeTruthy();
    expect(screen.getByTestId('cortina-derecha')).toBeTruthy();
    expect(screen.getByTestId('filos-izquierda')).toBeTruthy();
    expect(screen.getByTestId('filos-derecha')).toBeTruthy();

    // Oculta nativo y mantiene pausa inicial (300 ms).
    await avanzar(50);
    expect(alPintar).toHaveBeenCalledTimes(1);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CLAVE_SPLASH_VISTO, '1');
    expect(withTiming).not.toHaveBeenCalled();

    // Arranca Etapa 1 tras PAUSA_INICIAL: línea 600 + brillo 700.
    await avanzar(PAUSA_INICIAL);
    const duracionesEtapa1 = jest
      .mocked(withTiming)
      .mock.calls.map((llamada) => (llamada[1] as { duration?: number } | undefined)?.duration);
    expect(duracionesEtapa1).toEqual(expect.arrayContaining([DURACION_LINEA, DURACION_BRILLO]));

    // Fin de la línea (600 ms): háptica leve.
    await avanzar(DURACION_LINEA + 50);
    expect(haptica.toque).toHaveBeenCalledTimes(1);

    // Fin del brillo (700 ms): arranca fase de cortina (T=0).
    await avanzar(DURACION_BRILLO + 50);
    expect(withDelay).toHaveBeenCalledWith(PAUSA_TRAS_BRILLO, expect.anything());
    expect(withDelay).toHaveBeenCalledWith(PAUSA_TRAS_BRILLO + RETARDO_VUELO, expect.anything());
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_RELEVO_FILOS }),
    );
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_CORTINA }),
      expect.any(Function),
    );
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_VUELO }),
      expect.any(Function),
    );

    // pointerEvents sigue en 'auto' hasta el desmontaje; contenido entra 400 ms después de iniciar la cortina (T=700).
    expect(screen.getByTestId('splash-corte').props.pointerEvents).toBe('auto');
    await avanzar(PAUSA_TRAS_BRILLO + RETARDO_ENTRADA_CONTENIDO - 100);
    expect(alIniciarTransicion).not.toHaveBeenCalled();
    expect(screen.getByTestId('splash-corte').props.pointerEvents).toBe('auto');

    await avanzar(120);
    expect(alIniciarTransicion).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('splash-corte').props.pointerEvents).toBe('auto');
    expect(alTerminar).not.toHaveBeenCalled();

    // Al terminar cortina (300+1000=1300) y vuelo (500+800=1300): se desmonta el overlay.
    await avanzar(700);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('splash-corte')).toBeNull();
  });

  it('con forzarCompleta=true en __DEV__ ignora la bandera guardada y corre la versión completa', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('1');

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="explorar"
          alTerminar={jest.fn()}
          entradaExternaInicial={false}
          forzarCompleta
        />,
      ),
    );

    await avanzar(50);
    await avanzar(PAUSA_INICIAL);
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_LINEA }),
      expect.any(Function),
    );
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_BRILLO }),
      expect.any(Function),
    );
  });

  it('si hideAsync nunca resuelve ni rechaza, el tope de 500 ms libera el arranque + pausa inicial', async () => {
    const alPintarColgado = jest.fn(() => new Promise<void>(() => undefined));

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="explorar"
          alPintarPrimerCuadro={alPintarColgado}
          alTerminar={jest.fn()}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    await avanzar(50);
    expect(alPintarColgado).toHaveBeenCalledTimes(1);
    expect(withTiming).not.toHaveBeenCalled();

    await avanzar(ESPERA_MAXIMA_OCULTAR_NATIVO - 100);
    expect(withTiming).not.toHaveBeenCalled();

    await avanzar(150);
    expect(withTiming).not.toHaveBeenCalled();

    await avanzar(PAUSA_INICIAL);
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_LINEA }),
      expect.any(Function),
    );
  });

  it('si hideAsync rechaza, continúa igualmente tras la pausa inicial', async () => {
    const alPintarConFallo = jest.fn(async () => {
      throw new Error('fallo nativo');
    });

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="explorar"
          alPintarPrimerCuadro={alPintarConFallo}
          alTerminar={jest.fn()}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    await avanzar(50);
    expect(alPintarConFallo).toHaveBeenCalledTimes(1);
    expect(withTiming).not.toHaveBeenCalled();

    await avanzar(PAUSA_INICIAL);
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_LINEA }),
      expect.any(Function),
    );
  });

  it('versión corta (sin brillo): línea 400 -> cortina 600 y vuelo 600 en paralelo con relevo 150', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('1');
    const alTerminar = jest.fn();
    const alIniciarTransicion = jest.fn();

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="explorar"
          alIniciarTransicion={alIniciarTransicion}
          alTerminar={alTerminar}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    await avanzar(50);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();

    await avanzar(PAUSA_INICIAL_CORTA);
    const duracionesEtapa1 = jest
      .mocked(withTiming)
      .mock.calls.map((llamada) => (llamada[1] as { duration?: number } | undefined)?.duration);
    expect(duracionesEtapa1).toContain(DURACION_LINEA_CORTA);
    expect(duracionesEtapa1).not.toContain(DURACION_BRILLO);

    // Fin de la línea corta (400 ms): cortina 600 + vuelo 600 + relevo 150 arrancan en paralelo.
    await avanzar(DURACION_LINEA_CORTA + 50);
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_RELEVO_FILOS }),
    );
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_CORTINA_CORTA }),
      expect.any(Function),
    );
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_VUELO_CORTA }),
      expect.any(Function),
    );
    expect(screen.getByTestId('splash-corte').props.pointerEvents).toBe('auto');

    await avanzar(RETARDO_ENTRADA_CONTENIDO_CORTA + 20);
    expect(alIniciarTransicion).toHaveBeenCalledTimes(1);

    await avanzar(DURACION_CORTINA_CORTA);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('splash-corte')).toBeNull();
  });

  it('si appLista nunca llega, el seguro de 8 s oculta el splash y desmonta el overlay', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('1');
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const alPintar = jest.fn(async () => undefined);
    const alTerminar = jest.fn();

    await render(
      envolver(
        <AnimacionCorte
          appLista={false}
          destino="pendiente"
          alPintarPrimerCuadro={alPintar}
          alTerminar={alTerminar}
          entradaExternaInicial={false}
          forzarCompleta={false}
        />,
      ),
    );

    await avanzar(6000);
    expect(alTerminar).not.toHaveBeenCalled();
    expect(screen.getByTestId('splash-corte')).toBeTruthy();

    await avanzar(DURACION_SEGURO_SPLASH - 6000 + 50);
    expect(alPintar).toHaveBeenCalledTimes(1);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('splash-corte')).toBeNull();
    expect(aviso).toHaveBeenCalled();
    aviso.mockRestore();
  });

  it('al abrir desde notificación o enlace profundo usa versión corta y desmonta al terminar', async () => {
    const alTerminar = jest.fn();

    await render(
      envolver(
        <AnimacionCorte
          appLista
          destino="otro"
          alTerminar={alTerminar}
          entradaExternaInicial
          forzarCompleta
        />,
      ),
    );

    await avanzar(50);
    await avanzar(PAUSA_INICIAL_CORTA);
    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: DURACION_LINEA_CORTA }),
      expect.any(Function),
    );

    await avanzar(DURACION_LINEA_CORTA + 50);
    await avanzar(DURACION_CORTINA_CORTA + 100);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('splash-corte')).toBeNull();
  });

  it.each(['claro', 'oscuro'] as const)(
    'usa exclusivamente los tokens del tema %s en las hojas, filos y wordmark',
    async (modo) => {
      const vista = await render(
        envolver(
          <ForzarModo modo={modo}>
            <AnimacionCorte
              appLista={false}
              destino="bienvenida"
              alTerminar={jest.fn()}
              entradaExternaInicial={false}
              forzarCompleta={false}
            />
          </ForzarModo>,
        ),
      );

      const coloresEnSvg: unknown[] = [];
      const recorrer = (nodo: unknown) => {
        if (!nodo || typeof nodo !== 'object') return;
        if (Array.isArray(nodo)) {
          nodo.forEach(recorrer);
          return;
        }
        const el = nodo as {
          type?: unknown;
          props?: {
            fill?: { payload?: unknown } | string;
            stroke?: { payload?: unknown } | string;
          };
          children?: unknown;
        };
        if (el.props?.fill) {
          coloresEnSvg.push(
            typeof el.props.fill === 'string' ? el.props.fill : el.props.fill.payload,
          );
        }
        if (el.props?.stroke) {
          coloresEnSvg.push(
            typeof el.props.stroke === 'string' ? el.props.stroke : el.props.stroke.payload,
          );
        }
        if (el.children) recorrer(el.children);
      };
      recorrer(vista.toJSON());

      expect(coloresEnSvg).toContain(processColor(colores[modo].colorFondo));
      expect(coloresEnSvg).toContain(processColor(colores[modo].colorTinta));
      expect(coloresEnSvg).toContain(processColor(colores[modo].colorPrimario));
      expect(coloresEnSvg).toContain(processColor(colores[modo].colorAcento));
    },
  );

  it('esEnlaceProfundoInicial distingue enlaces reales del dev client y rutas raíz', () => {
    expect(esEnlaceProfundoInicial(null)).toBe(false);
    expect(
      esEnlaceProfundoInicial(
        'barlis://expo-development-client/?url=http%3A%2F%2F192.168.0.1%3A8081',
      ),
    ).toBe(false);
    expect(esEnlaceProfundoInicial('barlis://')).toBe(false);
    expect(esEnlaceProfundoInicial('barlis:///bienvenida')).toBe(false);
    expect(esEnlaceProfundoInicial('barlis://barberias/1234')).toBe(true);
  });
});
