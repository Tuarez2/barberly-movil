// T5 (D-53, LOPDP): pantalla interna de Términos de uso y Política de privacidad con contenido
// resumido de legal-lopdp.md y marcadores [entre corchetes] visibles (sin inventar datos legales).
import { fireEvent, render, screen } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import { VERSION_TERMINOS_VIGENTE } from '@/api/contrato';

import PantallaLegal from '../app/legal/[documento]';

const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockParametros: { documento?: string } = { documento: 'terminos' };
let mockPuedeVolver = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => mockPuedeVolver,
  }),
  useLocalSearchParams: () => mockParametros,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = { documento: 'terminos' };
  mockPuedeVolver = true;
});

describe('T5: Pantalla legal interna (Términos de uso y Política de privacidad)', () => {
  it('muestra Términos de uso resumidos con aviso de borrador y marcadores visibles', async () => {
    await render(<PantallaLegal />);

    expect(screen.getByTestId('pantalla-legal-terminos')).toBeTruthy();
    expect(screen.getByText('Términos de uso')).toBeTruthy();
    expect(screen.getByText(`Versión vigente: ${VERSION_TERMINOS_VIGENTE}`)).toBeTruthy();
    expect(screen.getByTestId('aviso-borrador-legal')).toBeTruthy();
    expect(screen.getByText(/\[Nombre o razón social del titular\]/)).toBeTruthy();
    expect(screen.getByText(/\[RUC\]/)).toBeTruthy();
    expect(screen.getByText(/\[Ciudad, provincia, Ecuador\]/)).toBeTruthy();
    expect(screen.getByText(/\[correo@dominio\.ec\]/)).toBeTruthy();
    expect(screen.getByText(/\[Ciudad, Ecuador\]/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-cambiar-documento-legal'));
    expect(mockReemplazar).toHaveBeenCalledWith('/legal/privacidad');
  });

  it('muestra Política de privacidad (LOPDP) con marcadores visibles y permite volver', async () => {
    mockParametros = { documento: 'privacidad' };
    await render(<PantallaLegal />);

    expect(screen.getByTestId('pantalla-legal-privacidad')).toBeTruthy();
    expect(screen.getByText('Política de privacidad')).toBeTruthy();
    expect(screen.getByTestId('aviso-borrador-legal')).toBeTruthy();
    expect(screen.getByText(/\[Dirección, ciudad, Ecuador\]/)).toBeTruthy();
    expect(screen.getAllByText(/\[privacidad@dominio\.ec\]/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\[soporte@dominio\.ec\]/)).toBeTruthy();
    expect(screen.getByText(/\[Proveedor hosting \/ S3\]/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver-legal'));
    expect(mockVolver).toHaveBeenCalledTimes(1);

    soltarFrenos();
    await fireEvent.press(screen.getByTestId('boton-cambiar-documento-legal'));
    expect(mockReemplazar).toHaveBeenCalledWith('/legal/terminos');
  });

  it('si no puede volver atrás redirige a /bienvenida', async () => {
    mockPuedeVolver = false;
    await render(<PantallaLegal />);

    await fireEvent.press(screen.getByTestId('boton-volver-legal'));
    expect(mockReemplazar).toHaveBeenCalledWith('/bienvenida');
  });
});
