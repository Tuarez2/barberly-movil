// D-138, D-140: una pantalla que queda montada no se entera de lo que cambia fuera de ella. Al volver
// a verla, o a la app, pide de nuevo en silencio lo que tenga más de un minuto; lo que ya se ve se
// queda hasta que llega lo nuevo.
import { type Query, type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

export const EDAD_MAXIMA_MS = 60_000;

export interface ConsultaAlDia {
  queryKey: QueryKey;
  // Solo esa clave; sin esto, también las que empiezan por ella.
  exact?: boolean;
}

// Las que nunca respondieron ya las está pidiendo quien las usa.
function vieja(consulta: Query): boolean {
  const ultima = Math.max(consulta.state.dataUpdatedAt, consulta.state.errorUpdatedAt);
  return ultima > 0 && Date.now() - ultima > EDAD_MAXIMA_MS;
}

// `consultas` debe ser una constante del módulo: si cambiara en cada render, se volvería a suscribir.
export function useRefrescoDeViejas(consultas: readonly ConsultaAlDia[]): void {
  const cliente = useQueryClient();
  const alEnfocar = useCallback(() => {
    const refrescar = () => {
      for (const filtro of consultas) {
        void cliente.refetchQueries(
          { ...filtro, type: 'active', predicate: vieja },
          { cancelRefetch: false },
        );
      }
    };
    refrescar();
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') refrescar();
    });
    return () => suscripcion?.remove();
  }, [cliente, consultas]);
  // Opcional solo para las pruebas que sustituyen expo-router sin `useFocusEffect`.
  useFocusEffect?.(alEnfocar);
}
