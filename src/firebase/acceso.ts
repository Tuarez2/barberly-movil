// Acceso con Firebase (AUT-01, AUT-02, AUT-07, D-40). Firebase solo identifica a la persona: se pide
// el ID token, se canjea en POST /autenticacion/firebase y se cierra la sesión de Firebase y de
// Google; la sesión de la app es solo la de la API. Con CORREO_NO_VERIFICADO se envía el enlace de
// verificación y el usuario de Firebase queda en memoria (inMemoryPersistence) para reintentar.
import * as SecureStore from 'expo-secure-store';
import { getApps, initializeApp } from 'firebase/app';
import {
  type Auth,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  reauthenticateWithCredential,
  reload,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { TurboModuleRegistry } from 'react-native';

import {
  canjearFirebase,
  solicitarCorreoVerificacion,
  solicitarRecuperacionClave,
} from '@/api/autenticacion';
import { ErrorApi } from '@/api/cliente';
import type { DatosSesionFirebase } from '@/api/contrato';
import { nombreDispositivo } from '@/sesion/proveedor-sesion';

import { configuracionFirebase, idClienteWebGoogle } from './config';

// Códigos propios del acceso (los de Firebase empiezan por auth/); se traducen en src/textos.
export const CODIGOS_ACCESO = {
  googleCancelado: 'google/cancelado',
  googleNoDisponible: 'google/no-disponible',
  googleSinPlayServices: 'google/sin-play-services',
  sinUsuario: 'acceso/sin-usuario',
} as const;

export class ErrorAcceso extends Error {
  constructor(public code: string) {
    super(code);
    this.name = 'ErrorAcceso';
  }
}

export type EstadoEnvioVerificacion = 'enviado' | 'fallo' | 'reciente';

export type ResultadoAcceso =
  | { tipo: 'sesion'; datos: DatosSesionFirebase }
  | {
      tipo: 'verificar-correo';
      correo: string;
      envio?: EstadoEnvioVerificacion;
      ultimoEnvioEn?: number | null;
    };

let auth: Auth | undefined;

function obtenerAuth(): Auth {
  if (!auth) {
    const app = getApps()[0] ?? initializeApp(configuracionFirebase);
    // Sin persistencia: el usuario de Firebase no sobrevive a un reinicio de la app (D-40).
    auth = initializeAuth(app, { persistence: inMemoryPersistence });
    // Correos de verificación y de recuperación en español.
    auth.languageCode = 'es';
  }
  return auth;
}

// Lo escrito en el Registro que hace falta tras verificar el correo (D-116: sin teléfono): si aceptó
// los términos allí y el nombre, por si Firebase no lo guardó al crear la cuenta. Solo en memoria;
// nunca se guarda en el teléfono.
let registroPendiente: {
  correo: string;
  nombre: string;
  nombreSinGuardar: boolean;
  aceptarTerminos: boolean;
} | null = null;

// Tras guardar el perfil o cerrar sesión, el registro pendiente ya no hace falta.
export function olvidarRegistroPendiente(): void {
  registroPendiente = null;
}

async function cerrarFirebase(): Promise<void> {
  await signOut(obtenerAuth()).catch(() => undefined);
}

const INTERVALO_REENVIO_VERIFICACION_MS = 10 * 60 * 1000;
const PREFIJO_VERIFICACION_ENVIO = 'barberly.verificacionEnvio.';

// Clave segura para expo-secure-store (solo [a-z0-9.]): evita @/+ y no expone el correo en la clave.
function claveEnvioVerificacion(correo: string): string {
  const normalizado = correo.trim().toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < normalizado.length; i += 1) {
    const codigo = normalizado.charCodeAt(i);
    h1 ^= codigo;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= codigo ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${PREFIJO_VERIFICACION_ENVIO}${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function ultimoEnvioVerificacion(correo: string): Promise<number | null> {
  if (!correo.trim()) return null;
  const guardado = await SecureStore.getItemAsync(claveEnvioVerificacion(correo)).catch(() => null);
  if (!guardado) return null;
  const ms = Number(guardado);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

async function registrarEnvioVerificacion(correo: string, ahora: number): Promise<void> {
  if (!correo.trim()) return;
  await SecureStore.setItemAsync(claveEnvioVerificacion(correo), String(ahora)).catch(
    () => undefined,
  );
}

// D-81, D-151: fuerza renovacion del token para incluir el displayName recien guardado antes de
// enviar el correo propio hacia /accion-cuenta. Solo registra la marca de tiempo si el envio salio bien.
async function enviarVerificacionYRegistrar(usuario: User): Promise<number> {
  const idToken = await usuario.getIdToken(true);
  await solicitarCorreoVerificacion(idToken);
  const ahora = Date.now();
  await registrarEnvioVerificacion(usuario.email ?? '', ahora);
  return ahora;
}

interface OpcionesCanje {
  // Tras verificar el correo o cambiar el nombre, el token guardado aún no lo refleja.
  forzar?: boolean;
  // siempre: en el registro; si-vencio: en inicios de sesión posteriores (>10 min); nunca: "Ya verifiqué".
  modoVerificacion?: 'siempre' | 'si-vencio' | 'nunca';
  // D-53: en Registro la persona acepto la casilla de Terminos antes de crear la cuenta.
  aceptarTerminos?: boolean;
}

async function canjear(usuario: User, opciones: OpcionesCanje = {}): Promise<ResultadoAcceso> {
  try {
    const idToken = await usuario.getIdToken(opciones.forzar ?? false);
    const datos = await canjearFirebase({
      idToken,
      dispositivo: nombreDispositivo,
      ...(opciones.aceptarTerminos ? { aceptarTerminos: true } : {}),
    });
    await cerrarFirebase();
    return { tipo: 'sesion', datos };
  } catch (error) {
    if (error instanceof ErrorApi && error.codigo === 'CORREO_NO_VERIFICADO') {
      const correo = usuario.email ?? '';
      const modo = opciones.modoVerificacion ?? 'nunca';
      // Evita invalidar enlaces recientes en cada intento de inicio de sesión.
      if (modo === 'siempre') {
        try {
          const ultimoEnvioEn = await enviarVerificacionYRegistrar(usuario);
          return { tipo: 'verificar-correo', correo, envio: 'enviado', ultimoEnvioEn };
        } catch {
          return { tipo: 'verificar-correo', correo, envio: 'fallo', ultimoEnvioEn: null };
        }
      }
      if (modo === 'si-vencio') {
        const ultimo = await ultimoEnvioVerificacion(correo);
        if (ultimo !== null && Date.now() - ultimo <= INTERVALO_REENVIO_VERIFICACION_MS) {
          return { tipo: 'verificar-correo', correo, envio: 'reciente', ultimoEnvioEn: ultimo };
        }
        try {
          const ultimoEnvioEn = await enviarVerificacionYRegistrar(usuario);
          return { tipo: 'verificar-correo', correo, envio: 'enviado', ultimoEnvioEn };
        } catch {
          return { tipo: 'verificar-correo', correo, envio: 'fallo', ultimoEnvioEn: null };
        }
      }
      return { tipo: 'verificar-correo', correo };
    }
    await cerrarFirebase();
    throw error;
  }
}

export async function entrarConCorreo(entrada: {
  correo: string;
  clave: string;
}): Promise<ResultadoAcceso> {
  const { user } = await signInWithEmailAndPassword(obtenerAuth(), entrada.correo, entrada.clave);
  return canjear(user, { modoVerificacion: 'si-vencio' });
}

export async function registrarConCorreo(entrada: {
  nombre: string;
  correo: string;
  clave: string;
  aceptarTerminos?: boolean;
}): Promise<ResultadoAcceso> {
  const { user } = await createUserWithEmailAndPassword(
    obtenerAuth(),
    entrada.correo,
    entrada.clave,
  );
  const aceptarTerminos = entrada.aceptarTerminos !== false;
  registroPendiente = {
    correo: entrada.correo.toLowerCase(),
    nombre: entrada.nombre,
    nombreSinGuardar: false,
    aceptarTerminos,
  };
  // La API toma el nombre del token; sin él usa la parte local del correo. Si falla, se reintenta
  // en comprobarVerificacion, antes del canje que crea la cuenta.
  await updateProfile(user, { displayName: entrada.nombre }).catch(() => {
    if (registroPendiente) registroPendiente.nombreSinGuardar = true;
  });
  return canjear(user, { forzar: true, modoVerificacion: 'siempre', aceptarTerminos });
}

type ModuloGoogle = typeof import('@react-native-google-signin/google-signin');

// Nombre con el que la librería registra su módulo nativo (spec/NativeGoogleSignin).
const MODULO_NATIVO_GOOGLE = 'RNGoogleSignin';

// El módulo nativo no existe en Expo Go ni en un build anterior a Google Sign-In: se consulta con
// TurboModuleRegistry.get (no lanza) antes de cargar la librería, cuyo import usa getEnforcing y
// mostraría un error rojo aunque se atrape. Sin módulo, el botón muestra google/no-disponible.
export function googleNativoDisponible(): boolean {
  return TurboModuleRegistry.get(MODULO_NATIVO_GOOGLE) != null;
}

async function cargarGoogle(): Promise<ModuloGoogle> {
  if (!googleNativoDisponible()) throw new ErrorAcceso(CODIGOS_ACCESO.googleNoDisponible);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const modulo: ModuloGoogle = require('@react-native-google-signin/google-signin');
    modulo.GoogleSignin.configure({ webClientId: idClienteWebGoogle });
    return modulo;
  } catch {
    throw new ErrorAcceso(CODIGOS_ACCESO.googleNoDisponible);
  }
}

export async function entrarConGoogle(): Promise<ResultadoAcceso> {
  const { GoogleSignin, isErrorWithCode, statusCodes } = await cargarGoogle();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const respuesta = await GoogleSignin.signIn();
    if (respuesta.type === 'cancelled') throw new ErrorAcceso(CODIGOS_ACCESO.googleCancelado);
    const { idToken } = respuesta.data;
    if (!idToken) throw new ErrorAcceso(CODIGOS_ACCESO.googleNoDisponible);
    const credencial = GoogleAuthProvider.credential(idToken);
    const { user } = await signInWithCredential(obtenerAuth(), credencial);
    return await canjear(user, { modoVerificacion: 'si-vencio' });
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        throw new ErrorAcceso(CODIGOS_ACCESO.googleCancelado);
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new ErrorAcceso(CODIGOS_ACCESO.googleSinPlayServices);
      }
    }
    throw error;
  } finally {
    // La próxima vez Google vuelve a preguntar con qué cuenta entrar.
    await GoogleSignin.signOut().catch(() => undefined);
  }
}

