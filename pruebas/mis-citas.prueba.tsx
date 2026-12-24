// T3.9 (App 2.0): Mis citas del cliente, Próximas, Historial y sin citas (RES-07, RES-08,
// HU-RES-03). Se simula fetch para comprobar la consulta real que llega a GET /citas/mias.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import type { CitaResumida, EstadoCita } from '@/api/contrato';

import MisCitas from '../app/(cliente)/(pestanas)/citas';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: mockReemplazar }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

// Domingo 29 nov 2026, 10:00 en Guayaquil. Solo se fija Date: los temporizadores siguen reales.
const AHORA = new Date('2026-11-29T15:00:00.000Z');

function cita(id: string, estado: EstadoCita, iniciaEn: string, barberia: string): CitaResumida {
  const inicio = new Date(iniciaEn);
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
    estado,
    iniciaEn: inicio.toISOString(),
    terminaEn: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    anticipoVenceEn: null,
    barberia: {
      id: `b-${barberia}`,
      nombre: barberia,
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
    },
    servicio: { id: 's1', nombre: 'Degradado' },
    barbero: { id: 'p1', nombreVisible: 'Andrés', urlFoto: null },
    puedeCancelar: estado === 'CONFIRMADA',
    tieneResena: false,
    puedeResenar: false,
  };
}

const PARA_RESENAR: CitaResumida = {
  ...cita('6', 'COMPLETADA', '2026-11-20T15:00:00Z', 'Barbería Urdesa'),
  puedeResenar: true,
};

const PROXIMA = cita('1', 'CONFIRMADA', '2026-12-01T15:30:00Z', 'Barbería Urdesa');
const LUEGO = cita('2', 'PENDIENTE', '2026-12-12T21:00:00Z', 'La Esquina del Corte');
const COMPLETADA = cita('3', 'COMPLETADA', '2026-11-21T15:00:00Z', 'Barbería Urdesa');
const CANCELADA = cita('4', 'CANCELADA', '2026-11-04T15:00:00Z', 'Navaja & Co.');
const AUSENTE = cita('5', 'AUSENTE', '2026-10-10T15:00:00Z', 'Barbería Urdesa');

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// Responde según `estado`, como haría la API.
function api(citas: CitaResumida[]) {
  fetchSimulado.mockImplementation(async (url) => {
    // "Reservar otra vez" consulta la barbería, sus servicios y sus barberos.
    const ruta = new URL(url).pathname;
    if (/\/barberias\/[^/]+\/servicios$/.test(ruta)) return respuesta([{ id: 's1' }]);
    if (/\/barberias\/[^/]+\/barberos$/.test(ruta)) {
      return respuesta([{ id: 'p1', nombreVisible: 'Andrés', urlFoto: null, servicios: ['s1'] }]);
    }
    if (/\/barberias\/[^/]+$/.test(ruta)) return respuesta({ id: 'b' });
    const estados = new URL(url).searchParams.get('estado')?.split(',') ?? [];
    const datos = citas.filter((c) => estados.includes(c.estado));
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 20, total: datos.length } }),
    } as unknown as Response;
  });
}

function respuesta(datos: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 20, total: 1 } }),
  } as unknown as Response;
}

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls.map(([url]) => new URL(url).searchParams);
}

