import { fireEvent, screen } from '@testing-library/react-native';

import { colores, ForzarModo } from '@/tema';

import Bienvenida from '../app/(autenticacion)/bienvenida';
import { renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockEmpujar }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConGoogle: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({ useSesion: () => ({ entrar: jest.fn() }) }));

describe('Fase 0: Bienvenida', () => {
  beforeEach(() => mockEmpujar.mockClear());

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

  it('muestra el lema, las dos acciones y Continuar con Google (D-40)', async () => {
    await renderConConsultas(<Bienvenida />);

    expect(screen.getByText('Reserva tu corte')).toBeTruthy();
    expect(screen.getByText(/IA/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '¿Ya tienes cuenta? Inicia sesión' })).toBeTruthy();
    expect(
      screen.queryByTestId('icono-correo-crear-cuenta', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('icono-google', { includeHiddenElements: true })).toBeTruthy();
  });

  it('lleva a registro e inicio de sesion', async () => {
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByRole('button', { name: 'Crear cuenta' }));
    await fireEvent.press(screen.getByRole('button', { name: '¿Ya tienes cuenta? Inicia sesión' }));

    expect(mockEmpujar.mock.calls).toEqual([['/registro'], ['/iniciar-sesion']]);
  });
});
