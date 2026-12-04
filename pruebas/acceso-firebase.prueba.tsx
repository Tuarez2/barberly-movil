// T1.28: acceso con Firebase y Google (AUT-01, AUT-02, AUT-07, D-40). Firebase y Google Sign-In se
// simulan: se comprueba el canje del ID token, la verificación del correo y el cierre de Firebase.
import { TurboModuleRegistry } from 'react-native';

import { canjearFirebase } from '@/api/autenticacion';
import { ErrorApi } from '@/api/cliente';
import {
  cambiarClaveConCorreo,
  comprobarVerificacion,
  entrarConCorreo,
  entrarConGoogle,
  googleNativoDisponible,
  olvidarRegistroPendiente,
  reautenticarConCorreoParaEliminar,
  recuperarClave,
  reenviarVerificacion,
  registrarConCorreo,
  telefonoPendiente,
  tieneProveedorCorreo,
} from '@/firebase/acceso';

interface UsuarioFalso {
  email: string;
  providerData?: { providerId: string }[];
  getIdToken: jest.Mock;
}

const mockAuth: { currentUser: UsuarioFalso | null; languageCode: string | null } = {
  currentUser: null,
  languageCode: null,
};

function usuarioFalso(
  email = 'ana@barberly.test',
  providerData: { providerId: string }[] = [{ providerId: 'password' }],
): UsuarioFalso {
  return { email, providerData, getIdToken: jest.fn().mockResolvedValue('id-token') };
}