describe('T3.9: Mis citas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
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
        'hrtime',
      ],
    });
  });

  afterEach(() => jest.useRealTimers());

  it('RES-07: Próximas pide PENDIENTE y CONFIRMADA desde ahora, destaca la más cercana y abre su detalle', async () => {
    api([PROXIMA, LUEGO, COMPLETADA]);
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<MisCitas />);

    expect(screen.getByTestId('esqueleto-citas')).toBeTruthy();
    await responder();
    expect(await screen.findByTestId(`cita-destacada-${PROXIMA.id}`)).toBeTruthy();
    const [primera] = consultas();
    expect(fetchSimulado.mock.calls[0]?.[0]).toMatch(/\/citas\/mias\?/);
    expect(primera?.get('estado')).toBe('PENDIENTE,CONFIRMADA');
    expect(primera?.get('desde')).toBe(AHORA.toISOString());
    expect(primera?.get('pagina')).toBe('1');

    expect(screen.getByText('En 2 días')).toBeTruthy();
    expect(screen.getByText('Más adelante')).toBeTruthy();
    expect(screen.getByText('La Esquina del Corte')).toBeTruthy();
    expect(screen.getByText('Degradado con Andrés · 16:00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`ver-cita-${PROXIMA.id}`));
    expect(mockEmpujar).toHaveBeenLastCalledWith(`/citas/${PROXIMA.id}`);
    soltarFrenos();
    await fireEvent.press(screen.getByTestId(`cita-${LUEGO.id}`));
    expect(mockEmpujar).toHaveBeenLastCalledWith(`/citas/${LUEGO.id}`);
  });

  it('HU-RES-03: sin citas próximas muestra el estado vacío y lleva a Explorar', async () => {
    api([COMPLETADA]);
    await renderConConsultas(<MisCitas />);

    expect(await screen.findByText('Aún no tienes citas.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-explorar'));
    expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
  });

  it('RES-08: Historial agrupa por mes y filtra por estado', async () => {
    api([PROXIMA, COMPLETADA, CANCELADA, AUSENTE]);
    await renderConConsultas(<MisCitas />);
    await screen.findByTestId(`cita-destacada-${PROXIMA.id}`);

    await fireEvent.press(screen.getByTestId('pestana-historial'));
    expect(await screen.findByTestId(`cita-${COMPLETADA.id}`)).toBeTruthy();
    const historial = consultas().at(-1);
    expect(historial?.get('estado')).toBe('COMPLETADA,CANCELADA,AUSENTE');
    expect(historial?.has('desde')).toBe(false);
    expect(screen.getByText('Noviembre')).toBeTruthy();
    expect(screen.getByText('Octubre')).toBeTruthy();
    expect(screen.queryByTestId(`cita-destacada-${PROXIMA.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId(`reservar-de-nuevo-${COMPLETADA.id}`));
    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenLastCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: COMPLETADA.barberia.id,
          servicioId: 's1',
          barberoId: 'p1',
          sinPasoServicio: '1',
        },
      }),
    );
    // D-120: también en las canceladas, nunca en las ausencias.
    expect(screen.getByTestId(`reservar-de-nuevo-${CANCELADA.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`reservar-de-nuevo-${AUSENTE.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-canceladas'));
    expect(await screen.findByTestId(`cita-${CANCELADA.id}`)).toBeTruthy();
    expect(consultas().at(-1)?.get('estado')).toBe('CANCELADA');
    expect(screen.queryByTestId(`cita-${COMPLETADA.id}`)).toBeNull();
    expect(screen.getByTestId('chip-canceladas').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('E4B.H app: la carga de "Reservar otra vez" solo sale en la fila tocada', async () => {
    const OTRA = cita('6', 'COMPLETADA', '2026-11-10T15:00:00Z', 'Barbería Urdesa');
    api([COMPLETADA, OTRA]);
    const normal = fetchSimulado.getMockImplementation();
    // El detalle de la barbería queda pendiente: la carga se mantiene visible.
    fetchSimulado.mockImplementation(async (url, init) => {
      if (/\/barberias\/[^/]+$/.test(new URL(url).pathname)) return new Promise<Response>(() => {});
      return normal!(url, init);
    });
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByTestId('pestana-historial'));
    await screen.findByTestId(`reservar-de-nuevo-${COMPLETADA.id}`);

    await fireEvent.press(screen.getByTestId(`reservar-de-nuevo-${COMPLETADA.id}`));
    expect(await screen.findByTestId(`cargando-reservar-${COMPLETADA.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`cargando-reservar-${OTRA.id}`)).toBeNull();
  });

  it('E4B.H app: "Califica tu visita" aparece solo si puedeResenar y abre la reseña', async () => {
    api([PARA_RESENAR, COMPLETADA]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByTestId('pestana-historial'));

    expect(await screen.findByTestId(`calificar-cita-${PARA_RESENAR.id}`)).toBeTruthy();
    expect(screen.getByText('Califica tu visita')).toBeTruthy();
    expect(screen.queryByTestId(`calificar-cita-${COMPLETADA.id}`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`calificar-cita-${PARA_RESENAR.id}`));
    expect(mockEmpujar).toHaveBeenLastCalledWith(`/citas/${PARA_RESENAR.id}/resenar`);
  });

  it('muestra el error de la API con Reintentar', async () => {
    fetchSimulado.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: { codigo: 'INTERNO', mensaje: 'x' } }),
    } as unknown as Response);
    await renderConConsultas(<MisCitas />);

    expect(await screen.findByTestId('error-mis-citas')).toBeTruthy();
    expect(screen.getByText('Algo salió mal de nuestro lado. Intenta de nuevo.')).toBeTruthy();
  });
});
