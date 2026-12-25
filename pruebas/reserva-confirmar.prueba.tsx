// T3.8 parte B: resumen y confirmación (RES-05, RES-06, RES-12, D2) y reserva exitosa (RES-06, D-26).
// Se simula fetch para usar las consultas y la mutación reales; solo Date es falso (hoy fijo).
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import type {
  BarberoBarberia,
  Cita,
  DetalleBarberia,
  EntradaCrearCita,
  ServicioBarberia,
} from '@/api/contrato';

import ReservaExito from '../app/(cliente)/barberias/[id]/reserva/exito';
import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import * as ubicacion from '@/utilidades/ubicacion';
import { esClavePersistible } from '@/api/persistencia-cache';
import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import ReservaServicio from '../app/(cliente)/barberias/[id]/reserva/servicio';
import { claveAnticipoPrevisto, clavePerfilBarberoReserva } from '@/api/barberias';
import { descartarFlujoAsesor } from '@/asesor/flujo-asesor';
import { descartarNotaAsesor, proponerNotaAsesor, textoDeSugerencia } from '@/asesor/notas-asesor';
import {
  claveCita,
  useCambiarServicioCita,
  useCancelarCita,
  useReprogramarCita,
} from '@/api/citas';
import {
  guardarFotoBorrador,
  limpiarBorradorReserva,
  obtenerFotoBorrador,
  obtenerNotasBorrador,
} from '@/reserva/borrador-reserva';
import { colores, ForzarModo } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';
import { withSpring, withTiming } from 'react-native-reanimated';

import { usosDeLaton } from './usos-de-laton';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

