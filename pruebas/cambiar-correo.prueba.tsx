// D-139 (AUT-05): pantalla Cambiar correo y aviso de correo ocupado al iniciar sesión.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { ErrorApi, pedir } from '@/api/cliente';
import { reautenticarParaCambiarCorreo, type ResultadoAcceso } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import PantallaCambiarCorreo from '@/perfil/pantalla-cambiar-correo';
import { textos } from '@/textos';

const t = textos.cambiarCorreo;
const ANTERIOR = 'ana@barberly.test';
const NUEVO = 'ana.nueva@barberly.test';
const mockPerfil = { id: 'u1', nombre: 'Ana', correo: ANTERIOR, telefono: null };
const mockVolver = jest.fn();
const mockMostrar = jest.fn();

jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  pedir: jest.fn(),
}));
jest.mock('@/firebase/acceso', () => ({
  reautenticarParaCambiarCorreo: jest.fn(),
  CODIGOS_ACCESO: { googleCancelado: 'google-cancelado' },
}));
jest.mock('@/componentes/aviso-breve', () => ({
  useAvisoBreve: () => ({ mostrar: mockMostrar }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, entrar: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockVolver, replace: jest.fn(), canGoBack: () => true }),
  useSegments: () => ['(cliente)', 'perfil', 'cambiar-correo'],
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

let formas: Record<string, boolean> | 'sin-respuesta';
let confirmado: { correo: string; resultado: string };
let falloEnvio: ErrorApi | null;

const envios = () =>
  jest.mocked(pedir).mock.calls.filter(([ruta]) => ruta === '/usuarios/yo/correo');

beforeEach(() => {
  jest.clearAllMocks();
  formas = { correo: true };
  confirmado = { correo: ANTERIOR, resultado: 'SIN_CAMBIO' };
  falloEnvio = null;
  jest.mocked(reautenticarParaCambiarCorreo).mockResolvedValue('token-reciente');
  jest.mocked(pedir).mockImplementation(async (ruta: string) => {
    if (ruta === '/usuarios/yo/metodos-acceso') {
      if (formas === 'sin-respuesta') throw new ErrorApi('ACCESO_NO_DISPONIBLE', 503, 'x');
      return {
        datos: { correo: false, google: false, correoPorConfirmar: false, ...formas },
      } as never;
    }
    if (ruta === '/usuarios/yo/correo/confirmar') return { datos: confirmado } as never;
    if (falloEnvio) throw falloEnvio;
    return { datos: { enviado: true } } as never;
  });
});

function conConsultas(pantalla: React.ReactElement) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={cliente}>{pantalla}</QueryClientProvider>);
}

async function llenar(correo = NUEVO, clave = 'Clave1234') {
  await conConsultas(<PantallaCambiarCorreo />);
  await fireEvent.changeText(await screen.findByTestId('campo-correo-nuevo'), correo);
  await fireEvent.changeText(screen.getByTestId('campo-clave-correo'), clave);
  await fireEvent.press(screen.getByTestId('boton-enviar-enlace'));
}

async function esperarEnlace() {
  await llenar();
  await screen.findByTestId('espera-correo');
}