function usuarioPendiente(): User {
  const usuario = obtenerAuth().currentUser;
  if (!usuario) throw new ErrorAcceso(CODIGOS_ACCESO.sinUsuario);
  return usuario;
}

// Verifica tu correo: hay un usuario de Firebase esperando la verificación.
export function hayVerificacionPendiente(): boolean {
  return obtenerAuth().currentUser !== null;
}

// "Ya verifiqué": recarga el usuario, pide un ID token nuevo (con email_verified al día) y canjea.
export async function comprobarVerificacion(): Promise<ResultadoAcceso> {
  const usuario = usuarioPendiente();
  await reload(usuario);
  const pendiente =
    registroPendiente?.correo === (usuario.email ?? '').toLowerCase() ? registroPendiente : null;
  const aceptarTerminos = pendiente?.aceptarTerminos === true;
  // El nombre del Registro no llegó a Firebase: se guarda ahora para no crear la cuenta con la
  // parte local del correo. Si vuelve a fallar, el canje sigue y el nombre se pide en Completa tu
  // perfil si hace falta.
  if (pendiente?.nombreSinGuardar) {
    const guardado = await updateProfile(usuario, { displayName: pendiente.nombre }).then(
      () => true,
      () => false,
    );
    pendiente.nombreSinGuardar = !guardado;
  }
  return canjear(usuario, { forzar: true, aceptarTerminos });
}

