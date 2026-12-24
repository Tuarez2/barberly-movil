// E4D.BH (D-141, T10.301): interruptor propio y cambios seguidos en Avisos.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useReducedMotion, withTiming } from 'react-native-reanimated';

import type { PreferenciasNotificaciones } from '@/api/contrato';
import { Interruptor, MEDIDAS_INTERRUPTOR, RECORRIDO_INTERRUPTOR } from '@/componentes/interruptor';
import PantallaPreferenciasNotificaciones from '@/perfil/pantalla-preferencias-notificaciones';
import { colores, movimiento } from '@/tema';

import { renderConConsultas } from './utilidades';

function crearPromesaControlada<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated');
  return {
    ...real,
    __esModule: true,
    default: real.default,
    useReducedMotion: jest.fn(() => false),
    withTiming: jest.fn(real.withTiming),
  };
});
// Los hooks son los reales: solo se simula la red.
const mockConsultar = jest.fn<Promise<PreferenciasNotificaciones>, []>();
const mockActualizar = jest.fn<Promise<PreferenciasNotificaciones>, [object]>();
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual<typeof import('@/api/cliente')>('@/api/cliente'),
  pedir: async (_: string, opciones: { metodo?: string; cuerpo?: object }) => ({
    datos: await (opciones.metodo === 'PATCH' ? mockActualizar(opciones.cuerpo!) : mockConsultar()),
  }),
}));
jest.mock('@/notificaciones/usar-permiso-avisos', () => ({
  usePermisoAvisos: () => ({ estado: 'concedido', error: null, procesando: false }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useSegments: () => ['(cliente)', 'perfil', 'notificaciones'],
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const estilo = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

const nada = () => undefined;

describe('D-141: el interruptor', () => {
  beforeEach(() => jest.clearAllMocks());

  it('encendido: pista en tinta y círculo en fondo, a la derecha, con ✓', async () => {
    await render(<Interruptor etiqueta="Pausa" valor alCambiar={nada} testID="i" />);

    expect(estilo('i-pista')).toMatchObject({
      width: 52,
      height: 32,
      backgroundColor: colores.claro.colorTinta,
    });
    expect(estilo('i-pista-circulo')).toMatchObject({
      backgroundColor: colores.claro.colorFondo,
      transform: [{ translateX: RECORRIDO_INTERRUPTOR }],
    });
    expect(screen.getByTestId('icono-check', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Pausa' })).toBeChecked();
  });

  it('apagado: pista sin relleno con borde y círculo gris a la izquierda, sin ✓', async () => {
    await render(<Interruptor etiqueta="Pausa" valor={false} alCambiar={nada} testID="i" />);

    expect(estilo('i-pista')).toMatchObject({
      backgroundColor: 'transparent',
      borderColor: colores.claro.colorBordeSecundario,
    });
    expect(estilo('i-pista-circulo')).toMatchObject({
      backgroundColor: colores.claro.colorTextoSecundario,
      transform: [{ translateX: 0 }],
    });
    expect(screen.queryByTestId('icono-check', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Pausa' })).not.toBeChecked();
  });

  it('el círculo no se sale de la pista en ninguno de los dos lados', () => {
    const { ancho, alto, circulo, borde, aire } = MEDIDAS_INTERRUPTOR;
    expect(borde + aire + RECORRIDO_INTERRUPTOR + circulo + aire + borde).toBe(ancho);
    expect(circulo + 2 * borde).toBeLessThanOrEqual(alto);
  });

  it('se desliza en la duración rápida y con «reducir movimiento» cambia al instante', async () => {
    const vista = await render(<Interruptor etiqueta="Pausa" valor={false} alCambiar={nada} />);
    await vista.rerender(<Interruptor etiqueta="Pausa" valor alCambiar={nada} />);
    expect(withTiming).toHaveBeenLastCalledWith(RECORRIDO_INTERRUPTOR, {
      duration: movimiento.duracionRapida,
    });

    jest.mocked(useReducedMotion).mockReturnValue(true);
    jest.mocked(withTiming).mockClear();
    await vista.rerender(<Interruptor etiqueta="Pausa" valor={false} alCambiar={nada} />);
    expect(withTiming).not.toHaveBeenCalled();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  it('avisa el valor contrario al tocar y deshabilitado no responde', async () => {
    const alCambiar = jest.fn();
    const vista = await render(<Interruptor etiqueta="Pausa" valor alCambiar={alCambiar} />);
    await fireEvent.press(screen.getByRole('switch'));
    expect(alCambiar).toHaveBeenCalledWith(false);

    await vista.rerender(
      <Interruptor etiqueta="Pausa" valor={false} deshabilitado alCambiar={alCambiar} />,
    );
    await fireEvent.press(screen.getByRole('switch'));
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });
});

describe('D-141: cambios seguidos en Avisos', () => {
  const BASE: PreferenciasNotificaciones = {
    recordatorios: true,
    listaEspera: true,
    resenas: true,
    volver: false,
    volverPreguntadoVeces: 0,
    volverPreguntadoCitaId: null,
  };
  const marcado = (testID: string) =>
    screen.getByTestId(testID).props.accessibilityState.checked as boolean;

  beforeEach(() => {
    jest.clearAllMocks();
    mockConsultar.mockResolvedValue(BASE);
  });

  it('cada fila es un solo interruptor, con título y descripción', async () => {
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    const fila = await screen.findByTestId('switch-recordatorios');

    expect(screen.getAllByRole('switch')).toHaveLength(4);
    expect(fila.props.accessibilityRole).toBe('switch');
    expect(fila.props.accessibilityLabel).toMatch(/^Recordatorios.+\. .+/);
    expect(fila.props.accessibilityState).toEqual({ checked: true });
  });

  it('dos cambios seguidos se guardan en orden y ninguno pisa al otro', async () => {
    const primero = crearPromesaControlada<PreferenciasNotificaciones>();
    const segundo = crearPromesaControlada<PreferenciasNotificaciones>();
    mockActualizar.mockReturnValueOnce(primero.promesa).mockReturnValueOnce(segundo.promesa);
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    await fireEvent.press(await screen.findByTestId('switch-recordatorios'));
    await fireEvent.press(screen.getByTestId('switch-resenas'));
    await waitFor(() => expect(marcado('switch-resenas')).toBe(false));
    expect(marcado('switch-recordatorios')).toBe(false);
    // El segundo espera al primero.
    expect(mockActualizar).toHaveBeenCalledTimes(1);

    const trasPrimero = { ...BASE, recordatorios: false };
    mockConsultar.mockResolvedValue(trasPrimero);
    await act(async () => primero.resolver(trasPrimero));
    await waitFor(() => expect(mockActualizar).toHaveBeenCalledTimes(2));
    expect(marcado('switch-recordatorios')).toBe(false);
    expect(marcado('switch-resenas')).toBe(false);

    const trasSegundo = { ...trasPrimero, resenas: false };
    mockConsultar.mockResolvedValue(trasSegundo);
    await act(async () => segundo.resolver(trasSegundo));
    expect(marcado('switch-recordatorios')).toBe(false);
    expect(marcado('switch-resenas')).toBe(false);
  });

  it('tocar dos veces el mismo deja el último y manda los dos en orden', async () => {
    const primero = crearPromesaControlada<PreferenciasNotificaciones>();
    mockActualizar.mockReturnValueOnce(primero.promesa).mockResolvedValueOnce(BASE);
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    await fireEvent.press(await screen.findByTestId('switch-recordatorios'));
    await waitFor(() => expect(marcado('switch-recordatorios')).toBe(false));
    await fireEvent.press(screen.getByTestId('switch-recordatorios'));
    await waitFor(() => expect(marcado('switch-recordatorios')).toBe(true));

    await act(async () => primero.resolver({ ...BASE, recordatorios: false }));
    await waitFor(() => expect(mockActualizar).toHaveBeenCalledTimes(2));
    expect(mockActualizar.mock.calls.map(([entrada]) => entrada)).toEqual([
      { recordatorios: false },
      { recordatorios: true },
    ]);
    expect(marcado('switch-recordatorios')).toBe(true);
  });

  it('si falla el primero vuelve atrás y sale el error, sin tocar el segundo', async () => {
    const primero = crearPromesaControlada<PreferenciasNotificaciones>();
    const trasSegundo = { ...BASE, resenas: false };
    mockActualizar.mockReturnValueOnce(primero.promesa).mockResolvedValueOnce(trasSegundo);
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    await fireEvent.press(await screen.findByTestId('switch-recordatorios'));
    await fireEvent.press(screen.getByTestId('switch-resenas'));
    mockConsultar.mockResolvedValue(trasSegundo);
    await act(async () => primero.rechazar(new Error('sin red')));

    expect(await screen.findByTestId('aviso-error-guardar-preferencias')).toBeTruthy();
    await waitFor(() => expect(marcado('switch-recordatorios')).toBe(true));
    expect(marcado('switch-resenas')).toBe(false);
  });
});
