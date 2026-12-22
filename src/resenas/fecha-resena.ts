// Fecha de una reseña (D-125): días de calendario en la zona de la barbería, no horas de reloj.
import { textos } from '@/textos';
import { diferenciaDias, fechaLocal, partesFecha } from '@/utilidades/fechas';

// Hasta aquí se dice «hace N días»; después, el día y el mes.
export const DIAS_FECHA_RELATIVA = 30;

export function etiquetaFechaResena(iso: string, ahora: Date, zona: string): string {
  const instante = new Date(iso);
  if (Number.isNaN(instante.getTime())) return '';
  const t = textos.resenasDetalle;
  const fecha = fechaLocal(instante, zona);
  const hoy = fechaLocal(ahora, zona);
  const dias = diferenciaDias(fecha, hoy);
  // Una fecha futura por desfase del reloj del teléfono cuenta como hoy.
  if (dias <= 0) return t.hoy;
  if (dias === 1) return t.ayer;
  if (dias <= DIAS_FECHA_RELATIVA) return t.haceDias(dias);
  const partes = partesFecha(fecha);
  const dia = `${partes.dia} ${partes.mesCorto}`;
  // Con año solo si es de otro año.
  return fecha.slice(0, 4) === hoy.slice(0, 4) ? dia : `${dia} ${fecha.slice(0, 4)}`;
}