let mockReducir = false;
jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...real,
    useReducedMotion: () => mockReducir,
    withSpring: jest.fn(real.withSpring),
    withTiming: jest.fn(real.withTiming),
  };
});

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '66666666-6666-4666-8666-666666666666';
const INICIA_EN = '2026-12-02T18:00:00.000Z'; // 13:00 en Guayaquil
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockCambiarParametros = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    dismissTo: mockDescartarHasta,
    setParams: mockCambiarParametros,
    canGoBack: () => true,
  }),
  // Sin navegador real: el efecto corre al montar, como al recibir el foco.
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '25.00',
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
const DETALLE: DetalleBarberia = {
  id: ID,
  nombre: 'La Navaja',
  descripcion: null,
  direccion: 'Av. Amazonas 123',
  telefono: '0991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '0.00',
  totalResenas: 0,
  cierraA: null,
  esFavorita: false,
  precioDesde: '8.00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};
const CITA: Cita = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: INICIA_EN,
  terminaEn: '2026-12-02T18:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '25.00',
  notas: null,
  anticipoVenceEn: null,
  barberia: { id: ID, nombre: 'La Navaja', direccion: 'Av. Amazonas 123', telefono: '0991234567' },
  servicio: { id: CORTE.id, nombre: 'Corte' },
  // Con Cualquiera disponible la API asigna un barbero (CU-07 A3).
  barbero: { id: LUIS.id, nombreVisible: 'Luis', urlFoto: null },
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  puedeCancelar: true,
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function errorApi(status: number, codigo: string, detalles?: unknown) {
  return respuesta(status, { error: { codigo, mensaje: 'x', detalles } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// `crear` responde a POST /citas; por defecto, 201 con la cita.
function api(crear: () => Promise<Response> = async () => respuesta(201, { datos: CITA })) {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const { pathname: ruta, searchParams } = new URL(url);
    if (ruta === '/api/v1/citas' && opciones?.method === 'POST') return crear();
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
    if (ruta.endsWith('/disponibilidad/dias')) {
      return respuesta(200, {
        datos: [
          {
            fecha: '2026-12-02',
            disponible: true,
            libres: 1,
            cerrado: false,
            primerInicio: INICIA_EN,
          },
        ],
      });
    }
    if (ruta.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha') ?? '';
      return respuesta(200, { datos: { fecha, horarios: [{ iniciaEn: INICIA_EN }] } });
    }
    if (ruta === `/api/v1/barberias/${ID}`) return respuesta(200, { datos: DETALLE });
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

function envios(): EntradaCrearCita[] {
  return fetchSimulado.mock.calls
    .filter(
      ([url, opciones]) => new URL(url).pathname === '/api/v1/citas' && opciones?.method === 'POST',
    )
    .map(([, opciones]) => JSON.parse(String(opciones.body)) as EntradaCrearCita);
}

// GET /citas/:id no existe hasta E2.D: la app no debe llamarlo.
function pedidosCita(): number {
  return fetchSimulado.mock.calls.filter(([url]) =>
    new URL(url).pathname.startsWith('/api/v1/citas/'),
  ).length;
}

function pedidosHorarios(): number {
  return fetchSimulado.mock.calls.filter(([url]) =>
    new URL(url).pathname.endsWith('/disponibilidad'),
  ).length;
}

const RUTA_FECHA_HORA = '/(cliente)/barberias/[id]/reserva/fecha-hora';

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date('2026-12-01T15:00:00.000Z'),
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

afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  limpiarBorradorReserva();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: INICIA_EN };
});

describe('T3.8 y T3.10: resumen y confirmación', () => {
  it('RES-05: el resumen muestra barbería, servicio, barbero, fecha, hora, duración y precio', async () => {
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByLabelText('La Navaja, Av. Amazonas 123')).toBeTruthy();
    expect(screen.getByLabelText('Miércoles 2 de diciembre, de 13:00 a 13:30')).toBeTruthy();
    expect(screen.getByLabelText('Servicio: Corte, 30 minutos')).toBeTruthy();
    expect(screen.getByLabelText('Te atiende: te asignamos uno al confirmar')).toBeTruthy();
    expect(screen.getByLabelText('Total: 25 dólares')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar fecha y hora' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar servicio' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar barbero' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Paso 4 de 4' })).toBeTruthy();
    expect(screen.getByText('0/200')).toBeTruthy();
  });

  it('RES-05: agrupa la accesibilidad de Te atiende con calificación y reseñas del barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
    api();
    const respuestaOriginal = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, opciones) => {
      if (new URL(url).pathname === `/api/v1/barberias/${ID}/barberos`) {
        return respuesta(200, {
          datos: [{ ...LUIS, calificacionPromedio: '4.80', totalResenas: 12 }],
        });
      }
      return respuestaOriginal!(url, opciones);
    });
    await renderConConsultas(<ReservaResumen />);

    expect(
      await screen.findByLabelText('Te atiende: Luis, 4,8 estrellas, 12 reseñas'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar barbero' })).toBeTruthy();
  });

  it.each([
    [0, 'Nuevo', 'Te atiende: Luis, nuevo'],
    [1, '1 reseña', 'Te atiende: Luis, 1 reseña'],
    [2, '2 reseñas', 'Te atiende: Luis, 2 reseñas'],
    [3, '4.8 (3)', 'Te atiende: Luis, 4,8 estrellas, 3 reseñas'],
  ])(
    'D-123: el barbero con %i reseñas se ve «%s» y la estrella solo desde 3',
    async (total, texto, etiqueta) => {
      mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
      api();
      const respuestaOriginal = fetchSimulado.getMockImplementation();
      fetchSimulado.mockImplementation(async (url, opciones) => {
        if (new URL(url).pathname === `/api/v1/barberias/${ID}/barberos`) {
          return respuesta(200, {
            datos: [
              { ...LUIS, calificacionPromedio: total ? '4.80' : '0.00', totalResenas: total },
            ],
          });
        }
        return respuestaOriginal!(url, opciones);
      });
      await renderConConsultas(<ReservaResumen />);

      expect(await screen.findByLabelText(etiqueta)).toBeTruthy();
      expect(screen.getByText(texto)).toBeTruthy();
      expect(
        screen.queryAllByTestId('icono-estrella', { includeHiddenElements: true }),
      ).toHaveLength(total >= 3 ? 1 : 0);
    },
  );

  it('CU-24 abre el detalle con el cobro pendiente antes de mostrar una confirmación', async () => {
    api(async () => respuesta(201, { datos: { ...CITA, estado: 'PENDIENTE' } }));
    await renderConConsultas(<ReservaResumen />);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith('/citas/' + CITA_ID + '/anticipo'),
    );
  });

  it('RES-06, RES-12: Confirmar envía el cuerpo de POST /citas y abre el éxito', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
    api();
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), '  Degradado bajo  ');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    const [cuerpo] = envios();
    expect(cuerpo).toEqual({
      barberiaId: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: INICIA_EN,
      notas: 'Degradado bajo',
      claveIdempotencia: expect.stringMatching(UUID),
    });
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/exito',
      params: { id: ID, citaId: CITA_ID },
    });
  });

  it('IA-05, RES-13, D-37: si la reserva viene del asesor, POST /citas lleva consultaEstiloId', async () => {
    const CONSULTA_ID = '77777777-7777-4777-8777-777777777777';
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      iniciaEn: INICIA_EN,
      consultaEstiloId: CONSULTA_ID,
    };
    api();
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    const [cuerpo] = envios();
    expect(cuerpo).toEqual({
      barberiaId: ID,
      servicioId: CORTE.id,
      iniciaEn: INICIA_EN,
      consultaEstiloId: CONSULTA_ID,
      claveIdempotencia: expect.stringMatching(UUID),
    });
  });

  it('RES-02: con Cualquiera disponible y sin notas, el cuerpo no lleva barberoId ni notas', async () => {
    api();
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    const [cuerpo] = envios();
    expect(Object.keys(cuerpo ?? {}).sort()).toEqual(
      ['barberiaId', 'claveIdempotencia', 'iniciaEn', 'servicioId'].sort(),
    );
  });

  it('D2: un doble toque en Confirmar envía una sola solicitud', async () => {
    let responder: (valor: Response) => void = () => undefined;
    api(() => new Promise<Response>((resolver) => (responder = resolver)));
    await renderConConsultas(<ReservaResumen />);
    const boton = await screen.findByTestId('boton-confirmar');

    // Mientras POST /citas sigue en curso, los toques siguientes no envían otra solicitud.
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(envios()).toHaveLength(1));
    await act(async () => responder(respuesta(201, { datos: CITA })));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(envios()).toHaveLength(1);
  });

  it('T8.26: mientras POST /citas sigue en curso no se puede cerrar ni volver; al terminar se habilitan', async () => {
    let responder: (valor: Response) => void = () => undefined;
    api(() => new Promise<Response>((resolver) => (responder = resolver)));
    await renderConConsultas(<ReservaResumen />);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() => expect(envios()).toHaveLength(1));

    // T10.47: el envío sale antes de que se pinte el estado "enviando"; se espera el disabled en
    // vez de leerlo en el mismo tick (bajo carga la lectura inmediata fallaba de forma intermitente).
    await waitFor(() => {
      for (const testID of ['boton-cerrar-reserva', 'boton-volver']) {
        expect(screen.getByTestId(testID).props.accessibilityState).toMatchObject({
          disabled: true,
        });
      }
    });
    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    expect(screen.queryByText(textos.reserva.salir.confirmar)).toBeNull();

    await act(async () => responder(errorApi(500, 'INTERNO')));
    await waitFor(() =>
      expect(screen.getByTestId('boton-cerrar-reserva').props.accessibilityState).toMatchObject({
        disabled: false,
      }),
    );
  });

  it('D2: tras un error de red, reintentar usa la misma claveIdempotencia', async () => {
    let intentos = 0;
    api(async () => {
      intentos += 1;
      if (intentos === 1) throw new TypeError('Network request failed');
      return respuesta(201, { datos: CITA });
    });
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    expect(await screen.findByTestId('aviso-resumen')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(mockReemplazar).not.toHaveBeenCalled();

    // Al volver la conexión se vuelve a habilitar y reintenta con la misma claveIdempotencia.
    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    const [primero, segundo] = envios();
    expect(segundo?.claveIdempotencia).toBe(primero?.claveIdempotencia);
  });

  it('HORARIO_OCUPADO vuelve a fecha-hora con el aviso y recarga la disponibilidad', async () => {
    api(async () => errorApi(409, 'HORARIO_OCUPADO'));
    // El paso 3 sigue montado debajo del resumen, como en la pila real.
    await renderConConsultas(
      <>
        <ReservaFechaHora />
        <ReservaResumen />
      </>,
    );
    // Se busca el chip de la hora del paso 3.
    await screen.findByTestId(`hora-${INICIA_EN}`);
    const antes = pedidosHorarios();

    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(mockDescartarHasta).toHaveBeenCalledWith({
        pathname: RUTA_FECHA_HORA,
        params: { id: ID, servicioId: CORTE.id, ocupado: '1' },
      }),
    );
    await waitFor(() => expect(pedidosHorarios()).toBeGreaterThan(antes));
    expect(screen.queryByTestId('aviso-resumen')).toBeNull();
  });

  it('con barberoId no deja confirmar mientras los barberos no cargan: no reserva sin barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
    api();
    const original = fetchSimulado.getMockImplementation();
    // Los barberos nunca responden: barbería y servicios sí.
    fetchSimulado.mockImplementation((url, init) =>
      new URL(url).pathname.endsWith('/barberos')
        ? new Promise<Response>(() => undefined)
        : (original as (u: string, i: RequestInit) => Promise<Response>)(url, init),
    );
    await renderConConsultas(<ReservaResumen />);

    await waitFor(() => expect(fetchSimulado).toHaveBeenCalledTimes(3));
    await act(async () => undefined);
    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    expect(screen.queryByTestId('boton-confirmar')).toBeNull();
    expect(screen.queryByText(/Cualquiera disponible/)).toBeNull();
  });

  it('69:432: la hora elegida se suelta cuando el resumen vuelve con ocupado', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    const cliente = crearClienteConsultas();
    const pantalla = await renderConConsultas(<ReservaFechaHora />, cliente);

    await fireEvent.press(await screen.findByTestId(`hora-${INICIA_EN}`));
    expect(screen.getByText('Mié 2 dic · 13:00')).toBeTruthy();
    const botonConHora = screen.getByRole('button', {
      name: 'Continuar con miércoles 2 a las 13:00',
    });
    expect(botonConHora).toBe(screen.getByTestId('boton-continuar'));
    expect(botonConHora.props.accessibilityState).toMatchObject({ disabled: false });

    mockParametros = { id: ID, servicioId: CORTE.id, ocupado: '1' };
    await pantalla.rerender(
      <QueryClientProvider client={cliente}>
        <ReservaFechaHora />
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('aviso-ocupado')).toBeTruthy();
    expect(screen.getByText('Elige una hora')).toBeTruthy();
    const botonSinHora = screen.getByRole('button', {
      name: 'Continuar, elige una hora primero',
    });
    expect(botonSinHora).toBe(screen.getByTestId('boton-continuar'));
    expect(botonSinHora.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('69:432: fecha-hora con ocupado muestra el aviso y lo quita al elegir otro día u hora', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, ocupado: '1' };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('aviso-ocupado')).toBeTruthy();
    expect(screen.getByText('Ese horario ya fue reservado. Elige otro.')).toBeTruthy();

    await fireEvent.press(await screen.findByText('13:00'));
    expect(mockCambiarParametros).toHaveBeenCalledWith({ ocupado: undefined });
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/resumen',
      params: { id: ID, servicioId: CORTE.id, iniciaEn: INICIA_EN },
    });
  });

  it('D-112: CRUCE_DEL_CLIENTE vuelve a fecha-hora con aviso, recarga la disponibilidad y conserva notas y foto', async () => {
    api(async () => errorApi(409, 'CRUCE_DEL_CLIENTE'));
    guardarFotoBorrador(ID, { uri: 'file:///tmp/referencia-cruce.jpg', temporales: [] });
    // El paso 3 sigue montado debajo del resumen, como en la pila real.
    await renderConConsultas(
      <>
        <ReservaFechaHora />
        <ReservaResumen />
      </>,
    );
    await screen.findByTestId(`hora-${INICIA_EN}`);
    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Fade bajo con línea');
    const antes = pedidosHorarios();

    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(mockDescartarHasta).toHaveBeenCalledWith({
        pathname: RUTA_FECHA_HORA,
        params: { id: ID, servicioId: CORTE.id, cruce: '1' },
      }),
    );
    await waitFor(() => expect(pedidosHorarios()).toBeGreaterThan(antes));
    expect(screen.queryByTestId('aviso-resumen')).toBeNull();
    expect(obtenerNotasBorrador(ID)).toBe('Fade bajo con línea');
    expect(obtenerFotoBorrador(ID)?.uri).toBe('file:///tmp/referencia-cruce.jpg');
  });

  it('D-112: fecha-hora con cruce=1 suelta la hora, muestra el aviso y limpia cruce con un toque', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, cruce: '1', iniciaEn: INICIA_EN };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('aviso-cruce-cliente')).toBeTruthy();
    expect(screen.getByText('Ya tienes otra cita en ese horario. Elige otra hora.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });

    await fireEvent.press(await screen.findByText('13:00'));
    expect(mockCambiarParametros).toHaveBeenCalledWith({ cruce: undefined });
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/resumen',
      params: { id: ID, servicioId: CORTE.id, iniciaEn: INICIA_EN },
    });
  });

  it('D-112, RN-08: reservar en la barbería A invalida la disponibilidad en caché de la barbería B', async () => {
    const ID_B = '8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
    const DETALLE_B: DetalleBarberia = { ...DETALLE, id: ID_B, nombre: 'Barbería Norte' };
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const { pathname: ruta, searchParams } = new URL(url);
      if (ruta === '/api/v1/citas' && opciones?.method === 'POST') {
        return respuesta(201, { datos: CITA });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
      if (ruta.endsWith('/disponibilidad/dias')) {
        return respuesta(200, {
          datos: [
            {
              fecha: '2026-12-02',
              disponible: true,
              libres: 1,
              cerrado: false,
              primerInicio: INICIA_EN,
            },
          ],
        });
      }
      if (ruta.endsWith('/disponibilidad')) {
        const fecha = searchParams.get('fecha') ?? '';
        return respuesta(200, { datos: { fecha, horarios: [{ iniciaEn: INICIA_EN }] } });
      }
      if (ruta === `/api/v1/barberias/${ID}`) return respuesta(200, { datos: DETALLE });
      if (ruta === `/api/v1/barberias/${ID_B}`) return respuesta(200, { datos: DETALLE_B });
      return errorApi(404, 'NO_ENCONTRADO');
    });

    const contarPedidosB = (sufijo: string) =>
      fetchSimulado.mock.calls.filter(([url]) => {
        const ruta = new URL(url).pathname;
        return ruta === `/api/v1/barberias/${ID_B}${sufijo}`;
      }).length;

    const cliente = crearClienteConsultas();
    // 1. El cliente abre Fecha y hora de la barbería B: queda en caché con staleTime alto.
    cliente.setDefaultOptions({ queries: { retry: false, gcTime: Infinity, staleTime: 60_000 } });
    mockParametros = { id: ID_B, servicioId: CORTE.id };
    const vistaB1 = await renderConConsultas(<ReservaFechaHora />, cliente);
    await screen.findByTestId(`hora-${INICIA_EN}`);
    expect(contarPedidosB('/disponibilidad/dias')).toBe(1);
    expect(contarPedidosB('/disponibilidad')).toBe(1);
    await vistaB1.unmount();

    // 2. Reserva una cita en la barbería A.
    mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: INICIA_EN };
    const vistaA = await renderConConsultas(<ReservaResumen />, cliente);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    await vistaA.unmount();

    // 3. Al abrir otra vez Fecha y hora de la barbería B, debe volver a pedir días y horarios.
    mockParametros = { id: ID_B, servicioId: CORTE.id };
    await renderConConsultas(<ReservaFechaHora />, cliente);
    await waitFor(() => expect(contarPedidosB('/disponibilidad/dias')).toBe(2));
    await waitFor(() => expect(contarPedidosB('/disponibilidad')).toBe(2));
  });

  it('D-112, RN-08: cancelar, reprogramar y cambiar servicio invalidan la disponibilidad de otras barberías', async () => {
    const ID_B = '8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const { pathname: ruta } = new URL(url);
      if (ruta === `/api/v1/citas/${CITA_ID}/cancelar` && opciones?.method === 'PATCH') {
        return respuesta(200, { datos: { ...CITA, estado: 'CANCELADA' } });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}/reprogramar` && opciones?.method === 'PATCH') {
        return respuesta(200, { datos: CITA });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}/servicio` && opciones?.method === 'PATCH') {
        return respuesta(200, { datos: CITA });
      }
      return errorApi(404, 'NO_ENCONTRADO');
    });

    const cliente = crearClienteConsultas();
    const claveDiasB = ['barberias', ID_B, 'disponibilidad', 'dias', { servicioId: CORTE.id }];
    const claveHorasB = ['barberias', ID_B, 'disponibilidad', 'horarios', { servicioId: CORTE.id }];

    let mutCancelar!: ReturnType<typeof useCancelarCita>;
    let mutReprogramar!: ReturnType<typeof useReprogramarCita>;
    let mutCambiarServicio!: ReturnType<typeof useCambiarServicioCita>;
    function Probador() {
      mutCancelar = useCancelarCita();
      mutReprogramar = useReprogramarCita();
      mutCambiarServicio = useCambiarServicioCita();
      return null;
    }

    await renderConConsultas(<Probador />, cliente);

    const sembrarB = () => {
      cliente.setQueryData(claveDiasB, []);
      cliente.setQueryData(claveHorasB, { fecha: '2026-12-02', horarios: [] });
      expect(cliente.getQueryState(claveDiasB)?.isInvalidated).toBe(false);
      expect(cliente.getQueryState(claveHorasB)?.isInvalidated).toBe(false);
    };

    sembrarB();
    await act(async () => {
      await mutCancelar.mutateAsync({ id: CITA_ID });
    });
    expect(cliente.getQueryState(claveDiasB)?.isInvalidated).toBe(true);
    expect(cliente.getQueryState(claveHorasB)?.isInvalidated).toBe(true);

    sembrarB();
    await act(async () => {
      await mutReprogramar.mutateAsync({
        id: CITA_ID,
        barberiaId: ID,
        entrada: { iniciaEn: INICIA_EN },
      });
    });
    expect(cliente.getQueryState(claveDiasB)?.isInvalidated).toBe(true);
    expect(cliente.getQueryState(claveHorasB)?.isInvalidated).toBe(true);

    sembrarB();
    await act(async () => {
      await mutCambiarServicio.mutateAsync({
        id: CITA_ID,
        barberiaId: ID,
        entrada: { servicioId: CORTE.id },
      });
    });
    expect(cliente.getQueryState(claveDiasB)?.isInvalidated).toBe(true);
    expect(cliente.getQueryState(claveHorasB)?.isInvalidated).toBe(true);
  });

  it('LIMITE_DE_CITAS muestra su mensaje en español', async () => {
    api(async () => errorApi(409, 'LIMITE_DE_CITAS'));
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(await screen.findByText('Ya tienes 3 citas activas en La Navaja.')).toBeTruthy();
  });

  it('RES-12: DATOS_INVALIDOS de las notas se marca en el campo', async () => {
    api(async () =>
      errorApi(400, 'DATOS_INVALIDOS', [{ campo: 'notas', mensaje: 'Notas no válidas' }]),
    );
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Hola');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    expect(await screen.findByText('Notas no válidas')).toBeTruthy();
    expect(screen.queryByTestId('aviso-resumen')).toBeNull();
  });

  it('sin iniciaEn pide volver a elegir la hora conservando servicio y barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByTestId('sin-hora')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otra hora' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: RUTA_FECHA_HORA,
      params: { id: ID, servicioId: CORTE.id, barberoId: LUIS.id },
    });
    expect(envios()).toHaveLength(0);
  });
});

