// Reglas públicas de la barbería en la reserva del cliente (T9.13, RN-06, RN-07, RN-09, RN-13):
// mensajes de error con los valores configurados y navegación del calendario por tramos de hasta
// MAXIMO_DIAS_DISPONIBILIDAD (31 días), sin exceder hoy + diasMaxAnticipacion.
import { MAXIMO_DIAS_DISPONIBILIDAD, type ReglasPublicas } from '@/api/contrato';
import { diferenciaDias, sumarDias } from '@/utilidades/fechas';

// Minutos en palabras naturales ("30 minutos", "1 hora", "1 hora y 30 minutos", "1 día").
export function formatearPlazoMinutos(minutos: number): string {
  if (minutos % 1440 === 0 && minutos > 0) {
    const dias = minutos / 1440;
    return dias === 1 ? '1 día' : `${dias} días`;
  }
  if (minutos < 60) return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  const textoHoras = horas === 1 ? '1 hora' : `${horas} horas`;
  if (resto === 0) return textoHoras;
  const textoResto = resto === 1 ? '1 minuto' : `${resto} minutos`;
  return `${textoHoras} y ${textoResto}`;
}

// Mensajes de error de reserva con los valores públicos de la barbería (T9.13).
export function mensajesReglasBarberia(barberia: {
  nombre: string;
  reglas: ReglasPublicas;
}): Record<string, string> {
  const { maxCitasActivas, minutosMinAnticipacion, diasMaxAnticipacion } = barberia.reglas;
  const mensajes: Record<string, string> = {
    LIMITE_DE_CITAS:
      maxCitasActivas === 1
        ? `Ya tienes 1 cita activa en ${barberia.nombre}.`
        : `Ya tienes ${maxCitasActivas} citas activas en ${barberia.nombre}.`,
    FECHA_DEMASIADO_LEJANA:
      diasMaxAnticipacion === 1
        ? 'Puedes reservar hasta 1 día antes.'
        : `Puedes reservar hasta ${diasMaxAnticipacion} días antes.`,
  };
  if (minutosMinAnticipacion > 0) {
    mensajes.ANTICIPACION_INSUFICIENTE = `Reserva con al menos ${formatearPlazoMinutos(minutosMinAnticipacion)} de anticipación.`;
  }
  return mensajes;
}

export interface TramoCalendario {
  desde: string;
  hasta: string;
  maxFecha: string;
  tramo: number;
  totalTramos: number;
  hayAnterior: boolean;
  haySiguiente: boolean;
}

// Tramo de hasta MAXIMO_DIAS_DISPONIBILIDAD días (inclusivo) dentro de [hoy, hoy + diasMaxAnticipacion].
export function rangoTramoCalendario(
  hoy: string,
  diasMaxAnticipacion: number,
  tramo: number,
): TramoCalendario {
  const diasPermitidos = Math.max(0, diasMaxAnticipacion);
  const totalTramos = Math.max(1, Math.ceil((diasPermitidos + 1) / MAXIMO_DIAS_DISPONIBILIDAD));
  const indice = Math.min(Math.max(0, tramo), totalTramos - 1);
  const inicio = indice * MAXIMO_DIAS_DISPONIBILIDAD;
  const fin = Math.min(diasPermitidos, inicio + MAXIMO_DIAS_DISPONIBILIDAD - 1);
  return {
    desde: sumarDias(hoy, inicio),
    hasta: sumarDias(hoy, fin),
    maxFecha: sumarDias(hoy, diasPermitidos),
    tramo: indice,
    totalTramos,
    hayAnterior: indice > 0,
    haySiguiente: indice < totalTramos - 1,
  };
}

// Índice del tramo que contiene `fecha` a partir de `hoy`.
export function tramoDeFecha(hoy: string, fecha: string): number {
  const dias = diferenciaDias(hoy, fecha);
  return dias <= 0 ? 0 : Math.floor(dias / MAXIMO_DIAS_DISPONIBILIDAD);
}
