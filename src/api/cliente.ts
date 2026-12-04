// Cliente HTTP unico de la app (skill expo-pantallas): agrega Authorization y, ante un token de acceso
// vencido, renueva la sesion una sola vez y repite la solicitud (AUT-04, D-02, D-17).
import { almacenSesion } from './almacen-sesion';
import type { DatosRenovacion, RespuestaError, RespuestaExito } from './contrato';

// Se lee al usar: Expo la inserta al compilar y las pruebas la fijan en configurar-jest.js.
export function urlApi(): string | undefined {
  return process.env.EXPO_PUBLIC_URL_API;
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
    respuesta = await fetch(`${base}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: multipart
        ? (opciones.cuerpo as FormData)
        : opciones.cuerpo === undefined
          ? undefined
          : JSON.stringify(opciones.cuerpo),
    });
  } catch {
    throw new ErrorApi('SIN_CONEXION', 0, 'Sin conexión');
  }
  if (respuesta.status === 204) return { datos: undefined as T };

  const cuerpo: unknown = await respuesta.json().catch(() => null);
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
