// D-140 (T10.294): «×» para borrar el texto, sin próxima cita ni asesor mientras se busca, y las
// consultas de letras anteriores se cancelan.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { listarBarberias } from '@/api/barberias';
import { reiniciarFiltros } from '@/explorar/filtros';
import { textos } from '@/textos';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { renderConConsultas } from './utilidades';

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: { id: 'u1', nombre: 'Ana', notificacionesNoLeidas: 0, membresias: [] },
  }),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

const respuesta = (datos: unknown[]) =>
  ({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total: datos.length } }),
  }) as unknown as Response;

const PROXIMA = {
  id: 'c1',
  estado: 'CONFIRMADA',
  iniciaEn: '2027-01-05T15:00:00.000Z',
  terminaEn: '2027-01-05T15:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '8.00',
  anticipoVenceEn: null,
  barberia: {
    id: 'b1',
    nombre: 'Clásica Norte',
    telefono: '+593991234567',
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: { id: 's1', nombre: 'Corte' },
  barbero: { id: 'a1', nombreVisible: 'Luis', urlFoto: null },
  puedeCancelar: true,
  tieneResena: false,
  puedeResenar: false,
};

beforeEach(() => {
  reiniciarFiltros();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockImplementation(async (url) =>
    respuesta(url.includes('/citas/mias') ? [PROXIMA] : []),
  );
});

it('con texto se ocultan la próxima cita y el asesor, y «×» las devuelve', async () => {
  await renderConConsultas(<Explorar />);
  expect(await screen.findByTestId('tarjeta-asesor')).toBeTruthy();
  expect(await screen.findByTestId('ticket-proxima-cita')).toBeTruthy();
  expect(screen.queryByTestId('boton-borrar-busqueda')).toBeNull();

  await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'corte manta');

  expect(screen.queryByTestId('tarjeta-asesor')).toBeNull();
  expect(screen.queryByTestId('ticket-proxima-cita')).toBeNull();
  expect(await screen.findByText(textos.explorar.sinCoincidencias('corte manta'))).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Borrar la búsqueda' }));

  expect(screen.getByTestId('campo-buscar').props.value).toBe('');
  await waitFor(() => expect(screen.getByTestId('tarjeta-asesor')).toBeTruthy());
  expect(screen.getByTestId('ticket-proxima-cita')).toBeTruthy();
});

it('cancelar la consulta corta la petición', async () => {
  fetchSimulado.mockImplementation(
    (_url, init) =>
      new Promise((_, rechazar) => {
        init.signal?.addEventListener('abort', () =>
          rechazar(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
        );
      }),
  );
  const control = new AbortController();
  const pendiente = listarBarberias(
    { abierta: false, libreHoy: false, favoritas: false, orden: 'nombre' },
    1,
    10,
    control.signal,
  );
  const fin = expect(pendiente).rejects.toMatchObject({ name: 'AbortError' });

  control.abort();
  await fin;

  expect(fetchSimulado.mock.calls[0]?.[1].signal?.aborted).toBe(true);
});
