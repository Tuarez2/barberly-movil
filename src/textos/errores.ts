// Codigo de error de la API → texto para la persona (docs/errores.md, identidad visual §7).
// Nunca se muestra el mensaje crudo del servidor ni el stack.
import { ErrorApi } from '@/api/cliente';

const MENSAJES: Record<string, string> = {
  SIN_CONEXION: 'No hay conexión. Revisa tu internet e intenta de nuevo.',
  TIEMPO_AGOTADO: 'El servidor tardó demasiado en responder. Intenta de nuevo.',
  SIN_CONFIRMACION: 'No pudimos confirmarlo; puede que sí se haya guardado.',
  DATOS_INVALIDOS: 'Revisa los datos marcados.',
  AUTENTICACION_REQUERIDA: 'Tu sesión terminó. Inicia sesión de nuevo.',
  TOKEN_VENCIDO: 'Tu sesión terminó. Inicia sesión de nuevo.',
  PLAN_PRO_REQUERIDO: 'Esta opción no está disponible en esta barbería.',
  LIMITE_BARBEROS: 'La barbería alcanzó su límite de barberos activos.',
  ACCESO_DENEGADO: 'No tienes permiso para hacer esto.',
  TERMINOS_PENDIENTES:
    'Debes aceptar los Términos de uso y la Política de privacidad vigentes para continuar.',
  NO_ENCONTRADO: 'No encontramos lo que buscabas.',
  CORREO_REGISTRADO: 'Ya existe una cuenta con ese correo. Inicia sesión.',
  CORREO_NO_CAMBIABLE: 'El correo de esta cuenta no se puede cambiar desde aquí.',
  ACCESO_NO_DISPONIBLE: 'No pudimos consultar cómo entra tu cuenta. Inténtalo de nuevo.',
  DEMASIADAS_SOLICITUDES: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
  HORARIO_OCUPADO: 'Ese horario ya fue tomado. Elige otro.',
  BLOQUEO_REPETIDO: 'Ya tienes bloqueado ese horario.',
  // Reserva (T3.8): docs/errores.md.
  HORARIO_PASADO: 'Ese horario ya pasó. Elige otro.',
  ANTICIPACION_INSUFICIENTE: 'Ese horario está muy cerca. Elige uno con más anticipación.',
  FECHA_DEMASIADO_LEJANA: 'Esa fecha está muy lejos para reservar. Elige una más cercana.',
  FUERA_DE_HORARIO: 'La barbería no atiende a esa hora. Elige otro horario.',
  BARBERO_NO_DISPONIBLE: 'El barbero no atiende en ese horario. Elige otro.',
  CRUCE_DEL_CLIENTE: 'Ya tienes una cita a esa hora. Elige otro horario.',
  TELEFONO_REQUERIDO: 'Agrega tu teléfono para confirmar la cita.',
  LIMITE_DE_CITAS: 'Ya tienes el máximo de citas activas. Cancela una para reservar otra.',
  RECURSO_INACTIVO: 'Este servicio o barbero ya no está disponible.',
  SERVICIO_NO_OFRECIDO: 'Ese barbero no ofrece este servicio.',
  // Cancelar (T3.9, RES-10, RN-13, RN-16): docs/errores.md.
  CANCELACION_TARDIA: 'Ya pasó el límite para cancelar. Llama a la barbería.',
  // Lista de espera (T4.13, NOT-04, D-52): docs/errores.md.
  HAY_HORARIOS_DISPONIBLES: 'Ya hay horarios libres este día. Actualiza y elige uno.',
  LIMITE_LISTA_ESPERA:
    'Ya estás en el máximo de 5 listas de espera. Sal de una para apuntarte a otra.',
  LIMITE_PORTAFOLIO:
    'Ya alcanzaste el límite de 30 fotos en tu portafolio. Borra alguna para subir otra.',
  TRANSICION_INVALIDA: 'Esta cita ya cambió de estado y no se puede cancelar.',
  // Asesor de estilo (T5.4, IA-02, IA-03, CU-16): docs/errores.md.
  CONSENTIMIENTO_IA_REQUERIDO: 'Para usar el asesor, primero acepta que una IA analice tu foto.',
  IMAGEN_NO_VALIDA: 'No vimos un solo rostro claro. Prueba con otra foto, con buena luz.',
  LIMITE_IA_ALCANZADO: 'Usaste tus consultas de este mes. Se renuevan el 1 del próximo mes.',
  IA_NO_DISPONIBLE: 'El asesor no responde. Intenta de nuevo en un momento.',
  INTERNO: 'Algo salió mal de nuestro lado. Intenta de nuevo.',
  // Acceso con Firebase (D-40): códigos de Firebase Authentication y de Google Sign-In.
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
  'auth/weak-password': 'Usa una contraseña más segura: mínimo 8 caracteres, con letras y números.',
  'auth/invalid-email': 'Escribe un correo válido.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Revisa tu internet e intenta de nuevo.',
  'auth/user-disabled': 'No pudimos iniciar tu sesión. Escríbenos si el problema sigue.',
  'auth/requires-recent-login': 'Tu sesión de seguridad venció. Vuelve a confirmar tu identidad.',
  'google/cancelado': 'Cancelaste el acceso con Google. Puedes intentarlo cuando quieras.',
  'google/no-disponible': 'Continuar con Google no está disponible en esta versión de la app.',
  'google/sin-play-services': 'Para continuar con Google, actualiza Google Play Services.',
  'acceso/sin-usuario': 'Tu intento de acceso venció. Inicia sesión de nuevo.',
  // Eliminación de cuenta (E4B.E, D-56, RN-CTA-B, RN-CTA-C).
  REAUTENTICACION_REQUERIDA:
    'Tu confirmación venció. Vuelve a confirmar tu identidad e intenta de nuevo.',
  PROPIETARIO_CON_BARBERIA_ACTIVA:
    'Eres propietario activo de una barbería activa. Ciérrala o transfiere su propiedad desde Barbería en el panel web antes de eliminar tu cuenta.',
  BARBERIA_CON_PENDIENTES:
    'Hay citas vigentes, devoluciones o pagos pendientes que impiden completar esta acción.',
  PLAZO_REAPERTURA_VENCIDO: 'Ya venció el plazo de 90 días para reabrir esta barbería.',
  TRANSFERENCIA_PENDIENTE: 'Ya existe una solicitud de transferencia pendiente para esta barbería.',
  CUENTA_BARBERO_CON_CITAS:
    'Tienes citas futuras como barbero. Cancélalas o coordina con tu barbería antes de eliminar tu cuenta.',
  // Pausar barbería y cambiar servicio (E4D.H, D-83, RN-PAU-A, RN-CS-B).
  BARBERIA_PAUSADA: 'Esta barbería está cerrada temporalmente y no recibe citas nuevas.',
  ANTICIPO_VENCIDO: 'Terminó el plazo para pagar. Elige otro horario.',
  ANTICIPO_NO_DISPONIBLE: 'El pago en línea no está disponible. Inténtalo de nuevo.',
  ANTICIPO_SUPERA_PRECIO: 'El anticipo que pagaste supera el precio del nuevo servicio.',
  // Reseñas (E4B.F, D-57, RN-RES-A a RN-RES-C).
  RESENA_YA_EXISTE: 'Ya dejaste una reseña para esta cita.',
  PLAZO_RESENA_VENCIDO: 'Ya pasaron los 30 días para calificar esta visita.',
  PLAZO_EDICION_RESENA_VENCIDO: 'Ya pasaron los 7 días para editar esta reseña.',
  RESENA_YA_REPORTADA: 'Esta reseña ya fue reportada.',
};

