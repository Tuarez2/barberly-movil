// D-138: la pestaña Perfil queda montada y no se entera de lo que cambia fuera de ella (el barbero
// completa la cita). Al volver a verla, por cambiar de pestaña o por volver a la app, se piden de
// nuevo la última visita, Favoritas y Lista de espera si tienen más de un minuto. Los datos que ya
// se ven se quedan hasta que llegan los nuevos.
import { type Query, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

import { CLAVE_BARBERIAS } from '@/api/barberias';
import { CLAVE_ULTIMA_VISITA } from '@/api/citas';
import { CLAVE_LISTA_ESPERA } from '@/api/lista-espera';

const EDAD_MAXIMA_MS = 60_000;

// Las que nunca respondieron ya las está pidiendo quien las usa.
function vieja(consulta: Query): boolean {
  const ultima = Math.max(consulta.state.dataUpdatedAt, consulta.state.errorUpdatedAt);
  return ultima > 0 && Date.now() - ultima > EDAD_MAXIMA_MS;
}

export function useRefrescoAlVolver() {
  const cliente = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      const refrescar = () => {
        const claves = [
          CLAVE_ULTIMA_VISITA,
          [...CLAVE_BARBERIAS, 'lista', { favoritas: true }],
          CLAVE_LISTA_ESPERA,
        ];
        for (const queryKey of claves) {
          void cliente.refetchQueries(
            { queryKey, exact: true, type: 'active', predicate: vieja },
            { cancelRefetch: false },
          );
        }
      };
      refrescar();
      const suscripcion = AppState.addEventListener('change', (estado) => {
        if (estado === 'active') refrescar();
      });
      return () => suscripcion?.remove();
    }, [cliente]),
  );
}
