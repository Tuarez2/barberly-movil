// Como entra la cuenta y cambio de correo (D-139, AUT-05). La app no guarda sesion de Firebase, asi
// que se pregunta a la API al abrir las pantallas que lo necesitan.
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { CLAVE_PERFIL } from './claves-sesion';
import { pedir } from './cliente';
import type {
  DatosCambioCorreoSolicitado,
  DatosCorreoConfirmado,
  EntradaCambioCorreo,
  MetodosAcceso,
} from './contrato';

export const CLAVE_METODOS_ACCESO = ['metodos-acceso'] as const;

export async function consultarMetodosAcceso(): Promise<MetodosAcceso> {
  const { datos } = await pedir<MetodosAcceso>('/usuarios/yo/metodos-acceso', {
    autenticado: true,
  });
  return datos;
}

export async function pedirCambioCorreo(
  entrada: EntradaCambioCorreo,
): Promise<DatosCambioCorreoSolicitado> {
  const { datos } = await pedir<DatosCambioCorreoSolicitado>('/usuarios/yo/correo', {
    metodo: 'POST',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

export async function confirmarCorreo(): Promise<DatosCorreoConfirmado> {
  const { datos } = await pedir<DatosCorreoConfirmado>('/usuarios/yo/correo/confirmar', {
    metodo: 'POST',
    autenticado: true,
  });
  return datos;
}

// Si Firebase ya tiene otro correo verificado, se pone al dia y se refresca el perfil antes de que
// una pantalla pida la contraseña con el correo viejo.
export function useMetodosAcceso() {
  const cliente = useQueryClient();
  return useQuery({
    queryKey: CLAVE_METODOS_ACCESO,
    queryFn: async () => {
      const metodos = await consultarMetodosAcceso();
      if (!metodos.correoPorConfirmar) return { ...metodos, correoOcupado: false };
      const { resultado } = await confirmarCorreo();
      await cliente.refetchQueries({ queryKey: CLAVE_PERFIL }, { throwOnError: true });
      return { ...metodos, correoOcupado: resultado === 'OCUPADO' };
    },
    // Sin conexion tambien falla (no queda en pausa) y sin reintentos solos: la pantalla ofrece
    // «Reintentar».
    networkMode: 'always',
    retry: false,
    refetchOnMount: 'always',
  });
}
