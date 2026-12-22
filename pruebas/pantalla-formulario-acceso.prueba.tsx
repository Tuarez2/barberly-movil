// E4D.AI (D-117): las pantallas de acceso usan el encabezado premium de PantallaFormulario. La
// flecha y «atrás» hacen lo mismo que antes (volver a la pantalla anterior); el respaldo solo se
// usa si no hay una; Aceptar términos, Completa tu perfil y ¿Cómo usarás Barlis? no tienen flecha.
import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { colores, tipografia } from '@/tema';
import { textos } from '@/textos';

import IniciarSesion from '../app/(autenticacion)/iniciar-sesion';
import RecuperarClave from '../app/(autenticacion)/recuperar-clave';
import { renderConConsultas } from './utilidades';

const mockVolver = jest.fn();
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
let mockPuedeVolver = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    canGoBack: () => mockPuedeVolver,
    push: mockEmpujar,
    replace: mockReemplazar,
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConCorreo: jest.fn(),
  entrarConGoogle: jest.fn(),
  recuperarClave: jest.fn(),
}));

jest.mock('@/firebase/usar-acceso', () => ({
  useAcceso: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
}));

describe('D-117: encabezado premium en las pantallas de acceso', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPuedeVolver = true;
  });

  it('PantallaFormulario: título con tramo en cursiva, flecha de 44 y volver a la pantalla anterior', async () => {
    await renderConConsultas(
      <PantallaFormulario
        titulo={['Hola de ', { texto: 'nuevo', cursiva: true }]}
        subtitulo="Reserva tu corte en minutos."
        respaldoVolver="/bienvenida"
      >
        <Text testID="contenido-prueba">Contenido</Text>
      </PantallaFormulario>,
    );

    expect(screen.getByTestId('fondo-barra-estado')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Hola de nuevo' })).toBeTruthy();
    const volver = screen.getByTestId('boton-volver');
    expect(StyleSheet.flatten(volver.props.style)).toMatchObject({
      width: 44,
      height: 44,
      backgroundColor: colores.claro.colorSuperficie,
    });
    expect(volver.props.accessibilityLabel).toBe(textos.volver);

    await fireEvent.press(volver);
    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('el respaldo solo se usa si no hay pantalla anterior', async () => {
    mockPuedeVolver = false;
    await renderConConsultas(
      <PantallaFormulario titulo={['Hola de ', 'nuevo']} respaldoVolver="/bienvenida">
        <Text>Contenido</Text>
      </PantallaFormulario>,
    );

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/bienvenida');
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('ocultarVolver quita la flecha y conserva el título', async () => {
    await renderConConsultas(
      <PantallaFormulario
        titulo={['Completa tu ', { texto: 'perfil', cursiva: true }]}
        subtitulo="Un paso más."
        ocultarVolver
      >
        <Text>Campos</Text>
      </PantallaFormulario>,
    );

    expect(screen.queryByTestId('boton-volver')).toBeNull();
    expect(screen.getByRole('header', { name: 'Completa tu perfil' })).toBeTruthy();
    expect(screen.getByText('Un paso más.')).toBeTruthy();
  });

  it('Iniciar sesión: «Hola de nuevo» con el título premium y flecha a la Bienvenida', async () => {
    await renderConConsultas(<IniciarSesion />);

    const titulo = screen.getByRole('header', { name: textos.inicioSesion.titulo });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({
      fontSize: tipografia.tituloDetalle.fontSize,
      color: colores.claro.colorTinta,
    });
    expect(screen.getByText(textos.inicioSesion.subtitulo)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);

    mockPuedeVolver = false;
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/bienvenida');
  });

  it('Recuperar contraseña: encabezado premium con la misma flecha y respaldo', async () => {
    await renderConConsultas(<RecuperarClave />);

    expect(screen.getByRole('header', { name: textos.recuperarClave.titulo })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);

    mockPuedeVolver = false;
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/bienvenida');
  });
});
