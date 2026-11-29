// Abre la pantalla del aviso tocado (NOT-02, T2.14), también si el aviso abrió la app.
import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSesion } from '@/sesion/proveedor-sesion';

import { destinoDeAviso, mostrarAvisosConAppAbierta } from './push';

export function useAperturaAvisos(): void {
  const respuesta = Notifications.useLastNotificationResponse();
  const { estado, activa } = useSesion();
  const router = useRouter();
  const segmentos: string[] = useSegments();
  const atendido = useRef<string | null>(null);
  // Se espera a que la entrada ya llevó al grupo del rol, para no competir con su redirección.
  const dentro = segmentos[0] === '(cliente)' || segmentos[0] === '(barbero)';

  useEffect(mostrarAvisosConAppAbierta, []);

  useEffect(() => {
    if (!respuesta || estado !== 'con-sesion' || activa === undefined || !dentro) return;
    if (respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = respuesta.notification.request.identifier;
    if (atendido.current === id) return;
    atendido.current = id;
    Notifications.clearLastNotificationResponse();
    const destino = destinoDeAviso(respuesta.notification.request.content.data, activa !== null);
    if (destino) router.navigate(destino);
  }, [respuesta, estado, activa, dentro, router]);
}
