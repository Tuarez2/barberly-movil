// D-118, T10.170: el chip «Todo» abre la fila de accesos, se elige solo sin filtros ni orden, los
// quita al tocarlo (conserva texto y ubicación) y no hace nada si ya está elegido. También invitado.
import { ScrollView } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { cambiarFiltros, reiniciarFiltros, useFiltrosExplorar } from '@/explorar/filtros';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { renderConConsultas } from './utilidades';

let mockSesion: { perfil?: PerfilUsuario; invitado?: boolean };
const mockEmpujar = jest.fn();

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => mockSesion,
}));

const PERFIL: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const BARBERIA: BarberiaListada = {
  id: 'b1',
  nombre: 'Clásica Norte',
  direccion: 'Av. Principal 1',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '4.80',
  totalResenas: 12,
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '8.00',
  zonaHoraria: 'America/Guayaquil',
};

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}

// Lee el estado del módulo de filtros desde la pantalla ya montada.
const alVerFiltros = jest.fn<void, [ReturnType<typeof useFiltrosExplorar>]>();
function EspiaFiltros() {
  alVerFiltros(useFiltrosExplorar());
  return null;
}
const filtrosActuales = () => alVerFiltros.mock.lastCall?.[0];

// testID de los chips en el orden en que aparecen en pantalla.
function idsDeChips(nodo: unknown): string[] {
  if (!nodo || typeof nodo !== 'object') return [];
  if (Array.isArray(nodo)) return nodo.flatMap(idsDeChips);
  const { props, children } = nodo as { props?: { testID?: string }; children?: unknown };
  const propio = props?.testID?.startsWith('chip-') ? [props.testID] : [];
  return [...propio, ...idsDeChips(children)];
}

const seleccionado = (testID: string) =>
  Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);

async function abrir() {
  await renderConConsultas(
    <>
      <EspiaFiltros />
      <Explorar />
    </>,
  );
  await screen.findByText('Clásica Norte');
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  mockSesion = { perfil: PERFIL };
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url) => {
    const datos = url.includes('/citas/mias') ? [] : [BARBERIA];
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total: datos.length } }),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('D-118: chip «Todo»', () => {
  it('es el primer chip de la fila y empieza elegido', async () => {
    await abrir();

    const ids = idsDeChips(screen.toJSON());
    expect(ids[0]).toBe('chip-todo');
    expect(ids).toEqual(
      expect.arrayContaining(['chip-cerca', 'chip-abierta', 'chip-libre-hoy', 'chip-favoritas']),
    );
    expect(screen.getByText('Todo')).toBeTruthy();
    expect(seleccionado('chip-todo')).toBe(true);
  });

  it.each([
    ['Abierta ahora', 'chip-abierta'],
    ['Libre hoy', 'chip-libre-hoy'],
    ['Libre mañana', 'chip-libre-manana'],
    ['4+', 'chip-cuatro-mas'],
    ['Favoritas', 'chip-favoritas'],
  ])('deja de estar elegido con «%s» y vuelve al quitarlo con «Todo»', async (_nombre, id) => {
    await abrir();

    await fireEvent.press(screen.getByTestId(id));
    await waitFor(() => expect(seleccionado('chip-todo')).toBe(false));
    expect(seleccionado(id)).toBe(true);

    await fireEvent.press(screen.getByTestId('chip-todo'));
    await waitFor(() => expect(seleccionado('chip-todo')).toBe(true));
    expect(seleccionado(id)).toBe(false);
  });

  it('con un servicio elegido en la hoja, «Todo» lo quita', async () => {
    await abrir();

    await act(async () => cambiarFiltros({ servicio: 'corte' }));
    expect(seleccionado('chip-todo')).toBe(false);

    await fireEvent.press(screen.getByTestId('chip-todo'));
    expect(filtrosActuales()?.servicio).toBeUndefined();
    expect(seleccionado('chip-todo')).toBe(true);
  });

  it('quita todos los filtros juntos y conserva el texto escrito y la ubicación', async () => {
    await abrir();
    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'norte');
    await act(async () =>
      cambiarFiltros({
        servicio: 'corte',
        cuando: 'abierta',
        radioKm: 5,
        favoritas: true,
        orden: 'cercania',
        ubicacion: { lat: -2.171, lng: -79.922 },
      }),
    );

    await fireEvent.press(screen.getByTestId('chip-todo'));

    expect(filtrosActuales()).toMatchObject({
      texto: 'norte',
      servicio: undefined,
      cuando: undefined,
      radioKm: undefined,
      favoritas: false,
      orden: 'recomendado',
      ubicacion: { lat: -2.171, lng: -79.922 },
    });
    expect(screen.getByTestId('campo-buscar').props.value).toBe('norte');
    expect(seleccionado('chip-todo')).toBe(true);
    // La ubicación guardada sigue yendo en la consulta (distancia en las tarjetas), sin radio.
    await waitFor(() => {
      const ultima = consultas().at(-1);
      expect(ultima?.get('orden')).toBe('recomendado');
      expect(ultima?.has('radioKm')).toBe(false);
      expect(ultima?.get('lat')).toBe('-2.171');
      expect(ultima?.has('abierta')).toBe(false);
    });
  });

  it('el texto escrito no desmarca «Todo» y tocarlo estando elegido no hace nada', async () => {
    await abrir();
    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'norte');
    expect(seleccionado('chip-todo')).toBe(true);
    await waitFor(() => expect(consultas().at(-1)?.get('q')).toBe('norte'));
    const antes = consultas().length;

    await fireEvent.press(screen.getByTestId('chip-todo'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(consultas()).toHaveLength(antes);
    expect(screen.getByTestId('campo-buscar').props.value).toBe('norte');
    expect(seleccionado('chip-todo')).toBe(true);
  });

  it('devuelve la fila de chips al inicio', async () => {
    await abrir();
    await fireEvent.press(screen.getByTestId('chip-cuatro-mas'));
    const desplazar = jest.spyOn(ScrollView.prototype, 'scrollTo');

    await fireEvent.press(screen.getByTestId('chip-todo'));

    expect(desplazar).toHaveBeenCalledWith({ x: 0, animated: true });
    desplazar.mockRestore();
  });

  it('también funciona como invitado', async () => {
    mockSesion = { invitado: true };
    await abrir();

    await fireEvent.press(screen.getByTestId('chip-abierta'));
    await waitFor(() => expect(seleccionado('chip-todo')).toBe(false));
    await fireEvent.press(screen.getByTestId('chip-todo'));

    await waitFor(() => expect(seleccionado('chip-todo')).toBe(true));
    expect(seleccionado('chip-abierta')).toBe(false);
  });
});
