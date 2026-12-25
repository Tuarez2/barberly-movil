// Agenda del barbero (T4.6; AGE-01 a AGE-03, AGE-06, AGE-11, HU-AGE-01, D-26). GET
// /barberias/:id/agenda con `fecha` (Hoy) o `desde` y `hasta` (Semana); sin `barberoId` la API
// toma la agenda del propio barbero y trae sus huecos (D-41). "Tiempo real" sin sockets: se vuelve
// a pedir cada 30 s y al volver la app al primer plano. La próxima cita la calcula la app (AGE-06).
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { claveBarberia } from '@/api/barberias';
import { pedir } from '@/api/cliente';
import type { Agenda, Bloqueo, CitaAgenda, DiaAgenda, HuecoAgenda } from '@/api/contrato';
import { fechaLocal, horaLocal, sumarDias } from '@/utilidades/fechas';

// Sin zona por defecto (T8.45, D-42): cada pantalla pasa la zonaHoraria de la barbería (ConZona o
// cita.barberia.zonaHoraria).
export const INTERVALO_AGENDA = 30_000;
// D-73 / D-113: otras semanas viven solo en memoria (5 min), nunca heredan el gcTime de 7 días.
export const GC_TIME_OTRA_SEMANA_MS = 5 * 60 * 1000;
export const LIMITE_SEMANAS_NAVEGACION = 12;

const MINUTOS_DIA = 1440;
const MILISEGUNDOS_MINUTO = 60_000;
// RN-10: los bloqueos van en bloques de 15 minutos; un hueco más corto no se ofrece.
const BLOQUE_MINUTOS = 15;
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// D-150: barberoId es obligatorio en la app porque para un PROPIETARIO que atiende la API sin
// barberoId devolvería la agenda de toda la barbería.
export type ConsultaAgenda = ({ fecha: string } | { desde: string; hasta: string }) & {
  barberoId: string;
};

export interface OpcionesAgenda {
  // true para semanas distintas a la actual: clave de 5 segmentos fuera de esClavePersistible
  // (D-73) y gcTime de 5 min en memoria.
  otraSemana?: boolean;
}

export function claveAgenda(
  barberiaId: string,
  consulta: ConsultaAgenda,
  opciones?: OpcionesAgenda,
) {
  if (opciones?.otraSemana) {
    return [...claveBarberia(barberiaId), 'agenda', consulta, 'otra-semana'] as const;
  }
  return [...claveBarberia(barberiaId), 'agenda', consulta] as const;
}

