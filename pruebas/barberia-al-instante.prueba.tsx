// E4D.BI (D-142, T10.305): la barbería se abre con lo que ya traía su tarjeta y sus datos se piden
// al apoyar el dedo, sin repetirlos ni lanzarlos al deslizar.
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useEffect } from 'react';

import { buscarBarberiaListada, useAnticiparBarberia } from '@/api/barberias';
import type { BarberiaListada, DetalleBarberia } from '@/api/contrato';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { textos } from '@/textos';
import { ESPERA_AL_APOYAR_MS } from '@/utilidades/al-apoyar';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockMontajesPortada = jest.fn();

jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const Imagen = (propiedades: { testID?: string }) => {
    react.useEffect(() => {
      if (propiedades.testID === 'portada-barberia') mockMontajesPortada();
    }, [propiedades.testID]);
    return <View {...propiedades} />;
  };
  Imagen.prefetch = jest.fn(async () => true);
  return { Image: Imagen };
});
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePathname: () => `/barberias/${ID}`,
  usePreventRemove: jest.fn(),
  useNavigation: () => undefined,
  useLocalSearchParams: () => ({ id: ID }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: jest.fn(), perfil: undefined, invitado: true }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const LISTADA: BarberiaListada = {
  id: ID,
  nombre: 'Clásica Norte',
  direccion: 'Av. Amazonas 123',
  urlPortada: 'https://archivos.prueba/portada.jpg',
  zonaHoraria: 'America/Guayaquil',
  abierta: true,
  calificacionPromedio: '4.80',
  totalResenas: 12,
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '10.50',
  visibleParaClientes: true,
  fechaRegresoEn: null,
};

const DETALLE: DetalleBarberia = {
  ...LISTADA,
  descripcion: null,
  telefono: '+593991234567',
  cierraA: '18:00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const rutasPedidas = () => fetchSimulado.mock.calls.map(([url]) => new URL(url).pathname);

function api() {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios') || ruta.endsWith('/barberos')) {
      return respuesta(200, { datos: [], meta: { total: 0 } });
    }
    return respuesta(200, { datos: DETALLE });
  });
}

const crearCliente = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 30_000 } },
  });

function conListado(filas: unknown[] = [LISTADA], clave: unknown[] = ['barberias', 'lista', {}]) {
  const cliente = crearCliente();
  cliente.setQueryData(clave, { pages: [{ datos: filas }], pageParams: [1] });
  return cliente;
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  api();
});

