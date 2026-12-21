// Bloqueos del barbero (T4.8; AGE-08, AGE-09, RN-26, HU-AGE-03, D-42). POST, GET y DELETE
// /barberias/:id/bloqueos. Tras crear o borrar se invalidan la agenda y la lista de bloqueos. Día
// completo = de medianoche a medianoche locales (D-42). Las horas se leen en la zonaHoraria de la barbería (T8.45: sin zona por defecto).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { z } from 'zod';

import { claveBarberia } from '@/api/barberias';
import { ErrorApi, pedir } from '@/api/cliente';
import type {
  Bloqueo,
  CitaAgenda,
  CrearBloqueo,
  DiaAgenda,
  HorarioAtencion,
  JornadaAgenda,
} from '@/api/contrato';
import { fechaLocal, horaLocal, partesFecha, rangoLocal, sumarDias } from '@/utilidades/fechas';

import { esActiva, horaDeMinutos, minutosDeHora, minutosEnDia } from './agenda';
import {
  bloqueoQueCubreDia,
  type EjeFranja,
  jornadaHabitualDia,
  marcasHoraEje,
  type TramoFranja,
} from './franja-dia';

// GET /bloqueos admite hasta 50 por página (como las demás listas).
export const LIMITE_BLOQUEOS = 50;
export const DIAS_PARA_BLOQUEAR = 14;
// "24:00" solo sirve como fin: un hueco libre que llega a la medianoche.
const FORMATO_HORA = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const BLOQUE_MINUTOS = 15;
const MILISEGUNDOS_MINUTO = 60_000;
const MILISEGUNDOS_BLOQUE = BLOQUE_MINUTOS * MILISEGUNDOS_MINUTO;

export const DURACIONES_PAUSA_RAPIDA = [15, 30, 60] as const;
export type DuracionPausaRapida = (typeof DURACIONES_PAUSA_RAPIDA)[number];

export interface CalculoPausaRapida {
  iniciaEn: string;
  terminaEn: string;
  desde: string;
  hasta: string;
  redondeado: boolean;
  fueraDeJornada: boolean;
  motivoFuera: 'sinJornada' | 'fueraDeRango' | null;
}

// Calcula el rango de una pausa rápida (T10.4, RN-10): redondea el inicio hacia arriba al bloque
// de 15 min más cercano y verifica que quede completamente dentro de la jornada local del día.
export function calcularPausaRapida(
  ahora: Date,
  duracionMinutos: number,
  jornada: JornadaAgenda | null,
  fecha: string,
  zona: string,
): CalculoPausaRapida {
  const inicioMs = Math.ceil(ahora.getTime() / MILISEGUNDOS_BLOQUE) * MILISEGUNDOS_BLOQUE;
  const finMs = inicioMs + duracionMinutos * MILISEGUNDOS_MINUTO;
  const iniciaEn = new Date(inicioMs).toISOString();
  const terminaEn = new Date(finMs).toISOString();
  const fechaInicio = fechaLocal(new Date(inicioMs), zona);
  const desde = horaLocal(iniciaEn, zona);
  const fechaFin = fechaLocal(new Date(finMs), zona);
  const horaFinCruda = horaLocal(terminaEn, zona);
  const cierraEnMedianoche = fechaFin === sumarDias(fecha, 1) && horaFinCruda === '00:00';
  const hasta = cierraEnMedianoche ? '24:00' : horaFinCruda;
  const redondeado = inicioMs !== ahora.getTime();

  if (!jornada) {
    return {
      iniciaEn,
      terminaEn,
      desde,
      hasta,
      redondeado,
      fueraDeJornada: true,
      motivoFuera: 'sinJornada',
    };
  }

  const mismoDia = fechaInicio === fecha && (fechaFin === fecha || cierraEnMedianoche);
  const minInicio = minutosDeHora(desde);
  const minFin = cierraEnMedianoche ? 1440 : minutosDeHora(hasta);
  const dentro =
    mismoDia && minInicio >= minutosDeHora(jornada.inicio) && minFin <= minutosDeHora(jornada.fin);

  return {
    iniciaEn,
    terminaEn,
    desde,
    hasta,
    redondeado,
    fueraDeJornada: !dentro,
    motivoFuera: dentro ? null : 'fueraDeRango',
  };
}