describe('T10.321: resumen sin sorpresas (D-145)', () => {
  // La cita es el miércoles 2 a las 13:00 en Guayaquil; con 120 minutos, el plazo vence a las 11:00.
  const relojEn = (iso: string) => jest.useFakeTimers({ now: new Date(iso), advanceTimers: true });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useFakeTimers({
      now: new Date('2026-12-01T15:00:00.000Z'),
      doNotFake: [
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'performance',
        'hrtime',
      ],
    });
  });

  it('con un día de margen dice el plazo como siempre', async () => {
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByText('Puedes cancelar hasta mañana 11:00.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-plazo-vencido')).toBeNull();
  });

  it('a 11 minutos del plazo dice «Solo puedes cancelar hasta las 11:00»', async () => {
    relojEn('2026-12-02T15:49:00.000Z');
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByText('Solo puedes cancelar hasta las 11:00')).toBeTruthy();
  });

  it('con el plazo pasado avisa que ya no podrá cancelarla ni cambiarla', async () => {
    relojEn('2026-12-02T16:30:00.000Z');
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(
      await screen.findByText('Con esta hora ya no podrás cancelar ni cambiarla desde la app'),
    ).toBeTruthy();
    expect(screen.queryByTestId('nota-cancelacion')).toBeNull();
  });

  it('el aviso cambia si el plazo vence con la pantalla abierta', async () => {
    relojEn('2026-12-02T15:59:30.000Z');
    api();
    await renderConConsultas(<ReservaResumen />);
    expect(await screen.findByText('Solo puedes cancelar hasta las 11:00')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });

    expect(screen.getByTestId('aviso-plazo-vencido')).toBeTruthy();
  });

  it.each([
    ['2026-12-02T13:00:00.000Z', 'Hoy, 13:00'],
    ['2026-12-01T15:00:00.000Z', 'Mañana, 13:00'],
    ['2026-11-28T15:00:00.000Z', 'Mié 2 dic, 13:00'],
  ])('la barra muestra «Tu cita» con el día (%s → %s) y no el total', async (ahora, valor) => {
    relojEn(ahora);
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByLabelText(`Tu cita, ${valor}`)).toBeTruthy();
    expect(screen.getByLabelText('Total: 25 dólares')).toBeTruthy();
    expect(screen.getAllByText('$25')).toHaveLength(1);
  });

  const QUITO = { latitud: -0.18, longitud: -78.47 };

  it.each([
    ['lejos', { lat: -2.17, lng: -79.9 }, true],
    ['cerca', { lat: -0.21, lng: -78.5 }, false],
    ['sin ubicación', null, false],
  ])('barbería %s: avisa la distancia solo a más de 50 km', async (_, posicion, avisa) => {
    jest.spyOn(ubicacion, 'ubicacionConocida').mockReturnValue(posicion);
    const pidePermiso = jest.spyOn(ubicacion, 'obtenerUbicacion');
    api();
    const original = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation(async (url, opciones) =>
      new URL(url).pathname === `/api/v1/barberias/${ID}`
        ? respuesta(200, { datos: { ...DETALLE, ...QUITO } })
        : original(url, opciones),
    );
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('ticket-resumen');

    if (avisa) {
      expect(screen.getByText(/^Esta barbería está a 2\d\d km de ti\.$/)).toBeTruthy();
    } else {
      expect(screen.queryByTestId('aviso-barberia-lejos')).toBeNull();
    }
    expect(pidePermiso).not.toHaveBeenCalled();
  });
});

