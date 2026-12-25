// E4D.BK (D-144, T10.314): la fila rápida y la hoja comparten estado, cada filtro llega solo y
// combinado a la consulta, los toques seguidos se agrupan y el botón de la hoja dice el total.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { filtrosActuales, reiniciarFiltros } from '@/explorar/filtros';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { renderConConsultas } from './utilidades';

const mockPermisoActual = jest.fn();
const mockPedirPermiso = jest.fn();
const mockPosicion = jest.fn();
let mockSesion: { perfil?: PerfilUsuario; invitado?: boolean };

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockPermisoActual(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockPedirPermiso(...a),
  getLastKnownPositionAsync: (...a: unknown[]) => mockPosicion(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockPosicion(...a),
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
  distanciaKm: 1,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '8.00',
  zonaHoraria: 'America/Guayaquil',
};

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let total = 1;

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}
// La última consulta sin la paginación, para comparar los filtros enteros.
function ultima(): Record<string, string> {
  return Object.fromEntries(
    [...(consultas().at(-1) ?? [])].filter(([clave]) => clave !== 'pagina' && clave !== 'limite'),
  );
}
const seleccionado = (testID: string) =>
  Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);
const tocar = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const AQUI = { lat: '-2.171', lng: '-79.922' };

async function abrir() {
  await renderConConsultas(<Explorar />);
  await screen.findByText('Clásica Norte');
}
// Con el permiso ya concedido la ubicación llega sola: se espera a que esté en la consulta.
async function abrirConUbicacion() {
  mockPermisoActual.mockResolvedValue({ status: 'granted' });
  await abrir();
  await waitFor(() => expect(consultas().at(-1)?.get('lat')).toBe(AQUI.lat));
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  total = 1;
  mockSesion = { perfil: PERFIL };
  mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
  mockPedirPermiso.mockResolvedValue({ status: 'granted' });
  mockPosicion.mockResolvedValue({ coords: { latitude: -2.170998, longitude: -79.922359 } });
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url) => {
    const datos = url.includes('/citas/mias') ? [] : [BARBERIA];
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total } }),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('D-144: la fila rápida', () => {
  it('sin filtros pide las recomendadas', async () => {
    await abrir();

    expect(ultima()).toEqual({ orden: 'recomendado' });
  });

  it.each([
    ['chip-libre-hoy', { libreHoy: 'true' }],
    ['chip-abierta', { abierta: 'true' }],
    ['chip-libre-manana', { libreManana: 'true' }],
    ['chip-cuatro-mas', { calificacionMinima: '4' }],
    ['chip-favoritas', { favoritas: 'true' }],
  ])('%s solo llega a la consulta', async (chip, esperado) => {
    await abrir();

    await tocar(chip);

    // El chip se marca al instante; la consulta sale después.
    expect(seleccionado(chip)).toBe(true);
    await waitFor(() => expect(ultima()).toEqual({ orden: 'recomendado', ...esperado }));
  });

  it('«Cuándo» es uno solo', async () => {
    await abrir();

    await tocar('chip-libre-hoy');
    await tocar('chip-libre-manana');

    expect(seleccionado('chip-libre-hoy')).toBe(false);
    await waitFor(() => expect(ultima()).toEqual({ orden: 'recomendado', libreManana: 'true' }));
  });

  it('«Cerca» con «Libre mañana», 4+ y servicio se suman', async () => {
    await abrir();

    await tocar('chip-cerca');
    await tocar('chip-libre-manana');
    await tocar('chip-cuatro-mas');
    await tocar('boton-filtros');
    await tocar('filtro-servicio-Barba');

    await waitFor(() =>
      expect(ultima()).toEqual({
        ...AQUI,
        radioKm: '25',
        libreManana: 'true',
        calificacionMinima: '4',
        servicio: 'Barba',
        orden: 'recomendado',
      }),
    );
  });

  it('agrupa los toques seguidos en una sola consulta', async () => {
    await abrirConUbicacion();
    const antes = consultas().length;

    await tocar('chip-libre-hoy');
    await tocar('chip-cerca');
    await tocar('chip-cuatro-mas');

    await waitFor(() => expect(ultima()).toHaveProperty('calificacionMinima', '4'));
    expect(consultas().slice(antes)).toHaveLength(1);
  });

  it('sin permiso, «Cerca» avisa y no filtra', async () => {
    mockPedirPermiso.mockResolvedValue({ status: 'denied' });
    await abrir();

    await tocar('chip-cerca');

    expect(await screen.findByTestId('aviso-ubicacion')).toBeTruthy();
    expect(seleccionado('chip-cerca')).toBe(false);
    expect(consultas().every((c) => !c.has('radioKm') && !c.has('lat'))).toBe(true);
  });

  it('«Mejor valoradas» no quita «Cerca»', async () => {
    await abrirConUbicacion();
    await tocar('chip-cerca');

    await tocar('boton-filtros');
    await tocar('filtro-orden-valoracion');

    expect(seleccionado('chip-cerca')).toBe(true);
    await waitFor(() => expect(ultima()).toEqual({ ...AQUI, radioKm: '25', orden: 'valoracion' }));
  });
});

