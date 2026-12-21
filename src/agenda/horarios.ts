// Días, validación y utilidades del horario semanal del barbero (ADM-06, RN-05, RN-10, RN-24,
// D-31, D-44). Sigue la validación de horas en bloques de 15 minutos de Bloquear horario.
import type { Href } from 'expo-router';
import type { UseFormSetError } from 'react-hook-form';
import { z } from 'zod';

import { ErrorApi } from '@/api/cliente';
import type { DiaHorario, HorarioAtencion } from '@/api/contrato';
import { textos } from '@/textos';
import { erroresPorCampo } from '@/textos/errores';

import { horaDeMinutos, minutosDeHora, restarTramos, type Tramo } from './agenda';
import { enBloque } from './bloqueos';
import { EJE_SEMANA_DEFECTO, type EjeFranja, type TramoFranja } from './franja-dia';

// diaSemana 0 es domingo; la semana se muestra de lunes a domingo. El slug va en la ruta [dia].
export const DIAS = [
  { numero: 1, slug: 'lunes', nombre: 'Lunes' },
  { numero: 2, slug: 'martes', nombre: 'Martes' },
  { numero: 3, slug: 'miercoles', nombre: 'Miércoles' },
  { numero: 4, slug: 'jueves', nombre: 'Jueves' },
  { numero: 5, slug: 'viernes', nombre: 'Viernes' },
  { numero: 6, slug: 'sabado', nombre: 'Sábado' },
  { numero: 0, slug: 'domingo', nombre: 'Domingo' },
] as const;

export type Dia = (typeof DIAS)[number];

const FORMATO_HORA_DIA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function diaPorSlug(slug: string | undefined): Dia | undefined {
  return DIAS.find((dia) => dia.slug === slug);
}

export function diaPorNumero(numero: number): Dia | undefined {
  return DIAS.find((dia) => dia.numero === numero);
}

export function esHoraDiaValida(hora: string): boolean {
  return FORMATO_HORA_DIA.test(hora);
}

export function rutaEditarDia(slug: Dia['slug']): Href {
  return { pathname: '/(barbero)/agenda/disponibilidad/[dia]', params: { dia: slug } };
}

export function horarioGeneral(horarios: readonly HorarioAtencion[]): DiaHorario[] {
  return horarios
    .filter((fila) => fila.barberoId === null)
    .map(({ diaSemana, horaApertura, horaCierre, inicioPausa, finPausa }) => ({
      diaSemana,
      horaApertura,
      horaCierre,
      inicioPausa,
      finPausa,
    }));
}

export function horarioDeBarbero(
  horarios: readonly HorarioAtencion[],
  barberoId: string,
): DiaHorario[] {
  return horarios
    .filter((fila) => fila.barberoId === barberoId)
    .map(({ diaSemana, horaApertura, horaCierre, inicioPausa, finPausa }) => ({
      diaSemana,
      horaApertura,
      horaCierre,
      inicioPausa,
      finPausa,
    }));
}

// Los demás días tal cual y este solo si queda abierto (D-31), ordenados por diaSemana.
export function horarioConDia(
  actuales: readonly DiaHorario[],
  nuevo: DiaHorario | null,
  diaSemana: number,
): DiaHorario[] {
  const otros = actuales.filter((fila) => fila.diaSemana !== diaSemana);
  return (nuevo ? [...otros, nuevo] : otros).sort((a, b) => a.diaSemana - b.diaSemana);
}

const esquemaValores = z.object({
  abierto: z.boolean(),
  horaApertura: z.string().trim(),
  horaCierre: z.string().trim(),
  conPausa: z.boolean(),
  inicioPausa: z.string().trim(),
  finPausa: z.string().trim(),
});

export type ValoresDia = z.infer<typeof esquemaValores>;

function validarHoraDia(hora: string): string | null {
  if (!FORMATO_HORA_DIA.test(hora)) return textos.bloqueos.errores.hora;
  if (!enBloque(hora)) return textos.bloqueos.errores.bloque;
  return null;
}