describe('D-142: barbería al instante', () => {
  it('pinta portada, nombre, calificación y dirección antes de la respuesta, sin poder reservar', async () => {
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Detalle />, conListado());

    expect(screen.getByTestId('portada-barberia')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Clásica Norte' })).toBeTruthy();
    expect(screen.getByText('4.8 (12)')).toBeTruthy();
    expect(screen.getByText('Av. Amazonas 123')).toBeTruthy();
    expect(screen.getByTestId('estado-barberia-pendiente')).toBeTruthy();
    expect(screen.getByTestId('acciones-barberia-pendientes')).toBeTruthy();
    expect(screen.getByTestId('esqueleto-detalle')).toBeTruthy();
    expect(screen.queryByText(textos.detalleBarberia.sinServicios)).toBeNull();
    expect(screen.getByTestId('boton-reservar')).toBeDisabled();
    // Ni marcarla favorita: cancelaría la carga del detalle.
    expect(screen.getByTestId('boton-favorita')).toBeDisabled();

    await liberar();

    expect(await screen.findByText(textos.detalleBarberia.abiertoCierra('18:00'))).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-detalle')).toBeNull();
    expect(screen.getByTestId('boton-como-llegar')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar')).toBeEnabled();
    expect(screen.getByTestId('boton-favorita')).toBeEnabled();
    // La portada es la misma de antes: no se volvió a montar.
    expect(mockMontajesPortada).toHaveBeenCalledTimes(1);
  });

  it('sin datos previos muestra el esqueleto de siempre', async () => {
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Detalle />, crearCliente());

    expect(screen.getByTestId('esqueleto-detalle')).toBeTruthy();
    expect(screen.queryByText('Clásica Norte')).toBeNull();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();

    await liberar();
    expect(await screen.findByRole('header', { name: 'Clásica Norte' })).toBeTruthy();
  });

  it.each([
    [404, 'NO_ENCONTRADO', 'barberia-no-disponible'],
    [500, 'INTERNO', 'error-detalle'],
  ])('con datos previos y un %s se ve el estado de siempre', async (status, codigo, testID) => {
    fetchSimulado.mockImplementation(async () =>
      respuesta(status, { error: { codigo, mensaje: 'x' } }),
    );
    await renderConConsultas(<Detalle />, conListado());

    expect(await screen.findByTestId(testID)).toBeTruthy();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(screen.queryByText('Clásica Norte')).toBeNull();
  });

  it('encuentra la barbería también en «Dónde hacértelo» y prefiere el listado más reciente', () => {
    const cliente = conListado([{ barberia: LISTADA }], ['asesor', 'barberias', 'fade', null]);
    expect(buscarBarberiaListada(cliente, ID)?.nombre).toBe('Clásica Norte');

    cliente.setQueryData(
      ['barberias', 'lista', {}],
      { pages: [{ datos: [{ ...LISTADA, nombre: 'Clásica Sur' }] }], pageParams: [1] },
      { updatedAt: Date.now() + 1000 },
    );
    expect(buscarBarberiaListada(cliente, ID)?.nombre).toBe('Clásica Sur');
    expect(buscarBarberiaListada(cliente, 'otra')).toBeNull();
  });
});

describe('D-142: los datos se piden al apoyar el dedo', () => {
  afterEach(() => jest.useRealTimers());

  const tarjeta = () => screen.getByTestId(`tarjeta-barberia-${ID}`);

  async function montarTarjeta() {
    const apoyar = jest.fn();
    await renderConConsultas(
      <TarjetaBarberia barberia={LISTADA} alApoyar={apoyar} alPresionar={jest.fn()} />,
    );
    jest.useFakeTimers();
    return apoyar;
  }

  it('al deslizar (el toque se cancela) no pide nada', async () => {
    const apoyar = await montarTarjeta();

    await fireEvent(tarjeta(), 'pressIn');
    await act(async () => jest.advanceTimersByTime(130));
    await fireEvent(tarjeta(), 'pressOut');
    await act(async () => jest.advanceTimersByTime(1000));

    expect(apoyar).not.toHaveBeenCalled();
  });

  it('con el dedo apoyado pide sin esperar a soltar', async () => {
    const apoyar = await montarTarjeta();

    await fireEvent(tarjeta(), 'pressIn');
    await act(async () => jest.advanceTimersByTime(ESPERA_AL_APOYAR_MS));

    expect(apoyar).toHaveBeenCalledTimes(1);
  });

  it('un toque corto pide una sola vez al pulsar', async () => {
    const apoyar = await montarTarjeta();

    await fireEvent(tarjeta(), 'pressIn');
    await fireEvent.press(tarjeta());
    await act(async () => jest.advanceTimersByTime(1000));

    expect(apoyar).toHaveBeenCalledTimes(1);
  });

  it('no duplica peticiones: ni al repetir ni al abrir la pantalla', async () => {
    const cliente = conListado();
    const liberar = pausarRespuestas(fetchSimulado);
    function Anticipo() {
      const anticipar = useAnticiparBarberia();
      useEffect(() => {
        anticipar(ID);
        anticipar(ID);
      }, [anticipar]);
      return null;
    }
    const vista = await renderConConsultas(<Anticipo />, cliente);
    expect(rutasPedidas()).toHaveLength(3);

    await vista.unmount();
    await renderConConsultas(<Detalle />, cliente);
    await liberar();

    expect(await screen.findByText(textos.detalleBarberia.abiertoCierra('18:00'))).toBeTruthy();
    expect(rutasPedidas()).toHaveLength(3);
  });
});
