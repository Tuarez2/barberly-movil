// DeslizadorAntesDespues de Pruébatelo (T5.7; IA-10, RN-27, RN-IA-B, D-36, D-26): pinta las dos
// imágenes en memoria (URI data:), las etiquetas, el aviso de simulación siempre visible y se ajusta
// con las acciones de accesibilidad.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { DeslizadorAntesDespues, TEXTOS_DESLIZADOR } from '@/componentes/deslizador-antes-despues';
import { colores, ForzarModo, type ModoTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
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

// Contraste de WCAG entre dos colores #RRGGBB.
function contraste(a: string, b: string): number {
  const luminancia = (hex: string) => {
    const canal = (inicio: number) => {
      const valor = parseInt(hex.slice(inicio, inicio + 2), 16) / 255;
      return valor <= 0.03928 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  };
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

describe.each<ModoTema>(['claro', 'oscuro'])('D-134: flechas del deslizador en tema %s', (modo) => {
  it('las flechas y el borde se ven sobre el círculo (4,5:1)', async () => {
    await render(
      <ForzarModo modo={modo}>
        <DeslizadorAntesDespues antes={ANTES} despues={DESPUES} />
      </ForzarModo>,
    );
    const oculto = { includeHiddenElements: true };
    const asa = StyleSheet.flatten(
      screen.getByTestId('deslizador-antes-despues-asa', oculto).props.style,
    ) as { backgroundColor: string; borderColor: string };

    expect(asa.backgroundColor).toBe(colores[modo].colorSobrePrimario);
    expect(contraste(asa.borderColor, asa.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    for (const nombre of ['icono-atras', 'icono-siguiente']) {
      const flecha = screen.getByTestId(nombre, oculto);
      const color = (flecha.props.stroke ?? flecha.props.color) as string;
      expect(color).toBe(colores[modo].colorVelo);
      expect(contraste(color, asa.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