export interface ParametrosBloquear {
  fecha?: string;
  desde?: string;
  hasta?: string;
}

// Hoy, su línea de tiempo y la navegación abren Bloquear; un hueco libre lo abre ya lleno.
export function rutaBloquear(parametros: ParametrosBloquear = {}): Href {
  return { pathname: '/(barbero)/agenda/bloquear', params: { ...parametros } };
}

// "2026-11-27" → "Vie 27 nov" (78:1200).
export function fechaCorta(fecha: string): string {
  const partes = partesFecha(fecha);
  return `${partes.diaSemana} ${partes.dia} ${partes.mesCorto}`;
}

export function esHoraValida(hora: string): boolean {
  return FORMATO_HORA.test(hora);
}

export function enBloque(hora: string): boolean {
  return Number(hora.slice(3, 5)) % BLOQUE_MINUTOS === 0;
}

// Próximo cuarto de hora local en `fecha`: devuelve minutos desde 00:00 si cae en `fecha`, 0 si
// `fecha` está en el futuro respecto a `ahora`, o null si ya no queda ningún cuarto de hora en `fecha`.
export function proximoCuartoEnDia(ahora: Date, fecha: string, zona: string): number | null {
  const proximoMs = Math.ceil(ahora.getTime() / MILISEGUNDOS_BLOQUE) * MILISEGUNDOS_BLOQUE;
  const fechaProximo = fechaLocal(new Date(proximoMs), zona);
  if (fechaProximo > fecha) return null;
  if (fechaProximo < fecha) return 0;
  return minutosDeHora(horaLocal(new Date(proximoMs).toISOString(), zona));
}

