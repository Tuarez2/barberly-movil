// T3.7: reserva pasos 1 y 2 (RES-01, RES-02, RN-23, BUS-10, D-26) y el paso 3 provisional.
// Se simula fetch para usar las consultas reales de servicios y barberos de la barbería.
import { fireEvent, screen, within } from '@testing-library/react-native';

import type { BarberoBarberia, ServicioBarberia } from '@/api/contrato';

import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import ReservaServicio from '../app/(cliente)/barberias/[id]/reserva/servicio';
import { renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeVolver = true;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => mockPuedeVolver,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: 'Corte a tijera y máquina',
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
const CEJAS: ServicioBarberia = {
  id: '55555555-5555-4555-8555-555555555555',
  nombre: 'Cejas',
  descripcion: null,
  precio: '5.00',
  duracionMinutos: 15,
};

const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id, BARBA.id],
};
const MARIO: BarberoBarberia = {
  id: '44444444-4444-4444-8444-444444444444',
  nombreVisible: 'Mario',
  urlFoto: null,
  servicios: [CORTE.id],
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function api(servicios: ServicioBarberia[] = [CORTE, BARBA, CEJAS]) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: servicios });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS, MARIO] });
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
  });
}

describe('T3.7: reserva, pasos 1 y 2', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID };
    mockPuedeVolver = true;
  });

  it('RES-01: el paso 1 lista los servicios activos y elegir uno abre el paso 2 con él', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);

    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    expect(await screen.findByText('Corte')).toBeTruthy();
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy();
    expect(screen.getByText('Elige el servicio')).toBeTruthy();
    expect(screen.getByText('Barba')).toBeTruthy();
    expect(screen.getByText('Cejas')).toBeTruthy();
    expect(new URL(fetchSimulado.mock.calls[0]?.[0] ?? '').pathname).toBe(
      `/api/v1/barberias/${ID}/servicios`,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Barba, 20 min, $10.50' }));

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });
  });

  it('el paso 1 sin servicios muestra el vacío', async () => {
    api([]);
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('sin-servicios')).toBeTruthy();
    expect(screen.getByText('Esta barbería aún no publica servicios.')).toBeTruthy();
  });

  it('un error de red en el paso 1 se muestra con Reintentar', async () => {
    fetchSimulado.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('error-reserva')).toBeTruthy();
    api();
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    expect(await screen.findByText('Corte')).toBeTruthy();
  });

  it('Volver del paso 1 regresa al detalle', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('RN-23: el paso 2 solo muestra los barberos que ofrecen el servicio, más Cualquiera disponible', async () => {
    mockParametros = { id: ID, servicioId: BARBA.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByText('Luis')).toBeTruthy();
    expect(screen.queryByText('Mario')).toBeNull();
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy();
    expect(screen.getByText('Elige tu barbero')).toBeTruthy();
    expect(screen.getByText('Barba · 20 min · $10.50')).toBeTruthy();
    expect(screen.getByTestId('fila-cualquiera')).toBeTruthy();
  });

  it('RN-23: con Corte aparecen los dos barberos que lo ofrecen', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByText('Luis')).toBeTruthy();
    expect(screen.getByText('Mario')).toBeTruthy();
  });

  it('RES-02: elegir un barbero abre el paso 3 con servicio y barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Mario');

    await fireEvent.press(
      within(screen.getByTestId(`fila-barbero-${MARIO.id}`)).getByText('Mario'),
    );

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: MARIO.id },
    });
  });

  it('RES-02: Cualquiera disponible abre el paso 3 sin barberoId', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Cualquiera disponible, Te asignamos un barbero libre en el horario que elijas.',
      }),
    );

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('RN-23: si ningún barbero ofrece el servicio, no hay Cualquiera y se puede elegir otro', async () => {
    mockParametros = { id: ID, servicioId: CEJAS.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('sin-barberos')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro servicio' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('un servicio que ya no está activo pide elegir otro', async () => {
    mockParametros = { id: ID, servicioId: '99999999-9999-4999-8999-999999999999' };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('servicio-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();
  });

  it('NO_ENCONTRADO en el paso 2 avisa que la barbería no está disponible', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    fetchSimulado.mockImplementation(async () =>
      respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } }),
    );
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
  });

  it('el paso 3 provisional muestra lo elegido, con Cualquiera disponible si no hay barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByLabelText('Servicio: Corte')).toBeTruthy();
    expect(screen.getByLabelText('Barbero: Cualquiera disponible')).toBeTruthy();
    expect(screen.getByText('Paso 3 de 4')).toBeTruthy();
  });

  it('el paso 3 provisional muestra el barbero elegido', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByLabelText('Barbero: Luis')).toBeTruthy();
  });

  it('Volver sin historial (enlace directo) reemplaza por el detalle de la barbería', async () => {
    mockPuedeVolver = false;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('DATOS_INVALIDOS (id mal formado) se muestra como no disponible, sin Reintentar', async () => {
    mockParametros = { id: 'no-es-un-uuid' };
    fetchSimulado.mockImplementation(async () =>
      respuesta(400, { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Inválido' } }),
    );
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar')).toBeNull();
  });

  it('el paso 3 sin servicioId pide elegir otro servicio', async () => {
    mockParametros = { id: ID };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('servicio-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('aviso-fecha-hora')).toBeNull();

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
    expect(screen.queryByTestId('aviso-fecha-hora')).toBeNull();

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
    expect(screen.queryByLabelText('Barbero: Mario')).toBeNull();
  });
});
