// T1.28: acceso con Firebase y Google (AUT-01, AUT-02, AUT-07, D-40). Firebase y Google Sign-In se
// simulan: se comprueba el canje del ID token, la verificación del correo y el cierre de Firebase.
import { TurboModuleRegistry } from 'react-native';

import {
  canjearFirebase,
  solicitarCorreoVerificacion,
  solicitarRecuperacionClave,
} from '@/api/autenticacion';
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

const mockAlmacenamientoSeguro = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (clave: string) => mockAlmacenamientoSeguro.get(clave) ?? null),
  setItemAsync: jest.fn(async (clave: string, valor: string) => {
    mockAlmacenamientoSeguro.set(clave, valor);
  }),
  deleteItemAsync: jest.fn(async (clave: string) => {
    mockAlmacenamientoSeguro.delete(clave);
  }),
}));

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
jest.mock('@/api/autenticacion', () => ({
  canjearFirebase: jest.fn(),
  solicitarCorreoVerificacion: jest.fn().mockResolvedValue(undefined),
  solicitarRecuperacionClave: jest.fn().mockResolvedValue(undefined),
}));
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
  mockAlmacenamientoSeguro.clear();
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

    expect(resultado).toEqual({
      tipo: 'verificar-correo',
      correo: 'ana@barberly.test',
      envio: 'enviado',
      ultimoEnvioEn: expect.any(Number),
    });
    expect(usuario.getIdToken).toHaveBeenLastCalledWith(true);
    expect(solicitarCorreoVerificacion).toHaveBeenCalledWith('id-token');
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('D-151: tras updateProfile en el registro pide getIdToken(true) antes de enviar el correo de verificación', async () => {
    const orden: string[] = [];
    const usuario = usuarioFalso('nuevo@barberly.test');
    usuario.getIdToken.mockImplementation(async (forzar?: boolean) => {
      orden.push(`token:${Boolean(forzar)}`);
      return forzar ? 'id-token-con-nombre' : 'id-token-viejo';
    });
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    auth.updateProfile.mockImplementationOnce(async () => {
      orden.push('updateProfile');
    });
    jest.mocked(canjearFirebase).mockImplementationOnce(async () => {
      orden.push('canjear');
      throw new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x');
    });
    jest.mocked(solicitarCorreoVerificacion).mockImplementationOnce(async (token) => {
      orden.push(`enviar:${token}`);
    });

    const resultado = await registrarConCorreo({
      nombre: 'Cristhian',
      correo: 'nuevo@barberly.test',
      clave: 'Clave2026',
    });

    expect(resultado).toEqual({
      tipo: 'verificar-correo',
      correo: 'nuevo@barberly.test',
      envio: 'enviado',
      ultimoEnvioEn: expect.any(Number),
    });
    expect(orden).toEqual([
      'updateProfile',
      'token:true',
      'canjear',
      'token:true',
      'enviar:id-token-con-nombre',
    ]);
    olvidarRegistroPendiente();
  });

  it('D-151: si falla el envío inicial de verificación devuelve envio fallo y no guarda la marca de 10 min', async () => {
    const usuario = usuarioFalso('fallo@barberly.test');
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));
    jest
      .mocked(solicitarCorreoVerificacion)
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'sin red'));

    const resultado = await registrarConCorreo({
      nombre: 'Luis',
      correo: 'fallo@barberly.test',
      clave: 'Clave2026',
    });

    expect(resultado).toEqual({
      tipo: 'verificar-correo',
      correo: 'fallo@barberly.test',
      envio: 'fallo',
      ultimoEnvioEn: null,
    });
    expect(mockAlmacenamientoSeguro.size).toBe(0);
    olvidarRegistroPendiente();
  });

  it('D-40: "Ya verifiqué" recarga, fuerza un ID token nuevo y canjea', async () => {
    const usuario = usuarioFalso();
    mockAuth.currentUser = usuario;
    jest.mocked(canjearFirebase).mockResolvedValueOnce(datos);

    const resultado = await comprobarVerificacion();

    expect(auth.reload).toHaveBeenCalledWith(usuario);
    expect(usuario.getIdToken).toHaveBeenCalledWith(true);
    expect(resultado.tipo).toBe('sesion');
    expect(solicitarCorreoVerificacion).not.toHaveBeenCalled();
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('D-40, D-81: "Reenviar" solicita un nuevo correo a la API con el ID token del usuario pendiente', async () => {
    const usuario = usuarioFalso();
    mockAuth.currentUser = usuario;

    await reenviarVerificacion();

    expect(solicitarCorreoVerificacion).toHaveBeenCalledWith('id-token');
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('el registro envía 1 vez; iniciar sesión otra vez antes de 10 min no reenvía; tras 10 min o con Reenviar sí envía', async () => {
    const tiempoBase = 1_765_000_000_000;
    const espiaAhora = jest.spyOn(Date, 'now').mockReturnValue(tiempoBase);

    try {
      const usuario = usuarioFalso('nuevo+demo@barberly.test');
      auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
      jest
        .mocked(canjearFirebase)
        .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));

      // 1. Registro: envía exactamente 1 vez y guarda la hora en expo-secure-store con clave válida.
      await registrarConCorreo({
        nombre: 'Luis',
        correo: 'nuevo+demo@barberly.test',
        clave: 'Clave2026',
      });
      expect(solicitarCorreoVerificacion).toHaveBeenCalledTimes(1);
      expect(mockAlmacenamientoSeguro.size).toBe(1);
      for (const clave of mockAlmacenamientoSeguro.keys()) {
        expect(clave).toMatch(/^[A-Za-z0-9._-]+$/);
      }

      // 2. Nuevo inicio de sesión 5 minutos después (< 10 min): NO reenvía.
      espiaAhora.mockReturnValue(tiempoBase + 5 * 60 * 1000);
      auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
      jest
        .mocked(canjearFirebase)
        .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));

      const reintentoRapido = await entrarConCorreo({
        correo: 'nuevo+demo@barberly.test',
        clave: 'Clave2026',
      });
      expect(reintentoRapido).toEqual({
        tipo: 'verificar-correo',
        correo: 'nuevo+demo@barberly.test',
        envio: 'reciente',
        ultimoEnvioEn: tiempoBase,
      });
      expect(solicitarCorreoVerificacion).toHaveBeenCalledTimes(1);

      // 3. Botón "Reenviar" antes de 10 min: SÍ envía y renueva la marca de tiempo.
      espiaAhora.mockReturnValue(tiempoBase + 6 * 60 * 1000);
      await reenviarVerificacion();
      expect(solicitarCorreoVerificacion).toHaveBeenCalledTimes(2);

      // 4. Inicio de sesión 8 minutos después del Reenviar (< 10 min desde Reenviar): NO reenvía.
      espiaAhora.mockReturnValue(tiempoBase + 14 * 60 * 1000);
      auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
      jest
        .mocked(canjearFirebase)
        .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));
      await entrarConCorreo({ correo: 'nuevo+demo@barberly.test', clave: 'Clave2026' });
      expect(solicitarCorreoVerificacion).toHaveBeenCalledTimes(2);

      // 5. Inicio de sesión más de 10 minutos después del último envío: SÍ reenvía.
      espiaAhora.mockReturnValue(tiempoBase + 16 * 60 * 1000 + 1);
      auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
      jest
        .mocked(canjearFirebase)
        .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));
      await entrarConCorreo({ correo: 'nuevo+demo@barberly.test', clave: 'Clave2026' });
      expect(solicitarCorreoVerificacion).toHaveBeenCalledTimes(3);
      expect(auth.sendEmailVerification).not.toHaveBeenCalled();
    } finally {
      espiaAhora.mockRestore();
    }
  });

  it('otro error del canje cierra Firebase y se propaga', async () => {
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuarioFalso()));
    jest.mocked(canjearFirebase).mockRejectedValueOnce(new ErrorApi('CORREO_REGISTRADO', 409, 'x'));

    await expect(
      entrarConCorreo({ correo: 'ana@barberly.test', clave: 'Clave2026' }),
    ).rejects.toMatchObject({ codigo: 'CORREO_REGISTRADO' });
    expect(auth.signOut).toHaveBeenCalled();
  });

  it('AUT-01, D-116: el registro guarda el nombre en Firebase y no pide ni recuerda un teléfono', async () => {
    const usuario = usuarioFalso('nuevo@barberly.test');
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));

    const resultado = await registrarConCorreo({
      nombre: 'Luis',
      correo: 'nuevo@barberly.test',
      clave: 'Clave2026',
    });

    expect(auth.updateProfile).toHaveBeenCalledTimes(1);
    expect(auth.updateProfile).toHaveBeenCalledWith(usuario, { displayName: 'Luis' });
    expect(canjearFirebase).toHaveBeenCalledWith({
      idToken: 'id-token',
      dispositivo: 'Pixel de prueba',
      aceptarTerminos: true,
    });
    expect(resultado.tipo).toBe('verificar-correo');
    olvidarRegistroPendiente();
  });

  it('D-116: si updateProfile falló al registrarse, «Ya verifiqué» guarda el nombre ANTES del canje', async () => {
    const usuario = usuarioFalso('nuevo@barberly.test');
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    auth.updateProfile.mockRejectedValueOnce(new Error('sin red'));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));
    await registrarConCorreo({ nombre: 'Luis', correo: 'nuevo@barberly.test', clave: 'Clave2026' });
    expect(auth.updateProfile).toHaveBeenCalledTimes(1);

    mockAuth.currentUser = usuario;
    const orden: string[] = [];
    auth.updateProfile.mockImplementationOnce(async () => {
      orden.push('nombre');
    });
    jest.mocked(canjearFirebase).mockImplementationOnce(async () => {
      orden.push('canje');
      return datos;
    });

    const resultado = await comprobarVerificacion();

    expect(resultado.tipo).toBe('sesion');
    expect(auth.updateProfile).toHaveBeenCalledTimes(2);
    expect(auth.updateProfile).toHaveBeenLastCalledWith(usuario, { displayName: 'Luis' });
    expect(orden).toEqual(['nombre', 'canje']);
    olvidarRegistroPendiente();
  });

  it('D-116: si el nombre se guardó al registrarse, «Ya verifiqué» no lo guarda otra vez', async () => {
    const usuario = usuarioFalso('nuevo@barberly.test');
    auth.createUserWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));
    jest
      .mocked(canjearFirebase)
      .mockRejectedValueOnce(new ErrorApi('CORREO_NO_VERIFICADO', 403, 'x'));
    await registrarConCorreo({ nombre: 'Luis', correo: 'nuevo@barberly.test', clave: 'Clave2026' });
    mockAuth.currentUser = usuario;
    jest.mocked(canjearFirebase).mockResolvedValueOnce(datos);

    await comprobarVerificacion();

    expect(auth.updateProfile).toHaveBeenCalledTimes(1);
    olvidarRegistroPendiente();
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

