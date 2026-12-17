// Abre la pantalla del aviso tocado (NOT-02, T2.14) y mantiene el contador de la bandeja al día
// (E4B.D, T8.10) cuando llega un push en primer plano o al volver la app a primer plano.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { CLAVE_NOTIFICACIONES, marcarNotificacionLeida } from '@/api/notificaciones';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { resolverRutaReservaDeNuevo } from '@/reserva/reservar-de-nuevo';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';

import { abrirDestinoAviso } from './abrir-aviso';
import { datosTocaVolver, mostrarAvisosConAppAbierta, notificacionDeAviso } from './push';

function invalidarBandeja(clienteConsultas: QueryClient): void {
  void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
  void clienteConsultas.invalidateQueries({ queryKey: CLAVE_NOTIFICACIONES });
}

export function useRefrescoBandejaAlVolver(): void {
  const { estado } = useSesion();
  const clienteConsultas = useQueryClient();

  useEffect(() => {
    if (estado !== 'con-sesion') return;
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active') invalidarBandeja(clienteConsultas);
    });
    return () => suscripcion.remove();
  }, [estado, clienteConsultas]);
}

export function useAperturaAvisos(): void {
  const respuesta = Notifications.useLastNotificationResponse();
  const { estado, activa } = useSesion();
  const clienteConsultas = useQueryClient();
  const router = useRouter();
  const avisoBreve = useAvisoBreve();
  const segmentos: string[] = useSegments();
  const atendido = useRef<string | null>(null);
  // Se espera a que la entrada ya llevó al grupo del rol, para no competir con su redirección.
  const dentro = segmentos[0] === '(cliente)' || segmentos[0] === '(barbero)';

  useEffect(mostrarAvisosConAppAbierta, []);

  // E4B.D: un push recibido en primer plano refresca el contador y la bandeja.
  useEffect(() => {
    if (
      estado !== 'con-sesion' ||
      typeof Notifications.addNotificationReceivedListener !== 'function'
    )
      return;
    const suscripcion = Notifications.addNotificationReceivedListener(() =>
      invalidarBandeja(clienteConsultas),
    );
    return () => suscripcion.remove();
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
    // E4B.L: tocar el push marca leída su fila de la bandeja; un fallo no impide abrir el destino.
    const notificacionId = notificacionDeAviso(datos);
    if (notificacionId) {
      void marcarNotificacionLeida(notificacionId)
        .then(() => invalidarBandeja(clienteConsultas))
        .catch(() => undefined);
    }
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
    void abrirDestinoAviso(datos, comoBarbero, {
      clienteConsultas,
      navegar: (destino) => router.navigate(destino),
      avisar: avisoBreve.mostrar,
    });
  }, [respuesta, estado, activa, dentro, router, clienteConsultas, avisoBreve]);
}