// Horas de inicio de bloqueo dentro de la jornada (cada 15 min): incluye apertura, excluye cierre.
export function horasDesdeJornada(jornada: JornadaAgenda): string[] {
  const inicio = Math.ceil(minutosDeHora(jornada.inicio) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const fin = Math.floor(minutosDeHora(jornada.fin) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const horas: string[] = [];
  for (let minuto = inicio; minuto < fin; minuto += BLOQUE_MINUTOS) {
    horas.push(horaDeMinutos(minuto));
  }
  return horas;
}

// Horas de inicio disponibles para un día: para hoy filtra las que ya pasaron (desde el próximo
// cuarto de hora en `zona`), evitando HORARIO_PASADO en el selector de «Desde» (D-113).
export function horasDesdeDisponibles(
  jornada: JornadaAgenda,
  fecha: string,
  hoy: string,
  ahora: Date,
  zona: string,
): string[] {
  const disponibles = horasDesdeJornada(jornada);
  if (fecha !== hoy) return disponibles;
  const minProximo = proximoCuartoEnDia(ahora, hoy, zona);
  if (minProximo === null) return [];
  return disponibles.filter((hora) => minutosDeHora(hora) >= minProximo);
}

// Horas de fin de bloqueo dentro de la jornada (cada 15 min): excluye apertura e incluye el cierre
// exacto (por ejemplo, 21:00).
export function horasHastaJornada(jornada: JornadaAgenda): string[] {
  const inicio = Math.ceil(minutosDeHora(jornada.inicio) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const fin = Math.floor(minutosDeHora(jornada.fin) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const horas: string[] = [];
  for (let minuto = inicio + BLOQUE_MINUTOS; minuto <= fin; minuto += BLOQUE_MINUTOS) {
    horas.push(horaDeMinutos(minuto));
  }
  return horas;
}

// Calcula el tramo «Lo que queda de hoy» (D-113): arranca en el mayor de (apertura de la jornada,
// próximo cuarto de hora desde `ahora`, y el primer cuarto de hora al terminar cualquier cita activa
// ya en curso —pues el personal no puede cancelar citas iniciadas—) y llega hasta el cierre de la
// jornada. Devuelve null si no hay jornada o si no queda ningún bloque disponible.
export function tramoLoQueQuedaDeHoy({
  jornada,
  citas,
  hoy,
  ahora,
  zona,
}: {
  jornada: JornadaAgenda | null;
  citas: readonly CitaAgenda[];
  hoy: string;
  ahora: Date;
  zona: string;
}): { desde: string; hasta: string } | null {
  if (!jornada) return null;
  const minInicioJornada =
    Math.ceil(minutosDeHora(jornada.inicio) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const minFinJornada = Math.floor(minutosDeHora(jornada.fin) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  if (minFinJornada <= minInicioJornada) return null;

  const minProximo = proximoCuartoEnDia(ahora, hoy, zona);
  if (minProximo === null) return null;

  const inicioJornadaMs = Date.parse(instanteLocal(hoy, horaDeMinutos(minInicioJornada), zona));
  const finJornadaMs = Date.parse(
    minFinJornada >= 1440
      ? instanteLocal(sumarDias(hoy, 1), '00:00', zona)
      : instanteLocal(hoy, horaDeMinutos(minFinJornada), zona),
  );
  const ahoraMs = ahora.getTime();
  const proximoMs = Math.ceil(ahoraMs / MILISEGUNDOS_BLOQUE) * MILISEGUNDOS_BLOQUE;

  let inicioMs = Math.max(inicioJornadaMs, proximoMs);
  for (const cita of citas) {
    if (!esActiva(cita)) continue;
    const citaInicioMs = Date.parse(cita.iniciaEn);
    const citaFinMs = Date.parse(cita.terminaEn);
    if (citaInicioMs <= ahoraMs && citaFinMs > ahoraMs) {
      const finRedondeadoMs = Math.ceil(citaFinMs / MILISEGUNDOS_BLOQUE) * MILISEGUNDOS_BLOQUE;
      inicioMs = Math.max(inicioMs, finRedondeadoMs);
    }
  }

  if (inicioMs >= finJornadaMs) return null;
  const desde = horaLocal(new Date(inicioMs).toISOString(), zona);
  const hasta = minFinJornada >= 1440 ? '24:00' : horaDeMinutos(minFinJornada);
  return { desde, hasta };
}

// Citas activas del día que todavía terminan después de `ahora` (para la nota de la tira de días).
export function citasActivasFuturasDia(citas: readonly CitaAgenda[], ahora: Date): CitaAgenda[] {
  const ahoraMs = ahora.getTime();
  return citas.filter((cita) => esActiva(cita) && Date.parse(cita.terminaEn) > ahoraMs);
}

// Citas activas que se cruzan con el rango exacto [iniciaEn, terminaEn), igual que la API (RN-04):
// inicio < finRango y fin > inicioRango.
export function citasQueCruzanRango(
  citas: readonly CitaAgenda[],
  iniciaEn: string,
  terminaEn: string,
): CitaAgenda[] {
  const inicioMs = Date.parse(iniciaEn);
  const finMs = Date.parse(terminaEn);
  if (!Number.isFinite(inicioMs) || !Number.isFinite(finMs) || finMs <= inicioMs) return [];
  return citas.filter((cita) => {
    if (!esActiva(cita)) return false;
    const citaInicioMs = Date.parse(cita.iniciaEn);
    const citaFinMs = Date.parse(cita.terminaEn);
    return citaInicioMs < finMs && citaFinMs > inicioMs;
  });
}

export interface CitaVecina {
  cita: CitaAgenda;
  hora: string;
}

// Citas activas inmediatamente anterior (termina ≤ desde) y posterior (empieza ≥ hasta) al rango.
export function citasVecinasRango({
  citas,
  fecha,
  desde,
  hasta,
  zona,
}: {
  citas: readonly CitaAgenda[];
  fecha: string;
  desde: string;
  hasta: string;
  zona: string;
}): { antes: CitaVecina | null; despues: CitaVecina | null } {
  const activas = citas
    .filter(esActiva)
    .map((cita) => ({
      cita,
      inicio: minutosEnDia(cita.iniciaEn, fecha, zona),
      fin: minutosEnDia(cita.terminaEn, fecha, zona),
    }))
    .filter((item) => item.fin > item.inicio);

  let antes: { cita: CitaAgenda; fin: number } | null = null;
  if (esHoraValida(desde)) {
    const minDesde = minutosDeHora(desde);
    for (const item of activas) {
      if (item.fin <= minDesde && (!antes || item.fin > antes.fin)) {
        antes = { cita: item.cita, fin: item.fin };
      }
    }
  }

  let despues: { cita: CitaAgenda; inicio: number } | null = null;
  if (esHoraValida(hasta)) {
    const minHasta = minutosDeHora(hasta);
    for (const item of activas) {
      if (item.inicio >= minHasta && (!despues || item.inicio < despues.inicio)) {
        despues = { cita: item.cita, inicio: item.inicio };
      }
    }
  }

  return {
    antes: antes ? { cita: antes.cita, hora: horaLocal(antes.cita.terminaEn, zona) } : null,
    despues: despues ? { cita: despues.cita, hora: horaLocal(despues.cita.iniciaEn, zona) } : null,
  };
}

export type EstadoDiaTira = 'cargando' | 'disponible' | 'cerrado' | 'bloqueado';

export interface ResumenDiaTira {
  estado: EstadoDiaTira;
  cerrado: boolean;
  citasFuturas: number;
}

// Estado de un día en la tira de Bloquear horario: mientras carga no afirma «Libre»; sin jornada,
// distingue «Bloqueado» de «Cerrado» reutilizando `jornadaHabitualDia` y `bloqueoQueCubreDia`.
export function estadoDiaTiraBloqueo({
  dia,
  ahora,
  zona,
  horarios,
  barberoId,
}: {
  dia: DiaAgenda | undefined;
  ahora: Date;
  zona: string;
  horarios: readonly HorarioAtencion[] | undefined;
  barberoId: string | null;
}): ResumenDiaTira {
  if (!dia) return { estado: 'cargando', cerrado: false, citasFuturas: 0 };
  if (dia.jornada === null) {
    const habitual = jornadaHabitualDia(dia.fecha, horarios, barberoId);
    const bloqueado = bloqueoQueCubreDia(dia, zona, habitual) !== null;
    return { estado: bloqueado ? 'bloqueado' : 'cerrado', cerrado: true, citasFuturas: 0 };
  }
  return {
    estado: 'disponible',
    cerrado: false,
    citasFuturas: citasActivasFuturasDia(dia.citas, ahora).length,
  };
}

// Eje horizontal para FranjaDia en Bloquear: cubre la jornada y cualquier cita activa fuera de ella.
export function calcularEjeDiaBloqueo(
  jornada: JornadaAgenda,
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): EjeFranja {
  let inicio = minutosDeHora(jornada.inicio);
  let fin = minutosDeHora(jornada.fin);
  for (const tramo of tramosCitasActivas(citas, fecha, zona)) {
    inicio = Math.min(inicio, tramo.inicio);
    fin = Math.max(fin, tramo.fin);
  }
  return { inicio, fin };
}

const SEPARACION_MINIMA_MARCA = 0.18;

// Marcas de hora bajo FranjaDia en Bloquear: incluye apertura, saltos cada 3 h al menos al 18 %
// del ancho del eje desde ambos extremos y el cierre, para que no se encimen en 360 px.
export function marcasHoraBloqueo(eje: EjeFranja): number[] {
  const total = eje.fin - eje.inicio;
  if (total <= 0) return [];
  const margen = total * SEPARACION_MINIMA_MARCA;
  const intermedias = marcasHoraEje(eje).filter(
    (minuto) => minuto - eje.inicio >= margen && eje.fin - minuto >= margen,
  );
  return [eje.inicio, ...intermedias, eje.fin];
}

// Orden de dibujo en FranjaDia de Bloquear: noDisponible debajo, bloqueoNuevo encima y citas arriba
// de ambos para que nunca queden tapadas por el tramo rojo del bloqueo.
export function ordenarTramosBloqueo(
  tramosBase: readonly TramoFranja[],
  bloqueoNuevo: TramoFranja | null,
): TramoFranja[] {
  const noDisponibles = tramosBase.filter((tramo) => tramo.tipo === 'noDisponible');
  const citasYResto = tramosBase.filter((tramo) => tramo.tipo !== 'noDisponible');
  return [...noDisponibles, ...(bloqueoNuevo ? [bloqueoNuevo] : []), ...citasYResto];
}

export const MINUTOS_BLOQUE = ['00', '15', '30', '45'] as const;
export type MinutoBloque = (typeof MINUTOS_BLOQUE)[number];

export interface GrupoHoraValida {
  hora: string;
  minutos: MinutoBloque[];
}

export interface TramoDia {
  inicio: number;
  fin: number;
}

export function tramosCitasActivas(
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): TramoDia[] {
  return citas
    .filter(esActiva)
    .map((cita) => ({
      inicio: minutosEnDia(cita.iniciaEn, fecha, zona),
      fin: minutosEnDia(cita.terminaEn, fecha, zona),
    }))
    .filter((tramo) => tramo.fin > tramo.inicio);
}

// Agrupa horas válidas ("HH:MM") por su hora base ("HH"); las horas sin minutos válidos se omiten.
export function agruparHorasValidas(horasValidas: readonly string[]): GrupoHoraValida[] {
  const mapa = new Map<string, MinutoBloque[]>();
  for (const valor of horasValidas) {
    const [hora, minuto] = valor.split(':') as [string, MinutoBloque];
    if (!MINUTOS_BLOQUE.includes(minuto)) continue;
    const lista = mapa.get(hora);
    if (lista) lista.push(minuto);
    else mapa.set(hora, [minuto]);
  }
  return Array.from(mapa, ([hora, minutos]) => ({ hora, minutos }));
}

// Hora de fin sugerida (Desde + 1 h) si cabe en la jornada y no cruza citas; si no, cadena vacía.
export function horaHastaSugerida(
  desde: string,
  jornada: JornadaAgenda,
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): string {
  return hastaParaDuracion(desde, 60, jornada, citas, fecha, zona) ?? '';
}

// Calcula la hora "Hasta" para una duración rápida (30/60/120 min o 'cierre') usando las reglas
// de horasHastaJornada y horaHastaDeshabilitada. Devuelve null si no cabe o cruza alguna cita.
export function hastaParaDuracion(
  desde: string,
  duracion: number | 'cierre',
  jornada: JornadaAgenda,
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): string | null {
  if (!desde || !esHoraValida(desde)) return null;
  const disponiblesHasta = horasHastaJornada(jornada);
  const candidata =
    duracion === 'cierre'
      ? disponiblesHasta.at(-1)
      : horaDeMinutos(minutosDeHora(desde) + duracion);
  if (!candidata || !disponiblesHasta.includes(candidata)) return null;
  return horaHastaDeshabilitada(candidata, desde, citas, fecha, zona) ? null : candidata;
}

export interface RangoInicialBloqueo {
  desde: string;
  hasta: string;
  jornadaTerminada: boolean;
}

// Preselección de rango para la fecha elegida en la zona horaria de la barbería (nunca la del
// teléfono): hoy arranca en el próximo cuarto de hora libre; otros días, al inicio de la jornada.
// Hasta arranca en Desde + 1 h si cabe.
export function rangoInicialBloqueo({
  fecha,
  hoy,
  ahora,
  jornada,
  citas,
  zona,
}: {
  fecha: string;
  hoy: string;
  ahora: Date;
  jornada: JornadaAgenda | null;
  citas: readonly CitaAgenda[];
  zona: string;
}): RangoInicialBloqueo {
  if (!jornada) return { desde: '', hasta: '', jornadaTerminada: false };
  const disponiblesDesde = horasDesdeJornada(jornada);
  if (disponiblesDesde.length === 0) return { desde: '', hasta: '', jornadaTerminada: false };

  const candidatos = horasDesdeDisponibles(jornada, fecha, hoy, ahora, zona);
  if (fecha === hoy && candidatos.length === 0) {
    return { desde: '', hasta: '', jornadaTerminada: true };
  }

  const desde = candidatos.find((hora) => !horaDesdeOcupadaPorCitas(hora, citas, fecha, zona));
  if (!desde) return { desde: '', hasta: '', jornadaTerminada: false };
  const hasta = horaHastaSugerida(desde, jornada, citas, fecha, zona);
  return { desde, hasta, jornadaTerminada: false };
}

// Verdadero si el bloque [hora, hora + 15 min) solapa alguna cita activa del día.
export function horaDesdeOcupadaPorCitas(
  hora: string,
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): boolean {
  const inicio = minutosDeHora(hora);
  const fin = inicio + BLOQUE_MINUTOS;
  return tramosCitasActivas(citas, fecha, zona).some(
    (cita) => cita.inicio < fin && cita.fin > inicio,
  );
}

// Verdadero si elegir `hora` como fin desde `desde` es inválido (sin `desde`, anterior/igual a
// `desde`, o cruza alguna cita activa). El límite exacto donde empieza una cita SÍ es válido.
export function horaHastaDeshabilitada(
  hora: string,
  desde: string,
  citas: readonly CitaAgenda[],
  fecha: string,
  zona: string,
): boolean {
  if (!desde || !esHoraValida(desde)) return true;
  const inicio = minutosDeHora(desde);
  const fin = minutosDeHora(hora);
  if (fin <= inicio) return true;
  return tramosCitasActivas(citas, fecha, zona).some(
    (cita) => cita.inicio < fin && cita.fin > inicio,
  );
}

// "Vie 27 nov · 13:00 a 14:00"; un día completo o un rango de varios días se dicen distinto.
export function descripcionBloqueo(
  bloqueo: Bloqueo,
  textosBloqueo: {
    diaCompleto: (fecha: string) => string;
    cuando: (fecha: string, desde: string, hasta: string) => string;
  },
  zona: string,
): string {
  const fecha = fechaCorta(fechaLocal(new Date(bloqueo.iniciaEn), zona));
  if (esDiaCompleto(bloqueo, zona)) {
    const ultimo = fechaLocal(new Date(Date.parse(bloqueo.terminaEn) - 1), zona);
    const fechaFin = fechaCorta(ultimo);
    return fechaFin === fecha ? textosBloqueo.diaCompleto(fecha) : `${fecha} a ${fechaFin}`;
  }
  const [desde, hasta] = rangoLocal(bloqueo.iniciaEn, bloqueo.terminaEn, zona);
  const mismoDia = !hasta.includes(',');
  return mismoDia
    ? textosBloqueo.cuando(fecha, horaLocal(bloqueo.iniciaEn, zona), hasta)
    : `${desde} a ${hasta}`;
}

// Instante UTC (ISO) de una fecha y hora locales de `zona`. Se corrige el desfase de la zona en
// ese instante (dos pasadas por si cae junto a un cambio de horario).
export function instanteLocal(fecha: string, hora: string, zona: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number) as [number, number, number];
  const [horas, minutos] = hora.split(':').map(Number) as [number, number];
  const deseado = Date.UTC(anio, mes - 1, dia, horas, minutos);
  let instante = deseado;
  for (let vuelta = 0; vuelta < 2; vuelta += 1) {
    const fechaVista = fechaLocal(new Date(instante), zona);
    const [h, m] = horaLocal(new Date(instante).toISOString(), zona).split(':').map(Number) as [
      number,
      number,
    ];
    const [a, me, d] = fechaVista.split('-').map(Number) as [number, number, number];
    instante += deseado - Date.UTC(a, me - 1, d, h, m);
  }
  return new Date(instante).toISOString();
}

export type ModoBloqueo = 'rango' | 'dia';

export interface FormularioBloqueo {
  modo: ModoBloqueo;
  fecha: string;
  desde: string;
  hasta: string;
  motivo: string;
}

export interface ContextoBloqueoHoy {
  hoy: string;
  ahora: Date;
  jornada: JornadaAgenda | null;
  citas: readonly CitaAgenda[];
}

export interface RangoBloqueoResuelto {
  iniciaEn: string;
  terminaEn: string;
  desde: string | null;
  hasta: string | null;
}

// Calcula el rango UTC exacto [iniciaEn, terminaEn) que se enviará a POST /bloqueos.
// Para «Día completo» en hoy, calcula «Lo que queda de hoy» (respetando citas en curso) en el
// instante `ahora`; devuelve null si ya no queda jornada disponible hoy o el rango es inválido.
export function rangoBloqueoAEnviar(
  formulario: FormularioBloqueo,
  zona: string,
  contextoHoy?: ContextoBloqueoHoy,
): RangoBloqueoResuelto | null {
  if (formulario.modo === 'dia') {
    if (contextoHoy && formulario.fecha === contextoHoy.hoy) {
      const restante = tramoLoQueQuedaDeHoy({
        jornada: contextoHoy.jornada,
        citas: contextoHoy.citas,
        hoy: contextoHoy.hoy,
        ahora: contextoHoy.ahora,
        zona,
      });
      if (!restante) return null;
      return {
        iniciaEn: instanteLocal(formulario.fecha, restante.desde, zona),
        terminaEn:
          restante.hasta === '24:00'
            ? instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona)
            : instanteLocal(formulario.fecha, restante.hasta, zona),
        desde: restante.desde,
        hasta: restante.hasta,
      };
    }
    return {
      iniciaEn: instanteLocal(formulario.fecha, '00:00', zona),
      terminaEn: instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona),
      desde: null,
      hasta: null,
    };
  }
  if (
    !esHoraValida(formulario.desde) ||
    !esHoraValida(formulario.hasta) ||
    formulario.hasta <= formulario.desde
  ) {
    return null;
  }
  return {
    iniciaEn: instanteLocal(formulario.fecha, formulario.desde, zona),
    terminaEn:
      formulario.hasta === '24:00'
        ? instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona)
        : instanteLocal(formulario.fecha, formulario.hasta, zona),
    desde: formulario.desde,
    hasta: formulario.hasta,
  };
}

// Cuerpo del POST: el barbero omite `barberoId` (la API toma el suyo). Motivo vacío: se omite.
export function cuerpoBloqueo(
  formulario: FormularioBloqueo,
  zona: string,
  rangoResuelto?: Pick<RangoBloqueoResuelto, 'iniciaEn' | 'terminaEn'>,
): CrearBloqueo {
  const motivo = formulario.motivo.trim();
  const [iniciaEn, terminaEn] = rangoResuelto
    ? [rangoResuelto.iniciaEn, rangoResuelto.terminaEn]
    : formulario.modo === 'dia'
      ? [
          instanteLocal(formulario.fecha, '00:00', zona),
          instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona),
        ]
      : [
          instanteLocal(formulario.fecha, formulario.desde, zona),
          formulario.hasta === '24:00'
            ? instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona)
            : instanteLocal(formulario.fecha, formulario.hasta, zona),
        ];
  return { iniciaEn, terminaEn, ...(motivo ? { motivo } : {}) };
}