describe('T3.8: revisión de seguridad del resumen', () => {
  it('D6: un iniciaEn fuera del bloque de 15 minutos pide elegir la hora, sin POST', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: '2026-12-02T18:07:00.000Z' };
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByTestId('sin-hora')).toBeTruthy();
    expect(screen.queryByTestId('boton-confirmar')).toBeNull();
  });

  it('un iniciaEn que no es ISO con zona pide elegir la hora', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: '2026-12-02 13:00' };
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByTestId('sin-hora')).toBeTruthy();
  });

  it('DATOS_INVALIDOS que no es de las notas ofrece elegir otra hora', async () => {
    api(async () =>
      errorApi(400, 'DATOS_INVALIDOS', [{ campo: 'iniciaEn', mensaje: 'Fuera de bloque' }]),
    );
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(await screen.findByTestId('boton-salida-otra-hora')).toBeTruthy();
    expect(screen.getByText('Revisa los datos marcados.')).toBeTruthy();
  });

  it('RN-23: NO_ENCONTRADO con un barbero elegido ofrece elegir otro barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
    api(async () => errorApi(404, 'NO_ENCONTRADO'));
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await fireEvent.press(await screen.findByTestId('boton-salida-barbero'));

    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('D-109: confirma con el barbero del perfil y conserva su id al volver a Servicio', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      barberoFijo: '1',
      iniciaEn: INICIA_EN,
    };
    const cliente = crearClienteConsultas();
    const perfilAnterior = {
      nombreVisible: 'Luis',
      urlFoto: null,
      barberia: { id: ID, nombre: 'La Navaja' },
      aceptaReservas: true,
      servicios: [{ id: CORTE.id, nombre: CORTE.nombre }],
    };
    const clavePerfil = clavePerfilBarberoReserva(ID, LUIS.id);
    cliente.setQueryData(clavePerfil, perfilAnterior);
    api(async () => errorApi(409, 'SERVICIO_NO_OFRECIDO'));
    const { unmount } = await renderConConsultas(<ReservaResumen />, cliente);

    const confirmar = await screen.findByTestId('boton-confirmar');
    expect(screen.getByRole('progressbar', { name: 'Paso 3 de 3' })).toBeTruthy();
    await fireEvent.press(confirmar);
    await fireEvent.press(await screen.findByTestId('boton-salida-servicio'));

    expect(envios()).toEqual([
      expect.objectContaining({ servicioId: CORTE.id, barberoId: LUIS.id }),
    ]);
    expect(screen.queryByTestId('boton-salida-barbero')).toBeNull();
    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID, barberoId: LUIS.id, barberoFijo: '1' },
    });
    expect(cliente.getQueryData(clavePerfil)).toBeUndefined();

    await unmount();
    mockParametros = { id: ID, barberoId: LUIS.id, barberoFijo: '1' };
    const apiNormal = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation((url, opciones) => {
      if (new URL(url).pathname === `/api/v1/barberias/${ID}/barberos/${LUIS.id}`) {
        return Promise.resolve(respuesta(200, { datos: { ...perfilAnterior, servicios: [] } }));
      }
      return apiNormal(url, opciones);
    });
    await renderConConsultas(<ReservaServicio />, cliente);
    expect(await screen.findByTestId('sin-servicios')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^Corte/ })).toBeNull();
  });

  it('IA-05, D-37: NO_ENCONTRADO con consultaEstiloId la descarta al elegir otro barbero', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      iniciaEn: INICIA_EN,
      consultaEstiloId: '77777777-7777-4777-8777-777777777777',
    };
    api(async () => errorApi(404, 'NO_ENCONTRADO'));
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await fireEvent.press(await screen.findByTestId('boton-salida-barbero'));

    // Sin la consulta, el siguiente intento no repite el mismo NO_ENCONTRADO.
    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('RECURSO_INACTIVO con Cualquiera disponible ofrece elegir otro servicio', async () => {
    api(async () => errorApi(409, 'RECURSO_INACTIVO'));
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await fireEvent.press(await screen.findByTestId('boton-salida-servicio'));

    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('LIMITE_DE_CITAS solo ofrece Volver a Explorar', async () => {
    api(async () => errorApi(409, 'LIMITE_DE_CITAS'));
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await fireEvent.press(await screen.findByTestId('boton-salida-explorar'));

    expect(screen.queryByTestId('boton-salida-otra-hora')).toBeNull();
    expect(mockDescartarHasta).toHaveBeenCalledWith('/explorar');
  });

  it('D2: tras un error de red las notas se bloquean para reintentar lo mismo', async () => {
    api(async () => {
      throw new TypeError('Network request failed');
    });
    await renderConConsultas(<ReservaResumen />);

    expect((await screen.findByTestId('campo-notas')).props.editable).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await screen.findByTestId('aviso-resumen');
    expect(screen.getByTestId('campo-notas').props.editable).toBe(false);
  });

  it('las notas cierran el teclado con Enter, sanean texto pegado y el contador se lee completo', async () => {
    api();
    await renderConConsultas(<ReservaResumen />);

    const campo = await screen.findByTestId('campo-notas');
    expect(campo.props.multiline).toBe(true);
    expect(campo.props.submitBehavior).toBe('blurAndSubmit');
    expect(campo.props.returnKeyType).toBe('done');
    await fireEvent.changeText(campo, 'Linea uno\nLinea dos');
    expect(screen.getByTestId('campo-notas').props.value).toBe('Linea uno Linea dos');
    expect(screen.getByLabelText('19 de 200 caracteres')).toBeTruthy();
  });

  it('D-110: conserva la nota escrita tras pulsar Cambiar servicio y volver al Resumen', async () => {
    api();
    const cliente = crearClienteConsultas();
    const primero = await renderConConsultas(<ReservaResumen />, cliente);

    const campo = await screen.findByTestId('campo-notas');
    await fireEvent.changeText(campo, 'Bajito a los lados');
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));

    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: {
        id: ID,
        servicioId: CORTE.id,
        iniciaEn: INICIA_EN,
        fecha: '2026-12-02',
        cambiar: 'servicio',
      },
    });
    await primero.unmount();

    // Al volver al Resumen con otro servicio o el mismo, la nota sigue presente.
    await renderConConsultas(<ReservaResumen />, cliente);
    expect((await screen.findByTestId('campo-notas')).props.value).toBe('Bajito a los lados');
    expect(screen.getByText('18/200')).toBeTruthy();
  });

  it('D-110, D2: conserva la clave con los mismos datos y la renueva al cambiar el barbero', async () => {
    api(async () => errorApi(409, 'FUERA_DE_HORARIO'));

    const cliente = crearClienteConsultas();
    // 1. Primer intento con Cualquiera disponible.
    const visita1 = await renderConConsultas(<ReservaResumen />, cliente);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await screen.findByTestId('aviso-resumen');
    await visita1.unmount();

    // 2. Vuelve al Resumen con los mismos datos: conserva la misma claveIdempotencia.
    const visita2 = await renderConConsultas(<ReservaResumen />, cliente);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await screen.findByTestId('aviso-resumen');
    await visita2.unmount();

    // 3. Cambia el barbero a Luis: la claveIdempotencia se renueva.
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, iniciaEn: INICIA_EN };
    await renderConConsultas(<ReservaResumen />, cliente);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await screen.findByTestId('aviso-resumen');

    const cuerpos = envios();
    expect(cuerpos).toHaveLength(3);
    expect(cuerpos[0]?.claveIdempotencia).toMatch(UUID);
    expect(cuerpos[1]?.claveIdempotencia).toBe(cuerpos[0]?.claveIdempotencia);
    expect(cuerpos[2]?.claveIdempotencia).toMatch(UUID);
    expect(cuerpos[2]?.claveIdempotencia).not.toBe(cuerpos[0]?.claveIdempotencia);
  });

  it('D-110, D-109: oculta Cambiar barbero cuando la reserva viene del enlace del barbero', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      barberoFijo: '1',
      iniciaEn: INICIA_EN,
    };
    api();
    await renderConConsultas(<ReservaResumen />);

    await screen.findByTestId('ticket-resumen');
    expect(screen.getByTestId('boton-cambiar-hora')).toBeTruthy();
    expect(screen.getByTestId('boton-cambiar-servicio')).toBeTruthy();
    expect(screen.queryByTestId('boton-cambiar-barbero')).toBeNull();
  });

  it.each(['claro', 'oscuro'] as const)(
    'T10.124: los tres Cambiar llevan el mismo subrayado en colorTinta en modo %s',
    async (modo) => {
      api();
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <ReservaResumen />
        </ForzarModo>,
      );
      await screen.findByTestId('ticket-resumen');

      for (const id of ['boton-cambiar-hora', 'boton-cambiar-servicio', 'boton-cambiar-barbero']) {
        const subrayado = screen.getByTestId(`${id}-subrayado`);
        expect(subrayado).toHaveStyle({
          borderBottomWidth: 1,
          borderBottomColor: colores[modo].colorTinta,
        });
        expect(within(screen.getByTestId(id)).getByText('Cambiar')).toHaveStyle({
          color: colores[modo].colorTinta,
        });
      }
    },
  );
});