// Mismo patrón de bloques de 15 minutos que Bloquear horario (RN-10). Un día apagado no se valida
// porque se omite del PUT (D-31).
export const esquemaFormularioDia = esquemaValores.superRefine((valores, contexto) => {
  if (!valores.abierto) return;

  let horarioValido = true;
  for (const campo of ['horaApertura', 'horaCierre'] as const) {
    const problema = validarHoraDia(valores[campo]);
    if (problema) {
      horarioValido = false;
      contexto.addIssue({ code: 'custom', path: [campo], message: problema });
    }
  }
  if (horarioValido && valores.horaCierre <= valores.horaApertura) {
    horarioValido = false;
    contexto.addIssue({
      code: 'custom',
      path: ['horaCierre'],
      message: textos.bloqueos.errores.orden,
    });
  }

  if (!valores.conPausa) return;

  let pausaValida = true;
  for (const campo of ['inicioPausa', 'finPausa'] as const) {
    const problema = validarHoraDia(valores[campo]);
    if (problema) {
      pausaValida = false;
      contexto.addIssue({ code: 'custom', path: [campo], message: problema });
    }
  }
  if (pausaValida && valores.finPausa <= valores.inicioPausa) {
    pausaValida = false;
    contexto.addIssue({
      code: 'custom',
      path: ['finPausa'],
      message: textos.editarMiDia.errores.ordenPausa,
    });
  }
  if (horarioValido && pausaValida) {
    if (valores.inicioPausa < valores.horaApertura) {
      contexto.addIssue({
        code: 'custom',
        path: ['inicioPausa'],
        message: textos.editarMiDia.errores.pausaFuera,
      });
    }
    if (valores.finPausa > valores.horaCierre) {
      contexto.addIssue({
        code: 'custom',
        path: ['finPausa'],
        message: textos.editarMiDia.errores.pausaFuera,
      });
    }
  }
});

export function diaDe(valores: ValoresDia, diaSemana: number): DiaHorario {
  return {
    diaSemana,
    horaApertura: valores.horaApertura,
    horaCierre: valores.horaCierre,
    inicioPausa: valores.conPausa ? valores.inicioPausa : null,
    finPausa: valores.conPausa ? valores.finPausa : null,
  };
}

// Precarga las horas del propio día o, si no trabajaba, las del horario general de la barbería.
export function valoresDia(fila?: DiaHorario, general?: DiaHorario): ValoresDia {
  const base = fila ?? general;
  return {
    abierto: fila !== undefined,
    horaApertura: base?.horaApertura ?? '09:00',
    horaCierre: base?.horaCierre ?? '18:00',
    conPausa: (fila?.inicioPausa ?? null) !== null,
    inicioPausa: fila?.inicioPausa ?? general?.inicioPausa ?? '13:00',
    finPausa: fila?.finPausa ?? general?.finPausa ?? '14:00',
  };
}

// "09:00 – 18:00 · Pausa 13:00 – 14:00" o el texto de cerrado.
export function resumenDia(
  fila: Pick<DiaHorario, 'horaApertura' | 'horaCierre' | 'inicioPausa' | 'finPausa'> | undefined,
  cerrado = textos.disponibilidad.cerrado,
): string {
  if (!fila) return cerrado;
  const rango = textos.disponibilidad.rango(fila.horaApertura, fila.horaCierre);
  if (!fila.inicioPausa || !fila.finPausa) return rango;
  return `${rango} · ${textos.disponibilidad.pausa(fila.inicioPausa, fila.finPausa)}`;
}

const CAMPOS_HORA = ['horaApertura', 'horaCierre', 'inicioPausa', 'finPausa'] as const;

// DATOS_INVALIDOS de la API ("horarios.<indice>.<campo>") junto al campo de este día.
export function marcarErroresDia(
  setError: UseFormSetError<ValoresDia>,
  error: unknown,
  indiceDia: number,
): void {
  for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
    const [raiz, indice, nombre] = campo.split('.');
    const conocido = CAMPOS_HORA.find((otro) => otro === nombre);
    if (raiz === 'horarios' && Number(indice) === indiceDia && conocido) {
      setError(conocido, { message: mensaje });
    }
  }
}

const BLOQUE_MINUTOS = 15;
const MINUTOS_DIA = 24 * 60;

