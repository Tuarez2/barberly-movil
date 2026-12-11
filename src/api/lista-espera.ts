// Lista de espera del cliente (NOT-04, D-52, T4.13; especificaciones/notificaciones.md).
// POST /barberias/:id/lista-espera, GET /lista-espera/mias y DELETE /lista-espera/:id.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ErrorApi, pedir } from './cliente';
import type { EntradaCrearListaEspera, InscripcionEspera } from './contrato';

export const CLAVE_LISTA_ESPERA = ['lista-espera', 'mias'] as const;

export async function listarMiListaEspera(): Promise<InscripcionEspera[]> {
  const { datos } = await pedir<InscripcionEspera[]>('/lista-espera/mias', { autenticado: true });
  return datos;
}

export async function crearInscripcionEspera(
  barberiaId: string,
  entrada: EntradaCrearListaEspera,
): Promise<InscripcionEspera> {
  const { datos } = await pedir<InscripcionEspera>(
    `/barberias/${encodeURIComponent(barberiaId)}/lista-espera`,
    {
      metodo: 'POST',
      cuerpo: entrada,
      autenticado: true,
    },
  );
  return datos;
}

export async function eliminarInscripcionEspera(id: string): Promise<void> {
  await pedir<void>(`/lista-espera/${encodeURIComponent(id)}`, {
    metodo: 'DELETE',
    autenticado: true,
  });
}

// `habilitada` falso (sin sesión iniciada) no pide nada: GET /lista-espera/mias exige token.
export function useMiListaEspera({ habilitada = true }: { habilitada?: boolean } = {}) {
  return useQuery({
    queryKey: CLAVE_LISTA_ESPERA,
    queryFn: listarMiListaEspera,
    enabled: habilitada,
  });
}

// Misma clave que el POST y la unicidad de la API (D-52): barbería, servicio, barbero exacto (o
// ninguno con "Cualquiera disponible") y fecha. Una inscripción con barbero no cubre "Cualquiera".
export interface ClaveInscripcion {
  barberiaId: string;
  servicioId: string;
  barberoId?: string;
  fecha: string;
}

export function coincideInscripcion(inscripcion: InscripcionEspera, clave: ClaveInscripcion) {
  return (
    inscripcion.barberia.id === clave.barberiaId &&
    inscripcion.servicio.id === clave.servicioId &&
    (inscripcion.barbero?.id ?? null) === (clave.barberoId ?? null) &&
    inscripcion.fecha === clave.fecha
  );
}

export function useCrearListaEspera() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({
      barberiaId,
      entrada,
    }: {
      barberiaId: string;
      entrada: EntradaCrearListaEspera;
    }) => crearInscripcionEspera(barberiaId, entrada),
    // 201 nueva o 200 si ya existía (idempotente, D-52): en ambos casos queda en la lista.
    onSuccess: async (inscripcion) => {
      clienteConsultas.setQueryData<InscripcionEspera[]>(CLAVE_LISTA_ESPERA, (actual) =>
        actual && !actual.some((item) => item.id === inscripcion.id)
          ? [...actual, inscripcion]
          : (actual ?? [inscripcion]),
      );
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_LISTA_ESPERA });
    },
  });
}

export function useEliminarListaEspera() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => eliminarInscripcionEspera(id),
    onSuccess: async (_datos, id) => {
      clienteConsultas.setQueryData<InscripcionEspera[]>(CLAVE_LISTA_ESPERA, (actual) =>
        actual ? actual.filter((inscripcion) => inscripcion.id !== id) : actual,
      );
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_LISTA_ESPERA });
    },
    onError: async (error) => {
      // Si ya se borró por un aviso o desde otro dispositivo, se refresca la lista.
      if (error instanceof ErrorApi && error.codigo === 'NO_ENCONTRADO') {
        await clienteConsultas.invalidateQueries({ queryKey: CLAVE_LISTA_ESPERA });
      }
    },
  });
}