describe('T1.28, D-81: recuperar la contraseña vía API propia (AUT-07)', () => {
  it('llama a POST /autenticacion/recuperar-clave y no usa sendPasswordResetEmail', async () => {
    await expect(recuperarClave('ana@barberly.test')).resolves.toBeUndefined();
    expect(solicitarRecuperacionClave).toHaveBeenCalledWith('ana@barberly.test');
    expect(auth.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('no revela si la cuenta existe ante errores internos', async () => {
    jest
      .mocked(solicitarRecuperacionClave)
      .mockRejectedValueOnce(new ErrorApi('INTERNO', 500, 'x'));

    await expect(recuperarClave('nadie@barberly.test')).resolves.toBeUndefined();
  });

  it('sin conexión y límite de intentos sí avisan', async () => {
    jest
      .mocked(solicitarRecuperacionClave)
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'x'));

    await expect(recuperarClave('ana@barberly.test')).rejects.toMatchObject({
      codigo: 'SIN_CONEXION',
    });

    jest
      .mocked(solicitarRecuperacionClave)
      .mockRejectedValueOnce(new ErrorApi('DEMASIADAS_SOLICITUDES', 429, 'x'));

    await expect(recuperarClave('ana@barberly.test')).rejects.toMatchObject({
      codigo: 'DEMASIADAS_SOLICITUDES',
    });
  });
});

describe('T8.14 (E4B.E, D-56): proveedor correo, cambio de contraseña y reautenticación', () => {
  it('cambiarClaveConCorreo reautentica, actualiza la contraseña y devuelve idToken forzado antes de cerrar Firebase (D-149)', async () => {
    const usuario = usuarioFalso('ana@barberly.test', [{ providerId: 'password' }]);
    mockAuth.currentUser = null;
    auth.signInWithEmailAndPassword.mockImplementationOnce(entraCon(usuario));

    const resultado = await cambiarClaveConCorreo({
      correo: 'ana@barberly.test',
      claveActual: 'ClaveVieja1',
      claveNueva: 'ClaveNueva2',
    });

    expect(resultado).toEqual({ idToken: 'id-token' });
    expect(auth.updatePassword).toHaveBeenCalledWith(usuario, 'ClaveNueva2');
    expect(usuario.getIdToken).toHaveBeenCalledWith(true);
    expect(auth.updatePassword.mock.invocationCallOrder[0]).toBeLessThan(
      usuario.getIdToken.mock.invocationCallOrder[0]!,
    );
    expect(usuario.getIdToken.mock.invocationCallOrder[0]).toBeLessThan(
      auth.signOut.mock.invocationCallOrder[0]!,
    );
    expect(auth.signOut).toHaveBeenCalled();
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
