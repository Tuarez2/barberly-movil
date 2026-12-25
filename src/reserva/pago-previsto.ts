// T10.323, D-146: qué decir del pago en el Resumen antes de confirmar.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useAnticipoPrevisto } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import type { AnticipoPrevisto } from '@/api/contrato';

export type AnticipoPedido = Extract<AnticipoPrevisto, { requiereAnticipo: true }>;

export type PagoPrevisto =
  | { tipo: 'en-barberia' }
  | { tipo: 'anticipo'; datos: AnticipoPedido }
  | { tipo: 'cargando' }
  // La API ya sabe que la reserva no saldrá (por ejemplo, ANTICIPO_NO_DISPONIBLE).
  | { tipo: 'rechazo'; error: ErrorApi }
  // Sin red o con el servidor caído: no se sabe si habrá anticipo.
  | { tipo: 'desconocido' };

function esRechazo(error: unknown): error is ErrorApi {
  return error instanceof ErrorApi && error.http >= 400 && error.http < 500 && error.http !== 429;
}

export function usePagoPrevisto(
  barberiaId: string,
  servicioId: string,
  iniciaEn: string,
  anticipoPosible: boolean,
): PagoPrevisto {
  const consulta = useAnticipoPrevisto(barberiaId, servicioId, iniciaEn, anticipoPosible);

  // Depende de la hora: se pide otra vez al volver a la pantalla y al volver a la app.
  const { refetch } = consulta;
  const renovar = useCallback(() => {
    if (anticipoPosible) void refetch();
  }, [anticipoPosible, refetch]);
  const primerFoco = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primerFoco.current) {
        primerFoco.current = false;
        return;
      }
      renovar();
    }, [renovar]),
  );
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') renovar();
    });
    return () => suscripcion.remove();
  }, [renovar]);

  if (!anticipoPosible) return { tipo: 'en-barberia' };
  if (esRechazo(consulta.error)) return { tipo: 'rechazo', error: consulta.error };
  if (consulta.data) {
    return consulta.data.requiereAnticipo
      ? { tipo: 'anticipo', datos: consulta.data }
      : { tipo: 'en-barberia' };
  }
  return consulta.isFetching ? { tipo: 'cargando' } : { tipo: 'desconocido' };
}
