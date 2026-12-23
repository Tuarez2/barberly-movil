// Cliente HTTP unico de la app (skill expo-pantallas): agrega Authorization y, ante un token de acceso
// vencido, renueva la sesion una sola vez y repite la solicitud (AUT-04, D-02, D-17).
import { almacenSesion } from './almacen-sesion';
import { reportarSinConexion } from './conexion';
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

// El proveedor de sesion se entera cuando la renovacion falla y vuelve a la Bienvenida.
export function escucharSesionInvalida(funcion: (() => void) | undefined): void {
  alSesionInvalida = funcion;
}

// D-53, RN-CTA-A: el proveedor de sesion recarga el perfil ante TERMINOS_PENDIENTES (403) para que
// las guardias lleven a "Aceptar terminos" sin mostrar el error ni borrar la sesion.
export function escucharTerminosPendientes(funcion: (() => void) | undefined): void {
  alTerminosPendientes = funcion;
}

async function enviar<T>(ruta: string, opciones: OpcionesPedido): Promise<RespuestaExito<T>> {
  const base = urlApi();
  if (!base) throw new Error('Falta EXPO_PUBLIC_URL_API');

  // Un FormData (multipart, p. ej. la foto del asesor) lleva su propio Content-Type con el límite.
  const multipart = opciones.cuerpo instanceof FormData;
  const cabeceras: Record<string, string> = multipart ? {} : { 'Content-Type': 'application/json' };
  const token = almacenSesion.tokenAcceso();
  if (opciones.autenticado && token) cabeceras.Authorization = `Bearer ${token}`;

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
    reportarSinConexion();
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

let renovacionEnCurso: Promise<boolean> | null = null;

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

// Una sola renovacion a la vez: si varias solicitudes encuentran el token vencido, esperan la misma.
export function renovarSesion(): Promise<boolean> {
  renovacionEnCurso ??= (async () => {
    try {
      const tokenRenovacion = await almacenSesion.tokenRenovacion();
      if (!tokenRenovacion) return false;
      const { datos } = await enviar<DatosRenovacion>('/autenticacion/renovar', {
        metodo: 'POST',
        cuerpo: { tokenRenovacion },
      });
      await almacenSesion.guardar(datos);
      return true;
    } catch (error) {
      // Sin conexion no se borra la sesion: se reintenta mas tarde.
      if (error instanceof ErrorApi && error.codigo === 'SIN_CONEXION') throw error;
      await almacenSesion.limpiar();
      alSesionInvalida?.();
      return false;
    } finally {
      renovacionEnCurso = null;
    }
  })();
  return renovacionEnCurso;
}

async function enviarRenovando<T>(
  ruta: string,
  opciones: OpcionesPedido,
): Promise<RespuestaExito<T>> {
  try {
    return await enviar<T>(ruta, opciones);
  } catch (error) {
    const vencido = error instanceof ErrorApi && error.codigo === 'TOKEN_VENCIDO';
    if (!opciones.autenticado || !vencido) throw error;
    if (!(await renovarSesion())) throw error;
    return enviar<T>(ruta, opciones);
  }
}

export async function pedir<T>(
  ruta: string,
  opciones: OpcionesPedido = {},
): Promise<RespuestaExito<T>> {
  try {
    return await enviarRenovando<T>(ruta, opciones);
  } catch (error) {
    // D-05: solo AUTENTICACION_REQUERIDA en una solicitud autenticada borra la sesión local
    // (p. ej., usuario desactivado), también tras el reintento; la red o un 500 no la borran.
    const rechazada = error instanceof ErrorApi && error.codigo === 'AUTENTICACION_REQUERIDA';
    if (opciones.autenticado && rechazada) {
      await almacenSesion.limpiar();
      alSesionInvalida?.();
    }
    // D-53: TERMINOS_PENDIENTES no borra la sesion; avisa para redirigir a "Aceptar terminos".
    const terminosPendientes = error instanceof ErrorApi && error.codigo === 'TERMINOS_PENDIENTES';
    if (opciones.autenticado && terminosPendientes && !opciones.ignorarTerminosPendientes) {
      alTerminosPendientes?.();
    }
    throw error;
  }
}