// Un bloqueo es de día completo si empieza y termina a medianoche local (D-42).
export function esDiaCompleto(bloqueo: Pick<Bloqueo, 'iniciaEn' | 'terminaEn'>, zona: string) {
  return (
    horaLocal(bloqueo.iniciaEn, zona) === '00:00' &&
    horaLocal(bloqueo.terminaEn, zona) === '00:00' &&
    Date.parse(bloqueo.terminaEn) > Date.parse(bloqueo.iniciaEn)
  );
}

const esquemaCitaConflicto = z.object({
  id: z.string(),
  iniciaEn: z.string(),
  terminaEn: z.string(),
});

export type CitaConflicto = z.infer<typeof esquemaCitaConflicto>;

// HORARIO_OCUPADO trae en `detalles` las citas activas del rango (D-42); otro error: null.
export function citasEnConflicto(error: unknown): CitaConflicto[] | null {
  if (!(error instanceof ErrorApi) || error.codigo !== 'HORARIO_OCUPADO') return null;
  const resultado = z.array(esquemaCitaConflicto).safeParse(error.detalles);
  return resultado.success ? resultado.data : [];
}

export function claveBloqueos(barberiaId: string) {
  return [...claveBarberia(barberiaId), 'bloqueos'] as const;
}

const claveAgendaBarberia = (barberiaId: string) =>
  [...claveBarberia(barberiaId), 'agenda'] as const;

