// D-139: como entra la cuenta, en Contraseña y Eliminar cuenta (con la consulta real).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ErrorApi, pedir } from '@/api/cliente';
import { googleNativoDisponible } from '@/firebase/acceso';
import PantallaCambiarClave from '@/perfil/pantalla-cambiar-clave';
import PantallaCambiarCorreo from '@/perfil/pantalla-cambiar-correo';
import PantallaEliminarCuenta from '@/perfil/pantalla-eliminar-cuenta';
import { textos } from '@/textos';

const mockPerfil = { id: 'u1', nombre: 'Ana', correo: 'ana@barberly.test', telefono: null };
// Orden real de las llamadas, para saber que se confirma y se refresca antes de pedir la clave.
const mockLlamadas: string[] = [];

jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  pedir: jest.fn(),
}));
jest.mock('@/firebase/acceso', () => ({
  googleNativoDisponible: jest.fn(() => true),
  cambiarClaveConCorreo: jest.fn(),
  recuperarClave: jest.fn(),
  reautenticarConCorreoParaEliminar: jest.fn(),
  reautenticarConGoogleParaEliminar: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, salir: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useSegments: () => ['(cliente)', 'perfil'],
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

type Respuesta = { correo?: boolean; google?: boolean; correoPorConfirmar?: boolean };

function api(formas: Respuesta | 'sin-respuesta', resultado = 'CAMBIADO') {
  jest.mocked(pedir).mockImplementation(async (ruta: string) => {
    mockLlamadas.push(ruta);
    if (formas === 'sin-respuesta') throw new ErrorApi('ACCESO_NO_DISPONIBLE', 503, 'x');
    if (ruta === '/usuarios/yo/correo/confirmar') {
      return { datos: { correo: 'ana.nueva@barberly.test', resultado } } as never;
    }
    const datos = { correo: false, google: false, correoPorConfirmar: false, ...formas };
    return { datos } as never;
  });
}

function montar(pantalla: React.ReactElement) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={cliente}>{pantalla}</QueryClientProvider>);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLlamadas.length = 0;
  jest.mocked(googleNativoDisponible).mockReturnValue(true);
});

describe.each([
  ['de correo', { correo: true }, true, true, false],
  ['de Google', { google: true }, false, false, true],
  ['con ambas', { correo: true, google: true }, true, true, true],
] as const)('D-139: cuenta %s', (_nombre, formas, puedeCambiar, conClave, conGoogle) => {
  it('Contraseña', async () => {
    api(formas);
    await montar(<PantallaCambiarClave />);

    if (puedeCambiar) expect(await screen.findByTestId('campo-clave-actual')).toBeTruthy();
    else expect(await screen.findByTestId('aviso-solo-correo')).toBeTruthy();
    expect(screen.queryByTestId('campo-clave-actual') !== null).toBe(puedeCambiar);
  });

  it('Eliminar cuenta muestra solo sus formas', async () => {
    api(formas);
    await montar(<PantallaEliminarCuenta />);
    await screen.findByTestId('campo-confirmacion-eliminar');

    expect(screen.queryByTestId('boton-confirmar-eliminar-correo') !== null).toBe(conClave);
    expect(screen.queryByTestId('campo-clave-eliminar') !== null).toBe(conClave);
    expect(screen.queryByTestId('boton-confirmar-eliminar-google') !== null).toBe(conGoogle);
  });
});

describe('D-139: sin respuesta', () => {
  it('Contraseña ofrece «Reintentar» y vuelve a consultar', async () => {
    api('sin-respuesta');
    await montar(<PantallaCambiarClave />);
    const reintentar = await screen.findByTestId('boton-reintentar-metodos');
    expect(screen.queryByTestId('campo-clave-actual')).toBeNull();

    api({ correo: true });
    await fireEvent.press(reintentar);
    expect(await screen.findByTestId('campo-clave-actual')).toBeTruthy();
  });

  it('Eliminar muestra las dos formas', async () => {
    api('sin-respuesta');
    await montar(<PantallaEliminarCuenta />);

    expect(await screen.findByTestId('boton-confirmar-eliminar-correo')).toBeTruthy();
    expect(screen.getByTestId('boton-confirmar-eliminar-google')).toBeTruthy();
  });
});

describe('D-139: correo por confirmar', () => {
  it('confirma antes de pedir la contraseña', async () => {
    api({ correo: true, correoPorConfirmar: true });
    await montar(<PantallaCambiarClave />);

    await screen.findByTestId('campo-clave-actual');
    expect(mockLlamadas).toEqual(['/usuarios/yo/metodos-acceso', '/usuarios/yo/correo/confirmar']);
    expect(screen.queryByTestId('aviso-correo-ocupado')).toBeNull();
  });

  it('avisa si el correo ya se usa en otra cuenta', async () => {
    api({ correo: true, correoPorConfirmar: true }, 'OCUPADO');
    await montar(<PantallaEliminarCuenta />);

    await waitFor(() => expect(screen.getByText(textos.cambiarCorreo.ocupado)).toBeTruthy());
  });
});

describe('D-139: mientras Firebase no responde', () => {
  it.each([
    ['Contraseña', <PantallaCambiarClave key="clave" />, 'campo-clave-actual'],
    ['Cambiar correo', <PantallaCambiarCorreo key="correo" />, 'campo-correo-nuevo'],
    ['Eliminar cuenta', <PantallaEliminarCuenta key="eliminar" />, 'campo-confirmacion-eliminar'],
  ])('%s: encabezado con volver y sin formulario', async (_nombre, pantalla, campo) => {
    jest.mocked(pedir).mockReturnValue(new Promise(() => {}));
    await montar(pantalla);

    expect(screen.getByTestId('espera-metodos')).toBeTruthy();
    expect(screen.getByTestId('boton-volver')).toBeTruthy();
    expect(screen.queryByTestId(campo)).toBeNull();
  });

  it('un fallo no se reintenta solo', async () => {
    api('sin-respuesta');
    // Con los reintentos por defecto de la libreria: es la consulta la que los apaga.
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <PantallaCambiarClave />
      </QueryClientProvider>,
    );

    await screen.findByTestId('boton-reintentar-metodos');
    expect(mockLlamadas).toEqual(['/usuarios/yo/metodos-acceso']);
  });
});
