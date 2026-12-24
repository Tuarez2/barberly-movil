import { fireEvent, screen } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import { textos } from '@/textos';
import { colores, ForzarModo } from '@/tema';

import Bienvenida from '../app/(autenticacion)/bienvenida';
import { capaVisual, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();

const mockEnfocada = jest.fn(() => true);
jest.mock('expo-router', () => ({
  useIsFocused: () => mockEnfocada(),
  useRouter: () => ({ push: mockEmpujar }),
  useNavigation: () => undefined,
}));
jest.mock('expo-status-bar', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    StatusBar: ({ style }: { style: string }) => <Text testID="barra-estado">{style}</Text>,
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConGoogle: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    entrar: jest.fn(),
    terminarInvitado: jest.fn(),
    entrarComoInvitado: jest.fn(),
  }),
}));

describe('Fase 0: Bienvenida', () => {
  beforeEach(() => {
    mockEmpujar.mockClear();
    mockEnfocada.mockReturnValue(true);
  });

  it('T10.59: la portada puede ocupar el espacio libre y conserva su mínimo', async () => {
    await renderConConsultas(<Bienvenida />);

    const portada = screen.getByTestId('portada-bienvenida');
    expect(portada).toHaveStyle({ flexGrow: 1, minHeight: 260 });
    expect(screen.getByText('Reserva tu corte')).toBeOnTheScreen();
  });

  it.each(['claro', 'oscuro'] as const)(
    'T10.59: en modo %s el texto va sobre un bloque sólido, con el fundido aparte y de alto fijo',
    async (modo) => {
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <Bienvenida />
        </ForzarModo>,
      );

      const bloque = screen.getByTestId('bloque-bienvenida');
      const fundido = screen.getByTestId('fundido-bienvenida', { includeHiddenElements: true });
      expect(bloque).toHaveStyle({ backgroundColor: colores[modo].colorFondo });
      expect(fundido.parent).toBe(bloque.parent);
      expect(fundido).toHaveStyle({ height: 72, marginBottom: -1 });
    },
  );

  it('muestra el lema, Iniciar sesión, Google y el enlace de Crear cuenta (D-40, D-115)', async () => {
    await renderConConsultas(<Bienvenida />);

    expect(screen.getByText('Reserva tu corte')).toBeTruthy();
    expect(screen.getByText(/IA/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '¿No tienes cuenta? Crear cuenta' })).toBeTruthy();
    expect(screen.getByTestId('icono-google', { includeHiddenElements: true })).toBeTruthy();
  });

  it('solo «Iniciar sesión» es rojo; la pregunta del enlace va en gris y «Crear cuenta» en rojo y negrita', async () => {
    await renderConConsultas(<Bienvenida />);

    expect(capaVisual(screen.getByTestId('boton-ir-iniciar-sesion'))).toHaveStyle({
      backgroundColor: colores.claro.colorPrimario,
    });
    expect(capaVisual(screen.getByTestId('boton-google'))).not.toHaveStyle({
      backgroundColor: colores.claro.colorPrimario,
    });
    const enlace = capaVisual(screen.getByTestId('boton-crear-cuenta'));
    expect(enlace).toHaveStyle({ minHeight: 44 });
    expect(screen.getByText(/¿No tienes cuenta\?/)).toHaveStyle({
      color: colores.claro.colorTextoSecundario,
    });
    expect(screen.getByText('Crear cuenta')).toHaveStyle({
      color: colores.claro.colorTextoPrimario,
      fontFamily: 'DMSans_600SemiBold',
    });
  });

  it.each(['claro', 'oscuro'] as const)(
    'el botón de Google usa el borde gris secundario en modo %s',
    async (modo) => {
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <Bienvenida />
        </ForzarModo>,
      );

      expect(capaVisual(screen.getByTestId('boton-google'))).toHaveStyle({
        borderColor: colores[modo].colorBordeSecundario,
        borderWidth: 1,
      });
    },
  );

  it('el logo y el título van separados por espacio5 (24) sin cambiar el tamaño del logo', async () => {
    await renderConConsultas(<Bienvenida />);

    const bloque = screen.getByTestId('bloque-bienvenida');
    expect(bloque).toHaveStyle({ gap: 8 });
    const marcoLogo = bloque.children[0] as unknown as { props: { style: unknown } };
    expect(JSON.stringify(marcoLogo.props.style)).toContain('"marginBottom":16');
    expect(screen.getByLabelText(textos.marca, { includeHiddenElements: true })).toHaveStyle({
      height: 43,
      width: 106,
    });
  });

  it('barra de estado: velo fijo arriba con íconos claros solo mientras está enfocada', async () => {
    await renderConConsultas(<Bienvenida />);

    expect(screen.getByTestId('velo-barra-estado', { includeHiddenElements: true })).toHaveStyle({
      height: 24,
    });
    expect(screen.getByTestId('barra-estado')).toHaveTextContent('light');
  });

  it('barra de estado: sin foco no fuerza íconos claros y recupera el estilo del tema', async () => {
    mockEnfocada.mockReturnValue(false);
    await renderConConsultas(<Bienvenida />);

    expect(screen.queryByTestId('barra-estado')).toBeNull();
  });

  it('lleva a inicio de sesión y a registro', async () => {
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar sesión' }));
    soltarFrenos();
    await fireEvent.press(screen.getByRole('button', { name: '¿No tienes cuenta? Crear cuenta' }));

    expect(mockEmpujar.mock.calls).toEqual([['/iniciar-sesion'], ['/registro']]);
  });
});