export async function consultarAgenda(
  barberiaId: string,
  consulta: ConsultaAgenda,
): Promise<Agenda> {
  const parametros = Object.entries(consulta)
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`)
    .join('&');
  const { datos } = await pedir<Agenda>(
    `/barberias/${encodeURIComponent(barberiaId)}/agenda?${parametros}`,
    { autenticado: true },
  );
  return datos;
}

// Llama a `alVolver` cuando la app vuelve al primer plano; `alVolver` debe ser estable.
function useAlVolverAlFrente(alVolver: () => unknown) {
  useEffect(() => {
    let anterior = AppState.currentState;
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active' && anterior !== 'active') void alVolver();
      anterior = estado;
    });
    return () => suscripcion.remove();
  }, [alVolver]);
}

export function useAgenda(barberiaId: string, consulta: ConsultaAgenda, opciones?: OpcionesAgenda) {
  const otraSemana = opciones?.otraSemana === true;
  const resultado = useQuery({
    queryKey: claveAgenda(barberiaId, consulta, opciones),
    queryFn: () => consultarAgenda(barberiaId, consulta),
    refetchInterval: INTERVALO_AGENDA,
    ...(otraSemana ? { gcTime: GC_TIME_OTRA_SEMANA_MS } : {}),
  });
  // `refetch` es estable entre renders.
  useAlVolverAlFrente(resultado.refetch);
  return resultado;
}

// "Ahora" que avanza cada 30 s y al volver al primer plano: mueve la línea de la hora y la cita
// destacada sin esperar a la API.
export function useAhora(intervalo = INTERVALO_AGENDA): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const temporizador = setInterval(() => setAhora(new Date()), intervalo);
    return () => clearInterval(temporizador);
  }, [intervalo]);
  const actualizar = useCallback(() => setAhora(new Date()), []);
  useAlVolverAlFrente(actualizar);
  return ahora;
}

export function esFechaValida(fecha: unknown): fecha is string {
  return typeof fecha === 'string' && FORMATO_FECHA.test(fecha);
}

export function hoyLocal(ahora: Date, zona: string): string {
  return fechaLocal(ahora, zona);
}

// Lunes de la semana de una fecha AAAA-MM-DD (la semana va de lunes a domingo).
export function lunesDe(fecha: string): string {
  const diaSemana = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return sumarDias(fecha, -((diaSemana + 6) % 7));
}

export function semanaDe(fecha: string): { desde: string; hasta: string } {
  const desde = lunesDe(fecha);
  return { desde, hasta: sumarDias(desde, 6) };
}

export function semanaDesplazada(
  hoy: string,
  desplazamiento: number,
): { desde: string; hasta: string } {
  const base = lunesDe(hoy);
  const desde = sumarDias(base, desplazamiento * 7);
  return { desde, hasta: sumarDias(desde, 6) };
}

// Minutos desde la medianoche local de `fecha`: 0 si el instante cae antes y 1440 si cae después.
export function minutosEnDia(iso: string, fecha: string, zona: string): number {
  const instante = new Date(iso);
  const dia = fechaLocal(instante, zona);
  if (dia < fecha) return 0;
  if (dia > fecha) return MINUTOS_DIA;
  const [horas, minutos] = horaLocal(iso, zona).split(':').map(Number) as [number, number];
  return horas * 60 + minutos;
}

export function horaDeMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  return `${String(horas).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

export function minutosDeHora(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number) as [number, number];
  return horas * 60 + minutos;
}

export function duracionMinutos(tramo: { iniciaEn: string; terminaEn: string }): number {
  return Math.round(
    (Date.parse(tramo.terminaEn) - Date.parse(tramo.iniciaEn)) / MILISEGUNDOS_MINUTO,
  );
}

export const esActiva = (cita: CitaAgenda) =>
  cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA';

// Las canceladas liberan el horario y no se dibujan (tampoco cuentan en totalCitas).
export function citasVisibles(dia: DiaAgenda): CitaAgenda[] {
  return dia.citas.filter((cita) => cita.estado !== 'CANCELADA');
}

export interface CitaDestacada {
  id: string;
  enCurso: boolean;
}

// AGE-06: la cita activa en curso o, si no hay, la siguiente que empieza.
export function proximaCita(citas: CitaAgenda[], ahora: Date): CitaDestacada | null {
  const instante = ahora.getTime();
  const siguiente = citas
    .filter((cita) => esActiva(cita) && Date.parse(cita.terminaEn) > instante)
    .sort((a, b) => Date.parse(a.iniciaEn) - Date.parse(b.iniciaEn))[0];
  if (!siguiente) return null;
  return { id: siguiente.id, enCurso: Date.parse(siguiente.iniciaEn) <= instante };
}

export interface ResumenDia {
  citas: number;
  hechas: number;
  porAtender: number;
}

export function resumenDia(dia: DiaAgenda | undefined, ahora: Date): ResumenDia {
  if (!dia) return { citas: 0, hechas: 0, porAtender: 0 };
  const instante = ahora.getTime();
  return {
    citas: dia.totalCitas,
    hechas: dia.citas.filter((cita) => cita.estado === 'COMPLETADA').length,
    porAtender: dia.citas.filter((cita) => esActiva(cita) && Date.parse(cita.terminaEn) > instante)
      .length,
  };
}

export interface Tramo {
  inicio: number;
  fin: number;
}

// Resta tramos ocupados de `base` y devuelve los tramos libres restantes, ordenados y disjuntos.
export function restarTramos(base: Tramo, ocupados: readonly Tramo[]): Tramo[] {
  const relevantes = ocupados
    .filter((ocupado) => ocupado.fin > base.inicio && ocupado.inicio < base.fin)
    .sort((a, b) => a.inicio - b.inicio);
  const libres: Tramo[] = [];
  let cursor = base.inicio;
  for (const ocupado of relevantes) {
    if (ocupado.inicio > cursor) libres.push({ inicio: cursor, fin: ocupado.inicio });
    cursor = Math.max(cursor, ocupado.fin);
    if (cursor >= base.fin) break;
  }
  if (cursor < base.fin) libres.push({ inicio: cursor, fin: base.fin });
  return libres;
}

// Une tramos libres consecutivos o solapados en un solo bloque (p. ej. 09:30–10:30 y 10:30–12:00).
export function unirTramosConsecutivos(tramos: readonly Tramo[]): Tramo[] {
  if (tramos.length === 0) return [];
  const ordenados = [...tramos].sort((a, b) => a.inicio - b.inicio);
  const unidos: Tramo[] = [{ ...ordenados[0]! }];
  for (let i = 1; i < ordenados.length; i += 1) {
    const actual = ordenados[i]!;
    const ultimo = unidos[unidos.length - 1]!;
    if (actual.inicio <= ultimo.fin) {
      ultimo.fin = Math.max(ultimo.fin, actual.fin);
    } else {
      unidos.push({ ...actual });
    }
  }
  return unidos;
}

// Resta citas/bloqueos, une huecos consecutivos y descarta tramos menores de 15 minutos (RN-10).
export function depurarHuecosLibres(libres: readonly Tramo[], ocupados: readonly Tramo[]): Tramo[] {
  const sinCruces = libres.flatMap((tramo) => restarTramos(tramo, ocupados));
  return unirTramosConsecutivos(sinCruces).filter(
    (tramo) => tramo.fin - tramo.inicio >= BLOQUE_MINUTOS,
  );
}

// Huecos que aún sirven para bloquear: los de un día pasado no; los de hoy, desde el próximo bloque
// de 15 minutos; nunca solapan citas ni bloqueos y los consecutivos se unen en un solo bloque.
export function huecosLibres(
  huecos: HuecoAgenda[] | null,
  fecha: string,
  ahora: Date,
  zona: string,
  ocupados: readonly Tramo[] = [],
): Tramo[] {
  const hoy = hoyLocal(ahora, zona);
  if (!huecos || fecha < hoy) return [];
  const desde =
    fecha === hoy
      ? Math.ceil(minutosEnDia(ahora.toISOString(), fecha, zona) / BLOQUE_MINUTOS) * BLOQUE_MINUTOS
      : 0;
  const recortados = huecos
    .map((hueco) => ({
      inicio: Math.max(minutosEnDia(hueco.iniciaEn, fecha, zona), desde),
      fin: minutosEnDia(hueco.terminaEn, fecha, zona),
    }))
    .filter((tramo) => tramo.fin > tramo.inicio);
  return depurarHuecosLibres(recortados, ocupados);
}

export function tramoBloqueo(bloqueo: Bloqueo, fecha: string, zona: string): Tramo {
  return {
    inicio: minutosEnDia(bloqueo.iniciaEn, fecha, zona),
    fin: minutosEnDia(bloqueo.terminaEn, fecha, zona),
  };
}

// "Carlos Mendoza" → "Carlos M.": cabe en la línea de tiempo.
export function nombreCorto(nombre: string | null, respaldo: string): string {
  const [primero, segundo] = (nombre ?? '').trim().split(/\s+/);
  if (!primero) return respaldo;
  return segundo ? `${primero} ${segundo.charAt(0).toUpperCase()}.` : primero;
}

function sumaMinutos(tramos: { iniciaEn: string; terminaEn: string }[]): number {
  return tramos.reduce((total, tramo) => total + Math.max(duracionMinutos(tramo), 0), 0);
}

export interface OcupacionDia {
  ocupados: number;
  libres: number;
}

// Minutos con citas (no canceladas) y minutos libres de la jornada. Sin huecos (agenda de toda la
// barbería) no hay jornada que medir: libres 0.
export function ocupacionDia(dia: DiaAgenda): OcupacionDia {
  return { ocupados: sumaMinutos(citasVisibles(dia)), libres: sumaMinutos(dia.huecos ?? []) };
}

// Fracción 0 a 1, o null si el día no tiene jornada ni citas (cerrado).
export function fraccionOcupada({ ocupados, libres }: OcupacionDia): number | null {
  const jornada = ocupados + libres;
  return jornada > 0 ? Math.min(ocupados / jornada, 1) : null;
}

export interface ResumenSemana {
  citas: number;
  ocupacion: number | null;
  hechas: number;
  porAtender: number;
  ausentes: number;
  sinCerrar: number;
}

export function resumenSemana(dias: DiaAgenda[], ahora: Date = new Date()): ResumenSemana {
  const total = dias.reduce<OcupacionDia>(
    (suma, dia) => {
      const ocupacion = ocupacionDia(dia);
      return {
        ocupados: suma.ocupados + ocupacion.ocupados,
        libres: suma.libres + ocupacion.libres,
      };
    },
    { ocupados: 0, libres: 0 },
  );
  const instante = ahora.getTime();
  const citas = dias.flatMap((dia) => dia.citas);
  return {
    citas: dias.reduce((suma, dia) => suma + dia.totalCitas, 0),
    ocupacion: fraccionOcupada(total),
    hechas: citas.filter((cita) => cita.estado === 'COMPLETADA').length,
    porAtender: citas.filter((cita) => esActiva(cita) && Date.parse(cita.terminaEn) > instante)
      .length,
    ausentes: citas.filter((cita) => cita.estado === 'AUSENTE').length,
    // AGE-11: citas que ya debían cerrarse (RN-20).
    sinCerrar: citas.filter((cita) => cita.pendienteDeCierre).length,
  };
}
