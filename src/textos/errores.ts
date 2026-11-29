// Codigo de error de la API → texto para la persona (docs/errores.md, identidad visual §7).
// Nunca se muestra el mensaje crudo del servidor ni el stack.
import { ErrorApi } from '@/api/cliente';

const MENSAJES: Record<string, string> = {
  SIN_CONEXION: 'No hay conexión. Revisa tu internet e intenta de nuevo.',
  DATOS_INVALIDOS: 'Revisa los datos marcados.',
  AUTENTICACION_REQUERIDA: 'Tu sesión terminó. Inicia sesión de nuevo.',
  TOKEN_VENCIDO: 'Tu sesión terminó. Inicia sesión de nuevo.',
  ACCESO_DENEGADO: 'No tienes permiso para hacer esto.',
  NO_ENCONTRADO: 'No encontramos lo que buscabas.',
  CORREO_REGISTRADO: 'Ya existe una cuenta con ese correo. Inicia sesión.',
  CREDENCIALES_INVALIDAS: 'Correo o contraseña incorrectos.',
  CODIGO_INVALIDO: 'El código no es válido o ya venció. Revísalo o pide otro.',
  DEMASIADAS_SOLICITUDES: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
  HORARIO_OCUPADO: 'Ese horario ya fue tomado. Elige otro.',
  // Reserva (T3.8): docs/errores.md.
  HORARIO_PASADO: 'Ese horario ya pasó. Elige otro.',
  ANTICIPACION_INSUFICIENTE: 'Ese horario está muy cerca. Elige uno con más anticipación.',
  FECHA_DEMASIADO_LEJANA: 'Esa fecha está muy lejos para reservar. Elige una más cercana.',
  FUERA_DE_HORARIO: 'La barbería no atiende a esa hora. Elige otro horario.',
  BARBERO_NO_DISPONIBLE: 'El barbero no atiende en ese horario. Elige otro.',
  CRUCE_DEL_CLIENTE: 'Ya tienes una cita a esa hora. Elige otro horario.',
  LIMITE_DE_CITAS: 'Ya tienes el máximo de citas activas. Cancela una para reservar otra.',
  RECURSO_INACTIVO: 'Este servicio o barbero ya no está disponible.',
  SERVICIO_NO_OFRECIDO: 'Ese barbero no ofrece este servicio.',
  // Cancelar (T3.9, RES-10, RN-13, RN-16): docs/errores.md.
  CANCELACION_TARDIA: 'Ya pasó el límite para cancelar. Llama a la barbería.',
  TRANSICION_INVALIDA: 'Esta cita ya cambió de estado y no se puede cancelar.',
  // Asesor de estilo (T5.4, IA-02, IA-03, CU-16): docs/errores.md.
  CONSENTIMIENTO_IA_REQUERIDO: 'Para usar el asesor, primero acepta que una IA analice tu foto.',
  IMAGEN_NO_VALIDA: 'No vimos un solo rostro claro. Prueba con otra foto, con buena luz.',
  LIMITE_IA_ALCANZADO: 'Usaste tus consultas de hoy. Vuelve mañana.',
  IA_NO_DISPONIBLE: 'El asesor no responde. Intenta de nuevo en un momento.',
  INTERNO: 'Algo salió mal de nuestro lado. Intenta de nuevo.',
};

// Detalle y cancelación de una cita (GET /citas/:id y PATCH /citas/:id/cancelar): NO_ENCONTRADO
// dice qué no se encontró (cita inexistente o de otra cuenta, PO-06).
export const MENSAJES_CITA: Record<string, string> = {
  NO_ENCONTRADO: 'No encontramos esta cita. Puede que ya no exista o que no sea de tu cuenta.',
};

const GENERICO = 'No pudimos completar la acción. Intenta de nuevo.';

// `propios` reemplaza el texto de algunos códigos en una pantalla (por ejemplo, MENSAJES_CITA).
export function mensajeDeError(error: unknown, propios?: Record<string, string>): string {
  if (error instanceof ErrorApi) {
    return propios?.[error.codigo] ?? MENSAJES[error.codigo] ?? GENERICO;
  }
  return GENERICO;
}

// DATOS_INVALIDOS trae { campo, mensaje } por cada problema (validar.ts de la API).
export function erroresPorCampo(error: unknown): Record<string, string> {
  if (!(error instanceof ErrorApi) || error.codigo !== 'DATOS_INVALIDOS') return {};
  if (!Array.isArray(error.detalles)) return {};
  const resultado: Record<string, string> = {};
  for (const detalle of error.detalles as { campo?: unknown; mensaje?: unknown }[]) {
    if (typeof detalle.campo === 'string' && typeof detalle.mensaje === 'string') {
      resultado[detalle.campo] ??= detalle.mensaje;
    }
  }
  return resultado;
}
