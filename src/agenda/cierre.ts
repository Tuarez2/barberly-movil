import type { CitaAgenda, DiaAgenda } from '@/api/contrato';

import { esActiva, minutosDeHora, minutosEnDia } from './agenda';

// D-104: con citas en el día, el cierre empieza en el último de dos momentos: el fin de la jornada
// y el fin de la última cita activa. Sin citas se queda el estado vacío. Sin jornada manda solo la
// última cita activa. `citas` son las visibles del día (sin canceladas).
export function cierreIniciado(
  citas: readonly CitaAgenda[],
  jornada: DiaAgenda['jornada'] | undefined,
  fecha: string,
  ahora: Date,
  zona: string,
): boolean {
  if (citas.length === 0) return false;
  const instante = ahora.getTime();
  if (citas.some((cita) => esActiva(cita) && Date.parse(cita.terminaEn) > instante)) return false;
  if (!jornada) return true;
  return minutosEnDia(ahora.toISOString(), fecha, zona) >= minutosDeHora(jornada.fin);
}

// Las confirmadas de hoy que ya terminaron (fin < ahora) y las marcadas `pendienteDeCierre`
// (RN-20), ordenadas por inicio y sin repetir. Las PENDIENTE de hoy no cuentan.
export function citasPorCerrar(
  delDia: readonly CitaAgenda[],
  sinCerrar: readonly CitaAgenda[],
  ahora: Date,
): CitaAgenda[] {
  const instante = ahora.getTime();
  const unicas = new Map<string, CitaAgenda>();
  for (const cita of delDia) {
    if (cita.estado === 'CONFIRMADA' && Date.parse(cita.terminaEn) < instante) {
      unicas.set(cita.id, cita);
    }
  }
  for (const cita of sinCerrar) unicas.set(cita.id, cita);
  return [...unicas.values()].sort((a, b) => Date.parse(a.iniciaEn) - Date.parse(b.iniciaEn));
}

export function resumenCierre(citas: readonly CitaAgenda[]): {
  atendidas: number;
  ausentes: number;
} {
  return {
    atendidas: citas.filter((cita) => cita.estado === 'COMPLETADA').length,
    ausentes: citas.filter((cita) => cita.estado === 'AUSENTE').length,
  };
}
