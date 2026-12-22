// HU-AUT-01, HU-AUT-02 y AUT-07 en la app con Firebase (T1.28, D-40). El acceso a Firebase
// (src/firebase/acceso.ts) se simula; sus detalles se prueban en acceso-firebase.prueba.tsx.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import type { PerfilUsuario } from '@/api/contrato';
import { editarPerfil } from '@/api/usuarios';
import {
  comprobarVerificacion,
  entrarConCorreo,
  entrarConGoogle,
  hayVerificacionPendiente,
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
const mockVolver = jest.fn();
const mockEmpujar = jest.fn();
const mockEntrar = jest.fn();
const mockRedirigir = jest.fn();
let mockSesion: Record<string, unknown> = {};
const mockAlmacen = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ replace: mockReemplazar, back: mockVolver, push: mockEmpujar }),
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
  hayVerificacionPendiente: jest.fn(() => true),
  reenviarVerificacion: jest.fn(),
  abandonarVerificacion: jest.fn(),
  recuperarClave: jest.fn(),
  telefonoPendiente: () => '+593991234567',
  olvidarRegistroPendiente: jest.fn(),
}));
jest.mock('@/api/usuarios', () => ({ editarPerfil: jest.fn(), aceptarTerminos: jest.fn() }));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    entrar: mockEntrar,
    ...mockSesion,
    // D-53: como el proveedor real, guardan la elección de uso en expo-secure-store.
    iniciarEleccionUso: (id: string) =>
      jest.requireActual('@/api/almacen-sesion').almacenSesion.marcarEleccionUsoPendiente(id),
    terminarEleccionUso: (id: string) =>
      jest.requireActual('@/api/almacen-sesion').almacenSesion.marcarBienvenidaUsoVista(id),
  }),
}));

const sesion = {
  usuario: {
    id: 'u1',
    nombre: 'Ana',
    correo: 'ana@barberly.test',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
  },
  tokenAcceso: 'acceso',
  tokenRenovacion: 'renovacion',
};

