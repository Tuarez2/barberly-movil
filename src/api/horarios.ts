// Horarios del barbero y horario general (ADM-06, RN-05, RN-24, D-31, D-44; administracion.md).
// GET /barberias/:id/horarios devuelve para un barbero el horario general (barberoId nulo) y el
// suyo. PUT /barberias/:id/horarios con barberoId reemplaza todo su horario y devuelve las citas
// futuras afectadas sin cancelarlas.
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { claveBarberia } from './barberias';
import { pedir } from './cliente';
import type { CitaAfectada, DiaHorario, HorarioAtencion, HorariosActualizados } from './contrato';

export function claveHorarios(barberiaId: string) {
  return [...claveBarberia(barberiaId), 'horarios'] as const;
}

export function claveResultadoHorario(barberiaId: string) {
  return [...claveBarberia(barberiaId), 'horarios', 'resultado'] as const;
}

const claveAgendaBarberia = (barberiaId: string) =>
  [...claveBarberia(barberiaId), 'agenda'] as const;

export interface ResultadoGuardadoHorario {
  diaNombre: string;
  citasAfectadas: CitaAfectada[];
}

export async function consultarHorarios(barberiaId: string): Promise<HorarioAtencion[]> {
  const { datos } = await pedir<HorarioAtencion[]>(
    `/barberias/${encodeURIComponent(barberiaId)}/horarios`,
    { autenticado: true },
  );
  return datos;
}

export async function guardarHorarioBarbero(
  barberiaId: string,
  barberoId: string,
  horarios: DiaHorario[],
): Promise<HorariosActualizados> {
  const { datos } = await pedir<HorariosActualizados>(
    `/barberias/${encodeURIComponent(barberiaId)}/horarios`,
    {
      metodo: 'PUT',
      cuerpo: { barberoId, horarios },
      autenticado: true,
    },
  );
  return datos;
}

export function useHorariosBarbero(barberiaId: string, habilitado = true) {
  return useQuery({
    queryKey: claveHorarios(barberiaId),
    queryFn: () => consultarHorarios(barberiaId),
    enabled: habilitado,
  });
}

// Lee el último resultado guardado en memoria (día guardado y citas afectadas, RN-24); no pide API.
export function useResultadoHorario(barberiaId: string) {
  return useQuery<ResultadoGuardadoHorario | null>({
    queryKey: claveResultadoHorario(barberiaId),
    queryFn: skipToken,
    staleTime: Infinity,
  });
}

export function useGuardarHorarioBarbero(barberiaId: string, barberoId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({ horarios }: { horarios: DiaHorario[]; diaNombre: string }) =>
      guardarHorarioBarbero(barberiaId, barberoId, horarios),
    onSuccess: (datos, variables) => {
      clienteConsultas.setQueryData<ResultadoGuardadoHorario>(claveResultadoHorario(barberiaId), {
        diaNombre: variables.diaNombre,
        citasAfectadas: datos.citasAfectadas,
      });
      void clienteConsultas.invalidateQueries({ queryKey: claveHorarios(barberiaId) });
      void clienteConsultas.invalidateQueries({ queryKey: claveAgendaBarberia(barberiaId) });
    },
  });
}
