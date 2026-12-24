// D-118, T10.172: la distancia llega sin preguntar. Al abrir Explorar solo se CONSULTA el permiso
// (nunca se pide); si ya está concedido se toma la posición en segundo plano, sin cambiar el orden ni
// marcar chips ni devolver la lista al esqueleto. «Cerca de ti» sigue siendo lo único que lo pide.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { quitarFiltros, reiniciarFiltros } from '@/explorar/filtros';
import { filtrosActuales } from '@/explorar/filtros';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { renderConConsultas } from './utilidades';

const mockPermisoActual = jest.fn();
const mockPedirPermiso = jest.fn();
const mockUltimaPosicion = jest.fn();
const mockPosicionActual = jest.fn();
let mockSesion: { perfil?: PerfilUsuario; invitado?: boolean };

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockPermisoActual(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockPedirPermiso(...a),
  getLastKnownPositionAsync: (...a: unknown[]) => mockUltimaPosicion(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockPosicionActual(...a),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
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

function barberia(cambios: Partial<BarberiaListada> = {}): BarberiaListada {
  return {
    id: 'b1',
    nombre: 'Clásica Norte',
    direccion: 'Av. Principal 1',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '4.80',
    totalResenas: 8,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '5.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

const POSICION = { coords: { latitude: -2.170998, longitude: -79.922359 } };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
// Respuestas del listado que se pueden retener para ver qué muestra la pantalla mientras tanto.
let retener: (() => void) | undefined;
let retenerConUbicacion = false;

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}

function respuesta(datos: BarberiaListada[]) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total: datos.length } }),
  } as unknown as Response;
}

const seleccionado = (testID: string) =>
  Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);

const circuloActualizar = () =>
  screen.getByTestId('explorar').props.refreshControl.props.refreshing;

async function abrir() {
  await renderConConsultas(<Explorar />);
  await screen.findByText('Clásica Norte');
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  mockSesion = { perfil: PERFIL };
  mockPermisoActual.mockResolvedValue({ status: 'granted' });
  mockPedirPermiso.mockResolvedValue({ status: 'granted' });
  mockUltimaPosicion.mockResolvedValue(POSICION);
  mockPosicionActual.mockResolvedValue(POSICION);
  retener = undefined;
  retenerConUbicacion = false;
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url) => {
    if (url.includes('/citas/mias')) return respuesta([]);
    const parametros = new URL(url).searchParams;
    const conUbicacion = parametros.has('lat');
    if (conUbicacion && retenerConUbicacion) {
      await new Promise<void>((resolver) => {
        retener = resolver;
      });
    }
    return respuesta([barberia({ distanciaKm: conUbicacion ? 0.8 : null })]);
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('RN-BUS-A, D-118: no se pide el permiso al abrir Explorar', () => {
  it.each([
    ['concedido', { status: 'granted' }],
    ['negado', { status: 'denied' }],
    ['sin decidir', { status: 'undetermined' }],
  ])('con el permiso %s solo lo consulta, nunca lo pide', async (_nombre, estado) => {
    mockPermisoActual.mockResolvedValue(estado);
    await abrir();
    await waitFor(() => expect(mockPermisoActual).toHaveBeenCalled());

    expect(mockPedirPermiso).not.toHaveBeenCalled();
    expect(screen.queryByTestId('aviso-ubicacion')).toBeNull();
  });

  it('sin permiso concedido no hay posición ni coordenadas en la consulta', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'denied' });
    await abrir();
    await waitFor(() => expect(mockPermisoActual).toHaveBeenCalled());

    expect(mockUltimaPosicion).not.toHaveBeenCalled();
    expect(mockPosicionActual).not.toHaveBeenCalled();
    expect(consultas().every((c) => !c.has('lat') && !c.has('lng'))).toBe(true);
    expect(screen.queryByText(/A 800 m/)).toBeNull();
  });

  it('sin el módulo nativo no se rompe y no avisa nada', async () => {
    mockPermisoActual.mockRejectedValue(new Error('Cannot find native module ExpoLocation'));
    await abrir();
    await waitFor(() => expect(mockPermisoActual).toHaveBeenCalled());

    expect(screen.queryByTestId('aviso-ubicacion')).toBeNull();
    expect(consultas().every((c) => !c.has('lat'))).toBe(true);
  });
});

