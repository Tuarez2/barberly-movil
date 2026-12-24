// D-138: «hace 3 semanas», contado en días de calendario de la zona de la barbería.
import { textos } from '@/textos';
import { diferenciaDias, fechaLocal } from '@/utilidades/fechas';

const t = textos.perfil.ultimaVisita;

export function haceCuanto(iso: string, zona: string, ahora: Date = new Date()): string {
  const dias = diferenciaDias(fechaLocal(new Date(iso), zona), fechaLocal(ahora, zona));
  if (dias <= 0) return t.hoy;
  if (dias === 1) return t.ayer;
  if (dias < 7) return t.haceDias(dias);
  if (dias < 60) return t.haceSemanas(Math.floor(dias / 7));
  if (dias < 365) return t.haceMeses(Math.floor(dias / 30));
  return t.haceAnios(Math.floor(dias / 365));
}