describe('D-139: pedir el cambio', () => {
  it('reautentica con el correo actual, envía el token y espera', async () => {
    await llenar(' Ana.Nueva@Barberly.test ');
    await screen.findByTestId('espera-correo');

    expect(reautenticarParaCambiarCorreo).toHaveBeenCalledWith(
      expect.objectContaining({ correo: ANTERIOR, clave: 'Clave1234' }),
    );
    expect(envios()[0]?.[1]).toMatchObject({
      cuerpo: { idToken: 'token-reciente', correoNuevo: NUEVO },
    });
    // Texto fijo: sale siempre, este o no ocupado el correo.
    expect(
      screen.getByText(
        'Si no te llega en unos minutos, revisa el correo no deseado. Si ese correo ya tiene una cuenta en Barlis, no te llegará: usa otro.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(t.enviado(NUEVO))).toBeTruthy();
  });

  it.each([
    ['mal escrito', 'no-es-correo', 'Clave1234', t.errores.correoInvalido],
    ['igual al actual', 'ANA@barberly.test', 'Clave1234', t.errores.mismoCorreo],
    ['sin contraseña', NUEVO, '', t.errores.claveVacia],
  ])('correo %s: marca el campo y no envía', async (_nombre, correo, clave, mensaje) => {
    await llenar(correo, clave);

    expect(screen.getByText(mensaje)).toBeTruthy();
    expect(reautenticarParaCambiarCorreo).not.toHaveBeenCalled();
  });

  it('contraseña mala: error en su campo y no llega a la API', async () => {
    jest
      .mocked(reautenticarParaCambiarCorreo)
      .mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }));
    await llenar();

    expect(await screen.findByText(t.errores.claveIncorrecta)).toBeTruthy();
    expect(envios()).toHaveLength(0);
  });

  it('token viejo: muestra que hay que confirmar de nuevo', async () => {
    falloEnvio = new ErrorApi('REAUTENTICACION_REQUERIDA', 401, 'x');
    await llenar();

    expect(await screen.findByTestId('aviso-error-correo')).toBeTruthy();
    expect(screen.queryByTestId('espera-correo')).toBeNull();
  });

  it('«Enviar otra vez» respeta el límite y «Usar otro correo» vuelve al formulario', async () => {
    await esperarEnlace();
    falloEnvio = new ErrorApi('DEMASIADAS_SOLICITUDES', 429, 'x');
    await fireEvent.press(screen.getByTestId('boton-enviar-otra-vez'));
    expect(
      await screen.findByText('Demasiados intentos. Espera unos minutos e intenta de nuevo.'),
    ).toBeTruthy();
    expect(envios()).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('boton-otro-correo'));
    expect(screen.getByTestId('campo-correo-nuevo').props.value).toBe('');
    expect(screen.getByTestId('campo-clave-correo').props.value).toBe('');
  });
});

describe('D-139: «Ya lo confirmé»', () => {
  it('sin abrir el enlace avisa y sigue esperando', async () => {
    await esperarEnlace();
    await fireEvent.press(screen.getByTestId('boton-ya-confirme'));

    expect(await screen.findByText(t.sinCambio)).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it.each(['CAMBIADO', 'SIN_CAMBIO'])(
    'con el correo ya cambiado (%s, también desde otro teléfono) vuelve',
    async (resultado) => {
      await esperarEnlace();
      confirmado = { correo: NUEVO, resultado };
      await fireEvent.press(screen.getByTestId('boton-ya-confirme'));

      await waitFor(() => expect(mockVolver).toHaveBeenCalled());
      expect(mockMostrar).toHaveBeenCalledWith(t.cambiado);
    },
  );

  it('correo ocupado: dice que sigue con el anterior', async () => {
    await esperarEnlace();
    confirmado = { correo: ANTERIOR, resultado: 'OCUPADO' };
    await fireEvent.press(screen.getByTestId('boton-ya-confirme'));

    expect(await screen.findByText(t.ocupado)).toBeTruthy();
  });
});

describe('D-139: cuentas que no pueden', () => {
  it.each([
    [{ google: true }, t.deGoogle],
    [{ correo: true, google: true }, t.deGoogle],
  ])('%j', async (cuenta, mensaje) => {
    formas = cuenta;
    await conConsultas(<PantallaCambiarCorreo />);

    expect(await screen.findByText(mensaje)).toBeTruthy();
    expect(screen.queryByTestId('campo-correo-nuevo')).toBeNull();
  });

  it('sin respuesta ofrece «Reintentar»', async () => {
    formas = 'sin-respuesta';
    await conConsultas(<PantallaCambiarCorreo />);
    const reintentar = await screen.findByTestId('boton-reintentar-metodos');

    formas = { correo: true };
    await fireEvent.press(reintentar);
    expect(await screen.findByTestId('campo-correo-nuevo')).toBeTruthy();
  });
});

describe('D-139: inicio de sesión con el correo ocupado', () => {
  it.each([
    [true, 1],
    [undefined, 0],
  ])('correoOcupado %s', async (correoOcupado, veces) => {
    const entrar = async () =>
      ({ tipo: 'sesion', datos: { correoOcupado } }) as unknown as ResultadoAcceso;
    function Prueba() {
      const acceso = useAcceso(entrar, { irAlInicio: false });
      return (
        <Pressable onPress={() => acceso.mutate()} testID="entrar">
          <Text>{acceso.isSuccess ? 'listo' : 'pendiente'}</Text>
        </Pressable>
      );
    }
    await conConsultas(<Prueba />);
    await fireEvent.press(screen.getByTestId('entrar'));
    await screen.findByText('listo');

    expect(mockMostrar).toHaveBeenCalledTimes(veces);
  });
});
