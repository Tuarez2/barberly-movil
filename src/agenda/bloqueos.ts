// Bloqueos del barbero (T4.8; AGE-08, AGE-09, RN-26, HU-AGE-03, D-42). POST, GET y DELETE
// /barberias/:id/bloqueos. Tras crear o borrar se invalidan la agenda y la lista de bloqueos. Día
// completo = de medianoche a medianoche locales (D-42). Las horas se leen en ZONA_AGENDA.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { z } from 'zod';

import { claveBarberia } from '@/api/barberias';
import { ErrorApi, pedir } from '@/api/cliente';
import type { Bloqueo, CrearBloqueo } from '@/api/contrato';
import { fechaLocal, horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';

import { ZONA_AGENDA } from './agenda';

// GET /bloqueos admite hasta 50 por página (como las demás listas).
export const LIMITE_BLOQUEOS = 50;
export const DIAS_PARA_BLOQUEAR = 14;
// "24:00" solo sirve como fin: un hueco libre que llega a la medianoche.
const FORMATO_HORA = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const BLOQUE_MINUTOS = 15;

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

// Instante UTC (ISO) de una fecha y hora locales de `zona`. Se corrige el desfase de la zona en
// ese instante (dos pasadas por si cae junto a un cambio de horario).
export function instanteLocal(fecha: string, hora: string, zona = ZONA_AGENDA): string {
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

// Cuerpo del POST: el barbero omite `barberoId` (la API toma el suyo). Motivo vacío: se omite.
export function cuerpoBloqueo(formulario: FormularioBloqueo, zona = ZONA_AGENDA): CrearBloqueo {
  const motivo = formulario.motivo.trim();
  const [iniciaEn, terminaEn] =
    formulario.modo === 'dia'
      ? [
          instanteLocal(formulario.fecha, '00:00', zona),
          instanteLocal(sumarDias(formulario.fecha, 1), '00:00', zona),
        ]
      : [
          instanteLocal(formulario.fecha, formulario.desde, zona),
          instanteLocal(formulario.fecha, formulario.hasta, zona),
        ];
  return { iniciaEn, terminaEn, ...(motivo ? { motivo } : {}) };
}

// Un bloqueo es de día completo si empieza y termina a medianoche local (D-42).
export function esDiaCompleto(
  bloqueo: Pick<Bloqueo, 'iniciaEn' | 'terminaEn'>,
  zona = ZONA_AGENDA,
) {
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
