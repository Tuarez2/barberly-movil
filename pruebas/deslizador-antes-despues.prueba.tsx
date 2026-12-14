// DeslizadorAntesDespues de Pruébatelo (T5.7; IA-10, RN-27, RN-IA-B, D-36, D-26): pinta las dos
// imágenes en memoria (URI data:), las etiquetas, el aviso de simulación siempre visible y se ajusta
// con las acciones de accesibilidad.
import 'react-native-gesture-handler/jestSetup';

import { fireEvent, render, screen } from '@testing-library/react-native';

import { DeslizadorAntesDespues, TEXTOS_DESLIZADOR } from '@/componentes/deslizador-antes-despues';
import { haptica } from '@/utilidades/haptica';

let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));
// En Jest, Worklets usa su versión web, sin runtime de UI: Gesture Handler lo pide al cargarse.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const ANTES = 'data:image/jpeg;base64,QU5URVM=';
const DESPUES = 'data:image/png;base64,REVTUFVFUw==';

beforeEach(() => {
  mockReducir = false;
  jest.clearAllMocks();
});

async function pintar(inicial?: number) {
  await render(<DeslizadorAntesDespues antes={ANTES} despues={DESPUES} inicial={inicial} />);
  return screen.getByRole('adjustable', { name: TEXTOS_DESLIZADOR.etiqueta });
}

describe('DeslizadorAntesDespues (IA-10, RN-27)', () => {
  it('renderiza la foto original y la simulada desde sus URI data:, sin caché ni disco', async () => {
    await pintar();

    const antes = screen.getByTestId('deslizador-antes-despues-antes', {
      includeHiddenElements: true,
    });
    const despues = screen.getByTestId('deslizador-antes-despues-despues', {
      includeHiddenElements: true,
    });
    expect(antes.props.source).toEqual({ uri: ANTES });
    expect(despues.props.source).toEqual({ uri: DESPUES });
    expect(antes.props.source.cache).toBeUndefined();
  });

  it('muestra siempre el aviso de simulación y las etiquetas Antes y Después (RN-IA-B, D-36)', async () => {
    await pintar();

    expect(screen.getByText(TEXTOS_DESLIZADOR.aviso)).toBeTruthy();
    expect(screen.getByTestId('deslizador-antes-despues-aviso')).toBeTruthy();
    expect(screen.getByText('Antes', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Después', { includeHiddenElements: true })).toBeTruthy();
  });

  it('es ajustable: parte de la mitad y sube o baja de a 10 % sin pasar de 0 a 100', async () => {
    const marco = await pintar();
    expect(marco.props.accessibilityValue).toEqual({ text: TEXTOS_DESLIZADOR.valor(50) });
    expect(marco.props.accessibilityActions).toEqual([
      { name: 'increment' },
      { name: 'decrement' },
    ]);

    await fireEvent(marco, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByRole('adjustable').props.accessibilityValue).toEqual({
      text: TEXTOS_DESLIZADOR.valor(60),
    });

    for (let i = 0; i < 8; i += 1) {
      await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
      });
    }
    expect(screen.getByRole('adjustable').props.accessibilityValue).toEqual({
      text: TEXTOS_DESLIZADOR.valor(0),
    });
    expect(haptica.toque).not.toHaveBeenCalled();
  });

  it('con movimiento reducido también se ajusta (D-26)', async () => {
    mockReducir = true;
    const marco = await pintar(95);

    await fireEvent(marco, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByRole('adjustable').props.accessibilityValue).toEqual({
      text: TEXTOS_DESLIZADOR.valor(100),
    });
  });
});