// Los que tocan desde hoy en adelante: los pasados ya no se pueden quitar con sentido.
export async function consultarBloqueos(barberiaId: string, desde: string): Promise<Bloqueo[]> {
  const { datos } = await pedir<Bloqueo[]>(
    `/barberias/${encodeURIComponent(barberiaId)}/bloqueos?desde=${desde}&pagina=1&limite=${LIMITE_BLOQUEOS}`,
    { autenticado: true },
  );
  return datos;
}

export function useBloqueos(barberiaId: string, desde: string) {
  return useQuery({
    queryKey: [...claveBloqueos(barberiaId), desde],
    queryFn: () => consultarBloqueos(barberiaId, desde),
  });
}

function useInvalidarAgenda(barberiaId: string) {
  const clienteConsultas = useQueryClient();
  return () =>
    Promise.all([
      clienteConsultas.invalidateQueries({ queryKey: claveAgendaBarberia(barberiaId) }),
      clienteConsultas.invalidateQueries({ queryKey: claveBloqueos(barberiaId) }),
    ]);
}

export function useCrearBloqueo(barberiaId: string) {
  const invalidar = useInvalidarAgenda(barberiaId);
  return useMutation({
    mutationFn: async (cuerpo: CrearBloqueo) => {
      const { datos } = await pedir<Bloqueo>(
        `/barberias/${encodeURIComponent(barberiaId)}/bloqueos`,
        { metodo: 'POST', cuerpo, autenticado: true },
      );
      return datos;
    },
    // Sin await: la recarga no debe demorar la vuelta a la agenda.
    onSuccess: () => void invalidar(),
  });
}

export function useBorrarBloqueo(barberiaId: string) {
  const invalidar = useInvalidarAgenda(barberiaId);
  return useMutation({
    mutationFn: async (bloqueoId: string) => {
      await pedir<undefined>(
        `/barberias/${encodeURIComponent(barberiaId)}/bloqueos/${encodeURIComponent(bloqueoId)}`,
        { metodo: 'DELETE', autenticado: true },
      );
    },
    // NO_ENCONTRADO: ya no existe (otro dispositivo lo borró); también se recarga la lista.
    onSettled: () => void invalidar(),
  });
}
