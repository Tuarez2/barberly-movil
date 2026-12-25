// E4D.BK (D-144, T10.315): al abrir se piden las recomendadas y una ubicación que llega tarde no
// reordena una lista tocada; sin ninguna cerca se avisa; sin resultados se nombra la combinación con
// dos salidas como máximo; y «hoy» o «mañana» sale de la fecha de la hora, no del filtro.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { cambiarFiltros, filtrosActuales, reiniciarFiltros } from '@/explorar/filtros';
import { sinResultados, todasQuedanLejos } from '@/explorar/sin-resultados';
import { estadoBarberia, estaDisponibleAhora } from '@/explorar/tarjeta';
import { textos } from '@/textos';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import VerTodas from '../app/(cliente)/barberias/index';
import { renderConConsultas } from './utilidades';

const mockPermisoActual = jest.fn();
const mockPosicion = jest.fn();
let mockSesion: { perfil?: PerfilUsuario; invitado?: boolean };

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockPermisoActual(...a),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getLastKnownPositionAsync: (...a: unknown[]) => mockPosicion(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockPosicion(...a),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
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

const t = textos.explorar;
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
    abierta: false,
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

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
// Lo que responde el listado según la consulta.
let responder: (consulta: URLSearchParams) => BarberiaListada[];

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}

async function abrir(pantalla = <Explorar />) {
  await renderConConsultas(pantalla);
  await screen.findByText('Clásica Norte');
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  mockSesion = { perfil: PERFIL };
  mockPermisoActual.mockResolvedValue({ status: 'denied' });
  mockPosicion.mockResolvedValue({ coords: { latitude: -2.171, longitude: -79.922 } });
  responder = () => [barberia()];
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url) => {
    const datos = url.includes('/citas/mias') ? [] : responder(new URL(url).searchParams);
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total: datos.length } }),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('D-144: ubicación que llega con la lista ya a la vista', () => {
  async function abrirConUbicacionTarde() {
    let responderPermiso: ((valor: unknown) => void) | undefined;
    mockPermisoActual.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          responderPermiso = resolver;
        }),
    );
    mockPermisoActual.mockResolvedValue({ status: 'granted' });
    await abrir();
    return async () => act(async () => responderPermiso?.({ status: 'granted' }));
  }

  it('sin haberla tocado, se pide con la ubicación', async () => {
    const llega = await abrirConUbicacionTarde();

    await llega();

    await waitFor(() => expect(consultas().at(-1)?.get('lat')).toBe('-2.171'));
  });

  it.each([
    ['deslizado', () => fireEvent(screen.getByTestId('lista-barberias'), 'scrollBeginDrag')],
    ['tocado', () => fireEvent(screen.getByTestId('lista-barberias'), 'touchStart')],
  ])('si la ha %s, no la reordena hasta el siguiente filtro', async (_, tocar) => {
    const llega = await abrirConUbicacionTarde();
    await tocar();

    await llega();

    expect(filtrosActuales().ubicacion).toBeUndefined();
    await fireEvent.press(screen.getByTestId('chip-cuatro-mas'));
    await waitFor(() => expect(consultas().at(-1)?.get('lat')).toBe('-2.171'));
    expect(consultas().at(-1)?.get('calificacionMinima')).toBe('4');
  });

  it('deslizar para actualizar la aplica', async () => {
    const llega = await abrirConUbicacionTarde();
    await fireEvent(screen.getByTestId('explorar'), 'scrollBeginDrag');
    await llega();
    expect(filtrosActuales().ubicacion).toBeUndefined();

    await act(async () => screen.getByTestId('explorar').props.refreshControl.props.onRefresh());

    await waitFor(() => expect(consultas().at(-1)?.get('lat')).toBe('-2.171'));
  });
});

describe('D-144: ninguna a 25 km', () => {
  it.each([
    ['Explorar', <Explorar key="e" />],
    ['Ver todas', <VerTodas key="v" />],
  ])('%s lo avisa sobre la lista', async (_, pantalla) => {
    mockPermisoActual.mockResolvedValue({ status: 'granted' });
    cambiarFiltros({ ubicacion: { lat: -2.171, lng: -79.922 } });
    responder = () => [barberia({ distanciaKm: 40 })];

    await abrir(pantalla);

    expect(screen.getByTestId('aviso-lejos')).toBeTruthy();
    expect(screen.getByText(t.todasLejos)).toBeTruthy();
  });

  it.each([
    ['hay una cerca', { orden: 'recomendado' as const }, 3],
    ['se ordena por valoración', { orden: 'valoracion' as const }, 40],
    ['hay un filtro', { calificacionMinima: 4 }, 40],
    ['se busca un texto', { q: 'norte' }, 40],
  ])('no avisa si %s', (_, cambios, km) => {
    const consulta = { orden: 'recomendado' as const, lat: -2, lng: -79, ...cambios };

    expect(todasQuedanLejos(consulta, barberia({ distanciaKm: km }))).toBe(false);
  });

  it('sin coordenadas no avisa', () => {
    const consulta = { orden: 'recomendado' as const, lat: -2, lng: -79 };

    expect(todasQuedanLejos(consulta, barberia({ distanciaKm: null }))).toBe(false);
    expect(todasQuedanLejos({ orden: 'recomendado' }, barberia({ distanciaKm: 40 }))).toBe(false);
  });
});

