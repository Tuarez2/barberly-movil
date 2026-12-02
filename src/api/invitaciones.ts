// Invitaciones del usuario autenticado (ADM-04, CU-20, D-06, D-44; autenticacion.md).
// GET /invitaciones/mias y PATCH /invitaciones/:id ({ respuesta: "ACEPTAR" | "RECHAZAR" }).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { ErrorApi, pedir } from './cliente';
import type { Invitacion, InvitacionRespondida, RespuestaInvitacion } from './contrato';

export const CLAVE_INVITACIONES = ['invitaciones', 'mias'] as const;

export async function listarMisInvitaciones(): Promise<Invitacion[]> {
  const { datos } = await pedir<Invitacion[]>('/invitaciones/mias', { autenticado: true });
  return datos;
}

export async function responderInvitacion(
  id: string,
  respuesta: RespuestaInvitacion,
): Promise<InvitacionRespondida> {
  const { datos } = await pedir<InvitacionRespondida>(`/invitaciones/${encodeURIComponent(id)}`, {
    metodo: 'PATCH',
    cuerpo: { respuesta },
    autenticado: true,
  });
  return datos;
}

export function useMisInvitaciones() {
  return useQuery({
    queryKey: CLAVE_INVITACIONES,
    queryFn: listarMisInvitaciones,
  });
}

// Al aceptar se invalida GET /usuarios/yo para que la sesión muestre la membresía de barbero y su
// permiso `puedeEditarHorario` (CU-20, D-44).
export function useResponderInvitacion() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({ id, respuesta }: { id: string; respuesta: RespuestaInvitacion }) =>
      responderInvitacion(id, respuesta),
    onSuccess: async (_datos, variables) => {
      clienteConsultas.setQueryData<Invitacion[]>(CLAVE_INVITACIONES, (actual) =>
        actual ? actual.filter((invitacion) => invitacion.id !== variables.id) : actual,
      );
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_INVITACIONES });
      if (variables.respuesta === 'ACEPTAR') {
        await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      }
    },
    onError: async (error) => {
      // D-06: si el propietario canceló la invitación o ya se respondió, se refresca la lista.
      if (error instanceof ErrorApi && error.codigo === 'NO_ENCONTRADO') {
        await clienteConsultas.invalidateQueries({ queryKey: CLAVE_INVITACIONES });
      }
    },
  });
}