// Canje del ID token (POST /autenticacion/firebase, D-40): los códigos dicen otra cosa que en el
// resto de la app.
export const MENSAJES_ACCESO: Record<string, string> = {
  CORREO_REGISTRADO:
    'Ese correo ya está vinculado a otra cuenta. Entra con el método que usaste la primera vez.',
  AUTENTICACION_REQUERIDA: 'No pudimos confirmar tu acceso. Inicia sesión de nuevo.',
};

// Firebase y Google Sign-In marcan sus errores con `code`.
function codigoDe(error: unknown): string | undefined {
  if (error instanceof ErrorApi) return error.codigo;
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

// Demasiados intentos en Firebase o en el canje: la pantalla muestra el aviso de espera (67:251).
export function esDemasiadosIntentos(error: unknown): boolean {
  const codigo = codigoDe(error);
  return codigo === 'auth/too-many-requests' || codigo === 'DEMASIADAS_SOLICITUDES';
}

export function esCodigo(error: unknown, ...codigos: string[]): boolean {
  const codigo = codigoDe(error);
  return codigo !== undefined && codigos.includes(codigo);
}

// Detalle y cancelación de una cita (GET /citas/:id y PATCH /citas/:id/cancelar): NO_ENCONTRADO
// dice qué no se encontró (cita inexistente o de otra cuenta, PO-06).
export const MENSAJES_CITA: Record<string, string> = {
  NO_ENCONTRADO: 'No encontramos esta cita. Puede que ya no exista o que no sea de tu cuenta.',
};

const GENERICO = 'No pudimos completar la acción. Intenta de nuevo.';

// `propios` reemplaza el texto de algunos códigos en una pantalla (por ejemplo, MENSAJES_CITA).
export function mensajeDeError(error: unknown, propios?: Record<string, string>): string {
  const codigo = codigoDe(error);
  if (codigo === undefined) return GENERICO;
  const propio = propios && Object.hasOwn(propios, codigo) ? propios[codigo] : undefined;
  const general = Object.hasOwn(MENSAJES, codigo) ? MENSAJES[codigo] : undefined;
  return propio ?? general ?? GENERICO;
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
