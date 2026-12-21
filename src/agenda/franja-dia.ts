// Lógica pura de FranjaDia y cálculo de filas de Semana (D-113, T10.136).
// Sin dependencias de React Native para probarse de forma aislada.
import type { Bloqueo, DiaAgenda, HorarioAtencion } from '@/api/contrato';

import {
  citasVisibles,
  huecosLibres,
  minutosDeHora,
  minutosEnDia,
  restarTramos,
  tramoBloqueo,
  type Tramo,
} from './agenda';

export type TipoTramoFranja = 'cita' | 'citaPasada' | 'noDisponible' | 'bloqueoNuevo' | 'horario';

export interface TramoFranja {
  inicio: number;
  fin: number;
  tipo: TipoTramoFranja;
}

export interface EjeFranja {
  inicio: number;
  fin: number;
}

export interface TramoPosicionado extends TramoFranja {
  izquierdaPct: number;
  anchoPct: number;
}

export const EJE_SEMANA_DEFECTO: EjeFranja = { inicio: 9 * 60, fin: 20 * 60 };
// Fracción mínima del ancho de la pista para que un tramo corto (p. ej. 15 min) siga viéndose.
export const ANCHO_MINIMO_TRAMO_PCT = 2;

const MINUTOS_DIA = 24 * 60;
const PASO_MARCAS_HORA = 3 * 60;

// Convierte citas, huecos y jornada de un día en tramos de FranjaDia.
// `noDisponible` = jornada menos citas visibles y menos huecos, así aparecen pausas y bloqueos
// parciales sin pedir datos nuevos a la API. Con `huecos === null` usa `dia.bloqueos` recortados.
export function calcularTramosDiaAgenda({
  dia,
  hoy,
  ahoraMinutos,
  zona,
}: {
  dia: DiaAgenda;
  hoy: string;
  ahoraMinutos: number;
  zona: string;
}): TramoFranja[] {
  const citas = citasVisibles(dia)
    .map((cita) => ({
      inicio: minutosEnDia(cita.iniciaEn, dia.fecha, zona),
      fin: minutosEnDia(cita.terminaEn, dia.fecha, zona),
    }))
    .filter((tramo) => tramo.fin > tramo.inicio);

  const tramosCitas: TramoFranja[] = citas.map((tramo) => ({
    ...tramo,
    tipo:
      dia.fecha < hoy || (dia.fecha === hoy && tramo.fin <= ahoraMinutos) ? 'citaPasada' : 'cita',
  }));

  const tramosNoDisponibles: TramoFranja[] = [];
  if (dia.jornada) {
    const base: Tramo = {
      inicio: minutosDeHora(dia.jornada.inicio),
      fin: minutosDeHora(dia.jornada.fin),
    };
    if (base.fin > base.inicio) {
      if (dia.huecos !== null) {
        const huecos = dia.huecos
          .map((hueco) => ({
            inicio: minutosEnDia(hueco.iniciaEn, dia.fecha, zona),
            fin: minutosEnDia(hueco.terminaEn, dia.fecha, zona),
          }))
          .filter((tramo) => tramo.fin > tramo.inicio);
        for (const tramo of restarTramos(base, [...citas, ...huecos])) {
          tramosNoDisponibles.push({ ...tramo, tipo: 'noDisponible' });
        }
      } else {
        const bloqueosRecortados = dia.bloqueos
          .map((bloqueo) => tramoBloqueo(bloqueo, dia.fecha, zona))
          .map((tramo) => ({
            inicio: Math.max(tramo.inicio, base.inicio),
            fin: Math.min(tramo.fin, base.fin),
          }))
          .filter((tramo) => tramo.fin > tramo.inicio);
        for (const bloqueo of bloqueosRecortados) {
          for (const sinCitas of restarTramos(bloqueo, citas)) {
            tramosNoDisponibles.push({ ...sinCitas, tipo: 'noDisponible' });
          }
        }
      }
    }
  }

  return [...tramosNoDisponibles, ...tramosCitas];
}

// Eje común de una semana: desde el inicio más temprano hasta el fin más tardío entre jornadas y
// citas visibles de todos los días. Sin datos: 09:00 a 20:00.
export function calcularEjeSemana(dias: readonly DiaAgenda[], zona: string): EjeFranja {
  let minInicio = Number.POSITIVE_INFINITY;
  let maxFin = Number.NEGATIVE_INFINITY;

  for (const dia of dias) {
    if (dia.jornada) {
      const inicio = minutosDeHora(dia.jornada.inicio);
      const fin = minutosDeHora(dia.jornada.fin);
      if (fin > inicio) {
        minInicio = Math.min(minInicio, inicio);
        maxFin = Math.max(maxFin, fin);
      }
    }
    for (const cita of citasVisibles(dia)) {
      const inicio = minutosEnDia(cita.iniciaEn, dia.fecha, zona);
      const fin = minutosEnDia(cita.terminaEn, dia.fecha, zona);
      if (fin > inicio) {
        minInicio = Math.min(minInicio, inicio);
        maxFin = Math.max(maxFin, fin);
      }
    }
  }

  if (!Number.isFinite(minInicio) || !Number.isFinite(maxFin) || maxFin <= minInicio) {
    return { ...EJE_SEMANA_DEFECTO };
  }
  return { inicio: minInicio, fin: maxFin };
}