export async function reenviarVerificacion(): Promise<void> {
  await enviarVerificacionYRegistrar(usuarioPendiente());
}

// "Usar otra cuenta" en Verifica tu correo.
export async function abandonarVerificacion(): Promise<void> {
  olvidarRegistroPendiente();
  await cerrarFirebase();
}

// AUT-07, D-81: la API envia el correo propio hacia /accion-cuenta (202 neutro). La pantalla
// muestra el mismo mensaje exista o no la cuenta; solo sin conexion y limite de intentos se avisan.
export async function recuperarClave(correo: string): Promise<void> {
  try {
    await solicitarRecuperacionClave(correo);
  } catch (error) {
    if (
      error instanceof ErrorApi &&
      ['SIN_CONEXION', 'TIEMPO_AGOTADO', 'DEMASIADAS_SOLICITUDES'].includes(error.codigo)
    ) {
      throw error;
    }
    const codigo = (error as { code?: unknown } | null)?.code;
    if (codigo === 'auth/network-request-failed' || codigo === 'auth/too-many-requests') {
      throw error;
    }
  }
}

export interface ResultadoCambioClave {
  idToken: string | null;
  errorToken?: unknown;
}

// E4B.E (D-56), E4D.BP (D-149, ajuste 6): cambia la contraseña en Firebase tras reautenticar, pide
// un idToken renovado (forzado) despues de updatePassword y antes de cerrar Firebase.
export async function cambiarClaveConCorreo(entrada: {
  correo: string;
  claveActual: string;
  claveNueva: string;
}): Promise<ResultadoCambioClave> {
  const instancia = obtenerAuth();
  const teniaUsuario = instancia.currentUser !== null;
  try {
    let usuario: User;
    if (instancia.currentUser) {
      const credencial = EmailAuthProvider.credential(entrada.correo, entrada.claveActual);
      const resultado = await reauthenticateWithCredential(instancia.currentUser, credencial);
      usuario = resultado.user;
    } else {
      const resultado = await signInWithEmailAndPassword(
        instancia,
        entrada.correo,
        entrada.claveActual,
      );
      usuario = resultado.user;
    }
    await updatePassword(usuario, entrada.claveNueva);
    try {
      const idToken = await usuario.getIdToken(true);
      return { idToken };
    } catch (errorToken) {
      return { idToken: null, errorToken };
    }
  } finally {
    if (!teniaUsuario) await cerrarFirebase();
  }
}