describe('D-118: con el permiso ya concedido la distancia llega sola', () => {
  it('usa la última posición reciente, la manda a 3 decimales y muestra la distancia', async () => {
    await abrir();

    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    const ultima = consultas().at(-1);
    expect(ultima?.get('lat')).toBe('-2.171');
    expect(ultima?.get('lng')).toBe('-79.922');
    expect(mockPedirPermiso).not.toHaveBeenCalled();
    expect(mockPosicionActual).not.toHaveBeenCalled();
    expect(mockUltimaPosicion).toHaveBeenCalledWith({ maxAge: 5 * 60_000 });
  });

  it('sin posición reciente toma la actual con el límite de espera', async () => {
    mockUltimaPosicion.mockResolvedValue(null);
    await abrir();

    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    expect(mockPosicionActual).toHaveBeenCalledWith({ accuracy: 3 });
  });

  it('no cambia el orden ni marca ningún chip', async () => {
    await abrir();
    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');

    expect(consultas().at(-1)?.has('orden')).toBe(false);
    expect(filtrosActuales().orden).toBe('nombre');
    expect(seleccionado('chip-todo')).toBe(true);
    expect(seleccionado('chip-cerca')).toBe(false);
    expect(screen.getByText('Cerca de ti')).toBeTruthy();
  });

  it('si la posición falla, sigue sin avisos ni coordenadas', async () => {
    mockUltimaPosicion.mockRejectedValue(new Error('sin señal'));
    await abrir();
    await waitFor(() => expect(mockUltimaPosicion).toHaveBeenCalled());

    expect(screen.queryByTestId('aviso-ubicacion')).toBeNull();
    expect(consultas().every((c) => !c.has('lat'))).toBe(true);
  });

  it('también como invitado', async () => {
    mockSesion = { invitado: true };
    await abrir();

    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    expect(mockPedirPermiso).not.toHaveBeenCalled();
  });

  it('la lista no vuelve al esqueleto ni salta mientras llega la consulta con ubicación', async () => {
    retenerConUbicacion = true;
    // El permiso responde cuando la lista ya se ve: la ubicación llega con las tarjetas en pantalla.
    let responderPermiso: ((valor: unknown) => void) | undefined;
    mockPermisoActual.mockImplementation(
      () =>
        new Promise((resolver) => {
          responderPermiso = resolver;
        }),
    );
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');
    await act(async () => responderPermiso?.({ status: 'granted' }));

    // La consulta con coordenadas está en vuelo: la tarjeta sigue ahí, sin esqueleto.
    await waitFor(() => expect(consultas().some((c) => c.has('lat'))).toBe(true));
    expect(screen.queryByTestId('esqueleto-barberias')).toBeNull();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
    expect(screen.getByText('★ 4.8 (8) · desde $5')).toBeTruthy();
    // El círculo de actualizar no aparece solo con los datos provisionales: solo al deslizar.
    expect(circuloActualizar()).toBe(false);

    await act(async () => retener?.());
    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    expect(circuloActualizar()).toBe(false);
    expect(screen.queryByTestId('esqueleto-barberias')).toBeNull();
    expect(screen.getAllByText('Clásica Norte')).toHaveLength(1);
  });
});

describe('RN-BUS-A, D-118: «Cerca de ti» sigue siendo lo único que lo pide', () => {
  it('al tocarlo pide el permiso, ordena por cercanía y marca el chip', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    await abrir();

    await fireEvent.press(screen.getByTestId('chip-cerca'));

    await waitFor(() => expect(consultas().at(-1)?.get('orden')).toBe('cercania'));
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
    expect(seleccionado('chip-cerca')).toBe(true);
    expect(seleccionado('chip-todo')).toBe(false);
  });

  it('esa solicitud gana a la posición pasiva: sin carreras ni consulta doble', async () => {
    let resolverPasiva: ((valor: unknown) => void) | undefined;
    // La primera lectura es la pasiva y se queda esperando; «Cerca de ti» no tiene una reciente.
    mockUltimaPosicion.mockResolvedValue(null);
    mockUltimaPosicion.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          resolverPasiva = resolver;
        }),
    );
    mockPosicionActual.mockResolvedValue({ coords: { latitude: -2.1, longitude: -79.9 } });
    await abrir();
    await waitFor(() => expect(mockUltimaPosicion).toHaveBeenCalled());

    await fireEvent.press(screen.getByTestId('chip-cerca'));
    await waitFor(() => expect(seleccionado('chip-cerca')).toBe(true));
    await act(async () => resolverPasiva?.(POSICION));

    await waitFor(() => expect(consultas().at(-1)?.get('orden')).toBe('cercania'));
    expect(filtrosActuales().ubicacion).toEqual({ lat: -2.1, lng: -79.9 });
    // Una sola consulta con coordenadas: la de «Cerca de ti».
    expect(consultas().filter((c) => c.has('lat'))).toHaveLength(1);
  });

  it('D-140: «Quitar filtros» desde otra pantalla (Ver todas) cancela la búsqueda', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    mockUltimaPosicion.mockResolvedValue(null);
    let resolver: ((valor: unknown) => void) | undefined;
    mockPosicionActual.mockImplementation(
      () =>
        new Promise((listo) => {
          resolver = listo;
        }),
    );
    await abrir();
    await fireEvent.press(screen.getByTestId('chip-cerca'));
    await waitFor(() => expect(resolver).toBeDefined());

    await act(async () => quitarFiltros());
    expect(screen.queryByText('Buscando tu ubicación')).toBeNull();
    await act(async () => resolver?.(POSICION));

    expect(filtrosActuales().orden).toBe('nombre');
  });

  it.each([
    ['quieta, vuelve a ordenar', false],
    ['deslizando, no mueve la lista', true],
  ])('D-140: llega una posición distinta con la lista %s', async (_, deslizando) => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    mockUltimaPosicion.mockResolvedValue(POSICION);
    let resolver: ((valor: unknown) => void) | undefined;
    mockPosicionActual.mockImplementation(
      () =>
        new Promise((listo) => {
          resolver = listo;
        }),
    );
    await abrir();
    await fireEvent.press(screen.getByTestId('chip-cerca'));
    // Ordena al instante con la reciente.
    await waitFor(() => expect(filtrosActuales().ubicacion).toEqual({ lat: -2.171, lng: -79.922 }));
    if (deslizando) await fireEvent(screen.getByTestId('explorar'), 'scrollBeginDrag');

    await act(async () => resolver?.({ coords: { latitude: -2.1, longitude: -79.9 } }));

    expect(filtrosActuales().ubicacion).toEqual(
      deslizando ? { lat: -2.171, lng: -79.922 } : { lat: -2.1, lng: -79.9 },
    );
  });

  it('desmarcarlo conserva la ubicación y las tarjetas siguen con distancia', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    await abrir();
    await fireEvent.press(screen.getByTestId('chip-cerca'));
    await waitFor(() => expect(seleccionado('chip-cerca')).toBe(true));

    await fireEvent.press(screen.getByTestId('chip-cerca'));

    await waitFor(() => expect(seleccionado('chip-cerca')).toBe(false));
    expect(filtrosActuales().ubicacion).toEqual({ lat: -2.171, lng: -79.922 });
    await waitFor(() => {
      const ultima = consultas().at(-1);
      expect(ultima?.has('orden')).toBe(false);
      expect(ultima?.get('lat')).toBe('-2.171');
    });
  });
});

