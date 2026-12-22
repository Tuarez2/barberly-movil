// T8.20 (BUS-05, BUS-09, D-58): corazón y "Cómo llegar" del detalle, y Barberías favoritas de Perfil.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { BarberiaListada, DetalleBarberia } from '@/api/contrato';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import Favoritas from '../app/(cliente)/perfil/favoritas';
import { renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
  useNavigation: () => ({ getState: () => undefined }),
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => ({ id: '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90' }),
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

const DETALLE: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion: null,
  direccion: 'Av. Amazonas 123',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  cierraA: '20:00',
  calificacionPromedio: '4.80',
  totalResenas: 12,
  esFavorita: false,
  precioDesde: '8.00',
  latitud: -2.17,
  longitud: -79.92,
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

function listada(cambios: Partial<BarberiaListada> = {}): BarberiaListada {
  return {
    id: ID,
    nombre: 'Clásica Norte',
    direccion: 'Av. Amazonas 123',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '4.80',
    totalResenas: 12,
    esFavorita: true,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '8.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('Detalle 2.0 (56:132)', () => {
  function api(detalle: DetalleBarberia, fallaFavorito = false) {
    let esFavorita = detalle.esFavorita;
    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/favorito')) {
        if (fallaFavorito) return respuesta(500, { error: { codigo: 'INTERNO' } });
        esFavorita = init.method === 'PUT';
        return respuesta(204);
      }
      if (ruta.endsWith('/servicios') || ruta.endsWith('/barberos')) {
        return respuesta(200, { datos: [], meta: { total: 0 } });
      }
      return respuesta(200, { datos: { ...detalle, esFavorita } });
    });
  }

  it('muestra "Abierto · cierra HH:MM", las estrellas y la barra "Desde $X" con precioDesde', async () => {
    api(DETALLE);
    await renderConConsultas(<Detalle />);

    expect(await screen.findByText('Abierto · cierra 20:00')).toBeTruthy();
    expect(screen.getByText('4.8 (12)')).toBeTruthy();
    expect(screen.getByTestId('icono-estrella', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Desde')).toBeTruthy();
    expect(screen.getByText('$8.00')).toBeTruthy();
  });

  it('con precioDesde "0.00" (sin servicios activos) no muestra "Desde $0.00"', async () => {
    api({ ...DETALLE, precioDesde: '0.00' });
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    expect(screen.queryByText('$0.00')).toBeNull();
    expect(screen.queryByText('Desde')).toBeNull();
  });

  it('el corazón cambia al instante, llama a PUT y a DELETE y conserva las etiquetas', async () => {
    api(DETALLE);
    await renderConConsultas(<Detalle />);

    await fireEvent.press(await screen.findByLabelText('Agregar a favoritas'));
    expect(await screen.findByLabelText('Quitar de favoritas')).toBeTruthy();
    await waitFor(() =>
      expect(
        fetchSimulado.mock.calls.some(
          ([url, init]) => url.endsWith(`/barberias/${ID}/favorito`) && init.method === 'PUT',
        ),
      ).toBe(true),
    );

    await fireEvent.press(await screen.findByLabelText('Quitar de favoritas'));
    await waitFor(() =>
      expect(fetchSimulado.mock.calls.some(([, init]) => init.method === 'DELETE')).toBe(true),
    );
  });

  it('si la API falla, el corazón vuelve atrás y avisa', async () => {
    api(DETALLE, true);
    await renderConConsultas(<Detalle />);

    await fireEvent.press(await screen.findByLabelText('Agregar a favoritas'));

    expect(await screen.findByTestId('aviso-favorita')).toBeTruthy();
    expect(await screen.findByLabelText('Agregar a favoritas')).toBeTruthy();
  });

  it('"Cómo llegar" abre Google Maps con las coordenadas o, sin ellas, con la dirección', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    api(DETALLE);
    const { unmount } = await renderConConsultas(<Detalle />);
    await fireEvent.press(await screen.findByTestId('boton-como-llegar'));
    expect(abrir).toHaveBeenLastCalledWith(
      'https://www.google.com/maps/search/?api=1&query=-2.17%2C-79.92',
    );
    await unmount();

    api({ ...DETALLE, latitud: null, longitud: null });
    await renderConConsultas(<Detalle />);
    await fireEvent.press(await screen.findByTestId('boton-como-llegar'));
    expect(abrir).toHaveBeenLastCalledWith(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Clásica Norte, Av. Amazonas 123')}`,
    );
  });
});

describe('Barberías favoritas (BUS-09)', () => {
  it('pide GET /barberias?favoritas=true y quita con el corazón (DELETE)', async () => {
    let favoritas = [listada()];
    fetchSimulado.mockImplementation(async (url, init) => {
      if (url.includes('/favorito')) {
        favoritas = [];
        expect(init.method).toBe('DELETE');
        return respuesta(204);
      }
      return respuesta(200, {
        datos: favoritas,
        meta: { pagina: 1, limite: 10, total: favoritas.length },
      });
    });
    await renderConConsultas(<Favoritas />);

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(new URL(fetchSimulado.mock.calls[0]![0]).searchParams.get('favoritas')).toBe('true');

    await fireEvent.press(screen.getByLabelText('Quitar de favoritas'));

    expect(await screen.findByTestId('favoritas-vacio')).toBeTruthy();
    expect(screen.getByText('Aún no tienes favoritas.')).toBeTruthy();
  });

  it('sin favoritas muestra el estado vacío con "Explorar barberías"', async () => {
    fetchSimulado.mockResolvedValue(
      respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } }),
    );
    await renderConConsultas(<Favoritas />);

    expect(await screen.findByTestId('favoritas-vacio')).toBeTruthy();
    expect(screen.getByText('Explorar barberías')).toBeTruthy();
    await act(async () => undefined);
  });
});
