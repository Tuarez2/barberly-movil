// Cuánto falta para una cita, junto a la fecha del ticket del detalle (D-101, RES-07). Por días de
// calendario como en Mis citas ("Mañana", "En 3 días"); el mismo día, horas o minutos como la cuenta
// de Explorar ("En 2 h", "En 40 min"). Con la cita ya empezada no dice nada.
import { diasHastaCita } from '@/componentes/tarjeta-proxima-cita';
import { cuentaRegresiva } from '@/componentes/ticket-proxima-cita';
import { textos } from '@/textos';
import { fechaLocal } from '@/utilidades/fechas';

export function tiempoQueFalta(iniciaEn: string, zona: string, ahora: Date): string | null {
  if (Date.parse(iniciaEn) <= ahora.getTime()) return null;
  const dias = diasHastaCita(fechaLocal(new Date(iniciaEn), zona), zona, ahora);
  if (dias > 0) return textos.misCitas.faltan(dias);
  const cuenta = cuentaRegresiva(iniciaEn, ahora).compacta;
  return cuenta.charAt(0).toUpperCase() + cuenta.slice(1);
}