describe('D-118: «Todo», «Quitar filtros» y deslizar para actualizar', () => {
  it('«Todo» conserva la ubicación', async () => {
    await abrir();
    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    await fireEvent.press(screen.getByTestId('chip-abierta'));

    await fireEvent.press(screen.getByTestId('chip-todo'));

    expect(filtrosActuales().ubicacion).toEqual({ lat: -2.171, lng: -79.922 });
  });

  it('«Quitar filtros» vacía todo menos la ubicación', () => {
    reiniciarFiltros();
    const { cambiarFiltros } =
      jest.requireActual<typeof import('@/explorar/filtros')>('@/explorar/filtros');
    cambiarFiltros({
      texto: 'norte',
      abierta: true,
      orden: 'valoracion',
      ubicacion: { lat: -2.171, lng: -79.922 },
    });

    quitarFiltros();

    expect(filtrosActuales()).toMatchObject({
      texto: '',
      abierta: false,
      orden: 'nombre',
      ubicacion: { lat: -2.171, lng: -79.922 },
    });
  });

  it('deslizar para actualizar renueva la posición', async () => {
    await abrir();
    await screen.findByText('★ 4.8 (8) · A 800 m · desde $5');
    mockUltimaPosicion.mockResolvedValue({ coords: { latitude: -2.2, longitude: -79.9 } });

    const { refreshControl } = screen.getByTestId('explorar').props;
    await act(async () => refreshControl.props.onRefresh());

    await waitFor(() => expect(filtrosActuales().ubicacion).toEqual({ lat: -2.2, lng: -79.9 }));
    expect(mockPedirPermiso).not.toHaveBeenCalled();
  });
});

describe('D-118: el círculo de actualizar solo sale al deslizar (Explorar)', () => {
  beforeEach(() => {
    mockPermisoActual.mockResolvedValue({ status: 'denied' });
  });

  it.each([
    ['con éxito', false],
    ['con error', true],
  ])('aparece al deslizar y se oculta al terminar la recarga %s', async (_nombre, falla) => {
    await abrir();
    expect(circuloActualizar()).toBe(false);

    let terminar: (() => void) | undefined;
    fetchSimulado.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          terminar = () =>
            resolver(
              falla
                ? ({
                    ok: false,
                    status: 500,
                    json: () => Promise.resolve({ error: { codigo: 'INTERNO', mensaje: 'Error' } }),
                  } as unknown as Response)
                : respuesta([barberia()]),
            );
        }),
    );
    await act(async () => screen.getByTestId('explorar').props.refreshControl.props.onRefresh());
    expect(circuloActualizar()).toBe(true);

    await act(async () => terminar?.());
    await waitFor(() => expect(circuloActualizar()).toBe(false));
  });
});
