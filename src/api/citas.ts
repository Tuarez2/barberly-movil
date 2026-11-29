// Citas del cliente (RES-05 a RES-10, T3.8 y T3.9). POST /citas con claveIdempotencia (D2): repetir
// la misma clave no crea otra cita, así un doble toque o un reintento tras un corte de red son
// seguros. Mis citas (GET /citas/mias), el detalle (GET /citas/:id) y cancelar
// (PATCH /citas/:id/cancelar) siguen docs/especificaciones/reservas.md.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { claveBarberia, paginaSiguiente } from './barberias';
import { ErrorApi, pedir } from './cliente';
import type {
  Cita,
  CitaResumida,
  EntradaCancelarCita,
  EntradaCrearCita,
  EstadoCita,
  RespuestaMisCitas,
} from './contrato';

export const CLAVE_CITAS = ['citas'] as const;

export function claveCita(id: string) {
  return [...CLAVE_CITAS, id] as const;
}

// Prefijo de todas las listas de Mis citas: se invalida entero tras crear o cancelar.
export const CLAVE_MIS_CITAS = [...CLAVE_CITAS, 'mias'] as const;

function rutaCita(id: string): string {
  return `/citas/${encodeURIComponent(id)}`;
}

export async function crearCita(entrada: EntradaCrearCita): Promise<Cita> {
  const { datos } = await pedir<Cita>('/citas', {
    metodo: 'POST',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// La cita recién creada, tal como la dejó useCrearCita en la caché: si no está (por ejemplo, al abrir
// el éxito desde un enlace), da undefined y no se pide nada. Se congela al montar para que la
// limpieza de la caché no la quite de una pantalla ya abierta.
export function useCitaEnCache(id: string): Cita | undefined {
  const clienteConsultas = useQueryClient();
  const [cita] = useState(() => clienteConsultas.getQueryData<Cita>(claveCita(id)));
  return cita;
}

// Rechazos de negocio de POST /citas: la cita no se creó y repetir no sirve (el resumen ofrece
// otra hora, otro servicio o barbero, o volver). Los demás (red, INTERNO) se reintentan con la
// misma clave.
export const CODIGOS_RECHAZO = new Set([
  'HORARIO_OCUPADO',
  'HORARIO_PASADO',
  'ANTICIPACION_INSUFICIENTE',
  'FECHA_DEMASIADO_LEJANA',
  'FUERA_DE_HORARIO',
  'BARBERO_NO_DISPONIBLE',
  'CRUCE_DEL_CLIENTE',
  'LIMITE_DE_CITAS',
  'RECURSO_INACTIVO',
  'SERVICIO_NO_OFRECIDO',
  'NO_ENCONTRADO',
]);

export function useCrearCita() {
  const clienteConsultas = useQueryClient();
  const invalidarDisponibilidad = (barberiaId: string) =>
    clienteConsultas.invalidateQueries({
      queryKey: [...claveBarberia(barberiaId), 'disponibilidad'],
    });

  return useMutation({
    mutationFn: crearCita,
    // Sin await: la recarga de la disponibilidad no debe demorar la navegación.
    onSuccess: (cita, entrada) => {
      clienteConsultas.setQueryData(claveCita(cita.id), cita);
      // No se invalida ['citas'] entero: la cita recién guardada se refrescaría sin necesidad.
      void invalidarDisponibilidad(entrada.barberiaId);
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
    },
    onError: (error, entrada) => {
      // El horario ya no está libre (u otra regla cambió): la disponibilidad guardada no sirve.
      if (error instanceof ErrorApi && CODIGOS_RECHAZO.has(error.codigo)) {
        void invalidarDisponibilidad(entrada.barberiaId);
      }
    },
  });
}

// Mis citas (RES-07, RES-08, D3). Próximas = PENDIENTE y CONFIRMADA desde ahora, por fecha
// ascendente; historial = COMPLETADA, CANCELADA y AUSENTE, de la más reciente a la más antigua.
export const ESTADOS_PROXIMAS = ['PENDIENTE', 'CONFIRMADA'] as const satisfies EstadoCita[];
export const ESTADOS_HISTORIAL = [
  'COMPLETADA',
  'CANCELADA',
  'AUSENTE',
] as const satisfies EstadoCita[];
export const LIMITE_MIS_CITAS = 20;

export interface FiltrosMisCitas {
  estados: readonly EstadoCita[];
  // ISO 8601 con zona; filtran iniciaEn, inclusive.
  desde?: string;
  hasta?: string;
}

export async function listarMisCitas(
  filtros: FiltrosMisCitas,
  pagina = 1,
  limite = LIMITE_MIS_CITAS,
): Promise<RespuestaMisCitas> {
  const parametros: [string, string][] = [];
  if (filtros.estados.length > 0) parametros.push(['estado', filtros.estados.join(',')]);
  if (filtros.desde) parametros.push(['desde', filtros.desde]);
  if (filtros.hasta) parametros.push(['hasta', filtros.hasta]);
  parametros.push(['pagina', String(pagina)], ['limite', String(limite)]);
  const consulta = parametros
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`)
    .join('&');
  const { datos, meta } = await pedir<CitaResumida[]>(`/citas/mias?${consulta}`, {
    autenticado: true,
  });
  return { datos, meta: meta ?? { pagina, limite, total: datos.length } };
}

interface PaginaMisCitas {
  pagina: number;
  // "Ahora" de la primera página: las siguientes lo repiten para que la lista no se corra.
  desde?: string;
}

// `desdeAhora` pide solo las que empiezan desde este momento (Próximas). El instante se toma al
// pedir la primera página, no en la clave, para que la consulta no cambie en cada render.
export function useMisCitas({
  estados,
  desdeAhora = false,
}: {
  estados: readonly EstadoCita[];
  desdeAhora?: boolean;
}) {
  return useInfiniteQuery({
    queryKey: [...CLAVE_MIS_CITAS, { estados, desdeAhora }],
    queryFn: async ({ pageParam }) => {
      const desde = desdeAhora ? (pageParam.desde ?? new Date().toISOString()) : undefined;
      const respuesta = await listarMisCitas({ estados, desde }, pageParam.pagina);
      return { ...respuesta, desde };
    },
    initialPageParam: { pagina: 1 } as PaginaMisCitas,
    getNextPageParam: (ultima): PaginaMisCitas | undefined => {
      const siguiente = paginaSiguiente(ultima.meta);
      return siguiente ? { pagina: siguiente, desde: ultima.desde } : undefined;
    },
  });
}

// Detalle de una cita propia (RES-09). Ajena o inexistente: NO_ENCONTRADO.
export async function obtenerCita(id: string): Promise<Cita> {
  const { datos } = await pedir<Cita>(rutaCita(id), { autenticado: true });
  return datos;
}

export function useCita(id: string) {
  return useQuery({ queryKey: claveCita(id), queryFn: () => obtenerCita(id) });
}

// Cancelar (RES-10, RN-13, RN-16, RN-17). Errores: NO_ENCONTRADO, TRANSICION_INVALIDA y
// CANCELACION_TARDIA (con el teléfono de la barbería en `detalles`).
export async function cancelarCita(id: string, entrada: EntradaCancelarCita = {}): Promise<Cita> {
  const { datos } = await pedir<Cita>(`${rutaCita(id)}/cancelar`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// Rechazos de PATCH /citas/:id/cancelar: la cita cambió en el servidor (otra pestaña, el barbero, el
// plazo venció): lo guardado ya no sirve.
const CODIGOS_RECHAZO_CANCELAR = new Set([
  'NO_ENCONTRADO',
  'TRANSICION_INVALIDA',
  'CANCELACION_TARDIA',
]);

export function useCancelarCita() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({ id, entrada }: { id: string; entrada?: EntradaCancelarCita }) =>
      cancelarCita(id, entrada),
    onSuccess: (cita) => {
      clienteConsultas.setQueryData(claveCita(cita.id), cita);
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      // El horario queda libre al instante (RN-17).
      void clienteConsultas.invalidateQueries({
        queryKey: [...claveBarberia(cita.barberia.id), 'disponibilidad'],
      });
    },
    onError: (error, { id }) => {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_CANCELAR.has(error.codigo)) {
        void clienteConsultas.invalidateQueries({ queryKey: claveCita(id) });
        void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      }
    },
  });
}