describe('D-144: la hoja', () => {
  it('comparte el estado con la fila y «Cerca» dice la distancia elegida', async () => {
    await abrirConUbicacion();
    await tocar('chip-libre-hoy');
    await tocar('boton-filtros');

    expect(seleccionado('filtro-cuando-hoy')).toBe(true);
    expect(seleccionado('filtro-radio-cualquiera')).toBe(true);
    await tocar('filtro-radio-5');

    expect(screen.getByText('Hasta 5 km')).toBeTruthy();
    expect(seleccionado('chip-cerca')).toBe(true);
    await tocar('filtro-cuando-cualquiera');
    expect(seleccionado('chip-libre-hoy')).toBe(false);
    await waitFor(() => expect(ultima()).toEqual({ ...AQUI, radioKm: '5', orden: 'recomendado' }));
  });

  it.each([
    ['filtro-radio-10', 'radioKm', '10'],
    ['filtro-orden-cercania', 'orden', 'cercania'],
  ])('%s pide la ubicación solo al tocarlo', async (opcion, parametro, valor) => {
    await abrir();
    await tocar('boton-filtros');
    expect(mockPedirPermiso).not.toHaveBeenCalled();

    await tocar(opcion);

    await waitFor(() => expect(consultas().at(-1)?.get(parametro)).toBe(valor));
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
    expect(consultas().at(-1)?.get('lat')).toBe(AQUI.lat);
  });

  it('sin permiso lo dice dentro de la hoja', async () => {
    mockPedirPermiso.mockResolvedValue({ status: 'denied' });
    await abrir();
    await tocar('boton-filtros');

    await tocar('filtro-radio-5');

    expect(await screen.findByTestId('aviso-ubicacion-hoja')).toBeTruthy();
    expect(seleccionado('filtro-radio-cualquiera')).toBe(true);
  });

  it.each([
    [0, 'Ninguna coincide'],
    [1, 'Ver 1 barbería'],
    [8, 'Ver 8 barberías'],
  ])('con %i, el botón dice «%s»', async (cuantas, texto) => {
    total = cuantas;
    await abrir();

    await tocar('boton-filtros');

    expect(screen.getByText(texto)).toBeTruthy();
  });

  it('mientras consulta no promete un número viejo', async () => {
    total = 8;
    await abrir();
    await tocar('boton-filtros');

    await tocar('filtro-cuatro-mas');

    expect(screen.getByText('Ver barberías')).toBeTruthy();
    expect(await screen.findByText('Ver 8 barberías')).toBeTruthy();
  });

  it('«Limpiar» quita todo y vuelve a las recomendadas', async () => {
    await abrirConUbicacion();
    await tocar('boton-filtros');
    await tocar('filtro-radio-5');
    await tocar('filtro-orden-valoracion');
    await tocar('filtro-favoritas');

    await tocar('boton-limpiar-filtros');

    expect(filtrosActuales()).toMatchObject({
      radioKm: undefined,
      favoritas: false,
      orden: 'recomendado',
    });
    await act(async () => undefined);
    await waitFor(() => expect(ultima()).toEqual({ ...AQUI, orden: 'recomendado' }));
  });
});