describe('D-144: sin resultados', () => {
  it.each([
    [
      'cerca y libre hoy',
      { radioKm: 25, libreHoy: true },
      'Ninguna barbería a 25 km o menos está libre hoy.',
      ['ver-manana', 'cualquier-distancia'],
    ],
    ['solo distancia', { radioKm: 5 }, 'No hay barberías a 5 km o menos.', ['cualquier-distancia']],
    [
      'libre hoy',
      { libreHoy: true },
      'Ninguna barbería está libre hoy.',
      ['ver-manana', 'quitar-filtros'],
    ],
    [
      'abierta ahora',
      { abierta: true },
      'Ninguna barbería está abierta ahora.',
      ['ver-manana', 'quitar-filtros'],
    ],
    [
      'mañana, servicio y distancia',
      { libreManana: true, servicio: 'Barba', radioKm: 10 },
      'Ninguna barbería que ofrezca Barba a 10 km o menos está libre mañana.',
      ['cualquier-distancia', 'quitar-filtros'],
    ],
    ['solo 4+', { calificacionMinima: 4 }, 'No hay barberías con 4+.', ['quitar-filtros']],
    [
      'solo servicio',
      { servicio: 'Barba' },
      'No hay barberías que ofrezcan Barba.',
      ['quitar-filtros'],
    ],
    [
      'solo favoritas',
      { favoritas: true },
      'Aún no tienes barberías favoritas.',
      ['quitar-filtros'],
    ],
    [
      'favoritas y distancia',
      { favoritas: true, radioKm: 5 },
      'Ninguna de tus favoritas cumple estos filtros.',
      ['cualquier-distancia', 'quitar-filtros'],
    ],
    ['texto', { q: 'zzz' }, 'Ninguna barbería ni servicio coincide con «zzz».', ['quitar-filtros']],
    [
      'texto y filtros',
      { q: 'norte', libreHoy: true },
      'Nada coincide con «norte» con estos filtros.',
      ['ver-manana', 'quitar-filtros'],
    ],
    ['nada puesto', {}, t.sinBarberias, []],
  ])('%s', (_, filtros, mensaje, salidas) => {
    expect(sinResultados(filtros)).toEqual({ mensaje, salidas });
  });

  it.each([
    ['Explorar', <Explorar key="e" />],
    ['Ver todas', <VerTodas key="v" />],
  ])('%s: «Ver mañana» y «Cualquier distancia» aplican el cambio', async (_, pantalla) => {
    cambiarFiltros({ ubicacion: { lat: -2.171, lng: -79.922 }, radioKm: 25, cuando: 'hoy' });
    responder = (consulta) => (consulta.has('radioKm') ? [] : [barberia()]);
    await renderConConsultas(pantalla);
    expect(
      await screen.findByText('Ninguna barbería a 25 km o menos está libre hoy.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ver-manana'));
    expect(
      await screen.findByText('Ninguna barbería a 25 km o menos está libre mañana.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-cualquier-distancia'));

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(consultas().at(-1)?.get('libreManana')).toBe('true');
    expect(consultas().at(-1)?.has('radioKm')).toBe(false);
  });
});

describe('D-144: «hoy» y «mañana» salen de la fecha de la hora en la zona de la barbería', () => {
  // 23:50 del martes 1 en Guayaquil; la primera hora de mañana es el miércoles a las 09:00.
  const ANTES = new Date('2026-12-02T04:50:00.000Z');
  const DESPUES = new Date('2026-12-02T05:10:00.000Z');
  const manana = barberia({ proximoHorarioManana: '2026-12-02T14:00:00.000Z' });

  it('lo que era mañana pasa a ser hoy después de medianoche', () => {
    expect(estadoBarberia(manana, ANTES)).toBe('Libre mañana 09:00');
    expect(estaDisponibleAhora(manana, ANTES)).toBe(false);
    expect(estadoBarberia(manana, DESPUES)).toBe('Libre hoy 09:00');
    expect(estaDisponibleAhora(manana, DESPUES)).toBe(true);
  });

  it('una hora de «hoy» de ayer se descarta', () => {
    const ayer = barberia({ proximoHorarioHoy: '2026-12-01T21:30:00.000Z' });

    expect(estadoBarberia(ayer, ANTES)).toBe('Libre hoy 16:30');
    expect(estadoBarberia(ayer, DESPUES)).toBe('Cerrada');
  });

  it('con «Libre mañana» la tarjeta dice la de mañana aunque también haya hoy', () => {
    const ambas = { ...manana, proximoHorarioHoy: '2026-12-01T21:30:00.000Z' };

    expect(estadoBarberia(ambas, new Date('2026-12-01T15:00:00.000Z'))).toBe('Libre mañana 09:00');
  });

  it('con la lista abierta, cambia sola al pasar la medianoche', async () => {
    jest.useFakeTimers({ now: ANTES });
    try {
      responder = () => [manana];
      await abrir(<VerTodas />);
      expect(screen.getByText('Libre mañana 09:00')).toBeTruthy();

      await act(async () => jest.advanceTimersByTime(20 * 60_000));

      expect(screen.getByText('Libre hoy 09:00')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
