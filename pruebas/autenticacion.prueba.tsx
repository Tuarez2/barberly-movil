// HU-AUT-01, HU-AUT-02 y AUT-07 en la app con Firebase (T1.28, D-40). El acceso a Firebase
// (src/firebase/acceso.ts) se simula; sus detalles se prueban en acceso-firebase.prueba.tsx.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ErrorApi } from '@/api/cliente';
import type { PerfilUsuario } from '@/api/contrato';
import { editarPerfil } from '@/api/usuarios';
import {
  comprobarVerificacion,
  entrarConCorreo,
  entrarConGoogle,
  olvidarRegistroPendiente,
  recuperarClave,
  reenviarVerificacion,
  registrarConCorreo,
} from '@/firebase/acceso';

import Inicio from '../app/index';
import Bienvenida from '../app/(autenticacion)/bienvenida';
import CompletarPerfil from '../app/(autenticacion)/completar-perfil';
import IniciarSesion from '../app/(autenticacion)/iniciar-sesion';
import RecuperarClave from '../app/(autenticacion)/recuperar-clave';
import Registro from '../app/(autenticacion)/registro';
import VerificarCorreo from '../app/(autenticacion)/verificar-correo';
import { renderConConsultas } from './utilidades';

const mockReemplazar = jest.fn();
const mockEmpujar = jest.fn();
const mockEntrar = jest.fn();
const mockRedirigir = jest.fn();
let mockSesion: Record<string, unknown> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReemplazar, back: jest.fn(), push: mockEmpujar }),
  useLocalSearchParams: () => ({ correo: 'ana@barberly.test' }),
  Redirect: ({ href }: { href: string }) => {
    mockRedirigir(href);
    return null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConCorreo: jest.fn(),
  registrarConCorreo: jest.fn(),
  entrarConGoogle: jest.fn(),
  comprobarVerificacion: jest.fn(),
  reenviarVerificacion: jest.fn(),
  abandonarVerificacion: jest.fn(),
  recuperarClave: jest.fn(),
  telefonoPendiente: () => '+593991234567',
  olvidarRegistroPendiente: jest.fn(),
}));
jest.mock('@/api/usuarios', () => ({ editarPerfil: jest.fn() }));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: mockEntrar, ...mockSesion }),
}));

const sesion = {
  usuario: {
    id: 'u1',
    nombre: 'Ana',
    correo: 'ana@barberly.test',
    telefono: '+593991234567',
    perfilCompleto: true,
  },
  tokenAcceso: 'acceso',
  tokenRenovacion: 'renovacion',
};

const PERFIL_INCOMPLETO: PerfilUsuario = {
  ...sesion.usuario,
  telefono: null,
  perfilCompleto: false,
  consentimientoIaEn: null,
  consultasIaRestantes: 5,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  membresias: [],
};

const errorFirebase = (code: string) => Object.assign(new Error(code), { code });

async function escribir(testID: string, texto: string) {
  await fireEvent.changeText(screen.getByTestId(testID), texto);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSesion = {};
});

