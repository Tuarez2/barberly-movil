// Días, validación y utilidades del horario semanal del barbero (ADM-06, RN-05, RN-10, RN-24,
// D-31, D-44). Sigue la validación de horas en bloques de 15 minutos de Bloquear horario.
import type { Href } from 'expo-router';
import type { UseFormSetError } from 'react-hook-form';
import { z } from 'zod';

import type { DiaHorario, HorarioAtencion } from '@/api/contrato';
import { textos } from '@/textos';
import { erroresPorCampo } from '@/textos/errores';

import { enBloque } from './bloqueos';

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