jest.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
jest.mock('firebase/auth', () => ({
  initializeAuth: () => mockAuth,
  inMemoryPersistence: {},
  EmailAuthProvider: {
    credential: jest.fn((correo: string, clave: string) => ({ correo, clave })),
  },
  GoogleAuthProvider: { credential: jest.fn((idToken: string) => ({ idToken })) },
  reauthenticateWithCredential: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signInWithCredential: jest.fn(),
  updatePassword: jest.fn().mockResolvedValue(undefined),
  updateProfile: jest.fn().mockResolvedValue(undefined),
  deleteUser: jest.fn().mockResolvedValue(undefined),
  sendEmailVerification: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  reload: jest.fn().mockResolvedValue(undefined),
  signOut: jest.fn(async () => {
    mockAuth.currentUser = null;
  }),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn(),
    signOut: jest.fn().mockResolvedValue(null),
  },
  isErrorWithCode: (error: unknown) =>
    typeof error === 'object' && error !== null && 'code' in error,
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY' },
}));
jest.mock('@/api/autenticacion', () => ({ canjearFirebase: jest.fn() }));
jest.mock('@/sesion/proveedor-sesion', () => ({ nombreDispositivo: 'Pixel de prueba' }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const auth = require('firebase/auth') as Record<
  | 'reauthenticateWithCredential'
  | 'signInWithEmailAndPassword'
  | 'createUserWithEmailAndPassword'
  | 'signInWithCredential'
  | 'updatePassword'
  | 'updateProfile'
  | 'deleteUser'
  | 'sendEmailVerification'
  | 'sendPasswordResetEmail'
  | 'reload'
  | 'signOut',
  jest.Mock
>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GoogleSignin } = require('@react-native-google-signin/google-signin') as {
  GoogleSignin: Record<'signIn' | 'signOut', jest.Mock>;
};

// En jest no hay binario nativo: se simula que el build trae RNGoogleSignin (development build).
let googleEnElBinario = true;
const getModuloOriginal = TurboModuleRegistry.get.bind(TurboModuleRegistry);
jest
  .spyOn(TurboModuleRegistry, 'get')
  .mockImplementation((nombre: string) =>
    nombre === 'RNGoogleSignin' ? (googleEnElBinario ? {} : null) : getModuloOriginal(nombre),
  );

const datos = {
  usuario: {
    id: 'u1',
    nombre: 'Ana',
    correo: 'ana@barberly.test',
    telefono: null,
    urlFoto: null,
    perfilCompleto: false,
    terminosVigentes: false,
    versionTerminosVigente: '2026-12',
  },
  tokenAcceso: 'acceso',
  tokenRenovacion: 'renovacion',
};

function entraCon(usuario: UsuarioFalso) {
  return async () => {
    mockAuth.currentUser = usuario;
    return { user: usuario };
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.currentUser = null;
  googleEnElBinario = true;
});

describe('T1.28: canje del ID token', () => {
  it('AUT-02: pide el ID token, lo canjea con el dispositivo y cierra Firebase', async () => {
    const usuario = usuarioFalso();
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest.mocked(canjearFirebase).mockResolvedValueOnce(datos);

    const resultado = await entrarConCorreo({ correo: 'ana@barberly.test', clave: 'Clave2026' });

    expect(resultado).toEqual({ tipo: 'sesion', datos });
    expect(canjearFirebase).toHaveBeenCalledWith({
      idToken: 'id-token',
      dispositivo: 'Pixel de prueba',
    });
    expect(auth.signOut).toHaveBeenCalled();
    expect(mockAuth.currentUser).toBeNull();
  });

  it('D-40: con CORREO_NO_VERIFICADO envía la verificación y deja el usuario para reintentar', async () => {
    const usuario = usuarioFalso();
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));

    const resultado = await entrarConCorreo({ correo: 'ana@barberly.test', clave: 'Clave2026' });

    expect(resultado).toEqual({ tipo: 'verificar-correo', correo: 'ana@barberly.test' });
    expect(auth.sendEmailVerification).toHaveBeenCalledWith(usuario);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('D-40: "Ya verifiqué" recarga, fuerza un ID token nuevo y canjea', async () => {
    const usuario = usuarioFalso();
    mockAuth.currentUser = usuario;
    jest.mocked(canjearFirebase).mockResolvedValueOnce(datos);

    const resultado = await comprobarVerificacion();

    expect(auth.reload).toHaveBeenCalledWith(usuario);
    expect(usuario.getIdToken).toHaveBeenCalledWith(true);
    expect(resultado.tipo).toBe('sesion');
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('D-40: "Reenviar" vuelve a mandar el enlace al usuario pendiente', async () => {
    const usuario = usuarioFalso();
    mockAuth.currentUser = usuario;

    await reenviarVerificacion();

    expect(auth.sendEmailVerification).toHaveBeenCalledWith(usuario);
  });

  it('otro error del canje cierra Firebase y se propaga', async () => {
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuarioFalso()));
    jest.mocked(canjearFirebase).mockRejectedValueOnce(new ErrorApi('CORREO_REGISTRADO', 409, 'x'));

    await expect(
      entrarConCorreo({ correo: 'ana@barberly.test', clave: 'Clave2026' }),
    ).rejects.toMatchObject({ codigo: 'CORREO_REGISTRADO' });
    expect(auth.signOut).toHaveBeenCalled();
  });

  it('AUT-01: el registro guarda el nombre en Firebase y recuerda el teléfono para el perfil', async () => {
    const usuario = usuarioFalso('nuevo@barberly.test');
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));

    const resultado = await registrarConCorreo({
      nombre: 'Luis',
      correo: 'nuevo@barberly.test',
      telefono: '+593991234567',
      clave: 'Clave2026',
    });

    expect(auth.updateProfile).toHaveBeenCalledWith(usuario, { displayName: 'Luis' });
    expect(canjearFirebase).toHaveBeenCalledWith({
      idToken: 'id-token',
      dispositivo: 'Pixel de prueba',
      aceptarTerminos: true,
    });
    expect(resultado.tipo).toBe('verificar-correo');
    expect(telefonoPendiente('nuevo@barberly.test')).toBe('+593991234567');
    expect(telefonoPendiente('otro@barberly.test')).toBeUndefined();

    olvidarRegistroPendiente();
    expect(telefonoPendiente('nuevo@barberly.test')).toBeUndefined();
  });
});

