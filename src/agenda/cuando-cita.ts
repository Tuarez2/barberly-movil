import type { CitaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

// "Mar 24 nov · 17:00", en la zona de la barbería.
export function cuandoCita(cita: Pick<CitaAgenda, 'iniciaEn'>, zona: string): string {
  const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
  return textos.citasSinCerrar.cuando(
    textos.reserva.exito.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
    horaLocal(cita.iniciaEn, zona),
  );
}