export type EstadoDiaDisponibilidad =
  'noTrabaja' | 'barberiaCerrada' | 'fueraDelGeneral' | 'activa';

export interface JornadaEfectivaDia {
  estado: EstadoDiaDisponibilidad;
  tramosTrabajo: Tramo[];
  tramosPausa: Tramo[];
  minutosNetos: number;
}

function pausasDeHorarios(horarios: readonly (DiaHorario | undefined)[]): Tramo[] {
  const pausas: Tramo[] = [];
  for (const fila of horarios) {
    if (!fila?.inicioPausa || !fila?.finPausa) continue;
    if (!FORMATO_HORA_DIA.test(fila.inicioPausa) || !FORMATO_HORA_DIA.test(fila.finPausa)) continue;
    const inicio = minutosDeHora(fila.inicioPausa);
    const fin = minutosDeHora(fila.finPausa);
    if (fin > inicio) pausas.push({ inicio, fin });
  }
  return pausas;
}

// Calcula la jornada efectiva de un día exactamente como `jornada()` de la API (RN-05, D-31):
// cruce del horario general con el del barbero menos la pausa general y la propia (sin descontar
// dos veces si se solapan o coinciden).
export function jornadaEfectivaDia(
  propio: DiaHorario | undefined,
  general: DiaHorario | undefined,
): JornadaEfectivaDia {
  if (!propio) {
    return { estado: 'noTrabaja', tramosTrabajo: [], tramosPausa: [], minutosNetos: 0 };
  }
  if (!general) {
    return { estado: 'barberiaCerrada', tramosTrabajo: [], tramosPausa: [], minutosNetos: 0 };
  }
  const fuera =
    propio.horaApertura < general.horaApertura || propio.horaCierre > general.horaCierre;
  const estado: EstadoDiaDisponibilidad = fuera ? 'fueraDelGeneral' : 'activa';

  const inicio = Math.max(minutosDeHora(general.horaApertura), minutosDeHora(propio.horaApertura));
  const fin = Math.min(minutosDeHora(general.horaCierre), minutosDeHora(propio.horaCierre));
  if (inicio >= fin) {
    return { estado, tramosTrabajo: [], tramosPausa: [], minutosNetos: 0 };
  }

  const base: Tramo = { inicio, fin };
  const pausas = pausasDeHorarios([general, propio]);
  const tramosTrabajo = restarTramos(base, pausas);
  const tramosPausa = restarTramos(base, tramosTrabajo);
  const minutosNetos = tramosTrabajo.reduce((suma, tramo) => suma + (tramo.fin - tramo.inicio), 0);
  return { estado, tramosTrabajo, tramosPausa, minutosNetos };
}

export interface ResumenSemanalHorario {
  minutosNetos: number;
  diasLaborables: number;
}

// Total neto semanal (sin pausas, descontando pausa general y propia sin duplicar).
export function resumenSemanalHorario(
  generales: readonly DiaHorario[],
  propios: readonly DiaHorario[],
): ResumenSemanalHorario {
  let minutosNetos = 0;
  let diasLaborables = 0;
  for (const dia of DIAS) {
    const general = generales.find((fila) => fila.diaSemana === dia.numero);
    const propio = propios.find((fila) => fila.diaSemana === dia.numero);
    const efectiva = jornadaEfectivaDia(propio, general);
    minutosNetos += efectiva.minutosNetos;
    if (efectiva.minutosNetos > 0) diasLaborables += 1;
  }
  return { minutosNetos, diasLaborables };
}

// "59 h", "58 h 30 min", "45 min" o "0 h".
export function formatearHorasNetas(minutos: number): string {
  if (minutos <= 0) return '0 h';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (resto === 0) return `${horas} h`;
  if (horas === 0) return `${resto} min`;
  return `${horas} h ${resto} min`;
}