describe('T3.8 y T3.10: Cita lista', () => {
  it('RES-06: resumen → éxito muestra la cita de la caché con el barbero asignado, sin GET /citas/:id', async () => {
    api();
    const cliente = crearClienteConsultas();
    const resumen = await renderConConsultas(<ReservaResumen />, cliente);
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    await resumen.unmount();

    mockParametros = { id: ID, citaId: CITA_ID };
    await renderConConsultas(<ReservaExito />, cliente);

    // El ticket lleva el estado, el día y la hora en la zona de la barbería, y el barbero asignado.
    expect(
      await screen.findByLabelText(
        /^Confirmada, Miércoles 2 dic · 13:00, Corte con Luis · 30 min$/,
      ),
    ).toBeTruthy();
    expect(screen.getByRole('header', { name: '¡Cita lista!' })).toBeTruthy();
    expect(screen.getByText('Te esperamos en La Navaja.')).toBeTruthy();
    expect(pedidosCita()).toBe(0);
  });

  it('con la cita en la caché no pide nada a /citas', async () => {
    mockParametros = { id: ID, citaId: CITA_ID };
    api();
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveCita(CITA_ID), CITA);
    await renderConConsultas(<ReservaExito />, cliente);

    expect(await screen.findByTestId('ticket-cita')).toBeTruthy();
    expect(screen.getByText('Te esperamos en La Navaja.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-sin-detalle')).toBeNull();
    expect(pedidosCita()).toBe(0);
  });

  it('con movimiento reducido el ticket y el sello aparecen sin animación y vibran una vez', async () => {
    mockReducir = true;
    try {
      mockParametros = { id: ID, citaId: CITA_ID };
      api();
      jest.mocked(withSpring).mockClear();
      jest.mocked(withTiming).mockClear();
      jest.mocked(haptica.exito).mockClear();
      const cliente = crearClienteConsultas();
      cliente.setQueryData(claveCita(CITA_ID), CITA);
      await renderConConsultas(<ReservaExito />, cliente);

      expect(await screen.findByTestId('hora-ticket')).toHaveTextContent('13:00');
      expect(screen.getByTestId('sello-cita')).toHaveTextContent('RESERVADO');
      expect(withSpring).not.toHaveBeenCalled();
      expect(withTiming).not.toHaveBeenCalled();
      expect(haptica.exito).toHaveBeenCalledTimes(1);
    } finally {
      mockReducir = false;
    }
  });

  it('sin la cita en la caché muestra el aviso propio y Volver a Explorar, sin llamar a la API', async () => {
    mockParametros = { id: ID, citaId: CITA_ID };
    api();
    await renderConConsultas(<ReservaExito />);

    expect(await screen.findByTestId('aviso-sin-detalle')).toBeTruthy();
    expect(screen.getByText('Tu cita se creó. Pronto podrás verla en Mis citas.')).toBeTruthy();
    expect(fetchSimulado).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-volver-explorar'));
    expect(mockDescartarHasta).toHaveBeenCalledWith('/explorar');
  });
});

