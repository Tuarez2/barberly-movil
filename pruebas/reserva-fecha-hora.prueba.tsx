// T3.8 parte A: reserva paso 3 Fecha y hora (RES-03, RES-04, RES-02, RN-23, D-26) y el resumen
// provisional. Se simula fetch para usar las consultas reales; solo Date es falso (hoy fijo).
import { fireEvent, screen, within } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { colores } from '@/tema';
import type {
  BarberoBarberia,
  DetalleBarberia,
  DiaDisponible,
  ServicioBarberia,
} from '@/api/contrato';

import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import { usosDeLaton } from './usos-de-laton';
import { barberiaAtiende } from '@/reserva/reglas-reserva';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockVolver = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    dismissTo: mockDescartarHasta,
    canGoBack: () => true,
  }),
  // El Resumen renueva el anticipo al volver a la pantalla (D-146).
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
// T8.27: el botón de lista de espera consulta GET /lista-espera/mias solo con sesión.
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({ estado: 'con-sesion' }),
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
const BARBA: ServicioBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Barba',
  descripcion: null,
  precio: '10.50',
  duracionMinutos: 20,
};
const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id, BARBA.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};
const MARIO: BarberoBarberia = {
  id: '44444444-4444-4444-8444-444444444444',
  nombreVisible: 'Mario',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

function detalle(zonaHoraria: string): DetalleBarberia {
  return {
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
    zonaHoraria,
    reglas: {
      minutosMinCancelacion: 120,
      minutosMinAnticipacion: 30,
      diasMaxAnticipacion: 30,
      maxCitasActivas: 3,
    },
  };
}

// Hoy: martes 1 de diciembre de 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-01T15:00:00.000Z');
const HOY = '2026-12-01';
const ULTIMO = '2026-12-31'; // 31 días contando hoy (MAXIMO_DIAS_DISPONIBILIDAD).

// Diciembre completo: hoy ya sin horarios, el 2 y el 3 con horario libre según /dias.
function diasDiciembre(disponibles: string[] = ['2026-12-02', '2026-12-03']): DiaDisponible[] {
  return Array.from({ length: 31 }, (_, indice) => {
    const fecha = `2026-12-${String(indice + 1).padStart(2, '0')}`;
    const disponible = disponibles.includes(fecha);
    return {
      fecha,
      disponible,
      libres: disponible ? 4 : 0,
      cerrado: false,
      primerInicio: disponible ? `${fecha}T14:00:00.000Z` : null,
    };
  });
}

const HORARIOS: Record<string, string[]> = {
  // 09:00, 09:15, 13:00 y 18:30 en Guayaquil.
  '2026-12-02': [
    '2026-12-02T14:00:00.000Z',
    '2026-12-02T14:15:00.000Z',
    '2026-12-02T18:00:00.000Z',
    '2026-12-02T23:30:00.000Z',
  ],
  // /dias lo marcó libre, pero se ocupó antes de pedir los horarios.
  '2026-12-03': [],
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function errorApi(status: number, codigo: string) {
  return respuesta(status, { error: { codigo, mensaje: 'x' } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

interface OpcionesApi {
  zona?: string;
  dias?: DiaDisponible[];
  // Respuesta forzada de /disponibilidad (sin /dias).
  horarios?: (fecha: string) => Promise<Response>;
  // Lo que cambia del detalle de la barbería (horarios y cierres, D-145).
  extra?: Partial<DetalleBarberia>;
  // Cita devuelta por GET /citas/:id en modo reprogramar.
  cita?: {
    id: string;
    iniciaEn: string;
    barbero: { id: string; nombreVisible: string };
    servicio?: { id: string; nombre: string };
  };
}

function api({
  zona = 'America/Guayaquil',
  dias = diasDiciembre(),
  horarios,
  extra,
  cita,
}: OpcionesApi = {}) {
  fetchSimulado.mockImplementation(async (url) => {
    const { pathname: ruta, searchParams } = new URL(url);
    if (cita && ruta === `/api/v1/citas/${cita.id}`) return respuesta(200, { datos: cita });
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE, BARBA] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS, MARIO] });
    if (ruta.endsWith('/disponibilidad/dias')) return respuesta(200, { datos: dias });
    if (ruta.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha') ?? '';
      if (horarios) return horarios(fecha);
      const lista = HORARIOS[fecha] ?? [];
      return respuesta(200, {
        datos: { fecha, horarios: lista.map((iniciaEn) => ({ iniciaEn })) },
      });
    }
    if (ruta === `/api/v1/barberias/${ID}`)
      return respuesta(200, { datos: { ...detalle(zona), ...extra } });
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

function llamadas(sufijo: string): URL[] {
  return fetchSimulado.mock.calls
    .map(([url]) => new URL(url))
    .filter((url) => url.pathname.endsWith(sufijo));
}

function consulta(url: URL | undefined): Record<string, string> {
  return Object.fromEntries(url?.searchParams ?? []);
}

describe('T3.8: reserva, paso 3 Fecha y hora', () => {
  beforeAll(() => {
    // Solo el reloj de Date: React Query y Reanimated siguen con temporizadores reales.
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

  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID, servicioId: CORTE.id };
  });

  it('RES-03, NOT-04: pide los próximos 31 días desde hoy y permite tocar un día sin horarios para ver la lista de espera', async () => {
    api();
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<ReservaFechaHora />);

    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    await responder();
    const hoy = await screen.findByTestId(`dia-${HOY}`);
    expect(screen.getByRole('progressbar', { name: 'Paso 3 de 4' })).toBeTruthy();
    expect(screen.getByTestId('tarjeta-tu-reserva')).toBeTruthy();
    expect(screen.getByText('Corte')).toBeTruthy();
    expect(screen.getByText('30 min · con quien esté disponible')).toBeTruthy();
    expect(screen.getByText('La Navaja')).toBeTruthy();
    expect(screen.getByText('Diciembre')).toBeTruthy();

    const [dias] = llamadas('/disponibilidad/dias');
    expect(dias?.pathname).toBe(`/api/v1/barberias/${ID}/disponibilidad/dias`);
    // RES-02: Cualquiera disponible no envía barberoId. D-112: la app cliente pide considerarMisCitas.
    expect(consulta(dias)).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      desde: HOY,
      hasta: ULTIMO,
    });

    expect(hoy.props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(hoy.props.accessibilityHint).toBe('Sin horarios. Toca para unirte a la lista de espera');
    expect(screen.getByLabelText('martes 1 de diciembre, sin horas libres')).toBeTruthy();
    expect(screen.getByTestId('dia-2026-12-02').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: false,
    });
    expect(screen.queryByTestId('boton-lista-espera')).toBeNull();

    // Un día sin horarios se puede elegir y ofrece unirse a la lista de espera.
    await fireEvent.press(hoy);
    expect(await screen.findByTestId('sin-horarios')).toBeTruthy();
    expect(screen.getByText('Este día está lleno')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Avísame si se libera un horario' })).toBeTruthy();
    expect(llamadas('/disponibilidad').some((url) => url.searchParams.get('fecha') === HOY)).toBe(
      true,
    );
  });

  it('RES-04: muestra los horarios del primer día libre en la hora de la barbería, en bloques', async () => {
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('09:00')).toBeTruthy();
    expect(screen.getByLabelText('Horarios del miércoles, 2 de diciembre')).toBeTruthy();
    const [horarios] = llamadas('/disponibilidad');
    expect(horarios?.pathname).toBe(`/api/v1/barberias/${ID}/disponibilidad`);
    expect(consulta(horarios)).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      fecha: '2026-12-02',
    });

    const manana = within(screen.getByTestId('bloque-manana'));
    expect(manana.getByText('Por la mañana')).toBeTruthy();
    expect(manana.getByText('09:00')).toBeTruthy();
    expect(manana.getByText('09:15')).toBeTruthy();
    expect(within(screen.getByTestId('bloque-tarde')).getByText('13:00')).toBeTruthy();
    expect(within(screen.getByTestId('bloque-noche')).getByText('18:30')).toBeTruthy();
  });

  it('RES-02, RES-04: con un barbero elegido, días y horarios se piden con su barberoId', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('09:00')).toBeTruthy();
    expect(screen.getByText('30 min · con Luis')).toBeTruthy();
    expect(screen.getByText('La Navaja')).toBeTruthy();
    expect(consulta(llamadas('/disponibilidad/dias')[0])).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      barberoId: LUIS.id,
      desde: HOY,
      hasta: ULTIMO,
    });
    expect(consulta(llamadas('/disponibilidad')[0])).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      barberoId: LUIS.id,
      fecha: '2026-12-02',
    });
  });

  it('RES-04: las horas salen en la zona horaria de la barbería, no en una fija', async () => {
    // Madrid en diciembre es UTC+1: 14:00Z son las 15:00 y "hoy" ya es el 1 de diciembre allí.
    api({ zona: 'Europe/Madrid' });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('15:00')).toBeTruthy();
    expect(screen.queryByText('09:00')).toBeNull();
    expect(within(screen.getByTestId('bloque-tarde')).getByText('15:15')).toBeTruthy();
    expect(within(screen.getByTestId('bloque-noche')).getByText('19:00')).toBeTruthy();
    // 23:30Z son las 00:30 del día siguiente en Madrid: cae en la mañana.
    expect(within(screen.getByTestId('bloque-manana')).getByText('00:30')).toBeTruthy();
  });

  it('D-109: Fecha y hora es paso 2 de 3 y conserva el barbero en disponibilidad y resumen', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, barberoFijo: '1' };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    await fireEvent.press(await screen.findByText('09:00'));
    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 3' })).toBeTruthy();
    expect(consulta(llamadas('/disponibilidad/dias')[0])).toMatchObject({ barberoId: LUIS.id });
    expect(consulta(llamadas('/disponibilidad')[0])).toMatchObject({ barberoId: LUIS.id });
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/resumen',
      params: { ...mockParametros, iniciaEn: '2026-12-02T14:00:00.000Z' },
    });
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('D-109: sin horarios vuelve a Servicio con el mismo barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, barberoFijo: '1' };
    api({ dias: diasDiciembre([]) });
    await renderConConsultas(<ReservaFechaHora />);

    expect(
      await screen.findByText(
        'Este barbero no tiene horarios libres en los próximos días para este servicio.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Elegir otro barbero' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro servicio' }));
    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID, barberoId: LUIS.id, barberoFijo: '1' },
    });
  });

  it('RES-03: elegir otro día pide sus horarios con esa fecha; sin horarios muestra el vacío', async () => {
    api();
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');

    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));

    expect(await screen.findByTestId('sin-horarios')).toBeTruthy();
    expect(screen.getByText('Este día está lleno')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Avísame si se libera un horario' })).toBeTruthy();
    expect(screen.queryByText('09:00')).toBeNull();
    expect(screen.getByTestId('dia-2026-12-03').props.accessibilityState).toMatchObject({
      selected: true,
    });
    const ultima = llamadas('/disponibilidad').at(-1);
    expect(consulta(ultima)).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      fecha: '2026-12-03',
    });
  });

  it('sin ningún día libre en el rango ofrece elegir otro barbero', async () => {
    api({ dias: diasDiciembre([]) });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('sin-dias')).toBeTruthy();
    expect(llamadas('/disponibilidad')).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro barbero' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('un error de red en los días se muestra con Reintentar', async () => {
    api();
    const normal = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, opciones) => {
      if (new URL(url).pathname.endsWith('/disponibilidad/dias')) {
        throw new TypeError('Network request failed');
      }
      return normal!(url, opciones);
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('error-dias')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();

    api();
    await fireEvent.press(screen.getByTestId('error-dias-reintentar'));
    expect(await screen.findByText('09:00')).toBeTruthy();
  });

  it('un error en los horarios se muestra con Reintentar sin perder el calendario', async () => {
    api({ horarios: async () => errorApi(500, 'INTERNO') });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('error-horarios')).toBeTruthy();
    expect(screen.getByTestId('calendario')).toBeTruthy();

    api();
    await fireEvent.press(screen.getByTestId('error-horarios-reintentar'));
    expect(await screen.findByText('09:00')).toBeTruthy();
  });

  it('RN-23: SERVICIO_NO_OFRECIDO de la disponibilidad pide elegir otro barbero, sin Reintentar', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: MARIO.id };
    api();
    const normal = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, opciones) =>
      new URL(url).pathname.endsWith('/disponibilidad/dias')
        ? errorApi(422, 'SERVICIO_NO_OFRECIDO')
        : normal!(url, opciones),
    );
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('barbero-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('error-dias')).toBeNull();
  });

  it('se elige una hora y Continuar abre el resumen con iniciaEn en UTC', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('Elige una hora')).toBeTruthy();
    const botonSinHora = screen.getByRole('button', {
      name: 'Continuar, elige una hora primero',
    });
    expect(botonSinHora).toBe(screen.getByTestId('boton-continuar'));
    expect(botonSinHora.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(await screen.findByText('13:00'));
    expect(screen.getByRole('button', { name: '13:00' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByText('Mié 2 dic · 13:00')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();

    const botonConHora = screen.getByRole('button', {
      name: 'Continuar con miércoles 2 a las 13:00',
    });
    expect(botonConHora).toBe(screen.getByTestId('boton-continuar'));
    await fireEvent.press(botonConHora);

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/resumen',
      params: {
        id: ID,
        servicioId: CORTE.id,
        barberoId: LUIS.id,
        iniciaEn: '2026-12-02T18:00:00.000Z',
      },
    });
  });

  it('el paso 3 sin servicioId pide elegir otro servicio', async () => {
    mockParametros = { id: ID };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('servicio-no-disponible')).toBeTruthy();
    expect(llamadas('/disponibilidad/dias')).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro servicio' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('el paso 3 con un barberoId inexistente pide elegir otro barbero', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: '99999999-9999-4999-8999-999999999999',
    };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('barbero-no-disponible')).toBeTruthy();
    expect(llamadas('/disponibilidad/dias')).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro barbero' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('RN-23: el paso 3 con un barbero que no ofrece el servicio pide elegir otro barbero', async () => {
    // Mario existe pero no ofrece Barba.
    mockParametros = { id: ID, servicioId: BARBA.id, barberoId: MARIO.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('barbero-no-disponible')).toBeTruthy();
    expect(llamadas('/disponibilidad/dias')).toHaveLength(0);
  });

  it('D-110: «Lo más pronto» aparece con el primer libre, pasa a Elegida y cambiar de día borra la hora', async () => {
    const dias = diasDiciembre().map((dia) => {
      if (dia.fecha === '2026-12-03') {
        return { ...dia, disponible: false, libres: 0, cerrado: true, primerInicio: null };
      }
      if (dia.fecha === '2026-12-02') {
        return { ...dia, libres: 9, primerInicio: '2026-12-02T14:00:00.000Z' };
      }
      if (dia.fecha === '2026-12-05') {
        return { ...dia, libres: 2, primerInicio: '2026-12-05T15:00:00.000Z' };
      }
      return dia;
    });
    api({
      dias,
      horarios: async () => {
        const ultimo = llamadas('/disponibilidad').at(-1);
        const fecha = ultimo?.searchParams.get('fecha') ?? '2026-12-02';
        const lista =
          fecha === '2026-12-05' ? ['2026-12-05T15:00:00.000Z'] : (HORARIOS[fecha] ?? []);
        return respuesta(200, {
          datos: { fecha, horarios: lista.map((iniciaEn) => ({ iniciaEn })) },
        });
      },
    });
    await renderConConsultas(<ReservaFechaHora />);

    // Presente «Lo más pronto»; D-145: sin leyenda de puntos.
    const pronto = await screen.findByTestId('lo-mas-pronto');
    expect(within(pronto).getByText('Mañana, 09:00')).toBeTruthy();
    expect(screen.queryByTestId('leyenda-dias')).toBeNull();
    expect(
      screen.getByLabelText('jueves 3 de diciembre, cerrado').props.accessibilityState,
    ).toEqual({ selected: false, disabled: true });

    // Tocar un día cerrado no dispara consulta de horarios para ese día.
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
    expect(
      llamadas('/disponibilidad').some((u) => u.searchParams.get('fecha') === '2026-12-03'),
    ).toBe(false);

    // Tocar «Elegir» en «Lo más pronto» selecciona ese día y esa hora, y el botón pasa a «Elegida».
    const botonPronto = screen.getByTestId('boton-elegir-pronto');
    expect(botonPronto.props.accessibilityLabel).toBe('Elegir mañana a las 09:00');
    expect(botonPronto.props.accessibilityState).toEqual({ selected: false });

    await fireEvent.press(botonPronto);
    expect(within(screen.getByTestId('boton-elegir-pronto')).getByText('Elegida')).toBeTruthy();
    expect(screen.getByTestId('boton-elegir-pronto').props.accessibilityState).toEqual({
      selected: true,
    });
    expect(
      screen.getByRole('button', { name: 'Continuar con miércoles 2 a las 09:00' }),
    ).toBeTruthy();

    // Cambiar de día borra la hora elegida, muestra «Elige una hora» y deshabilita Continuar.
    await fireEvent.press(screen.getByTestId('dia-2026-12-05'));
    await screen.findByTestId('hora-2026-12-05T15:00:00.000Z');
    expect(screen.getByText('Elige una hora')).toBeTruthy();
    const continuar = screen.getByRole('button', { name: 'Continuar, elige una hora primero' });
    expect(continuar.props.accessibilityState).toMatchObject({ disabled: true });
    expect(within(screen.getByTestId('boton-elegir-pronto')).getByText('Elegir')).toBeTruthy();
  });

  it('D-110: oculta «Lo más pronto» cuando no hay ningún día con libres > 0', async () => {
    const dias = diasDiciembre().map((dia) => ({
      ...dia,
      disponible: false,
      libres: 0,
      cerrado: false,
      primerInicio: null,
    }));
    api({ dias });
    await renderConConsultas(<ReservaFechaHora />);

    await screen.findByTestId('sin-dias');
    expect(screen.queryByTestId('lo-mas-pronto')).toBeNull();
  });

  it('D-110: la rejilla de horas usa 4 columnas en escala normal y baja a 3 columnas con fontScale 1,3', async () => {
    const cuatroManana = [
      '2026-12-02T14:00:00.000Z',
      '2026-12-02T14:30:00.000Z',
      '2026-12-02T15:00:00.000Z',
      '2026-12-02T15:30:00.000Z',
    ];
    const espiaDimensiones = jest.spyOn(Dimensions, 'get');
    const horarios4 = async () =>
      respuesta(200, {
        datos: {
          fecha: '2026-12-02',
          horarios: cuatroManana.map((iniciaEn) => ({ iniciaEn })),
        },
      });

    try {
      espiaDimensiones.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
      api({ horarios: horarios4 });
      const normal = await renderConConsultas(<ReservaFechaHora />);
      const bloque4 = await screen.findByTestId('bloque-manana');
      // Cabecera + 1 fila de 4 chips.
      expect(bloque4.children).toHaveLength(2);
      await normal.unmount();

      espiaDimensiones.mockReturnValue({ width: 360, height: 640, scale: 2, fontScale: 1.3 });
      api({ horarios: horarios4 });
      await renderConConsultas(<ReservaFechaHora />);
      const bloque3 = await screen.findByTestId('bloque-manana');
      // Cabecera + 2 filas (3 chips en la primera y 1 chip + 2 huecos en la segunda).
      expect(bloque3.children).toHaveLength(3);
    } finally {
      espiaDimensiones.mockRestore();
    }
  });

  it('D-112: día con soloCruzaConTusCitas muestra Tu cita sin lista de espera, chips deshabilitados y «Ninguna libre»', async () => {
    const dias = diasDiciembre().map((dia) => {
      if (dia.fecha === '2026-12-02') {
        return {
          ...dia,
          disponible: false,
          libres: 0,
          cerrado: false,
          primerInicio: null,
          soloCruzaConTusCitas: true,
        };
      }
      if (dia.fecha === '2026-12-03') {
        return {
          ...dia,
          disponible: true,
          libres: 2,
          cerrado: false,
          primerInicio: '2026-12-03T15:00:00.000Z',
          soloCruzaConTusCitas: false,
        };
      }
      return { ...dia, disponible: false, libres: 0, cerrado: false, primerInicio: null };
    });

    api({
      dias,
      horarios: async (fecha) => {
        if (fecha === '2026-12-02') {
          return respuesta(200, {
            datos: {
              fecha,
              horarios: [
                { iniciaEn: '2026-12-02T14:00:00.000Z', cruzaConTuCita: true },
                { iniciaEn: '2026-12-02T14:30:00.000Z', cruzaConTuCita: true },
              ],
            },
          });
        }
        return respuesta(200, {
          datos: {
            fecha,
            horarios: [
              { iniciaEn: '2026-12-03T15:00:00.000Z', cruzaConTuCita: false },
              { iniciaEn: '2026-12-03T15:30:00.000Z', cruzaConTuCita: true },
            ],
          },
        });
      },
    });
    await renderConConsultas(<ReservaFechaHora />);

    // «Lo más pronto» salta al día 3 (primer día con libres > 0).
    const pronto = await screen.findByTestId('lo-mas-pronto');
    expect(within(pronto).getByText('Jue 3, 10:00')).toBeTruthy();

    // En el bloque del día 3 (1 libre + 1 Tu cita), el contador muestra «1 libre».
    const mananaDia3 = await screen.findByTestId('bloque-manana');
    expect(within(mananaDia3).getByText('1 libre')).toBeTruthy();
    const chipCruceDia3 = screen.getByRole('button', {
      name: '10:30, ya tienes una cita a esa hora',
    });
    expect(chipCruceDia3.props.accessibilityState).toEqual({ selected: false, disabled: true });

    // El día 2 (soloCruzaConTusCitas: true) muestra «Tu cita» en vez de «Lleno».
    const dia2 = screen.getByRole('button', {
      name: 'miércoles 2 de diciembre, ya tienes una cita',
    });
    expect(within(dia2).getByText('Tu cita')).toBeTruthy();
    expect(within(dia2).queryByText('Lleno')).toBeNull();

    // Al tocar el día 2 no ofrece lista de espera, muestra los chips «Tu cita» y «Ninguna libre».
    await fireEvent.press(dia2);
    const mananaDia2 = await screen.findByTestId('bloque-manana');
    expect(within(mananaDia2).getByText('Ninguna libre')).toBeTruthy();
    expect(screen.queryByTestId('sin-horarios')).toBeNull();
    expect(screen.queryByTestId('boton-lista-espera')).toBeNull();
    const chip0900 = screen.getByRole('button', { name: '09:00, ya tienes una cita a esa hora' });
    expect(chip0900.props.accessibilityState).toEqual({ selected: false, disabled: true });
    await fireEvent.press(chip0900);
    expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('D-112: si todos los días abiertos solo se cruzan con tus citas, oculta Lo más pronto pero abre el calendario', async () => {
    const dias = diasDiciembre().map((dia) =>
      dia.fecha === '2026-12-02'
        ? {
            ...dia,
            disponible: false,
            libres: 0,
            cerrado: false,
            primerInicio: null,
            soloCruzaConTusCitas: true,
          }
        : { ...dia, disponible: false, libres: 0, cerrado: true, primerInicio: null },
    );

    api({
      dias,
      horarios: async (fecha) =>
        respuesta(200, {
          datos: {
            fecha,
            horarios: [{ iniciaEn: '2026-12-02T14:00:00.000Z', cruzaConTuCita: true }],
          },
        }),
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(
      await screen.findByRole('button', { name: '09:00, ya tienes una cita a esa hora' }),
    ).toBeTruthy();
    expect(screen.queryByTestId('lo-mas-pronto')).toBeNull();
    expect(screen.queryByTestId('sin-dias')).toBeNull();
    expect(screen.getByText('Ninguna libre')).toBeTruthy();
  });

  it('D-112: prioridad de estados en ChipHora — Actual gana a Tu cita si coinciden', async () => {
    const citaId = '99999999-9999-4999-8999-999999999999';
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      reprogramarCitaId: citaId,
    };
    api({
      cita: {
        id: citaId,
        iniciaEn: '2026-12-02T15:00:00.000Z',
        barbero: { id: LUIS.id, nombreVisible: LUIS.nombreVisible },
        servicio: { id: CORTE.id, nombre: CORTE.nombre },
      },
      horarios: async (fecha) =>
        respuesta(200, {
          datos: {
            fecha,
            horarios: [
              { iniciaEn: '2026-12-02T15:00:00.000Z', cruzaConTuCita: true },
              { iniciaEn: '2026-12-02T16:00:00.000Z', cruzaConTuCita: false },
            ],
          },
        }),
    });
    await renderConConsultas(<ReservaFechaHora />);

    const chipActual = await screen.findByRole('button', { name: '10:00, tu hora actual' });
    expect(within(chipActual).getByText('Actual')).toBeTruthy();
    expect(within(chipActual).queryByText('Tu cita')).toBeNull();
    expect(chipActual.props.accessibilityState).toEqual({ selected: false, disabled: true });
  });
});

describe('T10.319: días que dicen la verdad (D-145)', () => {
  const BYRON: BarberoBarberia = { ...LUIS, nombreVisible: 'Byron Chiluisa' };
  // Atiende de lunes a sábado, 09:00 a 19:00; el domingo 6 no tiene horario.
  const HORARIO_SEMANA = [1, 2, 3, 4, 5, 6].map((diaSemana) => ({
    diaSemana,
    horaApertura: '09:00',
    horaCierre: '19:00',
    inicioPausa: null,
    finPausa: null,
  }));
  // Cierre especial: el lunes 7 entero, de 00:00 a 24:00 en Guayaquil.
  const CIERRE_LUNES = {
    iniciaEn: '2026-12-07T05:00:00.000Z',
    terminaEn: '2026-12-08T05:00:00.000Z',
  };
  const CERRADOS = ['2026-12-05', '2026-12-06', '2026-12-07'];

  function prepararDias(cerrados: string[] = CERRADOS) {
    api({
      extra: { horarios: HORARIO_SEMANA, cierres: [CIERRE_LUNES] },
      dias: diasDiciembre().map((dia) =>
        cerrados.includes(dia.fecha)
          ? { ...dia, disponible: false, libres: 0, cerrado: true, primerInicio: null }
          : dia,
      ),
    });
    const anterior = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation(async (url, opciones) =>
      new URL(url).pathname.endsWith('/barberos')
        ? respuesta(200, { datos: [BYRON, MARIO] })
        : anterior(url, opciones),
    );
  }

  beforeAll(() => {
    jest.useFakeTimers({ now: AHORA, advanceTimers: true });
  });

  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: BYRON.id };
  });

  it('barbería abierta y barbero que no atiende: «No está», no se elige y lo dice el lector', async () => {
    prepararDias();
    await renderConConsultas(<ReservaFechaHora />);

    const sabado = await screen.findByLabelText('sábado 5 de diciembre, Byron Chiluisa no atiende');
    expect(within(sabado).getByText('No está')).toBeTruthy();
    expect(sabado.props.accessibilityState).toEqual({ selected: false, disabled: true });
    expect(screen.getByText('Byron no atiende algunos días.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('link', { name: 'Puedes elegir otro barbero' }));
    expect(mockDescartarHasta).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, barberoId: BYRON.id },
    });
  });

  it('sin horario ese día de la semana o con un cierre especial dice «Cerrado»', async () => {
    prepararDias(['2026-12-06', '2026-12-07']);
    await renderConConsultas(<ReservaFechaHora />);

    const domingo = await screen.findByLabelText('domingo 6 de diciembre, cerrado');
    expect(within(domingo).getByText('Cerrado')).toBeTruthy();
    expect(screen.getByLabelText('lunes 7 de diciembre, cerrado')).toBeTruthy();
    expect(screen.queryByTestId('nota-barbero-ausente')).toBeNull();
  });

  it('hoy con el horario ya terminado dice «Cerrado», no que el barbero falte', async () => {
    jest.setSystemTime(new Date('2026-12-02T00:00:00.000Z')); // 1 de diciembre, 19:00.
    prepararDias(['2026-12-01']);
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByLabelText('martes 1 de diciembre, cerrado')).toBeTruthy();
    expect(screen.queryByText('No está')).toBeNull();
    jest.setSystemTime(AHORA);
  });

  it.each([
    [30, true],
    [40, false],
  ])(
    'RN-10: a las 18:16, un servicio de %i minutos cabe antes de las 19:00: %s',
    (minutos, cabe) => {
      const barberia = { ...detalle('America/Guayaquil'), horarios: HORARIO_SEMANA };
      // 1 de diciembre, 18:16 en Guayaquil: el primer bloque es el de las 18:30.
      const desde = new Date('2026-12-01T23:16:00.000Z');

      expect(barberiaAtiende(barberia, HOY, minutos, desde)).toBe(cabe);
    },
  );

  it('sin barbero elegido sigue diciendo «Cerrado»', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    prepararDias();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByLabelText('sábado 5 de diciembre, cerrado')).toBeTruthy();
    expect(screen.queryByText('No está')).toBeNull();
    expect(screen.queryByTestId('nota-barbero-ausente')).toBeNull();
  });

  it('con el barbero fijo por enlace la nota va sin enlace', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: BYRON.id, barberoFijo: '1' };
    prepararDias();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('Byron no atiende algunos días.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Puedes elegir otro barbero' })).toBeNull();
  });
});

