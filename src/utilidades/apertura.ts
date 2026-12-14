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

export function proximaAperturaBarberia(
  barberia: Pick<DatosAperturaBarberia, 'horarios' | 'cierres' | 'zonaHoraria'>,
  ahora: Date = new Date(),
): string | null {
  if (barberia.horarios.length === 0) return null;

  const zona = barberia.zonaHoraria || 'America/Guayaquil';
  const ahoraMs = ahora.getTime();
  const hoyIso = fechaLocal(ahora, zona);
  const cierresMs: Intervalo[] = barberia.cierres
    .map((c): Intervalo => [Date.parse(c.iniciaEn), Date.parse(c.terminaEn)])
    .filter(([ini, fin]) => Number.isFinite(ini) && Number.isFinite(fin) && fin > ini);

  for (let offset = 0; offset < HORIZONTE_DIAS; offset += 1) {
    const fecha = sumarDias(hoyIso, offset);
    const diaSemana = diaSemanaDeFecha(fecha);
    const horario = barberia.horarios.find((h) => h.diaSemana === diaSemana);
    if (!horario) continue;

    let tramos: Intervalo[] = [];
    const aperturaMs = instanteEnZona(fecha, horario.horaApertura, zona);
    const cierreMs = instanteEnZona(fecha, horario.horaCierre, zona);
    if (cierreMs <= aperturaMs) continue;

    if (horario.inicioPausa && horario.finPausa) {
      const inicioPausaMs = instanteEnZona(fecha, horario.inicioPausa, zona);
      const finPausaMs = instanteEnZona(fecha, horario.finPausa, zona);
      if (inicioPausaMs > aperturaMs) tramos.push([aperturaMs, inicioPausaMs]);
      if (cierreMs > finPausaMs) tramos.push([finPausaMs, cierreMs]);
    } else {
      tramos.push([aperturaMs, cierreMs]);
    }

    for (const cierre of cierresMs) {
      tramos = restarIntervalo(tramos, cierre);
    }

    const siguiente = tramos.find(([inicio, fin]) => fin > ahoraMs && inicio > ahoraMs);
    if (!siguiente) continue;

    const instanteApertura = new Date(siguiente[0]);
    const fechaApertura = fechaLocal(instanteApertura, zona);
    const horaCorta = formatearHoraSinCeroInicial(horaLocal(instanteApertura.toISOString(), zona));
    const dias = diferenciaDias(hoyIso, fechaApertura);

    if (dias <= 0) {
      return textos.detalleBarberia.cerradaAbreHoy(horaCorta);
    }
    if (dias === 1) {
      return textos.detalleBarberia.cerradaAbreManana(horaCorta);
    }
    const nombreDia = DIAS_SEMANA_MINUSCULA[diaSemanaDeFecha(fechaApertura)] ?? '';
    return textos.detalleBarberia.cerradaAbreDia(nombreDia, horaCorta);
  }

  return null;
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
