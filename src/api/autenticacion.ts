// Endpoints de autenticacion (DERCAS §10.2, D-17, D-18, D-40). El registro, el inicio de sesión y la
// recuperación de la clave pasan por Firebase (src/firebase/acceso.ts); la API solo canjea el ID token.
import { pedir } from './cliente';
import type { DatosSesionFirebase, EntradaCanjeFirebase, PerfilUsuario } from './contrato';

// D-40: 200 con los tokens de la API; CORREO_NO_VERIFICADO 403, CORREO_REGISTRADO 409,
// AUTENTICACION_REQUERIDA 401 y DEMASIADAS_SOLICITUDES 429.
export async function canjearFirebase(entrada: EntradaCanjeFirebase): Promise<DatosSesionFirebase> {
  const { datos } = await pedir<DatosSesionFirebase>('/autenticacion/firebase', {
    metodo: 'POST',
    cuerpo: entrada,
  });
  return datos;
}

// D-81: solicita a la API el correo propio de verificacion con enlace hacia /accion-cuenta.
export async function solicitarCorreoVerificacion(idToken: string): Promise<void> {
  await pedir<void>('/autenticacion/correo-verificacion', {
    metodo: 'POST',
    cuerpo: { idToken },
  });
}

// AUT-07, D-81: solicita a la API el correo propio de recuperacion (202 neutro).
export async function solicitarRecuperacionClave(correo: string): Promise<void> {
  await pedir<{ enviado: true }>('/autenticacion/recuperar-clave', {
    metodo: 'POST',
    cuerpo: { correo },
  });
}

export async function cerrarSesion(tokenRenovacion: string): Promise<void> {
  await pedir<void>('/autenticacion/cerrar-sesion', {
    metodo: 'POST',
    cuerpo: { tokenRenovacion },
    autenticado: true,
  });
}

// D-149 (T10.334): tras cambiar la contraseña, revoca todas las demas sesiones y borra los push.
export async function cerrarOtrasSesiones(idToken: string): Promise<void> {
  await pedir<void>('/usuarios/yo/sesiones/cerrar-otras', {
    metodo: 'POST',
    cuerpo: { idToken },
    autenticado: true,
  });
}

export async function consultarPerfil(): Promise<PerfilUsuario> {
  const { datos } = await pedir<PerfilUsuario>('/usuarios/yo', { autenticado: true });
  return datos;
}
