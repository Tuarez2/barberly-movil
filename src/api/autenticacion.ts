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

export async function cerrarSesion(tokenRenovacion: string): Promise<void> {
  await pedir<void>('/autenticacion/cerrar-sesion', {
    metodo: 'POST',
    cuerpo: { tokenRenovacion },
    autenticado: true,
  });
}

export async function consultarPerfil(): Promise<PerfilUsuario> {
  const { datos } = await pedir<PerfilUsuario>('/usuarios/yo', { autenticado: true });
  return datos;
}
