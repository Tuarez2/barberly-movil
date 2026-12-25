// E4D.BI (D-142, T10.306): al cambiar un filtro se sigue viendo la lista anterior, atenuada y sin
// poder tocarla; la nueva vuelve al inicio y, si falla, la anterior no queda como resultado.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FlatList, Text } from 'react-native';
import { withDelay, withTiming } from 'react-native-reanimated';

import type { BarberiaListada, CitaResumida, EstadoCita } from '@/api/contrato';
import { Entrada, useCascadaInicial } from '@/componentes/entrada';
import { cambiarFiltros, reiniciarFiltros } from '@/explorar/filtros';
import { textos } from '@/textos';
import { movimiento } from '@/tema';

import MisCitas from '../app/(cliente)/(pestanas)/citas';
import Explorar from '../app/(cliente)/(pestanas)/explorar';
import VerTodas from '../app/(cliente)/barberias/index';
import { pausarRespuestas, renderConConsultas } from './utilidades';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    withTiming: jest.fn(actual.withTiming),
    withDelay: jest.fn(actual.withDelay),
  };
});
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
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
jest.mock('@/utilidades/usar-atras-sin-historial', () => ({ useAtrasSinHistorial: jest.fn() }));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ invitado: true }),
}));

const barberia = (id: string, nombre: string): BarberiaListada => ({
  id,
  nombre,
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
});

const cita = (id: string, estado: EstadoCita, nombre: string): CitaResumida => ({
  id,
  estado,
  iniciaEn: '2026-11-04T15:00:00.000Z',
  terminaEn: '2026-11-04T15:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '12.00',
  anticipoVenceEn: null,
  barberia: {
    id: 'b1',
    nombre,
    telefono: '+593991234567',
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: { id: 's1', nombre: 'Degradado' },
  barbero: { id: 'p1', nombreVisible: 'Andrés', urlFoto: null },
  puedeCancelar: false,
  tieneResena: false,
  puedeResenar: false,
});

const respuesta = (status: number, datos: unknown[]) =>
  ({
    ok: status < 400,
    status,
    json: () =>
      Promise.resolve(
        status < 400
          ? { datos, meta: { pagina: 1, limite: 10, total: datos.length } }
          : { error: { codigo: 'INTERNO', mensaje: 'x' } },
      ),
  }) as unknown as Response;

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockImplementation(async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/citas/mias')) {
      const estados = searchParams.get('estado')!.split(',');
      const citas = [
        cita('1', 'COMPLETADA', 'Cita completada'),
        cita('2', 'CANCELADA', 'Cita cancelada'),
      ];
      return respuesta(
        200,
        citas.filter((c) => estados.includes(c.estado)),
      );
    }
    if (searchParams.get('libreHoy')) return respuesta(500, []);
    if (searchParams.get('q')) return respuesta(200, []);
    return respuesta(200, [
      searchParams.get('abierta') ? barberia('b2', 'Abierta Sur') : barberia('b1', 'Clásica Norte'),
    ]);
  });
});

// En «Ver todas» y «Mis citas» se atenúa cada fila; en Explorar, el carrusel entero.
const atenuada = () =>
  screen.queryAllByTestId('lista-atenuada', { includeHiddenElements: true })[0] ?? null;