describe('D-128, T10.215: «Dile a tu barbero» en las notas del Resumen', () => {
  const CONSULTA_ID = '77777777-7777-4777-8777-777777777777';
  const SUGERIDA = 'Fade bajo: Degradado bajo en los lados.';
  const PIE = 'Lo sugirió el asesor. Puedes cambiarlo o borrarlo';

  const sugerir = (nombre = 'Fade bajo', indicacion = 'Degradado bajo en los lados.') =>
    proponerNotaAsesor(CONSULTA_ID, nombre, indicacion);

  async function abrirResumen(conConsulta = true) {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      iniciaEn: INICIA_EN,
      ...(conConsulta ? { consultaEstiloId: CONSULTA_ID } : {}),
    };
    api();
    const vista = await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('campo-notas');
    return vista;
  }
  const notas = () => screen.getByTestId('campo-notas').props.value;

  beforeEach(() => descartarNotaAsesor());

  it('llega escrita, con el pie, y viaja como nota del cliente (nunca en la ruta)', async () => {
    sugerir();
    await abrirResumen();

    await waitFor(() => expect(notas()).toBe(SUGERIDA));
    expect(screen.getByText(PIE)).toBeTruthy();
    expect(JSON.stringify(mockParametros)).not.toContain('Degradado');

    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() => expect(envios()).toHaveLength(1));
    expect(envios()[0]).toMatchObject({ notas: SUGERIDA, consultaEstiloId: CONSULTA_ID });
  });

  it('si el cliente la cambia, es suya: se va el pie y otro corte no la pisa', async () => {
    sugerir();
    const vista = await abrirResumen();
    await waitFor(() => expect(notas()).toBe(SUGERIDA));

    await fireEvent.changeText(screen.getByTestId('campo-notas'), 'Solo las puntas');
    expect(screen.queryByText(PIE)).toBeNull();
    await vista.unmount();

    sugerir('Quiff', 'Volumen al frente.');
    await abrirResumen();
    expect(notas()).toBe('Solo las puntas');
  });

  it('si la borra, no vuelve a aparecer', async () => {
    sugerir();
    const vista = await abrirResumen();
    await waitFor(() => expect(notas()).toBe(SUGERIDA));
    await fireEvent.changeText(screen.getByTestId('campo-notas'), '');
    await vista.unmount();

    sugerir();
    await abrirResumen();
    expect(notas()).toBe('');
    expect(screen.queryByText(PIE)).toBeNull();
  });

  it('al cambiar de corte sin haberla tocado, se actualiza', async () => {
    sugerir();
    const vista = await abrirResumen();
    await waitFor(() => expect(notas()).toBe(SUGERIDA));
    await vista.unmount();

    sugerir('Quiff', 'Volumen al frente.');
    await abrirResumen();
    await waitFor(() => expect(notas()).toBe('Quiff: Volumen al frente.'));
  });

  it('nunca reemplaza lo que el cliente había escrito antes', async () => {
    const vista = await abrirResumen(false);
    await fireEvent.changeText(screen.getByTestId('campo-notas'), 'Con barba');
    await vista.unmount();

    sugerir();
    await abrirResumen();
    expect(notas()).toBe('Con barba');
    expect(screen.queryByText(PIE)).toBeNull();
  });

  it('una reserva normal no la recibe, y al descartar el flujo del asesor desaparece', async () => {
    sugerir();
    const vista = await abrirResumen(false);
    expect(notas()).toBe('');
    await vista.unmount();

    descartarFlujoAsesor();
    await abrirResumen();
    expect(notas()).toBe('');
  });

  it('si la reserva deja de ser la de esa consulta, se retira lo que puso el asesor', async () => {
    sugerir();
    const vista = await abrirResumen();
    await waitFor(() => expect(notas()).toBe(SUGERIDA));
    await vista.unmount();

    await abrirResumen(false);
    await waitFor(() => expect(notas()).toBe(''));
  });

  it('descartado el flujo (10 min en segundo plano), sigue en su reserva y se retira si cambia', async () => {
    sugerir();
    const vista = await abrirResumen();
    await waitFor(() => expect(notas()).toBe(SUGERIDA));
    await act(async () => descartarFlujoAsesor());
    expect(notas()).toBe(SUGERIDA);
    expect(screen.getByText(PIE)).toBeTruthy();
    await vista.unmount();

    await abrirResumen(false);
    await waitFor(() => expect(notas()).toBe(''));
  });

  it('cabe en el máximo de las notas, cortada en una palabra', () => {
    const texto = textoDeSugerencia('Fade bajo', 'muy corto a los lados '.repeat(20));

    expect(texto.length).toBeLessThanOrEqual(200);
    expect(texto).toMatch(/^Fade bajo: .*(muy|corto|a|los|lados)…$/);
  });
});

