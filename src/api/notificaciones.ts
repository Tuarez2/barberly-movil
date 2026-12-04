// Token push del dispositivo (NOT-03, D-30, T2.14). El contrato no define estos cuerpos: tipos locales.
import { pedir } from './cliente';

export type PlataformaPush = 'ANDROID' | 'IOS';

export interface EntradaTokenPush {
  token: string;
  plataforma: PlataformaPush;
}

// 204: upsert por token; se llama al entrar y en cada apertura con sesión vigente.
// D-53: si la API responde 403 TERMINOS_PENDIENTES, se ignora en silencio sin disparar redireccion.
export async function registrarTokenPush(entrada: EntradaTokenPush): Promise<void> {
  await pedir<void>('/usuarios/yo/token-push', {
    metodo: 'PUT',
    cuerpo: entrada,
    autenticado: true,
    ignorarTerminosPendientes: true,
  });
}

// 204 también si el token no existe o es de otro usuario; se llama antes de cerrar sesión.
export async function borrarTokenPush(token: string): Promise<void> {
  await pedir<void>('/usuarios/yo/token-push', {
    metodo: 'DELETE',
    cuerpo: { token },
    autenticado: true,
  });
}
