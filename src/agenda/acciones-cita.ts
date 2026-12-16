import type { CitaAgenda } from '@/api/contrato';

export const UMBRAL_GESTO_CITA = 72;
export type AccionCita = 'completar' | 'ausente';

export function accionPorDeslizamiento(distancia: number): AccionCita | null {
  'worklet';
  if (distancia >= UMBRAL_GESTO_CITA) return 'completar';
  if (distancia <= -UMBRAL_GESTO_CITA) return 'ausente';
  return null;
}

export function puedeCerrarCita(
  cita: Pick<CitaAgenda, 'estado' | 'iniciaEn'>,
  ahora: Date,
): boolean {
  return cita.estado === 'CONFIRMADA' && Date.parse(cita.iniciaEn) <= ahora.getTime();
}

export function cuentaRegresivaAgenda(
  cita: Pick<CitaAgenda, 'iniciaEn' | 'terminaEn'>,
  ahora: Date,
): { enCurso: boolean; segundos: number } {
  const instante = ahora.getTime();
  const inicio = Date.parse(cita.iniciaEn);
  const enCurso = inicio <= instante;
  const meta = enCurso ? Date.parse(cita.terminaEn) : inicio;
  return { enCurso, segundos: Math.max(0, Math.ceil((meta - instante) / 1000)) };
}

export function relojRegresivo(segundos: number): string {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = String(segundos % 60).padStart(2, '0');
  return horas ? `${horas}:${String(minutos).padStart(2, '0')}:${resto}` : `${minutos}:${resto}`;
}
