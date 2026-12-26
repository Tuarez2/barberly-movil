// Cliente HTTP unico de la app (skill expo-pantallas): agrega Authorization y, ante un token de acceso
// vencido, renueva la sesion una sola vez y repite la solicitud (AUT-04, D-02, D-17).
import { almacenSesion } from './almacen-sesion';
import { hayRenovacionPendiente, reportarSinConexion } from './conexion';
import type { DatosRenovacion, RespuestaError, RespuestaExito } from './contrato';

// Se lee al usar: Expo la inserta al compilar y las pruebas la fijan en configurar-jest.js.
export function urlApi(): string | undefined {
  return process.env.EXPO_PUBLIC_URL_API;
}

// Completa rutas relativas de la API (/api/v1/almacen/...) con el origen de EXPO_PUBLIC_URL_API y
// deja pasar URLs absolutas (http/https, file://, content://, data:, como S3 o R2).
export function urlArchivo(url: string): string;
export function urlArchivo(url: string | null | undefined): string | null;
export function urlArchivo(url: string | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  const base = urlApi();
  if (!base) return url;
  try {
    return `${new URL(base).origin}${url}`;
  } catch {
    return url;
  }
}

// D-140: límites de espera. El de cada petición cubre todo `pedir` (también renovar y repetir) y la
// lectura de la respuesta. Con un solo reintento automático, leer no pasa de unos 30 s.
export const LIMITE_LECTURA_MS = 14_000;
export const LIMITE_GUARDADO_MS = 25_000;
export const LIMITE_SUBIDA_MS = 60_000;
// Quien espera una renovación se rinde antes; la petición sigue para no perder el token rotado.
export const LIMITE_ESPERA_RENOVACION_MS = 15_000;
export const LIMITE_RENOVACION_MS = 60_000;

