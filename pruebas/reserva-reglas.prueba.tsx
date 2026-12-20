// T9.13 (RN-06, RN-07, RN-09, RN-13): mensajes de error con las reglas públicas de la barbería,
// navegación del calendario limitada por diasMaxAnticipacion en tramos de máximo 31 días sin
// filtrar horarios de la API, y plazo de cancelación en Confirmar reserva (incluyendo medianoche).
import { fireEvent, screen } from '@testing-library/react-native';

import type {
  BarberoBarberia,
  DetalleBarberia,
  DiaDisponible,
  ReglasPublicas,
  ServicioBarberia,
} from '@/api/contrato';
import { sumarDias } from '@/utilidades/fechas';

import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import { renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '12.00',
  duracionMinutos: 30,
};
const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

// Martes 1 de diciembre de 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-01T15:00:00.000Z');
const HOY = '2026-12-01';

let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
    canGoBack: () => true,
  }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function detalleCon(
  reglas: Partial<ReglasPublicas> = {},
  zonaHoraria = 'America/Guayaquil',
): DetalleBarberia {
  return {
    id: ID,
    nombre: 'Barba Fina',
    descripcion: null,
    direccion: 'Av. 9 de Octubre 100',
    telefono: '0991234567',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '0.00',
    totalResenas: 0,
    cierraA: null,
    esFavorita: false,
    precioDesde: '12.00',
    latitud: null,
    longitud: null,
    horarios: [],
    cierres: [],
    zonaHoraria,
    reglas: {
      minutosMinCancelacion: 120,
      minutosMinAnticipacion: 30,
      diasMaxAnticipacion: 30,
      maxCitasActivas: 3,
      ...reglas,
    },
  };
}

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function errorApi(status: number, codigo: string) {
  return respuesta(status, { error: { codigo, mensaje: codigo } });
}