// Eje común de Mi disponibilidad: sale del horario general de la barbería; si no tiene horario
// general cargado, usa los propios del barbero o el respaldo 09:00–20:00.
export function ejeHorarioSemanal(
  generales: readonly DiaHorario[],
  propios: readonly DiaHorario[],
): EjeFranja {
  const fuente = generales.length > 0 ? generales : propios;
  let minInicio = Number.POSITIVE_INFINITY;
  let maxFin = Number.NEGATIVE_INFINITY;
  for (const fila of fuente) {
    const inicio = minutosDeHora(fila.horaApertura);
    const fin = minutosDeHora(fila.horaCierre);
    if (fin > inicio) {
      minInicio = Math.min(minInicio, inicio);
      maxFin = Math.max(maxFin, fin);
    }
  }
  if (!Number.isFinite(minInicio) || !Number.isFinite(maxFin) || maxFin <= minInicio) {
    return { ...EJE_SEMANA_DEFECTO };
  }
  return { inicio: minInicio, fin: maxFin };
}

// Tramos de FranjaDia en Mi disponibilidad: solo tramos de tipo `horario` (los huecos dejan ver
// tanto la pausa propia como la pausa general de la barbería).
export function tramosHorarioDia(
  propio: DiaHorario | undefined,
  general: DiaHorario | undefined,
): TramoFranja[] {
  return jornadaEfectivaDia(propio, general).tramosTrabajo.map((tramo) => ({
    ...tramo,
    tipo: 'horario' as const,
  }));
}

// Tramos en vivo para Editar mi día: tramos laborables en `horario` y pausas (propia y general)
// dentro de la jornada del formulario en `noDisponible`.
export function tramosEdicionDia({
  abierto,
  horaApertura,
  horaCierre,
  conPausa,
  inicioPausa,
  finPausa,
  general,
}: ValoresDia & { general: DiaHorario | undefined }): TramoFranja[] {
  if (!abierto || !FORMATO_HORA_DIA.test(horaApertura) || !FORMATO_HORA_DIA.test(horaCierre)) {
    return [];
  }
  const inicio = minutosDeHora(horaApertura);
  const fin = minutosDeHora(horaCierre);
  if (fin <= inicio) return [];

  const pausas: Tramo[] = [];
  if (
    conPausa &&
    FORMATO_HORA_DIA.test(inicioPausa) &&
    FORMATO_HORA_DIA.test(finPausa) &&
    finPausa > inicioPausa
  ) {
    pausas.push({ inicio: minutosDeHora(inicioPausa), fin: minutosDeHora(finPausa) });
  }
  if (general?.inicioPausa && general?.finPausa && general.finPausa > general.inicioPausa) {
    pausas.push({
      inicio: minutosDeHora(general.inicioPausa),
      fin: minutosDeHora(general.finPausa),
    });
  }

  const base: Tramo = { inicio, fin };
  const trabajo = restarTramos(base, pausas);
  const pausasDentro = restarTramos(base, trabajo);
  return [
    ...pausasDentro.map((tramo) => ({ ...tramo, tipo: 'noDisponible' as const })),
    ...trabajo.map((tramo) => ({ ...tramo, tipo: 'horario' as const })),
  ];
}

// Eje horizontal para la franja en vivo de Editar mi día.
export function ejeEdicionDia(
  general: DiaHorario | undefined,
  abierto: boolean,
  horaApertura: string,
  horaCierre: string,
): EjeFranja {
  let inicio = general ? minutosDeHora(general.horaApertura) : Number.POSITIVE_INFINITY;
  let fin = general ? minutosDeHora(general.horaCierre) : Number.NEGATIVE_INFINITY;
  if (abierto && FORMATO_HORA_DIA.test(horaApertura) && FORMATO_HORA_DIA.test(horaCierre)) {
    const minAp = minutosDeHora(horaApertura);
    const minCi = minutosDeHora(horaCierre);
    if (minCi > minAp) {
      inicio = Math.min(inicio, minAp);
      fin = Math.max(fin, minCi);
    }
  }
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) {
    return { ...EJE_SEMANA_DEFECTO };
  }
  return { inicio, fin };
}

