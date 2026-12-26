// T4.7 parte 2: Citas sin cerrar del barbero (79:1421; AGE-11, RN-20, AGE-05). Se simula fetch para
// usar la consulta real a GET /barberias/:id/agenda y PATCH /citas/:id/estado.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { CitaAgenda, DiaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import CitasSinCerrar from '../app/(barbero)/agenda/citas-sin-cerrar';
import { renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const t = textos.citasSinCerrar;
const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    activa: {
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    },
  }),
}));

// Lunes 30 nov 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-11-30T15:00:00.000Z');

function cita(n: number, inicio: string, minutos: number, cambios: Partial<CitaAgenda> = {}) {
  const iniciaEn = new Date(inicio);
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    estado: 'CONFIRMADA',
    iniciaEn: iniciaEn.toISOString(),
    terminaEn: new Date(iniciaEn.getTime() + minutos * 60_000).toISOString(),
    pendienteDeCierre: true,
    cliente: { nombre: `Cliente${n} Paz`, telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Andrés' },
    ...cambios,
  } satisfies CitaAgenda;
}

// Mar 24 nov 17:00 y mié 25 nov 09:30 sin cerrar; una de ayer todavía dentro de las 24 h.
const ANA = cita(1, '2026-11-24T22:00:00Z', 30);
const LUIS = cita(2, '2026-11-25T14:30:00Z', 15);
const RECIENTE = cita(3, '2026-11-29T20:00:00Z', 30, { pendienteDeCierre: false });

function dia(fecha: string, citas: CitaAgenda[]): DiaAgenda {
  return {
    fecha,
    totalCitas: citas.length,
    completadas: 0,
    ingresos: '0.00',
    citas,
    bloqueos: [],
    huecos: [],
    jornada: null,
  };
}

// Dos toques que llegan antes de que se vuelva a pintar la pantalla (isPending aún en false):
// se dispara el clic del Pressable dos veces dentro de un mismo act.
async function dobleToque(boton: ReturnType<typeof screen.getByTestId>) {
  const { onClick } = boton.props as { onClick: (evento: unknown) => void };
  const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
  await act(async () => {
    onClick(evento);
    onClick(evento);
  });
}

type Respuesta = { status: number; cuerpo?: unknown };
let zonaBarberia = 'America/Guayaquil';
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let respuestaPatch: Respuesta = { status: 200, cuerpo: { datos: {} } };
let dias: DiaAgenda[] = [];

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init.method ?? 'GET') === metodo);
}

beforeEach(() => {
  jest.clearAllMocks();
  respuestaPatch = { status: 200, cuerpo: { datos: {} } };
  // La agenda trae primero el día de Luis: la pantalla las ordena de la más antigua a la más nueva.
  dias = [dia('2026-11-25', [LUIS]), dia('2026-11-24', [ANA]), dia('2026-11-29', [RECIENTE])];
  zonaBarberia = 'America/Guayaquil';
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url, init) => {
    const metodo = init.method ?? 'GET';
    // T8.45: ConZona pide la barbería para su zonaHoraria.
    if (/^\/api\/v1\/barberias\/[^/]+$/.test(new URL(url).pathname)) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: { zonaHoraria: zonaBarberia } }),
      } as unknown as Response;
    }
    const { status, cuerpo }: Respuesta =
      metodo === 'PATCH'
        ? respuestaPatch
        : (() => {
            const parametros = new URL(url).searchParams;
            const desde = parametros.get('desde') ?? '';
            const hasta = parametros.get('hasta') ?? '';
            return { status: 200, cuerpo: { datos: { desde, hasta, dias } } };
          })();
    return {
      ok: status < 400,
      status,
      json: () => Promise.resolve(cuerpo),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
});

afterEach(() => jest.useRealTimers());

