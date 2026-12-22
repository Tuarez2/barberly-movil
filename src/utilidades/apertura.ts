// Cálculo de próxima apertura en la zona horaria de la barbería (E4B.P, T8.59):
// respeta horarios semanales, pausas y cierres programados.
import type { CierreBarberia, HorarioBarberia } from '@/api/contrato';
import { textos } from '@/textos';

import { diaMesLocal, diferenciaDias, fechaLocal, horaLocal, sumarDias } from './fechas';

type Intervalo = [number, number];

const DIAS_SEMANA_MINUSCULA = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
] as const;

const HORIZONTE_DIAS = 8;

function restarIntervalo(tramos: Intervalo[], quitar: Intervalo): Intervalo[] {
  const [desde, hasta] = quitar;
  return tramos.flatMap(([inicio, fin]): Intervalo[] => {
    if (hasta <= inicio || desde >= fin) return [[inicio, fin]];
    const restos: Intervalo[] = [];
    if (desde > inicio) restos.push([inicio, desde]);
    if (hasta < fin) restos.push([hasta, fin]);
    return restos;
  });
}

// Convierte una fecha local AAAA-MM-DD y hora HH:mm en la zona IANA indicada a milisegundos UTC.
function instanteEnZona(fechaIso: string, hhmm: string, zona: string): number {
  const [anio, mes, dia] = fechaIso.split('-').map(Number) as [number, number, number];
  const [hora, minuto] = hhmm.split(':').map(Number) as [number, number];
  const objetivoUtc = Date.UTC(anio, mes - 1, dia, hora, minuto, 0, 0);

  let candidato = objetivoUtc;
  for (let intento = 0; intento < 2; intento += 1) {
    const fechaActual = fechaLocal(new Date(candidato), zona);
    const horaActual = horaLocal(new Date(candidato).toISOString(), zona);
    const [a2, m2, d2] = fechaActual.split('-').map(Number) as [number, number, number];
    const [h2, min2] = horaActual.split(':').map(Number) as [number, number];
    const vistoUtc = Date.UTC(a2, m2 - 1, d2, h2, min2, 0, 0);
    const desfase = vistoUtc - objetivoUtc;
    if (desfase === 0) break;
    candidato -= desfase;
  }
  return candidato;
}

function diaSemanaDeFecha(fechaIso: string): number {
  const [anio, mes, dia] = fechaIso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
}

export function formatearHoraSinCeroInicial(hhmm: string): string {
  return hhmm.replace(/^0(?=\d:)/, '');
}

export interface DatosAperturaBarberia {
  abierta: boolean;
  cierraA: string | null;
  horarios: readonly HorarioBarberia[];
  cierres: readonly CierreBarberia[];
  zonaHoraria: string;
  visibleParaClientes?: boolean;
  fechaRegresoEn?: string | null;
}

type HorarioConCierres = Pick<DatosAperturaBarberia, 'horarios' | 'cierres' | 'zonaHoraria'>;

function intervalosDeCierre(cierres: readonly CierreBarberia[]): Intervalo[] {
  return cierres
    .map((c): Intervalo => [Date.parse(c.iniciaEn), Date.parse(c.terminaEn)])
    .filter(([inicio, fin]) => Number.isFinite(inicio) && Number.isFinite(fin) && fin > inicio);
}

function jornada(
  horario: HorarioBarberia,
  fecha: string,
  zona: string,
  cierres: Intervalo[],
): { tramos: Intervalo[]; pausa: Intervalo | undefined } {
  const apertura = instanteEnZona(fecha, horario.horaApertura, zona);
  const cierre = instanteEnZona(fecha, horario.horaCierre, zona);
  if (cierre <= apertura) return { tramos: [], pausa: undefined };

  const pausa: Intervalo | undefined =
    horario.inicioPausa && horario.finPausa
      ? [
          instanteEnZona(fecha, horario.inicioPausa, zona),
          instanteEnZona(fecha, horario.finPausa, zona),
        ]
      : undefined;
  const tramos: Intervalo[] = pausa
    ? [
        [apertura, pausa[0]],
        [pausa[1], cierre],
      ]
    : [[apertura, cierre]];
  const tramosValidos = tramos.filter(([inicio, fin]) => fin > inicio);
  return { tramos: cierres.reduce(restarIntervalo, tramosValidos), pausa };
}

