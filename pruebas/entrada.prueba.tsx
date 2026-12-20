import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { withDelay, withTiming } from 'react-native-reanimated';

import { Entrada } from '@/componentes/entrada';
import { movimiento } from '@/tema';

let mockReducir = false;

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReducir,
    withTiming: jest.fn(actual.withTiming),
    withDelay: jest.fn(actual.withDelay),
  };
});

describe('Entrada (shared values sin layout animation)', () => {
  beforeEach(() => {
    mockReducir = false;
    jest.clearAllMocks();
  });

  it('anima opacidad y translateY con los tokens de movimiento sin usar prop entering', async () => {
    const vista = await render(
      <Entrada indice={2} estilo={{ flex: 1 }}>
        <Text>Contenido</Text>
      </Entrada>,
    );

    const raiz = vista.toJSON() as { props?: Record<string, unknown> };
    expect(raiz.props?.entering).toBeUndefined();
    expect(screen.getByText('Contenido')).toBeTruthy();

    expect(withTiming).toHaveBeenCalledWith(1, { duration: movimiento.duracionBase });
    expect(withDelay).toHaveBeenCalledWith(2 * movimiento.escalonado, expect.anything());
  });

  it('con indice 0 inicia sin withDelay', async () => {
    await render(
      <Entrada>
        <Text>Primero</Text>
      </Entrada>,
    );

    expect(withTiming).toHaveBeenCalledWith(1, { duration: movimiento.duracionBase });
    expect(withDelay).not.toHaveBeenCalled();
  });

  it('acepta duracion y paso personalizados sin cambiar el comportamiento por defecto', async () => {
    await render(
      <Entrada indice={2} paso={80} duracion={400}>
        <Text>Desde splash</Text>
      </Entrada>,
    );

    expect(withTiming).toHaveBeenCalledWith(1, { duration: 400 });
    expect(withDelay).toHaveBeenCalledWith(160, expect.anything());
  });

  it('con reducir movimiento muestra el estado final sin animar', async () => {
    mockReducir = true;
    const vista = await render(
      <Entrada indice={3}>
        <Text>Inmediato</Text>
      </Entrada>,
    );

    expect(withTiming).not.toHaveBeenCalled();
    expect(withDelay).not.toHaveBeenCalled();

    const raiz = vista.toJSON() as { props?: { style?: unknown } };
    expect(raiz.props?.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ opacity: 1, transform: [{ translateY: 0 }] }),
      ]),
    );
  });
});
