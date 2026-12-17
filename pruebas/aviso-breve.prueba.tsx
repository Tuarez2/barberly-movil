// Aviso breve flotante con anuncio accesible y respeto a reducir movimiento (D-26).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, Text } from 'react-native';

import {
  DURACION_AVISO_BREVE_MS,
  ProveedorAvisoBreve,
  useAvisoBreve,
} from '@/componentes/aviso-breve';
import { colores, ForzarModo } from '@/tema';

let mockReducir = false;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function Disparador({ mensaje }: { mensaje: string }) {
  const { mostrar } = useAvisoBreve();
  return (
    <Pressable onPress={() => mostrar(mensaje)} testID="disparar-aviso">
      <Text>Probar</Text>
    </Pressable>
  );
}

describe('Aviso breve (D-26)', () => {
  beforeEach(() => {
    mockReducir = false;
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('muestra el mensaje, lo anuncia por accesibilidad y se oculta solo', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);

    await render(
      <ProveedorAvisoBreve>
        <Disparador mensaje="Cita guardada." />
      </ProveedorAvisoBreve>,
    );

    expect(screen.queryByTestId('aviso-breve')).toBeNull();
    await fireEvent.press(screen.getByTestId('disparar-aviso'));

    expect(screen.getByTestId('aviso-breve')).toBeTruthy();
    expect(screen.getByText('Cita guardada.')).toBeTruthy();
    expect(anunciar).toHaveBeenCalledWith('Cita guardada.');

    await act(async () => {
      jest.advanceTimersByTime(DURACION_AVISO_BREVE_MS);
    });
    expect(screen.queryByTestId('aviso-breve')).toBeNull();
    anunciar.mockRestore();
  });

  it('omite las animaciones de entrada y salida cuando reducir movimiento está activo', async () => {
    mockReducir = true;

    await render(
      <ProveedorAvisoBreve>
        <Disparador mensaje="Horario bloqueado." />
      </ProveedorAvisoBreve>,
    );

    await fireEvent.press(screen.getByTestId('disparar-aviso'));
    const aviso = screen.getByTestId('aviso-breve');
    expect(aviso.props.entering).toBeUndefined();
    expect(aviso.props.exiting).toBeUndefined();
  });

  it.each(['claro', 'oscuro'] as const)(
    'conserva el fondo oscuro en tema %s (D-100)',
    async (modo) => {
      await render(
        <ForzarModo modo={modo}>
          <ProveedorAvisoBreve>
            <Disparador mensaje="Cita guardada." />
          </ProveedorAvisoBreve>
        </ForzarModo>,
      );

      await fireEvent.press(screen.getByTestId('disparar-aviso'));
      expect(screen.getByTestId('aviso-breve')).toHaveStyle({
        backgroundColor: colores.oscuro.colorFondo,
      });
      expect(screen.getByText('Cita guardada.')).toHaveStyle({ color: colores.oscuro.colorTinta });
    },
  );
});