// Minutos netos del día en edición (descontando pausa propia y, si existe, pausa general).
export function minutosNetosFormulario(
  valores: ValoresDia,
  general: DiaHorario | undefined,
): number {
  if (!valores.abierto || !general) return 0;
  if (!FORMATO_HORA_DIA.test(valores.horaApertura) || !FORMATO_HORA_DIA.test(valores.horaCierre)) {
    return 0;
  }
  const inicio = minutosDeHora(valores.horaApertura);
  const fin = minutosDeHora(valores.horaCierre);
  if (fin <= inicio) return 0;
  const pausas: Tramo[] = [];
  if (
    valores.conPausa &&
    FORMATO_HORA_DIA.test(valores.inicioPausa) &&
    FORMATO_HORA_DIA.test(valores.finPausa) &&
    valores.finPausa > valores.inicioPausa
  ) {
    pausas.push({
      inicio: minutosDeHora(valores.inicioPausa),
      fin: minutosDeHora(valores.finPausa),
    });
  }
  if (general.inicioPausa && general.finPausa && general.finPausa > general.inicioPausa) {
    pausas.push({
      inicio: minutosDeHora(general.inicioPausa),
      fin: minutosDeHora(general.finPausa),
    });
  }
  return restarTramos({ inicio, fin }, pausas).reduce(
    (suma, tramo) => suma + (tramo.fin - tramo.inicio),
    0,
  );
}

// True si el día en edición está encendido y sus horas salen del horario general de la barbería.
export function esDiaFueraDelGeneral(
  abierto: boolean,
  horaApertura: string,
  horaCierre: string,
  general: DiaHorario | undefined,
): boolean {
  if (!abierto) return false;
  if (!general) return true;
  if (!FORMATO_HORA_DIA.test(horaApertura) || !FORMATO_HORA_DIA.test(horaCierre)) return false;
  return horaApertura < general.horaApertura || horaCierre > general.horaCierre;
}

