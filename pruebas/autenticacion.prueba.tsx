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
  useNavigation: () => undefined,
  useRouter: () => ({
    replace: mockReemplazar,
    back: mockVolver,
    push: mockEmpujar,
    canGoBack: () => true,
  }),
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
  olvidarRegistroPendiente: jest.fn(),
}));
jest.mock('@/api/usuarios', () => ({ editarPerfil: jest.fn(), aceptarTerminos: jest.fn() }));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    entrar: mockEntrar,
    terminarInvitado: jest.fn(),
    entrarComoInvitado: jest.fn(),
    ...mockSesion,
    // D-53: como el proveedor real, guarda la elección de uso en expo-secure-store.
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

// D-116: un cliente nuevo no tiene teléfono y aun así su perfil está completo.
const PERFIL_CLIENTE_NUEVO: PerfilUsuario = {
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
// Falta el nombre válido: se llama «Cliente» (nombre por defecto).
const PERFIL_SIN_NOMBRE: PerfilUsuario = { ...PERFIL_CLIENTE_NUEVO, nombre: 'Cliente' };
// Con una membresía también hace falta el teléfono.
const PERFIL_BARBERO_SIN_TELEFONO: PerfilUsuario = {
  ...PERFIL_CLIENTE_NUEVO,
  membresias: [
    {
      id: 'm1',
      rol: 'BARBERO',
      barberoId: 'b1',
      puedeEditarHorario: false,
      barberia: { id: 'bar1', nombre: 'La Navaja' },
    },
  ],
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
    await escribir('campo-clave', clave);
    if (marcarTerminos) {
      await fireEvent.press(screen.getByTestId('casilla-terminos'));
    }
    await fireEvent.press(screen.getByTestId('boton-registro'));
  }

  it('HU-AUT-01, D-116: crea la cuenta sin teléfono y pasa a verificar el correo', async () => {
    jest
      .mocked(registrarConCorreo)
      .mockResolvedValueOnce({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
    await registrar();

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalled());
    expect(jest.mocked(registrarConCorreo).mock.calls[0]?.[0]).toEqual({
      nombre: 'Ana Pérez',
      correo: 'ana@barberly.test',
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

describe('T1.28, D-116: Completa tu perfil solo si falta algo', () => {
  it('HU-AUT-02: el inicio manda a Completa tu perfil si falta un nombre válido', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_SIN_NOMBRE, activa: null };
    await render(<Inicio />);

    expect(mockRedirigir).toHaveBeenCalledWith('/completar-perfil');
  });

  it('D-116: un cliente sin teléfono pero con nombre NO pasa por Completa tu perfil', async () => {
    mockSesion = {
      estado: 'con-sesion',
      perfil: PERFIL_CLIENTE_NUEVO,
      activa: null,
      eleccionUsoPendiente: true,
    };
    await render(<Inicio />);

    expect(mockRedirigir).not.toHaveBeenCalledWith('/completar-perfil');
    expect(mockRedirigir).toHaveBeenCalledWith('/como-usaras');
  });

  it('D-116: una cuenta con membresía sin teléfono sí pasa por Completa tu perfil', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_BARBERO_SIN_TELEFONO, activa: null };
    await render(<Inicio />);

    expect(mockRedirigir).toHaveBeenCalledWith('/completar-perfil');
  });

  it('con solo el nombre pendiente muestra solo el nombre y lo guarda con PATCH /usuarios/yo', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_SIN_NOMBRE };
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...sesion.usuario });
    await renderConConsultas(<CompletarPerfil />);

    expect(screen.queryByTestId('campo-telefono')).toBeNull();
    expect(screen.getByTestId('campo-nombre').props.value).toBe('');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));
    expect(await screen.findByText('Escribe tu nombre')).toBeTruthy();
    expect(editarPerfil).not.toHaveBeenCalled();

    await escribir('campo-nombre', 'Ana Pérez');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    // La entrada decide el destino (¿Cómo usarás Barlis? una sola vez, destino guardado o inicio).
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({ nombre: 'Ana Pérez' });
    expect(olvidarRegistroPendiente).toHaveBeenCalled();
  });

  it('con una membresía pide el teléfono y solo el teléfono si el nombre es válido', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_BARBERO_SIN_TELEFONO };
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...sesion.usuario });
    await renderConConsultas(<CompletarPerfil />);

    expect(screen.queryByTestId('campo-nombre')).toBeNull();
    expect(screen.getByTestId('campo-telefono-prefijo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));
    expect(editarPerfil).not.toHaveBeenCalled();

    await escribir('campo-telefono', '099 123 4567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({ telefono: '+593991234567' });
  });

  it('con todo en regla no muestra el formulario: la entrada decide', async () => {
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_CLIENTE_NUEVO };
    await renderConConsultas(<CompletarPerfil />);

    expect(mockRedirigir).toHaveBeenCalledWith('/');
    expect(screen.queryByTestId('boton-completar-perfil')).toBeNull();
  });

  it('cerrar sesión borra el registro pendiente de la memoria', async () => {
    const salir = jest.fn(async () => undefined);
    mockSesion = { estado: 'con-sesion', perfil: PERFIL_SIN_NOMBRE, salir };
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
