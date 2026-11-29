// Perfil del usuario autenticado (DERCAS §10.2, AUT-05, D-40). Cambiar la contraseña se retiró con
// D-40: la contraseña vive en Firebase.
import { pedir } from './cliente';
import type { EntradaEdicionPerfil, UsuarioSesion } from './contrato';

// AUT-05: responde los datos de la cuenta; el correo no cambia en el MVP. También completa el
// perfil de una cuenta creada con Firebase (D-40).
export async function editarPerfil(entrada: EntradaEdicionPerfil): Promise<UsuarioSesion> {
  const { datos } = await pedir<UsuarioSesion>('/usuarios/yo', {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}