export interface ReautenticacionEliminar {
  idToken: string;
  eliminarEnFirebase: () => Promise<void>;
  cerrarSesionFirebase: () => Promise<void>;
}

function prepararEliminacion(usuario: User, idToken: string): ReautenticacionEliminar {
  return {
    idToken,
    eliminarEnFirebase: async () => {
      try {
        await deleteUser(usuario);
      } finally {
        await cerrarFirebase();
      }
    },
    cerrarSesionFirebase: cerrarFirebase,
  };
}

// E4B.E (D-56): reautentica con correo y contraseña para obtener un ID token reciente (<= 5 min)
// antes de llamar a DELETE /usuarios/yo.
export async function reautenticarConCorreoParaEliminar(entrada: {
  correo: string;
  clave: string;
}): Promise<ReautenticacionEliminar> {
  const { usuario, idToken } = await reautenticarConCorreo(entrada);
  return prepararEliminacion(usuario, idToken);
}

// D-139: ID token recien emitido para pedir el cambio de correo; la sesion de Firebase no se queda.
export async function reautenticarParaCambiarCorreo(entrada: {
  correo: string;
  clave: string;
}): Promise<string> {
  try {
    const { idToken } = await reautenticarConCorreo(entrada);
    return idToken;
  } finally {
    await cerrarFirebase();
  }
}

async function reautenticarConCorreo(entrada: {
  correo: string;
  clave: string;
}): Promise<{ usuario: User; idToken: string }> {
  const instancia = obtenerAuth();
  let usuario: User;
  if (instancia.currentUser) {
    const credencial = EmailAuthProvider.credential(entrada.correo, entrada.clave);
    const resultado = await reauthenticateWithCredential(instancia.currentUser, credencial);
    usuario = resultado.user;
  } else {
    const resultado = await signInWithEmailAndPassword(instancia, entrada.correo, entrada.clave);
    usuario = resultado.user;
  }
  const idToken = await usuario.getIdToken(true);
  return { usuario, idToken };
}

// E4B.E (D-56): reautentica con Google para obtener un ID token reciente (<= 5 min) antes de
// llamar a DELETE /usuarios/yo.
export async function reautenticarConGoogleParaEliminar(): Promise<ReautenticacionEliminar> {
  const { GoogleSignin, isErrorWithCode, statusCodes } = await cargarGoogle();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const respuesta = await GoogleSignin.signIn();
    if (respuesta.type === 'cancelled') throw new ErrorAcceso(CODIGOS_ACCESO.googleCancelado);
    const { idToken: tokenGoogle } = respuesta.data;
    if (!tokenGoogle) throw new ErrorAcceso(CODIGOS_ACCESO.googleNoDisponible);
    const credencial = GoogleAuthProvider.credential(tokenGoogle);
    const instancia = obtenerAuth();
    const resultado = instancia.currentUser
      ? await reauthenticateWithCredential(instancia.currentUser, credencial)
      : await signInWithCredential(instancia, credencial);
    const idToken = await resultado.user.getIdToken(true);
    return prepararEliminacion(resultado.user, idToken);
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        throw new ErrorAcceso(CODIGOS_ACCESO.googleCancelado);
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new ErrorAcceso(CODIGOS_ACCESO.googleSinPlayServices);
      }
    }
    throw error;
  } finally {
    await GoogleSignin.signOut().catch(() => undefined);
  }
}