describe('T1.28: Inicio de sesión con Firebase', () => {
  async function iniciar(correo = 'ana@barberly.test', clave = 'Barberly2026') {
    await renderConConsultas(<IniciarSesion />);
    await escribir('campo-correo', correo);
    await escribir('campo-clave', clave);
    await fireEvent.press(screen.getByTestId('boton-iniciar-sesion'));
  }

  it('HU-AUT-02: con el canje correcto entra y va al inicio', async () => {
    jest.mocked(entrarConCorreo).mockResolvedValueOnce({ tipo: 'sesion', datos: sesion });
    await iniciar(' Ana@Barberly.test ');

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(jest.mocked(entrarConCorreo).mock.calls[0]?.[0]).toEqual({
      correo: 'ana@barberly.test',
      clave: 'Barberly2026',
    });
    expect(mockEntrar).toHaveBeenCalledWith(sesion);
  });

  it('D-40: con el correo sin verificar lleva a Verifica tu correo', async () => {
    jest
      .mocked(entrarConCorreo)
      .mockResolvedValueOnce({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
    await iniciar();

    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenCalledWith({
        pathname: '/verificar-correo',
        params: { correo: 'ana@barberly.test' },
      }),
    );
    expect(mockEntrar).not.toHaveBeenCalled();
  });

  it('auth/invalid-credential muestra un aviso claro (67:201)', async () => {
    jest.mocked(entrarConCorreo).mockRejectedValueOnce(errorFirebase('auth/invalid-credential'));
    await iniciar();

    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeTruthy();
  });

  it('auth/too-many-requests pide esperar y bloquea el botón (67:251)', async () => {
    jest.mocked(entrarConCorreo).mockRejectedValueOnce(errorFirebase('auth/too-many-requests'));
    await iniciar();

    expect(
      await screen.findByText('Demasiados intentos. Espera unos minutos e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.getByTestId('boton-iniciar-sesion')).toBeDisabled();
  });

  it('auth/network-request-failed avisa que no hay conexión', async () => {
    jest
      .mocked(entrarConCorreo)
      .mockRejectedValueOnce(errorFirebase('auth/network-request-failed'));
    await iniciar();

    expect(
      await screen.findByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
  });
});

describe('T1.28: Registro con Firebase', () => {
  async function registrar(clave = 'Barberly2026') {
    await renderConConsultas(<Registro />);
    await escribir('campo-nombre', 'Ana Pérez');
    await escribir('campo-correo', 'ana@barberly.test');
    await escribir('campo-telefono', '099 123 4567');
    await escribir('campo-clave', clave);
    await fireEvent.press(screen.getByTestId('boton-registro'));
  }

  it('HU-AUT-01: crea la cuenta con el teléfono normalizado y pasa a verificar el correo', async () => {
    jest
      .mocked(registrarConCorreo)
      .mockResolvedValueOnce({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
    await registrar();

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalled());
    expect(jest.mocked(registrarConCorreo).mock.calls[0]?.[0]).toEqual({
      nombre: 'Ana Pérez',
      correo: 'ana@barberly.test',
      telefono: '+593991234567',
      clave: 'Barberly2026',
    });
  });

  it('con una contraseña corta dice qué falta y no llama a Firebase', async () => {
    await registrar('abc');

    expect(await screen.findByText('La contraseña debe tener al menos 8 caracteres')).toBeTruthy();
    expect(registrarConCorreo).not.toHaveBeenCalled();
  });

  it('auth/email-already-in-use se marca en el correo', async () => {
    jest
      .mocked(registrarConCorreo)
      .mockRejectedValueOnce(errorFirebase('auth/email-already-in-use'));
    await registrar();

    expect(
      await screen.findByText('Ya existe una cuenta con ese correo. Inicia sesión.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('aviso-registro')).toBeNull();
  });

  it('auth/weak-password se marca en la contraseña', async () => {
    jest.mocked(registrarConCorreo).mockRejectedValueOnce(errorFirebase('auth/weak-password'));
    await registrar();

    expect(
      await screen.findByText(
        'Usa una contraseña más segura: mínimo 8 caracteres, con letras y números.',
      ),
    ).toBeTruthy();
  });

  it('CORREO_REGISTRADO del canje explica que entre con su método', async () => {
    jest
      .mocked(registrarConCorreo)
      .mockRejectedValueOnce(new ErrorApi('CORREO_REGISTRADO', 409, 'x'));
    await registrar();

    expect(await screen.findByTestId('aviso-registro')).toBeTruthy();
    expect(screen.getByText(/Entra con el método que usaste la primera vez/)).toBeTruthy();
  });
});

describe('T1.28: Continuar con Google en Bienvenida', () => {
  it('entra con Google', async () => {
    jest.mocked(entrarConGoogle).mockResolvedValueOnce({ tipo: 'sesion', datos: sesion });
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByRole('button', { name: 'Continuar con Google' }));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(mockEntrar).toHaveBeenCalledWith(sesion);
  });

  it('cancelar Google muestra un aviso informativo, no un error', async () => {
    jest.mocked(entrarConGoogle).mockRejectedValueOnce(errorFirebase('google/cancelado'));
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-google'));

    expect(await screen.findByText(/Cancelaste el acceso con Google/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('T1.28: Verifica tu correo', () => {
  it('"Ya verifiqué" sin verificar se queda y lo explica', async () => {
    jest
      .mocked(comprobarVerificacion)
      .mockResolvedValueOnce({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
    await renderConConsultas(<VerificarCorreo />);
    expect(screen.getByText(/ana@barberly\.test/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ya-verifique'));

    expect(await screen.findByTestId('aviso-sin-verificar')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('"Ya verifiqué" verificado entra', async () => {
    jest.mocked(comprobarVerificacion).mockResolvedValueOnce({ tipo: 'sesion', datos: sesion });
    await renderConConsultas(<VerificarCorreo />);

    await fireEvent.press(screen.getByTestId('boton-ya-verifique'));

    await waitFor(() => expect(mockEntrar).toHaveBeenCalledWith(sesion));
    expect(mockReemplazar).toHaveBeenCalledWith('/');
  });

  it('"Reenviar correo" confirma el envío', async () => {
    jest.mocked(reenviarVerificacion).mockResolvedValueOnce(undefined);
    await renderConConsultas(<VerificarCorreo />);

    await fireEvent.press(screen.getByTestId('boton-reenviar'));

    expect(await screen.findByTestId('aviso-reenviado')).toBeTruthy();
  });
});

describe('T1.28: Completa tu perfil', () => {
  it('HU-AUT-02: el inicio manda a Completa tu perfil si falta el teléfono', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO, activa: null };
    await render(<Inicio />);

    expect(mockRedirigir).toHaveBeenCalledWith('/completar-perfil');
  });

  it('guarda nombre y teléfono con PATCH /usuarios/yo y vuelve al inicio', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO };
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...sesion.usuario });
    await renderConConsultas(<CompletarPerfil />);

    // El teléfono escrito en el Registro ya viene puesto.
    expect(screen.getByTestId('campo-telefono').props.value).toBe('+593991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({
      nombre: 'Ana',
      telefono: '+593991234567',
    });
    // El teléfono del Registro se borra de la memoria al guardar el perfil.
    expect(olvidarRegistroPendiente).toHaveBeenCalled();
  });

  it('cerrar sesión borra el teléfono del Registro de la memoria', async () => {
    const salir = jest.fn(async () => undefined);
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO, salir };
    await renderConConsultas(<CompletarPerfil />);

    await fireEvent.press(screen.getByTestId('boton-salir-completar'));

    expect(olvidarRegistroPendiente).toHaveBeenCalled();
    expect(salir).toHaveBeenCalled();
  });
});

describe('T1.28: Recuperar contraseña (AUT-07)', () => {
  it('muestra el mismo mensaje exista o no la cuenta', async () => {
    jest.mocked(recuperarClave).mockResolvedValueOnce(undefined);
    await renderConConsultas(<RecuperarClave />);

    await fireEvent.press(screen.getByTestId('boton-enviar-enlace'));

    expect(await screen.findByTestId('aviso-enlace-enviado')).toBeTruthy();
    expect(jest.mocked(recuperarClave).mock.calls[0]?.[0]).toBe('ana@barberly.test');
  });

  it('demasiados intentos pide esperar', async () => {
    jest.mocked(recuperarClave).mockRejectedValueOnce(errorFirebase('auth/too-many-requests'));
    await renderConConsultas(<RecuperarClave />);

    await fireEvent.press(screen.getByTestId('boton-enviar-enlace'));

    expect(await screen.findByTestId('aviso-recuperar-clave')).toBeTruthy();
    expect(screen.queryByTestId('aviso-enlace-enviado')).toBeNull();
  });
});
