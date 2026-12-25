// Reglas públicas de la barbería en la reserva del cliente (T9.13, RN-06, RN-07, RN-09, RN-13):
// mensajes de error con los valores configurados y navegación del calendario por tramos de hasta
// MAXIMO_DIAS_DISPONIBILIDAD (31 días), sin exceder hoy + diasMaxAnticipacion.
import {
  type DetalleBarberia,
  MAXIMO_DIAS_DISPONIBILIDAD,
  type ReglasPublicas,
} from '@/api/contrato';
import { diferenciaDias, fechaLocal, horaLocal, sumarDias } from '@/utilidades/fechas';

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

const MINUTOS_POR_DIA = 24 * 60;
// RN-10: las citas empiezan en bloques de 15 minutos.
const MINUTOS_BLOQUE = 15;

function minutosDeHora(hora: string): number {
  const [horas = 0, minutos = 0] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

// Minutos desde las 00:00 de `fecha` hasta un instante, en la zona de la barbería.
function minutosDesde(fecha: string, iso: string, zona: string): number {
  const dia = fechaLocal(new Date(iso), zona);
  return diferenciaDias(fecha, dia) * MINUTOS_POR_DIA + minutosDeHora(horaLocal(iso, zona));
}

// D-145: `cerrado` de GET /disponibilidad/dias dice que ningún candidato atiende, no que la barbería
// cierre. La barbería atiende `fecha` si, según `horarios` y `cierres` del detalle, todavía le queda
// un hueco donde quepa el servicio a partir de `primerInicio` (ahora + anticipación mínima).
export function barberiaAtiende(
  barberia: Pick<DetalleBarberia, 'horarios' | 'cierres' | 'zonaHoraria'>,
  fecha: string,
  duracionMinutos: number,
  primerInicio: Date,
): boolean {
  const diaSemana = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const horario = barberia.horarios.find((h) => h.diaSemana === diaSemana);
  if (!horario) return false;
  const zona = barberia.zonaHoraria;
  const quitar = barberia.cierres.map((cierre) => [
    minutosDesde(fecha, cierre.iniciaEn, zona),
    minutosDesde(fecha, cierre.terminaEn, zona),
  ]);
  if (horario.inicioPausa && horario.finPausa) {
    quitar.push([minutosDeHora(horario.inicioPausa), minutosDeHora(horario.finPausa)]);
  }
  const apertura = Math.max(
    minutosDeHora(horario.horaApertura),
    minutosDesde(fecha, primerInicio.toISOString(), zona),
  );
  let libres = [[apertura, minutosDeHora(horario.horaCierre)]];
  for (const [desde = 0, hasta = 0] of quitar) {
    libres = libres.flatMap(([inicio = 0, fin = 0]) => [
      [inicio, Math.min(fin, desde)],
      [Math.max(inicio, hasta), fin],
    ]);
  }
  return libres.some(
    ([inicio = 0, fin = 0]) =>
      fin - Math.ceil(inicio / MINUTOS_BLOQUE) * MINUTOS_BLOQUE >= duracionMinutos,
  );
}