function horasEnBloques(inicioMin: number, finMin: number, incluirFin: boolean): string[] {
  const desde = Math.ceil(inicioMin / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const tope = Math.min(
    Math.floor(finMin / BLOQUE_MINUTOS) * BLOQUE_MINUTOS,
    MINUTOS_DIA - BLOQUE_MINUTOS,
  );
  const resultado: string[] = [];
  for (let minuto = desde; incluirFin ? minuto <= tope : minuto < tope; minuto += BLOQUE_MINUTOS) {
    resultado.push(horaDeMinutos(minuto));
  }
  return resultado;
}

// Opciones de Entrada dentro del horario general (al menos 15 min antes del cierre general).
export function horasEntradaValidas(general: DiaHorario | undefined): string[] {
  if (!general) return [];
  return horasEnBloques(
    minutosDeHora(general.horaApertura),
    minutosDeHora(general.horaCierre),
    false,
  );
}

// Opciones de Salida dentro del horario general, siempre posteriores a la entrada elegida.
export function horasSalidaValidas(
  general: DiaHorario | undefined,
  horaApertura: string,
): string[] {
  if (!general) return [];
  const minGenAp = minutosDeHora(general.horaApertura);
  const minGenCi = minutosDeHora(general.horaCierre);
  const minAp =
    FORMATO_HORA_DIA.test(horaApertura) && minutosDeHora(horaApertura) < minGenCi
      ? Math.max(minGenAp, minutosDeHora(horaApertura))
      : minGenAp;
  return horasEnBloques(minAp + BLOQUE_MINUTOS, minGenCi, true);
}

// Opciones de inicio de pausa dentro de la jornada actual del barbero.
export function horasInicioPausaValidas(horaApertura: string, horaCierre: string): string[] {
  if (!FORMATO_HORA_DIA.test(horaApertura) || !FORMATO_HORA_DIA.test(horaCierre)) return [];
  const minAp = minutosDeHora(horaApertura);
  const minCi = minutosDeHora(horaCierre);
  if (minCi <= minAp) return [];
  return horasEnBloques(minAp, minCi, false);
}

// Opciones de fin de pausa dentro de la jornada actual y posteriores al inicio de pausa.
export function horasFinPausaValidas(
  horaApertura: string,
  horaCierre: string,
  inicioPausa: string,
): string[] {
  if (!FORMATO_HORA_DIA.test(horaApertura) || !FORMATO_HORA_DIA.test(horaCierre)) return [];
  const minAp = minutosDeHora(horaApertura);
  const minCi = minutosDeHora(horaCierre);
  if (minCi <= minAp) return [];
  const minInicio =
    FORMATO_HORA_DIA.test(inicioPausa) &&
    minutosDeHora(inicioPausa) >= minAp &&
    minutosDeHora(inicioPausa) < minCi
      ? minutosDeHora(inicioPausa)
      : minAp;
  return horasEnBloques(minInicio + BLOQUE_MINUTOS, minCi, true);
}

// Sugiere una pausa válida dentro de [horaApertura, horaCierre] al encender el interruptor de pausa.
export function sugerirPausaEnJornada(
  horaApertura: string,
  horaCierre: string,
  preferida?: { inicioPausa?: string | null; finPausa?: string | null },
): { inicioPausa: string; finPausa: string } | null {
  if (!FORMATO_HORA_DIA.test(horaApertura) || !FORMATO_HORA_DIA.test(horaCierre)) return null;
  const minAp = minutosDeHora(horaApertura);
  const minCi = minutosDeHora(horaCierre);
  if (minCi - minAp < BLOQUE_MINUTOS) return null;

  const candidatas: { inicio: number; fin: number }[] = [];
  if (
    preferida?.inicioPausa &&
    preferida?.finPausa &&
    FORMATO_HORA_DIA.test(preferida.inicioPausa) &&
    FORMATO_HORA_DIA.test(preferida.finPausa)
  ) {
    candidatas.push({
      inicio: minutosDeHora(preferida.inicioPausa),
      fin: minutosDeHora(preferida.finPausa),
    });
  }
  candidatas.push({ inicio: 13 * 60, fin: 14 * 60 });

  for (const cand of candidatas) {
    if (cand.inicio >= minAp && cand.fin <= minCi && cand.fin > cand.inicio) {
      return { inicioPausa: horaDeMinutos(cand.inicio), finPausa: horaDeMinutos(cand.fin) };
    }
  }

  const duracion = minCi - minAp >= 60 ? 60 : minCi - minAp >= 30 ? 30 : BLOQUE_MINUTOS;
  const centro = Math.floor((minAp + minCi - duracion) / 2 / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const inicio = Math.max(minAp, Math.min(centro, minCi - duracion));
  return { inicioPausa: horaDeMinutos(inicio), finPausa: horaDeMinutos(inicio + duracion) };
}

// Al cambiar Entrada o Salida, recorta la pausa si sigue teniendo ≥ 15 min dentro de la jornada; si
// quedó fuera por completo, apaga `conPausa` para evitar un estado inválido oculto.
export function ajustarPausaTrasCambioJornada(
  horaApertura: string,
  horaCierre: string,
  conPausa: boolean,
  inicioPausa: string,
  finPausa: string,
): { conPausa: boolean; inicioPausa: string; finPausa: string } {
  if (!conPausa) return { conPausa: false, inicioPausa, finPausa };
  if (
    !FORMATO_HORA_DIA.test(horaApertura) ||
    !FORMATO_HORA_DIA.test(horaCierre) ||
    !FORMATO_HORA_DIA.test(inicioPausa) ||
    !FORMATO_HORA_DIA.test(finPausa)
  ) {
    return { conPausa: false, inicioPausa, finPausa };
  }
  const minAp = minutosDeHora(horaApertura);
  const minCi = minutosDeHora(horaCierre);
  const nuevoInicio = Math.max(minAp, minutosDeHora(inicioPausa));
  const nuevoFin = Math.min(minCi, minutosDeHora(finPausa));
  if (nuevoFin - nuevoInicio >= BLOQUE_MINUTOS) {
    return {
      conPausa: true,
      inicioPausa: horaDeMinutos(nuevoInicio),
      finPausa: horaDeMinutos(nuevoFin),
    };
  }
  return { conPausa: false, inicioPausa, finPausa };
}

export type MotivoAjusteDia = 'recortado' | 'recortadoSinPausa' | 'barberiaCerrada' | 'sinCruce';

export interface AjusteOtroDia {
  dia: Dia;
  anterior: DiaHorario;
  ajustado: DiaHorario | null;
  motivo: MotivoAjusteDia;
}

// Detecta otros días del horario semanal que la API rechazaría con FUERA_DE_HORARIO (RN-05) y
// calcula su ajuste propuesto (recortado, sin pausa que no quepa o «No trabajas») sin aplicar nada
// hasta que el barbero confirme en HojaConfirmar (D-113).
export function detectarAjustesOtrosDias(
  actuales: readonly DiaHorario[],
  generales: readonly DiaHorario[],
  diaEditado: number,
): AjusteOtroDia[] {
  const ajustes: AjusteOtroDia[] = [];
  for (const dia of DIAS) {
    if (dia.numero === diaEditado) continue;
    const propio = actuales.find((fila) => fila.diaSemana === dia.numero);
    if (!propio) continue;
    const general = generales.find((fila) => fila.diaSemana === dia.numero);
    if (
      general !== undefined &&
      propio.horaApertura >= general.horaApertura &&
      propio.horaCierre <= general.horaCierre
    ) {
      continue;
    }
    if (!general) {
      ajustes.push({ dia, anterior: propio, ajustado: null, motivo: 'barberiaCerrada' });
      continue;
    }
    const nuevaApertura =
      propio.horaApertura >= general.horaApertura ? propio.horaApertura : general.horaApertura;
    const nuevoCierre =
      propio.horaCierre <= general.horaCierre ? propio.horaCierre : general.horaCierre;
    if (nuevaApertura >= nuevoCierre) {
      ajustes.push({ dia, anterior: propio, ajustado: null, motivo: 'sinCruce' });
      continue;
    }
    const teniaPausa = propio.inicioPausa !== null && propio.finPausa !== null;
    const pausaCabe =
      teniaPausa &&
      propio.inicioPausa! >= nuevaApertura &&
      propio.finPausa! <= nuevoCierre &&
      propio.finPausa! > propio.inicioPausa!;
    const ajustado: DiaHorario = {
      diaSemana: propio.diaSemana,
      horaApertura: nuevaApertura,
      horaCierre: nuevoCierre,
      inicioPausa: pausaCabe ? propio.inicioPausa : null,
      finPausa: pausaCabe ? propio.finPausa : null,
    };
    ajustes.push({
      dia,
      anterior: propio,
      ajustado,
      motivo: teniaPausa && !pausaCabe ? 'recortadoSinPausa' : 'recortado',
    });
  }
  return ajustes;
}

export function aplicarAjustesOtrosDias(
  actuales: readonly DiaHorario[],
  ajustes: readonly AjusteOtroDia[],
): DiaHorario[] {
  const porDia = new Map<number, DiaHorario | null>(
    ajustes.map((ajuste) => [ajuste.dia.numero, ajuste.ajustado]),
  );
  const resultado: DiaHorario[] = [];
  for (const fila of actuales) {
    if (!porDia.has(fila.diaSemana)) {
      resultado.push(fila);
      continue;
    }
    const ajustado = porDia.get(fila.diaSemana);
    if (ajustado) resultado.push(ajustado);
  }
  return resultado;
}

// Ante 422 FUERA_DE_HORARIO de la API (`detalles: [{ campo: "horarios.<indice>" }]`), nombra el día
// o los días afectados según el arreglo `horariosEnviados`. Devuelve null si no hay índices válidos.
export function mensajeFueraDeHorario(
  error: unknown,
  horariosEnviados: readonly DiaHorario[],
): string | null {
  if (!(error instanceof ErrorApi) || error.codigo !== 'FUERA_DE_HORARIO') return null;
  if (!Array.isArray(error.detalles)) return null;

  const numeros = new Set<number>();
  for (const detalle of error.detalles as { campo?: unknown }[]) {
    if (typeof detalle?.campo !== 'string') continue;
    const coincidencia = /^horarios\.(\d+)$/.exec(detalle.campo);
    if (!coincidencia) continue;
    const fila = horariosEnviados[Number(coincidencia[1])];
    if (fila) numeros.add(fila.diaSemana);
  }
  if (numeros.size === 0) return null;

  const nombres = DIAS.filter((dia) => numeros.has(dia.numero)).map((dia) =>
    dia.nombre.toLocaleLowerCase('es'),
  );
  if (nombres.length === 1) return textos.editarMiDia.fueraDeHorarioUnDia(nombres[0]!);
  return textos.editarMiDia.fueraDeHorarioVariosDias(nombres);
}
