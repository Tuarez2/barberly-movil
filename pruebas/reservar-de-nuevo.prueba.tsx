// E4B.H app (D-59, RES-07 a RES-10): "Reservar de nuevo" / "Reservar otra vez" comprueba la barbería,
// el servicio y el barbero antes de abrir Fecha y hora. Se simula fetch con las rutas reales.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { claveBarberia, claveBarberos, claveServicios } from '@/api/barberias';
import { QueryClientProvider } from '@tanstack/react-query';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';

import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import ReservaServicio from '../app/(cliente)/barberias/[id]/reserva/servicio';
import { crearClienteConsultas } from './utilidades';

const mockEmpujar = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const BARBERIA = '00000000-0000-4000-8000-0000000000b1';
const SERVICIO = '00000000-0000-4000-8000-0000000000a1';
const OTRO_SERVICIO = '00000000-0000-4000-8000-0000000000a2';
const BARBERO = '00000000-0000-4000-8000-0000000000c1';
const CITA = {
  barberia: { id: BARBERIA },
  servicio: { id: SERVICIO },
  barbero: { id: BARBERO },
};

type Mundo = {
  barberia: 'ok' | 404 | 'red';
  servicios: { id: string }[];
  barberos: { id: string; servicios: string[] }[];
};
const mundoFeliz = (): Mundo => ({
  barberia: 'ok',
  servicios: [{ id: SERVICIO }],
  barberos: [{ id: BARBERO, servicios: [SERVICIO] }],
});

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function sirve(mundo: Mundo) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    const ok = (datos: unknown) =>
      ({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos, meta: { total: 1 } }),
      }) as unknown as Response;
    if (ruta.endsWith('/servicios')) return ok(mundo.servicios.map(conNombre));
    if (ruta.endsWith('/barberos')) {
      return ok(mundo.barberos.map((b) => ({ ...b, nombreVisible: 'Luis', urlFoto: null })));
    }
    if (mundo.barberia === 'red') throw new TypeError('Network request failed');
    if (mundo.barberia === 404) {
      return {
        ok: false,
        status: 404,
        json: () => Promise.resolve({ error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } }),
      } as unknown as Response;
    }
    return ok({ id: BARBERIA, nombre: 'Barbería Centro' });
  });
}

const conNombre = (s: { id: string }) => ({
  ...s,
  nombre: 'Corte',
  descripcion: null,
  precio: '10.00',
  duracionMinutos: 30,
});

function Prueba() {
  const { reservar, cargandoId, mensaje } = useReservarDeNuevo();
  return (
    <>
      <Pressable testID="reservar" onPress={() => void reservar(CITA)}>
        <Text>{cargandoId ? 'Cargando' : 'Reservar'}</Text>
      </Pressable>
      <Pressable
        testID="reservar-doble"
        onPress={() => {
          // Dos toques antes de que React pinte el estado de carga.
          void reservar(CITA);
          void reservar(CITA);
        }}
      >
        <Text>Doble</Text>
      </Pressable>
      {mensaje ? <Text testID="mensaje">{mensaje}</Text> : null}
    </>
  );
}

async function montar(cliente = crearClienteConsultas()) {
  await render(
    <QueryClientProvider client={cliente}>
      <Prueba />
    </QueryClientProvider>,
  );
  return cliente;
}

const llamadasA = (final: string) =>
  fetchSimulado.mock.calls.filter(([url]) => new URL(url).pathname.endsWith(final)).length;

describe('E4B.H app: Reservar de nuevo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    mockParametros = {};
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('todo disponible: abre Fecha y hora con barbería, servicio y barbero, sin fecha', async () => {
    sirve(mundoFeliz());
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: BARBERIA, servicioId: SERVICIO, barberoId: BARBERO, sinPasoServicio: '1' },
    });
  });

  it('barbería no visible (404): muestra el mensaje y no navega', async () => {
    sirve({ ...mundoFeliz(), barberia: 404 });
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    expect(await screen.findByText('Esta barbería ya no está disponible.')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('servicio inactivo: abre el paso servicio con aviso, sin servicio elegido', async () => {
    sirve({ ...mundoFeliz(), servicios: [{ id: OTRO_SERVICIO }] });
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: BARBERIA, aviso: 'servicio-no-disponible' },
    });
  });

  it('barbero inactivo: abre el paso barbero con aviso y el servicio elegido', async () => {
    sirve({ ...mundoFeliz(), barberos: [] });
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: {
        id: BARBERIA,
        servicioId: SERVICIO,
        sinPasoServicio: '1',
        aviso: 'barbero-no-disponible',
      },
    });
  });

  it('barbero que ya no ofrece el servicio: también al paso barbero con aviso', async () => {
    sirve({ ...mundoFeliz(), barberos: [{ id: BARBERO, servicios: [OTRO_SERVICIO] }] });
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(mockEmpujar.mock.calls[0]?.[0]).toMatchObject({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { aviso: 'barbero-no-disponible' },
    });
  });

  it('error de red: el aviso de red de siempre y no navega; se puede reintentar', async () => {
    sirve({ ...mundoFeliz(), barberia: 'red' });
    await montar();
    await fireEvent.press(screen.getByTestId('reservar'));

    expect(
      await screen.findByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();

    sirve(mundoFeliz());
    await fireEvent.press(screen.getByTestId('reservar'));
    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('mensaje')).toBeNull();
  });

  it('doble toque: una sola navegación y una sola ronda de consultas; muestra carga', async () => {
    sirve(mundoFeliz());
    await montar();
    await fireEvent.press(screen.getByTestId('reservar-doble'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(llamadasA('/servicios')).toBe(1);
    expect(llamadasA('/barberos')).toBe(1);
  });

  it('reutiliza la caché: si ya están la barbería, los servicios y los barberos, no pide nada', async () => {
    sirve(mundoFeliz());
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveBarberia(BARBERIA), { id: BARBERIA });
    cliente.setQueryData(claveServicios(BARBERIA), [conNombre({ id: SERVICIO })]);
    cliente.setQueryData(claveBarberos(BARBERIA), [{ id: BARBERO, servicios: [SERVICIO] }]);
    await montar(cliente);
    await fireEvent.press(screen.getByTestId('reservar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(fetchSimulado).not.toHaveBeenCalled();
  });
});

describe('E4B.H app: avisos en los pasos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('el paso servicio muestra el aviso de servicio no disponible', async () => {
    sirve({ ...mundoFeliz(), servicios: [{ id: OTRO_SERVICIO }] });
    mockParametros = { id: BARBERIA, aviso: 'servicio-no-disponible' };
    await render(
      <QueryClientProvider client={crearClienteConsultas()}>
        <ReservaServicio />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Ese servicio ya no está disponible. Elige otro.')).toBeTruthy();
  });

  it('el paso barbero muestra "Ese barbero ya no está disponible, elige otro"', async () => {
    sirve({ ...mundoFeliz(), barberos: [{ id: 'otro', servicios: [SERVICIO] }] });
    mockParametros = { id: BARBERIA, servicioId: SERVICIO, aviso: 'barbero-no-disponible' };
    await render(
      <QueryClientProvider client={crearClienteConsultas()}>
        <ReservaBarbero />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Ese barbero ya no está disponible, elige otro')).toBeTruthy();
  });
});