describe('T4.7: Citas sin cerrar (79:1421)', () => {
  it('AGE-11, RN-20: pide los últimos 31 días y lista solo las pendientes de cierre', async () => {
    await renderConConsultas(<CitasSinCerrar />);

    expect(await screen.findByTestId('aviso-sin-cerrar')).toBeTruthy();
    // T8.45: antes va GET /barberias/:id (zonaHoraria); la agenda es el único otro GET.
    const agenda = llamadas('GET').filter(([url]) => url.includes('/agenda'));
    expect(agenda).toHaveLength(1);
    const pedido = new URL(agenda[0]![0]);
    expect(pedido.pathname).toBe(`/api/v1/barberias/${BARBERIA_ID}/agenda`);
    expect(pedido.searchParams.get('desde')).toBe('2026-10-31');
    expect(pedido.searchParams.get('hasta')).toBe('2026-11-30');
    expect(pedido.searchParams.get('barberoId')).toBe('00000000-0000-4000-8000-0000000000a1');

    expect(screen.getByText('Mar 24 nov · 17:00')).toBeTruthy();
    expect(screen.getByText('Mié 25 nov · 09:30')).toBeTruthy();
    expect(screen.getByText('Corte clásico · 30 min')).toBeTruthy();
    expect(screen.getByText('Corte clásico · 15 min')).toBeTruthy();
    expect(screen.queryByTestId(`cita-sin-cerrar-${RECIENTE.id}`)).toBeNull();
    const nombres = screen.getAllByText(/Cliente\d Paz/).map((nodo) => nodo.props.children);
    expect(nombres).toEqual(['Cliente1 Paz', 'Cliente2 Paz']);
  });

  it('tocar una cita abre su detalle y Completar abre Registrar pago', async () => {
    await renderConConsultas(<CitasSinCerrar />);

    await fireEvent.press(await screen.findByTestId(`cita-sin-cerrar-${ANA.id}`));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: ANA.id },
    });
    await fireEvent.press(screen.getByTestId(`boton-completar-${LUIS.id}`));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]/pago',
      params: { id: LUIS.id },
    });
  });

  it('AGE-05: Ausente marca la cita y la lista se actualiza', async () => {
    await renderConConsultas(<CitasSinCerrar />);

    const boton = await screen.findByTestId(`boton-ausente-${ANA.id}`);
    // Lo que devolverá la agenda al refrescarse tras el cambio.
    dias = [
      dia('2026-11-25', [LUIS]),
      dia('2026-11-24', [{ ...ANA, estado: 'AUSENTE', pendienteDeCierre: false }]),
    ];
    await fireEvent.press(boton);

    await waitFor(() => expect(llamadas('PATCH')).toHaveLength(1));
    const [[url, init]] = llamadas('PATCH') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe(`/api/v1/citas/${ANA.id}/estado`);
    expect(JSON.parse(String(init.body))).toEqual({ estado: 'AUSENTE' });
    await waitFor(() => expect(screen.queryByTestId(`cita-sin-cerrar-${ANA.id}`)).toBeNull());
    expect(screen.getByTestId(`cita-sin-cerrar-${LUIS.id}`)).toBeTruthy();
  });

  it('AGE-05: un doble toque en Ausente manda un solo cambio de estado', async () => {
    await renderConConsultas(<CitasSinCerrar />);

    const boton = await screen.findByTestId(`boton-ausente-${ANA.id}`);
    await dobleToque(boton);

    await waitFor(() => expect(haptica.exito).toHaveBeenCalled());
    expect(llamadas('PATCH')).toHaveLength(1);
  });

  it('TRANSICION_INVALIDA: muestra su texto, nunca el mensaje crudo', async () => {
    respuestaPatch = {
      status: 409,
      cuerpo: { error: { codigo: 'TRANSICION_INVALIDA', mensaje: 'mensaje crudo' } },
    };
    await renderConConsultas(<CitasSinCerrar />);

    await fireEvent.press(await screen.findByTestId(`boton-ausente-${LUIS.id}`));
    expect(await screen.findByTestId('error-ausente')).toHaveTextContent(
      textos.citaBarbero.mensajes.TRANSICION_INVALIDA,
    );
    expect(screen.queryByText('mensaje crudo')).toBeNull();
  });

  it('sin citas pendientes de cierre muestra el estado vacío', async () => {
    dias = [dia('2026-11-29', [RECIENTE])];
    await renderConConsultas(<CitasSinCerrar />);

    expect(await screen.findByTestId('sin-citas-sin-cerrar')).toBeTruthy();
    expect(screen.getByText(t.vacioTexto)).toBeTruthy();
    expect(screen.queryByTestId('aviso-sin-cerrar')).toBeNull();
  });

  it('T8.45: fecha y hora en la zonaHoraria de la barbería, no una fija', async () => {
    zonaBarberia = 'America/Mexico_City'; // UTC-6: una hora antes que Guayaquil
    await renderConConsultas(<CitasSinCerrar />);

    expect(await screen.findByText('Mar 24 nov · 16:00')).toBeTruthy();
    expect(screen.queryByText('Mar 24 nov · 17:00')).toBeNull();
  });
});