describe.each([
  ['Explorar', Explorar],
  ['Ver todas', VerTodas],
])('D-142: %s al cambiar de filtro', (_nombre, Pantalla) => {
  async function montar() {
    await renderConConsultas(<Pantalla />);
    await screen.findByText('Clásica Norte');
  }

  it('conserva la anterior atenuada y sin tocar, y la nueva vuelve al inicio', async () => {
    const alInicio = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    await montar();
    const liberar = pausarRespuestas(fetchSimulado);
    alInicio.mockClear();

    await act(async () => cambiarFiltros({ cuando: 'abierta' }));

    expect(atenuada()?.props.pointerEvents).toBe('none');
    expect(atenuada()?.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.getByText('Clásica Norte', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId(/esqueleto/)).toBeNull();
    expect(alInicio).not.toHaveBeenCalled();

    await liberar();

    expect(await screen.findByText('Abierta Sur')).toBeTruthy();
    expect(screen.queryByText('Clásica Norte', { includeHiddenElements: true })).toBeNull();
    expect(atenuada()).toBeNull();
    expect(alInicio).toHaveBeenCalledWith({ offset: 0, animated: false });
    alInicio.mockRestore();
  });

  it('si falla, la lista anterior no queda como resultado', async () => {
    await montar();

    await act(async () => cambiarFiltros({ cuando: 'hoy' }));

    expect(await screen.findByTestId('boton-reintentar')).toBeTruthy();
    expect(screen.queryByText('Clásica Norte', { includeHiddenElements: true })).toBeNull();
  });

  it('sin resultados lo dice, y desde ahí se carga con esqueleto', async () => {
    await montar();

    await act(async () => cambiarFiltros({ texto: 'zzz' }));
    expect(await screen.findByText(textos.explorar.sinResultadosTitulo)).toBeTruthy();

    const liberar = pausarRespuestas(fetchSimulado);
    await act(async () => cambiarFiltros({ texto: 'zzz', cuando: 'abierta' }));
    expect(screen.getByTestId(/esqueleto-(barberias|todas)/)).toBeTruthy();
    expect(screen.queryByText(textos.explorar.sinResultadosTitulo)).toBeNull();
    await liberar();
  });
});

describe('D-143: Ver todas sin conexión y sin datos', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('muestra el mismo estado vacío de Explorar, no un esqueleto', async () => {
    onlineManager.setOnline(false);

    await renderConConsultas(<VerTodas />);

    expect(screen.getByTestId('todas-sin-conexion')).toBeTruthy();
    expect(screen.getByText(textos.sinConexion.explorarVacio)).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-todas')).toBeNull();
  });
});

describe('D-142: Mis citas', () => {
  it('al cambiar el filtro del historial conserva la lista atenuada; entre pestañas no', async () => {
    await renderConConsultas(<MisCitas />);
    await screen.findByTestId('sin-citas');

    const liberarHistorial = pausarRespuestas(fetchSimulado);
    await fireEvent.press(screen.getByTestId('pestana-historial'));
    expect(screen.getByTestId('esqueleto-citas')).toBeTruthy();
    await liberarHistorial();
    expect(await screen.findByText('Cita completada')).toBeTruthy();

    const liberar = pausarRespuestas(fetchSimulado);
    await fireEvent.press(screen.getByTestId('chip-canceladas'));
    expect(atenuada()).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-citas')).toBeNull();
    expect(screen.getByText('Cita completada', { includeHiddenElements: true })).toBeTruthy();

    await liberar();
    await waitFor(() => expect(atenuada()).toBeNull());
    expect(screen.queryByText('Cita completada')).toBeNull();
    expect(screen.getByText('Cita cancelada')).toBeTruthy();
  });
});

describe('D-142: cascada', () => {
  it('tiene 4 pasos como máximo: los demás entran con el cuarto', async () => {
    await render(
      <Entrada indice={9}>
        <Text>Décimo</Text>
      </Entrada>,
    );
    expect(withDelay).toHaveBeenCalledWith(3 * movimiento.escalonado, expect.anything());
  });

  it('es solo de la primera carga: lo que se monta después aparece ya', async () => {
    jest.useFakeTimers();
    function Lista({ filas }: { filas: number }) {
      const cascada = useCascadaInicial(true);
      return Array.from({ length: filas }, (_, indice) => (
        <Entrada key={indice} indice={indice} animar={cascada}>
          <Text>{`Fila ${indice}`}</Text>
        </Entrada>
      ));
    }
    const vista = await render(<Lista filas={2} />);
    await act(async () => jest.advanceTimersByTime(1000));
    jest.mocked(withTiming).mockClear();

    await vista.rerender(<Lista filas={6} />);

    expect(screen.getByText('Fila 5')).toBeTruthy();
    expect(withTiming).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
