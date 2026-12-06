// Abre la pantalla del aviso tocado (NOT-02, T2.14) y mantiene el contador de la bandeja al día
// (E4B.D, T8.10) cuando llega un push en primer plano o al volver la app a primer plano.
import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { CLAVE_NOTIFICACIONES } from '@/api/notificaciones';
import { resolverRutaReservaDeNuevo } from '@/reserva/reservar-de-nuevo';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';

import { datosTocaVolver, destinoDeAviso, mostrarAvisosConAppAbierta } from './push';

export function useAperturaAvisos(): void {
  const respuesta = Notifications.useLastNotificationResponse();
  const { estado, activa } = useSesion();
  const clienteConsultas = useQueryClient();
  const router = useRouter();
  const segmentos: string[] = useSegments();
  const atendido = useRef<string | null>(null);
  // Se espera a que la entrada ya llevó al grupo del rol, para no competir con su redirección.
  const dentro = segmentos[0] === '(cliente)' || segmentos[0] === '(barbero)';

  useEffect(mostrarAvisosConAppAbierta, []);

  // E4B.D: al llegar un push con la app abierta o al volver a primer plano, refresca contador y bandeja.
  useEffect(() => {
    if (estado !== 'con-sesion') return;
    const refrescar = () => {
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_NOTIFICACIONES });
    };
    const suscripcionPush =
      typeof Notifications.addNotificationReceivedListener === 'function'
        ? Notifications.addNotificationReceivedListener(refrescar)
        : undefined;
    const suscripcionEstado = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active') refrescar();
    });
    return () => {
      suscripcionPush?.remove();
      suscripcionEstado.remove();
    };
  }, [estado, clienteConsultas]);

  useEffect(() => {
    if (!respuesta || estado !== 'con-sesion' || activa === undefined || !dentro) return;
    if (respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = respuesta.notification.request.identifier;
    if (atendido.current === id) return;
    atendido.current = id;
    Notifications.clearLastNotificationResponse();
    const datos = respuesta.notification.request.content.data;
    const comoBarbero = activa !== null;
    if (!comoBarbero) {
      const tocaVolver = datosTocaVolver(datos);
      if (tocaVolver) {
        void resolverRutaReservaDeNuevo(clienteConsultas, tocaVolver)
          .then((ruta) => {
            router.navigate(ruta);
          })
          .catch(() => {
            router.navigate('/explorar');
          });
        return;
      }
    }
    const destino = destinoDeAviso(datos, comoBarbero);
    if (destino) router.navigate(destino);
  }, [respuesta, estado, activa, dentro, router, clienteConsultas]);
}