describe('D-144: mientras se busca la ubicación', () => {
  // La posición no llega hasta que la prueba la entrega.
  function posicionPendiente() {
    let entregar: (valor: unknown) => void = () => undefined;
    mockPosicion.mockImplementation(
      () =>
        new Promise((resolver) => {
          entregar = resolver;
        }),
    );
    return () =>
      act(async () => entregar({ coords: { latitude: -2.170998, longitude: -79.922359 } }));
  }

  it('la hoja lo dice', async () => {
    const llega = posicionPendiente();
    await abrir();
    await tocar('boton-filtros');

    await tocar('filtro-radio-5');

    expect(screen.getByTestId('buscando-en-hoja')).toBeTruthy();
    await llega();
    expect(screen.queryByTestId('buscando-en-hoja')).toBeNull();
    expect(filtrosActuales().radioKm).toBe(5);
  });

  it.each(['chip-todo', 'boton-limpiar-filtros'])(
    '%s la cancela aunque aún no haya filtros puestos',
    async (boton) => {
      const llega = posicionPendiente();
      await abrir();
      if (boton !== 'chip-todo') await tocar('boton-filtros');
      await tocar(boton === 'chip-todo' ? 'chip-cerca' : 'filtro-radio-5');

      await tocar(boton);
      await llega();

      expect(filtrosActuales().radioKm).toBeUndefined();
      expect(filtrosActuales().ubicacion).toBeUndefined();
    },
  );

  it('«Cualquiera» quita la distancia y conserva «Más cercanas»', async () => {
    const llega = posicionPendiente();
    await abrir();
    await tocar('boton-filtros');
    await tocar('filtro-radio-5');
    await tocar('filtro-orden-cercania');

    await tocar('filtro-radio-cualquiera');
    await llega();

    expect(filtrosActuales().radioKm).toBeUndefined();
    expect(filtrosActuales().orden).toBe('cercania');
  });
});

describe('D-144: «Ver N barberías» queda siempre a la vista', () => {
  async function medir(testID: string, visible: number, contenido: number) {
    const desplazamiento = screen.getByTestId(testID);
    await fireEvent(desplazamiento, 'layout', { nativeEvent: { layout: { height: visible } } });
    await fireEvent(desplazamiento, 'contentSizeChange', 300, contenido);
  }

  it('el botón va en el pie, fuera del desplazamiento, y su número se actualiza ahí', async () => {
    await abrir();
    await tocar('boton-filtros');
    const pie = () => within(screen.getByTestId('hoja-filtros-pie'));
    const contenido = within(screen.getByTestId('hoja-filtros-desplazable'));

    expect(contenido.queryByTestId('boton-aplicar-filtros')).toBeNull();
    expect(contenido.getByTestId('boton-limpiar-filtros')).toBeTruthy();
    expect(contenido.getByText('Solo mostrar')).toBeTruthy();
    expect(pie().getByText('Ver 1 barbería')).toBeTruthy();

    total = 8;
    await tocar('filtro-cuatro-mas');

    await waitFor(() => expect(pie().getByText('Ver 8 barberías')).toBeTruthy());
  });

  it('el desvanecido aparece solo mientras quede contenido por debajo', async () => {
    await abrir();
    await tocar('boton-filtros');
    expect(screen.queryByTestId('hoja-filtros-desvanecido')).toBeNull();

    await medir('hoja-filtros-desplazable', 400, 600);
    expect(screen.getByTestId('hoja-filtros-desvanecido')).toBeTruthy();

    await fireEvent.scroll(screen.getByTestId('hoja-filtros-desplazable'), {
      nativeEvent: { contentOffset: { y: 200 } },
    });
    expect(screen.queryByTestId('hoja-filtros-desvanecido')).toBeNull();
  });

  it.each([
    ['desplazable', true],
    ['fija', false],
  ])('una hoja %s sin pie queda como estaba', async (_, desplazable) => {
    await renderConConsultas(
      <HojaInferior visible alCerrar={jest.fn()} etiquetaCerrar="Cerrar" desplazable={desplazable}>
        <Text>Contenido</Text>
      </HojaInferior>,
    );

    expect(screen.queryByTestId('hoja-inferior-pie')).toBeNull();
    expect(Boolean(screen.queryByTestId('hoja-inferior-desplazable'))).toBe(desplazable);
    if (desplazable) await medir('hoja-inferior-desplazable', 100, 500);
    expect(screen.queryByTestId('hoja-inferior-desvanecido')).toBeNull();
  });
});