function generarDias(desde: string, hasta: string, disponibles: string[]): DiaDisponible[] {
  const resultado: DiaDisponible[] = [];
  let actual = desde;
  while (actual <= hasta) {
    const disponible = disponibles.includes(actual);
    resultado.push({
      fecha: actual,
      disponible,
      libres: disponible ? 4 : 0,
      cerrado: false,
      primerInicio: disponible ? `${actual}T14:00:00.000Z` : null,
    });
    actual = sumarDias(actual, 1);
  }
  return resultado;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

beforeAll(() => {
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterAll(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockReset();
});

describe('Calendario con diasMaxAnticipacion por tramos (T9.13, RN-06, RN-07)', () => {
  it('con diasMaxAnticipacion = 45 pide solo el primer tramo al abrir, permite llegar al dia 45 y no al 46', async () => {
    const dia45 = '2027-01-15'; // 2026-12-01 + 45 dias
    const dia46 = '2027-01-16';
    const horaDia45 = '2027-01-15T15:00:00.000Z'; // 10:00 en Guayaquil

    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    fetchSimulado.mockImplementation(async (url) => {
      const { pathname: ruta, searchParams } = new URL(url);
      if (ruta === `/api/v1/barberias/${ID}`) {
        return respuesta(200, { datos: detalleCon({ diasMaxAnticipacion: 45 }) });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
      if (ruta.endsWith('/disponibilidad/dias')) {
        const desde = searchParams.get('desde') ?? HOY;
        const hasta = searchParams.get('hasta') ?? HOY;
        return respuesta(200, { datos: generarDias(desde, hasta, ['2026-12-02', dia45]) });
      }
      if (ruta.endsWith('/disponibilidad')) {
        const fecha = searchParams.get('fecha') ?? '';
        const horarios =
          fecha === dia45 ? [{ iniciaEn: horaDia45 }] : [{ iniciaEn: '2026-12-02T15:00:00.000Z' }];
        return respuesta(200, { datos: { fecha, horarios } });
      }
      return errorApi(404, 'NO_ENCONTRADO');
    });

    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-31');

    // Al abrir solo se pidio el primer tramo (31 dias: 2026-12-01 a 2026-12-31).
    const llamadasDiasIniciales = fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .filter((u) => u.pathname.endsWith('/disponibilidad/dias'));
    expect(llamadasDiasIniciales).toHaveLength(1);
    expect(llamadasDiasIniciales[0]?.searchParams.get('desde')).toBe('2026-12-01');
    expect(llamadasDiasIniciales[0]?.searchParams.get('hasta')).toBe('2026-12-31');
    expect(screen.queryByTestId(`dia-${dia45}`)).toBeNull();
    expect(screen.getByTestId('boton-dias-anteriores').props.accessibilityState?.disabled).toBe(
      true,
    );
    expect(screen.getByTestId('boton-mas-dias').props.accessibilityState?.disabled).toBe(false);

    // Al avanzar de tramo pide del dia 31 al 45 (2027-01-01 a 2027-01-15), sin pasar al 46.
    await fireEvent.press(screen.getByTestId('boton-mas-dias'));
    await screen.findByTestId(`dia-${dia45}`);

    const llamadasDiasDespues = fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .filter((u) => u.pathname.endsWith('/disponibilidad/dias'));
    expect(llamadasDiasDespues).toHaveLength(2);
    expect(llamadasDiasDespues[1]?.searchParams.get('desde')).toBe('2027-01-01');
    expect(llamadasDiasDespues[1]?.searchParams.get('hasta')).toBe(dia45);

    expect(screen.getByTestId(`dia-${dia45}`)).toBeTruthy();
    expect(screen.queryByTestId(`dia-${dia46}`)).toBeNull();
    expect(screen.getByTestId('boton-mas-dias').props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByTestId('boton-dias-anteriores').props.accessibilityState?.disabled).toBe(
      false,
    );

    // El dia 45 es elegible y muestra los horarios que devolvio la API tal cual.
    await fireEvent.press(screen.getByTestId(`dia-${dia45}`));
    expect(await screen.findByTestId(`hora-${horaDia45}`)).toBeTruthy();
  });

  it('con diasMaxAnticipacion = 7 limita el rango a 7 dias y no muestra navegacion de tramos', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    fetchSimulado.mockImplementation(async (url) => {
      const { pathname: ruta, searchParams } = new URL(url);
      if (ruta === `/api/v1/barberias/${ID}`) {
        return respuesta(200, { datos: detalleCon({ diasMaxAnticipacion: 7 }) });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
      if (ruta.endsWith('/disponibilidad/dias')) {
        const desde = searchParams.get('desde') ?? HOY;
        const hasta = searchParams.get('hasta') ?? HOY;
        return respuesta(200, { datos: generarDias(desde, hasta, ['2026-12-08']) });
      }
      if (ruta.endsWith('/disponibilidad')) {
        return respuesta(200, {
          datos: { fecha: '2026-12-08', horarios: [{ iniciaEn: '2026-12-08T15:00:00.000Z' }] },
        });
      }
      return errorApi(404, 'NO_ENCONTRADO');
    });

    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-08');

    expect(screen.queryByTestId('dia-2026-12-09')).toBeNull();
    expect(screen.queryByTestId('boton-mas-dias')).toBeNull();
  });

  it('no filtra ni recalcula los horarios devueltos por GET /disponibilidad', async () => {
    // Aunque minutosMinAnticipacion sea 180 y la hora sea dentro de 15 min, la app muestra lo que
    // devuelve la API sin filtrarlo localmente.
    const inicioProximo = '2026-12-01T15:15:00.000Z';
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    fetchSimulado.mockImplementation(async (url) => {
      const { pathname: ruta, searchParams } = new URL(url);
      if (ruta === `/api/v1/barberias/${ID}`) {
        return respuesta(200, { datos: detalleCon({ minutosMinAnticipacion: 180 }) });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
      if (ruta.endsWith('/disponibilidad/dias')) {
        const desde = searchParams.get('desde') ?? HOY;
        const hasta = searchParams.get('hasta') ?? HOY;
        return respuesta(200, { datos: generarDias(desde, hasta, [HOY]) });
      }
      if (ruta.endsWith('/disponibilidad')) {
        return respuesta(200, { datos: { fecha: HOY, horarios: [{ iniciaEn: inicioProximo }] } });
      }
      return errorApi(404, 'NO_ENCONTRADO');
    });

    await renderConConsultas(<ReservaFechaHora />);
    expect(await screen.findByTestId(`hora-${inicioProximo}`)).toBeTruthy();
  });
});

describe('Confirmar reserva: mensajes con reglas y plazo de cancelacion (T9.13, RN-09, RN-13)', () => {
  function montarApiResumen(
    reglas: Partial<ReglasPublicas>,
    respuestaCrear: () => Promise<Response> = async () => errorApi(409, 'LIMITE_DE_CITAS'),
    zonaHoraria = 'America/Guayaquil',
  ) {
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const { pathname: ruta } = new URL(url);
      if (ruta === '/api/v1/citas' && opciones?.method === 'POST') return respuestaCrear();
      if (ruta === `/api/v1/barberias/${ID}`) {
        return respuesta(200, { datos: detalleCon(reglas, zonaHoraria) });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
      return errorApi(404, 'NO_ENCONTRADO');
    });
  }

  it('LIMITE_DE_CITAS usa maxCitasActivas y el nombre de la barberia', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-02T18:00:00.000Z',
    };
    montarApiResumen({ maxCitasActivas: 4 }, async () => errorApi(409, 'LIMITE_DE_CITAS'));

    await renderConConsultas(<ReservaResumen />);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(await screen.findByText('Ya tienes 4 citas activas en Barba Fina.')).toBeTruthy();
  });

  it('ANTICIPACION_INSUFICIENTE usa minutosMinAnticipacion en lenguaje natural', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-02T18:00:00.000Z',
    };
    montarApiResumen({ minutosMinAnticipacion: 30 }, async () =>
      errorApi(422, 'ANTICIPACION_INSUFICIENTE'),
    );

    await renderConConsultas(<ReservaResumen />);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(
      await screen.findByText('Reserva con al menos 30 minutos de anticipación.'),
    ).toBeTruthy();
  });

  it('FECHA_DEMASIADO_LEJANA usa diasMaxAnticipacion en lenguaje natural', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-02T18:00:00.000Z',
    };
    montarApiResumen({ diasMaxAnticipacion: 14 }, async () =>
      errorApi(422, 'FECHA_DEMASIADO_LEJANA'),
    );

    await renderConConsultas(<ReservaResumen />);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(await screen.findByText('Puedes reservar hasta 14 días antes.')).toBeTruthy();
  });

  it('muestra fecha relativa ("hoy" o "mañana") en la zona de la barberia y nunca usa "gratis"', async () => {
    // HOY es 2026-12-01. Cita el 2026-12-02 a las 13:00 Guayaquil menos 120 min = mañana 11:00.
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-02T18:00:00.000Z',
    };
    montarApiResumen({ minutosMinCancelacion: 120 });

    await renderConConsultas(<ReservaResumen />);
    expect(await screen.findByText('Puedes cancelar hasta mañana 11:00.')).toBeTruthy();
    expect(screen.getByTestId('linea-pago-reserva')).toHaveTextContent(
      'Pagas en la barbería al terminar tu corte.',
    );
    expect(screen.queryByText(/gratis/i)).toBeNull();
  });

  it('cerca de la medianoche (cruce UTC) mantiene la hora y el dia de la zona de la barberia', async () => {
    // 20:30 del 2 dic en Guayaquil (ya es 01:30 del 3 dic en UTC) menos 120 min = mañana 18:30 local.
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-03T01:30:00.000Z',
    };
    montarApiResumen({ minutosMinCancelacion: 120 });

    await renderConConsultas(<ReservaResumen />);
    expect(await screen.findByText('Puedes cancelar hasta mañana 18:30.')).toBeTruthy();
    expect(screen.queryByText(/gratis/i)).toBeNull();
  });

  it('cerca de la medianoche (cruce local) indica el dia anterior en la zona de la barberia', async () => {
    // 00:30 locales del vie 4 dic (05:30 UTC) menos 120 min = 22:30 del jue 3 dic.
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: '2026-12-04T05:30:00.000Z',
    };
    montarApiResumen({ minutosMinCancelacion: 120 });

    await renderConConsultas(<ReservaResumen />);
    expect(await screen.findByText('Puedes cancelar hasta el jue 3 dic a las 22:30.')).toBeTruthy();
    expect(screen.queryByText(/gratis/i)).toBeNull();
  });
});