function buscarProximaApertura(
  horarios: readonly HorarioBarberia[],
  cierres: Intervalo[],
  zona: string,
  ahoraMs: number,
  hoy: string,
): number | undefined {
  // Examina una semana desde hoy y desde el fin de cada cierre que pueda tapar la semana entera.
  const inicios = new Set([
    hoy,
    ...cierres.filter(([, fin]) => fin > ahoraMs).map(([, fin]) => fechaLocal(new Date(fin), zona)),
  ]);
  let fechaRevisada = '';
  for (const inicio of [...inicios].sort()) {
    for (let offset = 0; offset < HORIZONTE_DIAS; offset += 1) {
      const fecha = sumarDias(inicio, offset);
      if (fecha <= fechaRevisada) continue;
      fechaRevisada = fecha;
      const horario = horarios.find((h) => h.diaSemana === diaSemanaDeFecha(fecha));
      if (!horario) continue;

      const siguiente = jornada(horario, fecha, zona, cierres).tramos.find(
        ([abre]) => abre > ahoraMs,
      );
      if (siguiente) return siguiente[0];
    }
  }
  return undefined;
}

function datosProximaApertura(instante: number, hoy: string, zona: string) {
  const apertura = new Date(instante);
  const fecha = fechaLocal(apertura, zona);
  return {
    dias: diferenciaDias(hoy, fecha),
    hora: horaLocal(apertura.toISOString(), zona),
    nombreDia: DIAS_SEMANA_MINUSCULA[diaSemanaDeFecha(fecha)] ?? '',
  };
}

export function proximaAperturaBarberia(
  barberia: HorarioConCierres,
  ahora: Date = new Date(),
): string | null {
  if (barberia.horarios.length === 0) return null;
  const zona = barberia.zonaHoraria || 'America/Guayaquil';
  const hoy = fechaLocal(ahora, zona);
  const instante = buscarProximaApertura(
    barberia.horarios,
    intervalosDeCierre(barberia.cierres),
    zona,
    ahora.getTime(),
    hoy,
  );
  if (instante === undefined) return null;

  const { dias, hora, nombreDia } = datosProximaApertura(instante, hoy, zona);
  const horaCorta = formatearHoraSinCeroInicial(hora);
  if (dias === 0) return textos.detalleBarberia.cerradaAbreHoy(horaCorta);
  if (dias === 1) return textos.detalleBarberia.cerradaAbreManana(horaCorta);
  return textos.detalleBarberia.cerradaAbreDia(nombreDia, horaCorta);
}

// D-124: lo que la tabla de la semana dice de hoy. Reutiliza `jornada`, el mismo cálculo del estado y de
// la próxima apertura, y compara con la jornada sin cierres: un cierre fuera de la jornada o dentro
// de la pausa no la cambia, y entonces se muestra el horario normal aunque ya haya pasado.
export type HorarioDeHoy =
  | { tipo: 'normal' }
  | { tipo: 'tramos'; tramos: [string, string][] }
  | { tipo: 'cierre-especial' }
  | { tipo: 'sin-horario' };

