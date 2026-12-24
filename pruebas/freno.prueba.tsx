// D-140: un toque repetido no abre dos pantallas y la salida animada del detalle no atrapa a nadie.
import { act, render, renderHook } from '@testing-library/react-native';
import { Text } from 'react-native';

import { TransicionDetalleBarberia } from '@/explorar/transicion-detalle-barberia';
import { DURACION_FRENO_MS, useFreno } from '@/utilidades/freno';

let mockEnfocar: (() => void) | undefined;
let mockAlSalir: ((evento: { repeat: () => void }) => void) | undefined;
let mockRetiene = false;

jest.mock('expo-router', () => ({
  useFocusEffect: (efecto: () => void) => {
    mockEnfocar = efecto;
  },
  usePreventRemove: (retener: boolean, alSalir: (evento: { repeat: () => void }) => void) => {
    mockRetiene = retener;
    mockAlSalir = alSalir;
  },
}));

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  cancelAnimation: jest.fn(),
  // La animación no termina nunca: es el caso de una interrupción sin aviso.
  withTiming: (valor: number) => valor,
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockEnfocar = undefined;
  mockAlSalir = undefined;
});
afterEach(() => jest.useRealTimers());

describe('D-140: freno de navegación', () => {
  it('dos toques seguidos hacen una sola acción y se suelta al volver a la pantalla', async () => {
    const accion = jest.fn();
    const { result } = await renderHook(() => useFreno());

    result.current(accion);
    result.current(accion);
    expect(accion).toHaveBeenCalledTimes(1);

    mockEnfocar?.();
    result.current(accion);
    expect(accion).toHaveBeenCalledTimes(2);
  });

  it('si la navegación no llegó a ocurrir, se suelta solo pasado el plazo', async () => {
    const accion = jest.fn();
    const { result } = await renderHook(() => useFreno());

    result.current(accion);
    jest.advanceTimersByTime(DURACION_FRENO_MS - 1);
    result.current(accion);
    expect(accion).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1);
    result.current(accion);
    expect(accion).toHaveBeenCalledTimes(2);
  });
});

describe('D-140: salida animada del detalle de barbería', () => {
  const montar = () =>
    render(
      <TransicionDetalleBarberia>
        <Text>Detalle</Text>
      </TransicionDetalleBarberia>,
    );

  it('si la animación no termina, sale igualmente una sola vez', async () => {
    const repetir = jest.fn();
    await montar();
    expect(mockRetiene).toBe(true);

    await act(async () => {
      mockAlSalir?.({ repeat: repetir });
    });
    expect(repetir).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(repetir).toHaveBeenCalledTimes(1);
    expect(mockRetiene).toBe(false);
  });

  it('un segundo «atrás» no espera y sale una sola vez', async () => {
    const primero = jest.fn();
    const segundo = jest.fn();
    await montar();

    await act(async () => {
      mockAlSalir?.({ repeat: primero });
    });
    await act(async () => {
      mockAlSalir?.({ repeat: segundo });
    });
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(primero).toHaveBeenCalledTimes(1);
    expect(segundo).not.toHaveBeenCalled();
  });
});