export class ErrorApi extends Error {
  constructor(
    public codigo: string,
    public http: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

interface OpcionesPedido {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  cuerpo?: unknown;
  autenticado?: boolean;
  // D-53: el registro del token push ignora TERMINOS_PENDIENTES en silencio sin disparar recarga.
  ignorarTerminosPendientes?: boolean;
  // D-77: cancelacion de solicitudes opcionales (p. ej. analisis de portafolio tras 8 s o al subir).
  senal?: AbortSignal;
  // D-129: se llama justo después de lanzar la petición, sin esperar la respuesta.
  alEnviar?: () => void;
}

let alSesionInvalida: (() => void) | undefined;
let alTerminosPendientes: (() => void) | undefined;
let alBarberiaNoEncontrada: ((barberiaId: string) => void) | undefined;

const PATRON_BARBERIA_ACTIVA = /^\/barberias\/([0-9a-f-]{36})(?:\/|$|[?])/i;

// El proveedor de sesion se entera cuando la renovacion falla y vuelve a la Bienvenida.
export function escucharSesionInvalida(funcion: (() => void) | undefined): void {
  alSesionInvalida = funcion;
}

// D-53, RN-CTA-A: el proveedor de sesion recarga el perfil ante TERMINOS_PENDIENTES (403) para que
// las guardias lleven a "Aceptar terminos" sin mostrar el error ni borrar la sesion.
export function escucharTerminosPendientes(funcion: (() => void) | undefined): void {
  alTerminosPendientes = funcion;
}

// D-153 (T10.351): si un barbero pierde su membresia o cierran su barberia con la app abierta,
// un 404 en /barberias/:id/... dispara una recarga del perfil para salir limpio al modo cliente.
export function escucharBarberiaNoEncontrada(
  funcion: ((barberiaId: string) => void) | undefined,
): void {
  alBarberiaNoEncontrada = funcion;
}

async function enviar<T>(ruta: string, opciones: OpcionesPedido): Promise<RespuestaExito<T>> {
  const base = urlApi();
  if (!base) throw new Error('Falta EXPO_PUBLIC_URL_API');

  // Un FormData (multipart, p. ej. la foto del asesor) lleva su propio Content-Type con el límite.
  const multipart = opciones.cuerpo instanceof FormData;
  const cabeceras: Record<string, string> = multipart ? {} : { 'Content-Type': 'application/json' };
  const token = almacenSesion.tokenAcceso();
  if (opciones.autenticado && token) cabeceras.Authorization = `Bearer ${token}`;

  // Vencida o cancelada mientras se esperaba la renovación: no se envía nada.
  if (opciones.senal?.aborted) throw errorCancelado();

  const sesion = almacenSesion.sesion();
  let respuesta: Response;
  try {
    const pendiente = fetch(`${base}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: multipart
        ? (opciones.cuerpo as FormData)
        : opciones.cuerpo === undefined
          ? undefined
          : JSON.stringify(opciones.cuerpo),
      ...(opciones.senal ? { signal: opciones.senal } : {}),
    });
    opciones.alEnviar?.();
    respuesta = await pendiente;
  } catch (error) {
    // D-77: una cancelacion explicita no es falta de conexion ni debe registrarse.
    if (opciones.senal?.aborted) throw error;
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      const nombre = error instanceof Error ? error.name : typeof error;
      const mensajeBruto = error instanceof Error ? error.message : 'desconocido';
      // RN-27: nunca registrar URIs, tokens ni cuerpo en los logs de desarrollo.
      const mensaje = mensajeBruto.replace(
        /(?:data:[^\s,;]+|file:\/\/[^\s]+|Bearer\s+\S+)/gi,
        '[omitido]',
      );
      console.warn(`[api] Error en fetch (${nombre}): ${mensaje}`);
    }
    // El fallo tardío de una sesión ya cerrada no deja sin conexión a la que venga después (D-140).
    if (almacenSesion.sesion() === sesion) reportarSinConexion();
    throw new ErrorApi('SIN_CONEXION', 0, 'Sin conexión');
  }
  if (respuesta.status === 204) return { datos: undefined as T };

  const cuerpo: unknown = await respuesta.json().catch((fallo: unknown) => {
    // Un aborto durante la lectura del cuerpo no es un cuerpo vacío: se propaga (D-102).
    if (opciones.senal?.aborted) throw fallo;
    return null;
  });
  if (!respuesta.ok) {
    const error = (cuerpo as RespuestaError | null)?.error;
    throw new ErrorApi(
      error?.codigo ?? 'INTERNO',
      respuesta.status,
      error?.mensaje ?? '',
      error?.detalles,
    );
  }
  return cuerpo as RespuestaExito<T>;
}

// Margen preventivo antes de subir fotos multipart (asesor.md, T5.12): evita 401 a mitad de subida.
const MARGEN_RENOVACION_SEGUNDOS = 60;

function vencimientoJwtSegundos(token: string): number | null {
  const partes = token.split('.');
  if (partes.length !== 3 || !partes[1]) return null;
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const relleno = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    if (typeof globalThis.atob !== 'function') return null;
    const decodificado = globalThis.atob(relleno);
    const carga = JSON.parse(decodificado) as { exp?: unknown };
    return typeof carga.exp === 'number' && Number.isFinite(carga.exp) ? carga.exp : null;
  } catch {
    return null;
  }
}

// Verifica `exp` del tokenAcceso antes de construir y subir un FormData (asesor.md, T5.12).
// Si falta o vence en menos de 60 s, llama a renovarSesion() (una sola renovacion a la vez).
export async function asegurarTokenVigente(
  margenSegundos: number = MARGEN_RENOVACION_SEGUNDOS,
): Promise<void> {
  const token = almacenSesion.tokenAcceso();
  if (!token) {
    await renovarSesion();
    return;
  }
  const exp = vencimientoJwtSegundos(token);
  if (exp === null) return;
  if (exp - Date.now() / 1000 < margenSegundos) {
    await renovarSesion();
  }
}

// Ni «sin conexión» ni fallo del servidor: no se sabe qué pasó (D-140).
function tiempoAgotado(): ErrorApi {
  return new ErrorApi('TIEMPO_AGOTADO', 0, 'Tiempo agotado');
}

function errorCancelado(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

async function conLimite<T>(
  promesa: Promise<T>,
  milisegundos: number,
  alVencer: () => ErrorApi,
  cortar?: () => void,
): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const vencido = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => {
      // Primero se rechaza y después se aborta: gana el error del límite y no el del aborto.
      rechazar(alVencer());
      cortar?.();
    }, milisegundos);
  });
  try {
    return await Promise.race([promesa, vencido]);
  } finally {
    clearTimeout(temporizador);
  }
}

// Solo un rechazo de la API cierra la sesión (D-140). Agotar el tiempo, un 429, un 500 o un 403 sin
// código de la API (proxy, portal cautivo) no lo son.
function esRechazo(error: unknown): boolean {
  if (!(error instanceof ErrorApi)) return false;
  return error.codigo === 'AUTENTICACION_REQUERIDA' || error.codigo === 'DATOS_INVALIDOS';
}

interface Renovacion {
  marca: number;
  promesa?: Promise<boolean>;
}

let renovacionEnCurso: Renovacion | null = null;

// La respuesta solo cuenta si la sesión sigue siendo la que la pidió: si mientras tanto se cerró,
// se cambió de cuenta o se volvió a entrar, se descarta sin revivir ni borrar nada.
async function renovar(renovacion: Renovacion): Promise<boolean> {
  const tokenRenovacion = await almacenSesion.tokenRenovacion();
  if (!tokenRenovacion) return false;
  const mismaSesion = () => almacenSesion.marca() === renovacion.marca;
  if (!mismaSesion()) return false;
  const control = new AbortController();
  try {
    const respuesta = await conLimite(
      enviar<DatosRenovacion>('/autenticacion/renovar', {
        metodo: 'POST',
        cuerpo: { tokenRenovacion },
        senal: control.signal,
      }),
      LIMITE_RENOVACION_MS,
      tiempoAgotado,
      () => control.abort(),
    );
    if (!mismaSesion()) return false;
    // Un 200 sin tokens (portal cautivo, proxy) es un fallo pasajero, no un rechazo.
    if (!respuesta?.datos?.tokenRenovacion) throw new ErrorApi('INTERNO', 502, '');
    const guardado = almacenSesion.guardar(respuesta.datos);
    renovacion.marca = almacenSesion.marca();
    await guardado;
    return true;
  } catch (error) {
    if (!mismaSesion()) return false;
    if (!esRechazo(error)) throw error;
    const limpieza = almacenSesion.limpiar();
    renovacion.marca = almacenSesion.marca();
    await limpieza;
    alSesionInvalida?.();
    return false;
  }
}

// Una sola renovacion a la vez: si varias solicitudes encuentran el token vencido, esperan la misma.
// Devuelve false si la sesión terminó y lanza si no se pudo saber (red, tiempo, 429 o 500).
export function renovarSesion(): Promise<boolean> {
  let actual = renovacionEnCurso;
  if (!actual || actual.marca !== almacenSesion.marca()) {
    const nueva: Renovacion = { marca: almacenSesion.marca() };
    nueva.promesa = renovar(nueva).finally(() => {
      if (renovacionEnCurso === nueva) renovacionEnCurso = null;
    });
    renovacionEnCurso = actual = nueva;
  }
  return conLimite(actual.promesa!, LIMITE_ESPERA_RENOVACION_MS, tiempoAgotado);
}

// `sesion` es la que lanzó la petición: si ya se salió o entró otra cuenta, no se renueva ni se
// repite con el token de la nueva.
async function enviarRenovando<T>(
  ruta: string,
  opciones: OpcionesPedido,
  sesion: number,
): Promise<RespuestaExito<T>> {
  // Se entró con el perfil guardado y falta renovar: primero se renueva, así no sale ninguna
  // petición autenticada sin token (D-140).
  if (
    opciones.autenticado &&
    hayRenovacionPendiente() &&
    !almacenSesion.tokenAcceso() &&
    !(await renovarSesion())
  ) {
    throw new ErrorApi('TOKEN_VENCIDO', 401, 'Sesión terminada');
  }
  try {
    return await enviar<T>(ruta, opciones);
  } catch (error) {
    const vencido = error instanceof ErrorApi && error.codigo === 'TOKEN_VENCIDO';
    const otraSesion = () => almacenSesion.sesion() !== sesion;
    if (!opciones.autenticado || !vencido || otraSesion()) throw error;
    if (!(await renovarSesion()) || otraSesion()) throw error;
    return enviar<T>(ruta, opciones);
  }
}

// Pone el límite de la petición y lo une con la señal de quien la pide.
async function enviarConLimite<T>(
  ruta: string,
  opciones: OpcionesPedido,
  sesion: number,
): Promise<RespuestaExito<T>> {
  const lectura = (opciones.metodo ?? 'GET') === 'GET';
  const limite =
    opciones.cuerpo instanceof FormData
      ? LIMITE_SUBIDA_MS
      : lectura
        ? LIMITE_LECTURA_MS
        : LIMITE_GUARDADO_MS;
  // Al guardar no se puede afirmar que falló: puede haber llegado. Entrar, analizar con el asesor y
  // abrir la página de pago no guardan nada que la persona pueda perder.
  const incierto = !lectura && !/^\/autenticacion\/|\/asesor-estilo|\/anticipo$/.test(ruta);
  const control = new AbortController();
  const cancelar = () => control.abort();
  if (opciones.senal?.aborted) cancelar();
  else opciones.senal?.addEventListener('abort', cancelar);
  try {
    return await conLimite(
      enviarRenovando<T>(ruta, { ...opciones, senal: control.signal }, sesion),
      limite,
      () => (incierto ? new ErrorApi('SIN_CONFIRMACION', 0, 'Sin confirmación') : tiempoAgotado()),
      cancelar,
    );
  } finally {
    opciones.senal?.removeEventListener('abort', cancelar);
  }
}

export async function pedir<T>(
  ruta: string,
  opciones: OpcionesPedido = {},
): Promise<RespuestaExito<T>> {
  const sesion = almacenSesion.sesion();
  try {
    return await enviarConLimite<T>(ruta, opciones, sesion);
  } catch (error) {
    // D-05: solo AUTENTICACION_REQUERIDA en una solicitud autenticada borra la sesión local
    // (p. ej., usuario desactivado), también tras el reintento; la red o un 500 no la borran.
    const rechazada = error instanceof ErrorApi && error.codigo === 'AUTENTICACION_REQUERIDA';
    // Un rechazo que llega tarde de otra sesión no borra la actual.
    if (opciones.autenticado && rechazada && almacenSesion.sesion() === sesion) {
      await almacenSesion.limpiar();
      alSesionInvalida?.();
    }
    // D-53: TERMINOS_PENDIENTES no borra la sesion; avisa para redirigir a "Aceptar terminos".
    const terminosPendientes = error instanceof ErrorApi && error.codigo === 'TERMINOS_PENDIENTES';
    if (opciones.autenticado && terminosPendientes && !opciones.ignorarTerminosPendientes) {
      alTerminosPendientes?.();
    }
    // D-153 (T10.351): 404 en una ruta de barberia avisa para refrescar el perfil y salir limpio.
    if (
      opciones.autenticado &&
      error instanceof ErrorApi &&
      error.http === 404 &&
      error.codigo === 'NO_ENCONTRADO' &&
      almacenSesion.sesion() === sesion
    ) {
      const coincidencia = PATRON_BARBERIA_ACTIVA.exec(ruta);
      if (coincidencia?.[1]) {
        alBarberiaNoEncontrada?.(coincidencia[1].toLowerCase());
      }
    }
    throw error;
  }
}
