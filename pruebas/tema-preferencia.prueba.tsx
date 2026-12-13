// E4B.N (T8.54, C3, D-79): ProveedorTema guarda/lee en barberly.tema, "Sistema" sigue al teléfono
// y ForzarModo sigue teniendo prioridad.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Pressable, Text } from 'react-native';

import { CLAVE_TEMA, colores as paleta, ForzarModo, ProveedorTema, useTema } from '@/tema';

let mockEsquema: 'light' | 'dark' = 'light';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockEsquema,
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

function VisorTema() {
  const { modo, colores, preferencia, listo, cambiarPreferencia } = useTema();
  return (
    <>
      <Text testID="tema-modo">{modo}</Text>
      <Text testID="tema-preferencia">{preferencia}</Text>
      <Text testID="tema-listo">{String(listo)}</Text>
      <Text testID="tema-fondo">{colores.colorFondo}</Text>
      <Pressable testID="elegir-oscuro" onPress={() => cambiarPreferencia('oscuro')} />
      <Pressable testID="elegir-claro" onPress={() => cambiarPreferencia('claro')} />
      <Pressable testID="elegir-sistema" onPress={() => cambiarPreferencia('sistema')} />
    </>
  );
}

describe('E4B.N (T8.54): ProveedorTema y preferencia local barberly.tema', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEsquema = 'light';
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    jest.mocked(SecureStore.setItemAsync).mockResolvedValue();
  });

  it('por defecto usa "sistema" y sigue el modo del teléfono (claro y oscuro)', async () => {
    const vista = await render(
      <ProveedorTema>
        <VisorTema />
      </ProveedorTema>,
    );

    await waitFor(() => expect(screen.getByTestId('tema-listo')).toHaveTextContent('true'));
    expect(screen.getByTestId('tema-preferencia')).toHaveTextContent('sistema');
    expect(screen.getByTestId('tema-modo')).toHaveTextContent('claro');
    expect(screen.getByTestId('tema-fondo')).toHaveTextContent(paleta.claro.colorFondo);

    mockEsquema = 'dark';
    await vista.rerender(
      <ProveedorTema>
        <VisorTema />
      </ProveedorTema>,
    );

    expect(screen.getByTestId('tema-modo')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('tema-fondo')).toHaveTextContent(paleta.oscuro.colorFondo);
  });

  it('guarda la preferencia elegida en barberly.tema y cambia los tokens al instante', async () => {
    await render(
      <ProveedorTema>
        <VisorTema />
      </ProveedorTema>,
    );

    await waitFor(() => expect(screen.getByTestId('tema-listo')).toHaveTextContent('true'));
    await fireEvent.press(screen.getByTestId('elegir-oscuro'));

    expect(screen.getByTestId('tema-preferencia')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('tema-modo')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('tema-fondo')).toHaveTextContent(paleta.oscuro.colorFondo);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CLAVE_TEMA, 'oscuro');

    await fireEvent.press(screen.getByTestId('elegir-claro'));
    expect(screen.getByTestId('tema-modo')).toHaveTextContent('claro');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CLAVE_TEMA, 'claro');
  });

  it('lee la preferencia guardada en barberly.tema antes de quedar listo', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('oscuro');
    mockEsquema = 'light';

    await render(
      <ProveedorTema>
        <VisorTema />
      </ProveedorTema>,
    );

    await waitFor(() => expect(screen.getByTestId('tema-listo')).toHaveTextContent('true'));
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith('barberly.tema');
    expect(screen.getByTestId('tema-preferencia')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('tema-modo')).toHaveTextContent('oscuro');
  });

  it('ForzarModo sigue ganando aunque el usuario haya elegido otro tema', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('claro');

    await render(
      <ProveedorTema>
        <ForzarModo modo="oscuro">
          <VisorTema />
        </ForzarModo>
      </ProveedorTema>,
    );

    await waitFor(() => expect(screen.getByTestId('tema-listo')).toHaveTextContent('true'));
    expect(screen.getByTestId('tema-preferencia')).toHaveTextContent('claro');
    expect(screen.getByTestId('tema-modo')).toHaveTextContent('oscuro');
    expect(screen.getByTestId('tema-fondo')).toHaveTextContent(paleta.oscuro.colorFondo);
  });
});
