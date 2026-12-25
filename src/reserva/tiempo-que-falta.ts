// Cuánto falta para una cita, junto a la fecha del ticket del detalle (D-101, D-143, RES-07). Hoy y
// mañana, la cuenta de Explorar ("En 18 h", "En 40 min"); desde dos días de calendario, "En 3 días".
// Con la cita ya empezada no dice nada.
import { diasHastaCita } from '@/componentes/tarjeta-proxima-cita';
import { cuentaRegresiva } from '@/componentes/ticket-proxima-cita';
import { textos } from '@/textos';
import { fechaLocal } from '@/utilidades/fechas';

export function tiempoQueFalta(iniciaEn: string, zona: string, ahora: Date): string | null {
  if (Date.parse(iniciaEn) <= ahora.getTime()) return null;
  const dias = diasHastaCita(fechaLocal(new Date(iniciaEn), zona), zona, ahora);
  if (dias >= 2) return textos.misCitas.faltan(dias);
  const cuenta = cuentaRegresiva(iniciaEn, ahora).compacta;
  return cuenta.charAt(0).toUpperCase() + cuenta.slice(1);
}
