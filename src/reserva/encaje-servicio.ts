// D-143 (T10.310): si el servicio nuevo dura más, ¿cabe a la misma hora? Solo para avisar antes de
// confirmar; quien decide es el servidor. Ante cualquier duda (sin datos, consulta fallida o cita
// dentro de la anticipación mínima) no se afirma nada.
import { useState } from 'react';

import { useBarberia } from '@/api/barberias';
import type { ServicioBarberia } from '@/api/contrato';
import { useDisponibilidad } from '@/api/disponibilidad';
import { fechaLocal } from '@/utilidades/fechas';

export type Encaje = 'no-cabe' | 'cruce' | null;

export function useEncajeServicio({
  activo,
  barberiaId,
  barberoId,
  citaId,
  iniciaEn,
  zona,
  duracionActual,
  servicio,
}: {
  // Solo el cliente.
  activo: boolean;
  barberiaId: string;
  barberoId: string;
  citaId: string;
  iniciaEn: string;
  zona: string;
  duracionActual: number;
  servicio: ServicioBarberia | undefined;
}): { comprobando: boolean; encaje: Encaje } {
  const [ahora] = useState(() => Date.now());
  const masLargo = activo && Boolean(servicio && servicio.duracionMinutos > duracionActual);
  const barberia = useBarberia(barberiaId, { activa: activo });
  const anticipacion = barberia.data?.reglas?.minutosMinAnticipacion;
  const consultable =
    masLargo && anticipacion !== undefined && Date.parse(iniciaEn) - ahora >= anticipacion * 60_000;
  const disponibilidad = useDisponibilidad(
    barberiaId,
    consultable && servicio
      ? {
          servicioId: servicio.id,
          barberoId,
          fecha: fechaLocal(new Date(iniciaEn), zona),
          excluirCitaId: citaId,
          considerarMisCitas: true,
        }
      : null,
    { reintentar: false },
  );
  const comprobando =
    (masLargo && anticipacion === undefined && barberia.isFetching) ||
    (consultable && disponibilidad.isFetching);
  if (comprobando || !consultable || disponibilidad.isError || !disponibilidad.data) {
    return { comprobando, encaje: null };
  }
  const horario = disponibilidad.data.horarios.find(
    (otro) => Date.parse(otro.iniciaEn) === Date.parse(iniciaEn),
  );
  if (!horario) return { comprobando, encaje: 'no-cabe' };
  return { comprobando, encaje: horario.cruzaConTuCita ? 'cruce' : null };
}
