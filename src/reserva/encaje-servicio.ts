// D-143 (T10.310): si el servicio nuevo dura más, ¿cabe a la misma hora? Solo para avisar antes de
// confirmar; quien decide es el servidor, y al cambiar de servicio no exige las reglas de reserva
// (RN-06, RN-07) que la disponibilidad sí aplica. Ante cualquier duda (sin datos, consulta fallida o
// cita fuera de esa ventana) no se afirma nada.
import { useState } from 'react';

import { useBarberia } from '@/api/barberias';
import type { ServicioBarberia } from '@/api/contrato';
import { useDisponibilidad } from '@/api/disponibilidad';
import { fechaLocal } from '@/utilidades/fechas';

export type Encaje = 'no-cabe' | 'cruce' | null;

// Holgura sobre la anticipación mínima: el reloj del teléfono puede no coincidir con el del servidor.
const MARGEN_MS = 5 * 60_000;
const MINUTO_MS = 60_000;
const DIA_MS = 24 * 60 * MINUTO_MS;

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
  const barberia = useBarberia(barberiaId, { activa: activo, reintentar: false });
  // Las reglas guardadas pueden ser viejas: se esperan las frescas.
  const reglas = barberia.isFetching || barberia.isError ? undefined : barberia.data?.reglas;
  const fecha = fechaLocal(new Date(iniciaEn), zona);
  const desdeMs = reglas ? reglas.minutosMinAnticipacion * MINUTO_MS + MARGEN_MS : 0;
  const consultable =
    masLargo &&
    reglas !== undefined &&
    Date.parse(iniciaEn) - ahora >= desdeMs &&
    fecha <= fechaLocal(new Date(ahora + reglas.diasMaxAnticipacion * DIA_MS), zona);
  const disponibilidad = useDisponibilidad(
    barberiaId,
    consultable && servicio
      ? {
          servicioId: servicio.id,
          barberoId,
          fecha,
          excluirCitaId: citaId,
          considerarMisCitas: true,
        }
      : null,
    { reintentar: false },
  );
  const comprobando =
    (masLargo && barberia.isFetching) || (consultable && disponibilidad.isFetching);
  // La anticipación se mide contra la hora de la respuesta, no la de abrir la hoja.
  if (
    comprobando ||
    !consultable ||
    disponibilidad.isError ||
    !disponibilidad.data ||
    Date.parse(iniciaEn) - disponibilidad.dataUpdatedAt < desdeMs
  ) {
    return { comprobando, encaje: null };
  }
  const horario = disponibilidad.data.horarios.find(
    (otro) => Date.parse(otro.iniciaEn) === Date.parse(iniciaEn),
  );
  if (!horario) return { comprobando, encaje: 'no-cabe' };
  return { comprobando, encaje: horario.cruzaConTuCita ? 'cruce' : null };
}