const PERFIL_INCOMPLETO: PerfilUsuario = {
  ...sesion.usuario,
  telefono: null,
  urlFoto: null,
  perfilCompleto: false,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const errorFirebase = (code: string) => Object.assign(new Error(code), { code });

async function escribir(testID: string, texto: string) {
  await fireEvent.changeText(screen.getByTestId(testID), texto);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAlmacen.clear();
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

  it('D-40: permite entrar con Google desde "Hola de nuevo"', async () => {
    jest.mocked(entrarConGoogle).mockResolvedValueOnce({ tipo: 'sesion', datos: sesion });
    await renderConConsultas(<IniciarSesion />);

    expect(screen.getByText('Hola de nuevo')).toBeTruthy();
    expect(screen.queryByTestId('icono-correo-entrar', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('icono-google', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar con Google' }));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(mockEntrar).toHaveBeenCalledWith(sesion);
  });

  it('D-40: cancelar Google en "Qué bueno verte" muestra un aviso informativo', async () => {
    jest.mocked(entrarConGoogle).mockRejectedValueOnce(errorFirebase('google/cancelado'));
    await renderConConsultas(<IniciarSesion />);

    await fireEvent.press(screen.getByTestId('boton-google'));

    expect(await screen.findByText(/Cancelaste el acceso con Google/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('T1.28: Registro con Firebase', () => {
  async function registrar(clave = 'Barberly2026', marcarTerminos = true) {
    await renderConConsultas(<Registro />);
    await escribir('campo-nombre', 'Ana Pérez');
    await escribir('campo-correo', 'ana@barberly.test');
    await escribir('campo-telefono', '099 123 4567');
    await escribir('campo-clave', clave);
    if (marcarTerminos) {
      await fireEvent.press(screen.getByTestId('casilla-terminos'));
    }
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
      aceptarTerminos: true,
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
    expect(
      screen.getByText('Abre el correo más reciente; los anteriores dejan de funcionar.'),
    ).toBeTruthy();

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

  describe('T8.70 (D-81): autocomprobación al volver al primer plano', () => {
    function capturarListenerAppState() {
      let alCambiar: ((estado: AppStateStatus) => void) | null = null;
      const remover = jest.fn();
      const espia = jest.spyOn(AppState, 'addEventListener').mockImplementation((tipo, cb) => {
        if (tipo === 'change') alCambiar = cb;
        return { remove: remover } as ReturnType<typeof AppState.addEventListener>;
      });
      return {
        emitir: async (estado: AppStateStatus) => {
          await act(async () => {
            alCambiar?.(estado);
          });
        },
        espia,
        remover,
      };
    }

    it('al volver de background a active comprueba sola la verificación y entra', async () => {
      const appState = capturarListenerAppState();
      jest.mocked(comprobarVerificacion).mockResolvedValueOnce({ tipo: 'sesion', datos: sesion });
      try {
        await renderConConsultas(<VerificarCorreo />);

        await appState.emitir('background');
        await appState.emitir('active');

        await waitFor(() => expect(comprobarVerificacion).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockEntrar).toHaveBeenCalledWith(sesion));
        expect(mockReemplazar).toHaveBeenCalledWith('/');
      } finally {
        appState.espia.mockRestore();
      }
    });

    it('si al volver al primer plano sigue sin verificar, no muestra error ni reenvía correo', async () => {
      const appState = capturarListenerAppState();
      jest
        .mocked(comprobarVerificacion)
        .mockResolvedValueOnce({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
      try {
        await renderConConsultas(<VerificarCorreo />);

        await appState.emitir('background');
        await appState.emitir('active');

        await waitFor(() => expect(comprobarVerificacion).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByTestId('boton-ya-verifique')).toBeEnabled());
        expect(screen.queryByTestId('aviso-sin-verificar')).toBeNull();
        expect(screen.queryByTestId('aviso-verificar-correo')).toBeNull();
        expect(reenviarVerificacion).not.toHaveBeenCalled();
      } finally {
        appState.espia.mockRestore();
      }
    });

    it('respeta el intervalo mínimo de 5 s entre comprobaciones automáticas', async () => {
      const appState = capturarListenerAppState();
      const ahora = jest.spyOn(Date, 'now');
      ahora.mockReturnValue(20_000);
      jest
        .mocked(comprobarVerificacion)
        .mockResolvedValue({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
      try {
        await renderConConsultas(<VerificarCorreo />);

        // Primera vuelta: comprueba.
        await appState.emitir('background');
        await appState.emitir('active');
        await waitFor(() => expect(comprobarVerificacion).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByTestId('boton-ya-verifique')).toBeEnabled());

        // 2 segundos después: ignorado por cooldown.
        ahora.mockReturnValue(22_000);
        await appState.emitir('inactive');
        await appState.emitir('active');
        expect(comprobarVerificacion).toHaveBeenCalledTimes(1);

        // 5 segundos después: vuelve a comprobar.
        ahora.mockReturnValue(25_000);
        await appState.emitir('background');
        await appState.emitir('active');
        await waitFor(() => expect(comprobarVerificacion).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByTestId('boton-ya-verifique')).toBeEnabled());
      } finally {
        ahora.mockRestore();
        appState.espia.mockRestore();
      }
    });

    it('no intenta comprobar si no hay usuario pendiente en Firebase', async () => {
      const appState = capturarListenerAppState();
      jest.mocked(hayVerificacionPendiente).mockReturnValueOnce(false);
      try {
        await renderConConsultas(<VerificarCorreo />);

        await appState.emitir('background');
        await appState.emitir('active');

        expect(comprobarVerificacion).not.toHaveBeenCalled();
      } finally {
        appState.espia.mockRestore();
      }
    });
  });
});

describe('T1.28: Completa tu perfil', () => {
  it('HU-AUT-02: el inicio manda a Completa tu perfil si falta el teléfono', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO, activa: null };
    await render(<Inicio />);

    expect(mockRedirigir).toHaveBeenCalledWith('/completar-perfil');
  });

  it('guarda nombre y teléfono con PATCH /usuarios/yo y lleva a ¿Cómo usarás Barlis? la primera vez', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO };
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...sesion.usuario });
    await renderConConsultas(<CompletarPerfil />);

    // El teléfono escrito en el Registro ya viene puesto en formato de 9 dígitos tras "+593".
    expect(screen.getByTestId('campo-telefono-prefijo')).toBeTruthy();
    expect(screen.getByTestId('campo-telefono').props.value).toBe('991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/como-usaras'));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({
      nombre: 'Ana',
      telefono: '+593991234567',
    });
    // El teléfono del Registro se borra de la memoria al guardar el perfil.
    expect(olvidarRegistroPendiente).toHaveBeenCalled();
  });

  it('si ya vio ¿Cómo usarás Barlis?, al completar perfil vuelve directo a /', async () => {
    mockAlmacen.set('barberly.bienvenidaUso.u1', '1');
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_INCOMPLETO };
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...sesion.usuario });
    await renderConConsultas(<CompletarPerfil />);

    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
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

describe('D-53: PantallaFormulario con flecha redonda en todas las pantallas de acceso', () => {
  it.each([
    ['Inicio de sesión', () => <IniciarSesion />],
    ['Recuperar contraseña', () => <RecuperarClave />],
    ['Verificar correo', () => <VerificarCorreo />],
    ['Registro', () => <Registro />],
  ])(
    '%s muestra flecha redonda arriba a la izquierda sin texto "Volver"',
    async (_nombre, crear) => {
      await renderConConsultas(crear());

      const boton = screen.getByTestId('boton-volver');
      expect(boton.props.accessibilityLabel).toBe('Volver');
      expect(screen.getByTestId('icono-atras', { includeHiddenElements: true })).toBeTruthy();
      expect(screen.queryByText('Volver')).toBeNull();

      await fireEvent.press(boton);
      expect(mockVolver).toHaveBeenCalledTimes(1);
    },
  );
});