describe('D-137: el latón del resumen', () => {
  it('solo la fecha va en latón', async () => {
    api();
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('ticket-resumen');

    const usos = usosDeLaton(screen.toJSON(), colores.claro);

    expect(usos).toHaveLength(1);
    expect(usos[0]).toMatch(/^Text:color:.*2 de diciembre/i);
  });
});

// E4D.BM (D-146, T10.323): el importe del anticipo se sabe antes de confirmar.
describe('D-146: anticipo en el Resumen', () => {
  // La hora de la prueba son las 10:00 en Guayaquil; la cita, el 2 de diciembre a las 13:00.
  const PREVISTO = {
    requiereAnticipo: true,
    monto: '2.00',
    saldo: '23.00',
    minutosParaPagar: 15,
    devolucionHastaEn: '2026-12-02T16:00:00.000Z',
  };
  const POLITICA = {
    monto: '2.00',
    venceEn: '2026-12-01T15:15:00.000Z',
    devolucionHastaEn: PREVISTO.devolucionHastaEn,
    zonaHoraria: 'America/Guayaquil',
    condiciones: 'Condiciones de prueba',
    minutosMinCancelacion: 120,
  };

  function conAnticipo(
    consulta: () => Promise<Response> = async () => respuesta(200, { datos: PREVISTO }),
    crear?: () => Promise<Response>,
  ) {
    api(crear);
    const resto = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/anticipo-previsto')) return consulta();
      if (ruta === `/api/v1/barberias/${ID}`) {
        return respuesta(200, { datos: { ...DETALLE, anticipoPosible: true } });
      }
      return resto(url, opciones);
    });
  }
  const previsto = (cambios: Partial<typeof PREVISTO>) => async () =>
    respuesta(200, { datos: { ...PREVISTO, ...cambios } });

  it('pone los importes en el ticket, un solo plazo y el monto en la etiqueta del botón', async () => {
    conAnticipo();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByLabelText('Pagas ahora $2.00')).toBeTruthy();
    expect(screen.getByLabelText('En la barbería $23.00')).toBeTruthy();
    expect(screen.getByTestId('linea-pago-reserva')).toHaveTextContent(
      'Tendrás 15 minutos para pagar.',
    );
    expect(screen.getByText('Devolución completa si cancelas hasta mañana, 11:00')).toBeTruthy();
    expect(screen.queryByText(/Puedes cancelar hasta/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reservar y pagar $2.00' })).toBeTruthy();
    expect(screen.getByText('Reservar y pagar')).toBeTruthy();
  });

  it('a menos de una hora del plazo lo dice con la hora', async () => {
    conAnticipo(previsto({ devolucionHastaEn: '2026-12-01T15:30:00.000Z' }));
    await renderConConsultas(<ReservaResumen />);

    expect(
      await screen.findByText('Solo puedes cancelar y recuperar tu anticipo hasta las 10:30'),
    ).toBeTruthy();
  });

  it('con el plazo vencido muestra un solo aviso', async () => {
    conAnticipo(previsto({ devolucionHastaEn: '2026-12-01T14:00:00.000Z' }));
    await renderConConsultas(<ReservaResumen />);

    expect(
      await screen.findByText(
        'Con esta hora ya no podrás cancelar ni cambiarla desde la app, y el anticipo no se devuelve si no puedes ir.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('nota-cancelacion')).toBeNull();
    expect(screen.queryByText(/Devolución completa/)).toBeNull();
    expect(screen.getAllByText(/ya no podrás cancelar/)).toHaveLength(1);
  });

  it('mientras carga deja el botón de siempre y no reserva filas', async () => {
    conAnticipo(() => new Promise<Response>(() => {}));
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByTestId('esqueleto-pago-reserva')).toBeTruthy();
    expect(screen.queryByTestId('importes-anticipo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  });

  it('sin anticipo dice que se paga en la barbería', async () => {
    conAnticipo(async () => respuesta(200, { datos: { requiereAnticipo: false } }));
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByText('Pagas en la barbería al terminar tu corte.')).toBeTruthy();
    expect(screen.queryByTestId('importes-anticipo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  });

  it('con ANTICIPO_NO_DISPONIBLE dice lo mismo que al confirmar, sin bloquear', async () => {
    conAnticipo(async () => errorApi(409, 'ANTICIPO_NO_DISPONIBLE'));
    await renderConConsultas(<ReservaResumen />);

    expect(
      await screen.findByText('El pago en línea no está disponible. Inténtalo de nuevo.'),
    ).toBeTruthy();
    expect(screen.queryByText(/requiere anticipo/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cita' })).not.toBeDisabled();
  });

  it('si la consulta falla deja el texto de siempre y se puede reservar', async () => {
    conAnticipo(async () => errorApi(500, 'INTERNO'));
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByText(/Si tu reserva requiere anticipo/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar cita' }));
    await waitFor(() => expect(envios()).toHaveLength(1));
  });

  it.each([
    { monto: '2.00', destino: `/citas/${CITA_ID}/anticipo` },
    { monto: '3.00', destino: `/citas/${CITA_ID}/anticipo?cambio=1` },
  ])('al crear con anticipo de $monto va a $destino', async ({ monto, destino }) => {
    conAnticipo(undefined, async () =>
      respuesta(201, {
        datos: { ...CITA, estado: 'PENDIENTE', politicaAnticipo: { ...POLITICA, monto } },
      }),
    );
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('importes-anticipo');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith(destino));
  });

  it('si se dijo que se pagaba en la barbería y al final hay anticipo, el pago lo explica', async () => {
    conAnticipo(
      async () => respuesta(200, { datos: { requiereAnticipo: false } }),
      async () =>
        respuesta(201, { datos: { ...CITA, estado: 'PENDIENTE', politicaAnticipo: POLITICA } }),
    );
    await renderConConsultas(<ReservaResumen />);
    await screen.findByText('Pagas en la barbería al terminar tu corte.');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith(`/citas/${CITA_ID}/anticipo?cambio=nuevo`),
    );
  });

  it('si al final no se pide anticipo, la confirmación lo dice', async () => {
    conAnticipo();
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('importes-anticipo');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith(
        expect.objectContaining({ params: expect.objectContaining({ sinAnticipo: '1' }) }),
      ),
    );
  });

  it('la consulta no se guarda en disco', () => {
    expect(esClavePersistible(claveAnticipoPrevisto(ID, CORTE.id, INICIA_EN))).toBe(false);
  });
});
