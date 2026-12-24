// D-138: la pestaña Perfil queda montada y no se entera de lo que cambia fuera de ella. Al volver a
// verla se pide de nuevo el perfil (nombre, rol, invitaciones pendientes). La última visita,
// Favoritas y Lista de espera solo si tienen más de un minuto, también al volver a la app; los datos
// que ya se ven se quedan hasta que llegan los nuevos.
import { type Query, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';

import { CLAVE_BARBERIAS } from '@/api/barberias';
import { CLAVE_ULTIMA_VISITA } from '@/api/citas';
import { CLAVE_LISTA_ESPERA } from '@/api/lista-espera';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

const EDAD_MAXIMA_MS = 60_000;

// Las que nunca respondieron ya las está pidiendo quien las usa.
function vieja(consulta: Query): boolean {
  const ultima = Math.max(consulta.state.dataUpdatedAt, consulta.state.errorUpdatedAt);
  return ultima > 0 && Date.now() - ultima > EDAD_MAXIMA_MS;
}

export function useRefrescoAlVolver() {
  const cliente = useQueryClient();
  // Al montar, el perfil se acaba de pedir.
  const primerEnfoque = useRef(true);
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
      if (primerEnfoque.current) primerEnfoque.current = false;
      else void cliente.invalidateQueries({ queryKey: CLAVE_PERFIL });
      const suscripcion = AppState.addEventListener('change', (estado) => {
        if (estado === 'active') refrescar();
      });
      return () => suscripcion?.remove();
    }, [cliente]),
  );
}