// Marcas de hora enteras cada 3 horas sobre el eje semanal (p. ej. 09, 12, 15, 18).
export function marcasHoraEje(eje: EjeFranja): number[] {
  if (eje.fin <= eje.inicio) return [];
  const primera = Math.ceil(eje.inicio / 60) * 60;
  const marcas: number[] = [];
  for (let m = primera; m <= eje.fin; m += PASO_MARCAS_HORA) {
    marcas.push(m);
  }
  if (marcas.length === 0) return [eje.inicio, eje.fin];
  return marcas;
}

// Posiciona los tramos en porcentaje sobre `[eje.inicio, eje.fin]`. Garantiza un ancho mínimo
// visible y ajusta la posición inicial para que un tramo corto pegado al final nunca se salga.
export function posicionarTramos(
  tramos: readonly TramoFranja[],
  eje: EjeFranja,
  anchoMinimoPct = ANCHO_MINIMO_TRAMO_PCT,
): TramoPosicionado[] {
  const total = eje.fin - eje.inicio;
  if (total <= 0) return [];

  const posicionados: TramoPosicionado[] = [];
  for (const tramo of tramos) {
    const inicioRecortado = Math.max(tramo.inicio, eje.inicio);
    const finRecortado = Math.min(tramo.fin, eje.fin);
    if (finRecortado <= inicioRecortado) continue;

    const anchoReal = ((finRecortado - inicioRecortado) / total) * 100;
    const anchoPct = Math.min(100, Math.max(anchoReal, anchoMinimoPct));
    const izquierdaReal = ((inicioRecortado - eje.inicio) / total) * 100;
    const izquierdaPct = Math.max(0, Math.min(izquierdaReal, 100 - anchoPct));

    posicionados.push({
      inicio: inicioRecortado,
      fin: finRecortado,
      tipo: tramo.tipo,
      izquierdaPct,
      anchoPct,
    });
  }
  return posicionados;
}

// Jornada habitual del barbero en una fecha AAAA-MM-DD según la misma regla de la API (RN-05,
// D-31): cruce del horario general (barberoId null) con el horario propio del barbero para ese
// diaSemana (0 = domingo … 6 = sábado). Sin alguno de los dos, o sin cruce válido, devuelve null.
export function jornadaHabitualDia(
  fecha: string,
  horarios: readonly HorarioAtencion[] | undefined,
  barberoId: string | null,
): Tramo | null {
  if (!Array.isArray(horarios) || horarios.length === 0) return null;
  const diaSemana = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const general = horarios.find((fila) => fila.barberoId === null && fila.diaSemana === diaSemana);
  const propio = horarios.find(
    (fila) =>
      fila.diaSemana === diaSemana &&
      (barberoId ? fila.barberoId === barberoId : fila.barberoId !== null),
  );
  if (!general || !propio) return null;

  const inicio = Math.max(minutosDeHora(general.horaApertura), minutosDeHora(propio.horaApertura));
  const fin = Math.min(minutosDeHora(general.horaCierre), minutosDeHora(propio.horaCierre));
  return inicio < fin ? { inicio, fin } : null;
}

// En un día sin jornada ni citas, devuelve el bloqueo representativo si el día quedó cubierto por
// bloqueos:
// 1. Un bloqueo de 24 h (00:00 a 24:00 en la zona de la barbería, incluidos días intermedios de
//    vacaciones de varios días) siempre se muestra como bloqueado, aunque ese día no trabaje o los
//    horarios no hayan cargado.
// 2. Si existe jornada habitual del día y los bloqueos juntos la cubren por completo (misma regla
//    con la que la API deja `jornada` en null), se muestra como bloqueado.
// 3. Un bloqueo parcial en un día que el barbero no trabaja devuelve null («No trabajas»).
export function bloqueoQueCubreDia(
  dia: DiaAgenda,
  zona: string,
  jornadaHabitual: Tramo | null = null,
): Bloqueo | null {
  if (dia.jornada !== null || dia.totalCitas > 0 || dia.bloqueos.length === 0) return null;

  const conTramo = dia.bloqueos.map((bloqueo) => ({
    bloqueo,
    tramo: tramoBloqueo(bloqueo, dia.fecha, zona),
  }));

  const completos = conTramo.filter(({ tramo }) => tramo.inicio <= 0 && tramo.fin >= MINUTOS_DIA);
  if (completos.length > 0) {
    return (
      completos.find(({ bloqueo }) => bloqueo.barberoId === null)?.bloqueo ??
      completos[0]?.bloqueo ??
      null
    );
  }

  if (!jornadaHabitual) return null;
  const relevantes = conTramo.filter(
    ({ tramo }) => tramo.fin > jornadaHabitual.inicio && tramo.inicio < jornadaHabitual.fin,
  );
  if (relevantes.length === 0) return null;
  const restante = restarTramos(
    jornadaHabitual,
    relevantes.map(({ tramo }) => tramo),
  );
  if (restante.length > 0) return null;

  return (
    relevantes.find(({ bloqueo }) => bloqueo.barberoId === null)?.bloqueo ??
    relevantes.find(({ bloqueo }) => Boolean(bloqueo.motivo))?.bloqueo ??
    relevantes[0]?.bloqueo ??
    null
  );
}

// Suma los minutos libres futuros de un día usando `huecosLibres` (respeta bloques de 15 min).
export function minutosLibresDia(dia: DiaAgenda, ahora: Date, zona: string): number {
  const libres = huecosLibres(dia.huecos, dia.fecha, ahora, zona);
  return libres.reduce((suma, tramo) => suma + Math.max(tramo.fin - tramo.inicio, 0), 0);
}