export function horarioDeHoy(
  barberia: Pick<DatosAperturaBarberia, 'horarios' | 'cierres' | 'zonaHoraria'>,
  ahora: Date,
): { diaSemana: number; fecha: string; detalle: HorarioDeHoy } {
  const zona = barberia.zonaHoraria || 'America/Guayaquil';
  const fecha = fechaLocal(ahora, zona);
  const diaSemana = diaSemanaDeFecha(fecha);
  const cierres = intervalosDeCierre(barberia.cierres);
  const ordenar = (a: Intervalo, b: Intervalo) => a[0] - b[0];
  const delDia = barberia.horarios.filter((h) => h.diaSemana === diaSemana);
  const normales = delDia.flatMap((h) => jornada(h, fecha, zona, []).tramos).sort(ordenar);
  if (normales.length === 0) return { diaSemana, fecha, detalle: { tipo: 'sin-horario' } };

  const vigentes = delDia.flatMap((h) => jornada(h, fecha, zona, cierres).tramos).sort(ordenar);
  const igual =
    vigentes.length === normales.length &&
    vigentes.every((tramo, i) => tramo[0] === normales[i]?.[0] && tramo[1] === normales[i]?.[1]);
  if (igual) return { diaSemana, fecha, detalle: { tipo: 'normal' } };
  if (vigentes.length === 0) return { diaSemana, fecha, detalle: { tipo: 'cierre-especial' } };
  const hora = (instante: number) => horaLocal(new Date(instante).toISOString(), zona);
  return {
    diaSemana,
    fecha,
    detalle: {
      tipo: 'tramos',
      tramos: vigentes.map(([i, f]): [string, string] => [hora(i), hora(f)]),
    },
  };
}

export function estadoHorarioBarberia(
  barberia: DatosAperturaBarberia,
  ahora: Date,
): { diaSemana: number; estado: 'abierto' | 'pausa' | 'cerrado'; texto: string } {
  const zona = barberia.zonaHoraria || 'America/Guayaquil';
  const hoy = fechaLocal(ahora, zona);
  const diaSemana = diaSemanaDeFecha(hoy);
  const t = textos.detalleBarberia;
  if (barberia.visibleParaClientes === false) {
    return { diaSemana, estado: 'cerrado', texto: estadoAperturaBarberia(barberia, ahora) };
  }

  const ahoraMs = ahora.getTime();
  const cierres = intervalosDeCierre(barberia.cierres);
  const horario = barberia.horarios.find((h) => h.diaSemana === diaSemana);
  const jornadaHoy = horario ? jornada(horario, hoy, zona, cierres) : undefined;
  const tramoActual = jornadaHoy?.tramos.find(
    ([inicio, fin]) => inicio <= ahoraMs && ahoraMs < fin,
  );
  if (tramoActual) {
    const hora = horaLocal(new Date(tramoActual[1]).toISOString(), zona);
    return { diaSemana, estado: 'abierto', texto: t.hoyAbierto(hora) };
  }

  const instante = buscarProximaApertura(barberia.horarios, cierres, zona, ahoraMs, hoy);
  if (instante === undefined) return { diaSemana, estado: 'cerrado', texto: t.cerradoDia };
  const { dias, hora, nombreDia } = datosProximaApertura(instante, hoy, zona);
  const pausa = jornadaHoy?.pausa;
  const enCierre = cierres.some(([inicio, fin]) => inicio <= ahoraMs && ahoraMs < fin);
  if (dias === 0 && pausa && pausa[0] <= ahoraMs && ahoraMs < pausa[1] && !enCierre) {
    return { diaSemana, estado: 'pausa', texto: t.hoyEnPausa(hora) };
  }

  const texto =
    dias === 0
      ? t.hoyAbre(hora)
      : dias === 1
        ? t.hoyAbreManana(hora)
        : t.hoyAbreDia(nombreDia, hora);
  return { diaSemana, estado: 'cerrado', texto };
}

export function estadoAperturaBarberia(
  barberia: DatosAperturaBarberia,
  ahora: Date = new Date(),
): string {
  if (barberia.visibleParaClientes === false) {
    return barberia.fechaRegresoEn
      ? textos.detalleBarberia.cerradaTemporalmenteEstadoRegreso(
          diaMesLocal(barberia.fechaRegresoEn, barberia.zonaHoraria),
        )
      : textos.detalleBarberia.cerradaTemporalmente;
  }
  if (barberia.abierta) {
    return barberia.cierraA
      ? textos.detalleBarberia.abiertoCierra(barberia.cierraA)
      : textos.detalleBarberia.abierto;
  }
  return proximaAperturaBarberia(barberia, ahora) ?? textos.explorar.cerrada;
}