describe('T10.320: horas claras (D-145)', () => {
  // El reloj del teléfono, en minutos al oeste de UTC (300 = Guayaquil).
  let telefono: jest.SpyInstance;

  beforeAll(() => {
    jest.useFakeTimers({ now: AHORA, advanceTimers: true });
    telefono = jest.spyOn(Date.prototype, 'getTimezoneOffset');
  });

  afterAll(() => {
    telefono.mockRestore();
    jest.useRealTimers();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
  });

  it('con el teléfono en la misma hora no dice «Horas de la barbería»', async () => {
    telefono.mockReturnValue(300);
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('Por la mañana')).toBeTruthy();
    expect(screen.getByText('Por la tarde')).toBeTruthy();
    expect(screen.getByText('Por la noche')).toBeTruthy();
    expect(screen.queryByText('Horas de la barbería')).toBeNull();
  });

  it('con el teléfono en otra zona sí lo dice', async () => {
    telefono.mockReturnValue(-60);
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('Horas de la barbería')).toBeTruthy();
  });
});

describe('T3.8: resumen provisional', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('muestra lo elegido con la fecha y la hora en la zona de la barbería', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: '2026-12-02T18:00:00.000Z' };
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByLabelText('La Navaja, Av. Amazonas 123')).toBeTruthy();
    expect(screen.getByLabelText('Miércoles 2 de diciembre, de 13:00 a 13:30')).toBeTruthy();
    expect(screen.getByLabelText('Servicio: Corte, 30 minutos')).toBeTruthy();
    expect(screen.getByLabelText('Te atiende: te asignamos uno al confirmar')).toBeTruthy();
    expect(screen.getByLabelText('Total: 25 dólares')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Paso 4 de 4' })).toBeTruthy();
  });

  it('sin iniciaEn pide volver a elegir la hora conservando servicio y barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaResumen />);

    expect(await screen.findByTestId('sin-hora')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otra hora' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: LUIS.id },
    });
  });
});

describe('D-137: el latón de Fecha y hora', () => {
  it('solo «Lo más pronto» va en latón', async () => {
    jest.clearAllMocks();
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
    try {
      fetchSimulado.mockReset();
      globalThis.fetch = fetchSimulado as unknown as typeof fetch;
      mockParametros = { id: ID, servicioId: CORTE.id };
      api();
      await renderConConsultas(<ReservaFechaHora />);
      await screen.findByTestId('lo-mas-pronto');
      await screen.findByTestId(`dia-${HOY}`);
      await screen.findAllByTestId(/^bloque-/);

      expect(usosDeLaton(screen.toJSON(), colores.claro, ['lo-mas-pronto'])).toEqual([]);
      expect(usosDeLaton(screen.getByTestId('lo-mas-pronto'), colores.claro)).not.toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });
});
