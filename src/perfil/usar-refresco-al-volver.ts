// D-138: al volver a la pestaña Perfil se pide de nuevo el perfil (nombre, rol, invitaciones
// pendientes). La última visita, Favoritas y Lista de espera solo si tienen más de un minuto.
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { CLAVE_BARBERIAS } from '@/api/barberias';
import { CLAVE_ULTIMA_VISITA } from '@/api/citas';
import { CLAVE_LISTA_ESPERA } from '@/api/lista-espera';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { useRefrescoDeViejas } from '@/utilidades/usar-refresco-de-viejas';

const CONSULTAS = [
  { queryKey: CLAVE_ULTIMA_VISITA, exact: true },
  { queryKey: [...CLAVE_BARBERIAS, 'lista', { favoritas: true }], exact: true },
  { queryKey: CLAVE_LISTA_ESPERA, exact: true },
] as const;

export function useRefrescoAlVolver() {
  const cliente = useQueryClient();
  useRefrescoDeViejas(CONSULTAS);
  // Al montar, el perfil se acaba de pedir.
  const primerEnfoque = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primerEnfoque.current) primerEnfoque.current = false;
      else void cliente.invalidateQueries({ queryKey: CLAVE_PERFIL });
    }, [cliente]),
  );
}