describe('T1.28: Continuar con Google', () => {
  it('canjea la credencial de Google y cierra Firebase y Google', async () => {
    GoogleSignin.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'google' } });
    auth.signInWithCredential.mockImplementationOnce(entraCon(usuarioFalso()));
    jest.mocked(canjearFirebase).mockResolvedValueOnce(datos);

    const resultado = await entrarConGoogle();

    expect(resultado.tipo).toBe('sesion');
    expect(auth.signInWithCredential).toHaveBeenCalledWith(mockAuth, { idToken: 'google' });
    expect(auth.signOut).toHaveBeenCalled();
    expect(GoogleSignin.signOut).toHaveBeenCalled();
  });

  it('cancelar la ventana de Google no canjea nada', async () => {
    GoogleSignin.signIn.mockResolvedValueOnce({ type: 'cancelled', data: null });

    await expect(entrarConGoogle()).rejects.toMatchObject({ code: 'google/cancelado' });
    expect(canjearFirebase).not.toHaveBeenCalled();
  });

  it('SIGN_IN_CANCELLED de Google se traduce a cancelación', async () => {
    GoogleSignin.signIn.mockRejectedValueOnce({ code: 'SIGN_IN_CANCELLED' });

    await expect(entrarConGoogle()).rejects.toMatchObject({ code: 'google/cancelado' });
  });

  it('sin RNGoogleSignin en el binario (Expo Go o build viejo) avisa sin tocar la librería', async () => {
    googleEnElBinario = false;

    expect(googleNativoDisponible()).toBe(false);
    await expect(entrarConGoogle()).rejects.toMatchObject({ code: 'google/no-disponible' });
    expect(GoogleSignin.signIn).not.toHaveBeenCalled();
    expect(canjearFirebase).not.toHaveBeenCalled();
  });
});

describe('T1.28: recuperar la contraseña (AUT-07)', () => {
  it('no revela si la cuenta existe', async () => {
    auth.sendPasswordResetEmail.mockRejectedValueOnce({ code: 'auth/user-not-found' });

    await expect(recuperarClave('nadie@barberly.test')).resolves.toBeUndefined();
  });

  it('sin conexión sí avisa', async () => {
    auth.sendPasswordResetEmail.mockRejectedValueOnce({ code: 'auth/network-request-failed' });

    await expect(recuperarClave('ana@barberly.test')).rejects.toMatchObject({
      code: 'auth/network-request-failed',
    });
  });
});

describe('T8.14 (E4B.E, D-56): proveedor correo, cambio de contraseña y reautenticación', () => {
  it('tieneProveedorCorreo lee únicamente currentUser.providerData de Firebase', () => {
    mockAuth.currentUser = null;
    expect(tieneProveedorCorreo()).toBe(false);

    mockAuth.currentUser = usuarioFalso('ana@barberly.test', [{ providerId: 'google.com' }]);
    expect(tieneProveedorCorreo()).toBe(false);

    mockAuth.currentUser = usuarioFalso('ana@barberly.test', [{ providerId: 'password' }]);
    expect(tieneProveedorCorreo()).toBe(true);
  });

  it('cambiarClaveConCorreo reautentica y actualiza la contraseña en Firebase', async () => {
    const usuario = usuarioFalso('ana@barberly.test', [{ providerId: 'password' }]);
    mockAuth.currentUser = usuario;
    auth.reauthenticateWithCredential.mockResolvedValueOnce({ user: usuario });

    await cambiarClaveConCorreo({
      correo: 'ana@barberly.test',
      claveActual: 'ClaveVieja1',
      claveNueva: 'ClaveNueva2',
    });

    expect(auth.reauthenticateWithCredential).toHaveBeenCalledWith(usuario, {
      correo: 'ana@barberly.test',
      clave: 'ClaveVieja1',
    });
    expect(auth.updatePassword).toHaveBeenCalledWith(usuario, 'ClaveNueva2');
  });

  it('reautenticarConCorreoParaEliminar devuelve idToken forzado y elimina usuario en Firebase', async () => {
    const usuario = usuarioFalso('ana@barberly.test', [{ providerId: 'password' }]);
    mockAuth.currentUser = null;
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));

    const reauth = await reautenticarConCorreoParaEliminar({
      correo: 'ana@barberly.test',
      clave: 'MiClave123',
    });

    expect(reauth.idToken).toBe('id-token');
    expect(usuario.getIdToken).toHaveBeenCalledWith(true);

    await reauth.eliminarEnFirebase();
    expect(auth.deleteUser).toHaveBeenCalledWith(usuario);
    expect(auth.signOut).toHaveBeenCalled();
  });
});
