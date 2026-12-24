// Fuente única de verdad del estado de conexión (E4D.E, D-73, T10.15, T10.16).
// - onlineManager de TanStack Query pasa a offline ante cualquier SIN_CONEXION en fetch.
// - Mientras esté offline, se sondea GET /api/v1/salud cada 30 s SOLO con la app en primer plano
//   (AppState === 'active'); en segundo plano se detiene y al volver a primer plano revisa de
//   inmediato.
// - Antes de pasar a online (y refrescar consultas), se ejecuta el hook de sesión para renovar el
//   token y no lanzar peticiones con un token vencido.
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

export const INTERVALO_SALUD_MS = 30_000;
export const LIMITE_SALUD_MS = 10_000;

type GanchoAntesDeReconectar = () => Promise<{ continuar: boolean; refrescar: boolean }>;

let antesDeReconectar: GanchoAntesDeReconectar | undefined;
let renovacionPendiente = false;
let comprobacionEnCurso: Promise<boolean> | null = null;

function urlSalud(): string | null {
  const base = process.env.EXPO_PUBLIC_URL_API;
  return base ? `${base}/salud` : null;
}

export function registrarAntesDeReconectar(gancho: GanchoAntesDeReconectar | undefined): void {
  antesDeReconectar = gancho;
}

export function fijarRenovacionPendiente(pendiente: boolean): void {
  renovacionPendiente = pendiente;
}

export function hayRenovacionPendiente(): boolean {
  return renovacionPendiente;
}

export function reportarSinConexion(): void {
  if (onlineManager.isOnline()) {
    onlineManager.setOnline(false);
  }
}

export function marcarEnLinea(): void {
  if (!onlineManager.isOnline()) {
    onlineManager.setOnline(true);
  }
}

// Reintento manual explícito (toque en "Reintentar"): si estamos offline pero con sesión ya
// renovada, deja probar la red de inmediato (si sigue fallando, cliente.ts vuelve a offline).
// Si hubo arranque offline sin renovar, pasa primero por comprobarSaludYReconectar para renovar.
export async function reintentarConRed<T>(accion: () => Promise<T>): Promise<T | undefined> {
  if (onlineManager.isOnline()) return accion();
  if (renovacionPendiente) {
    const reconectado = await comprobarSaludYReconectar();
    if (!reconectado) return undefined;
    return accion();
  }
  onlineManager.setOnline(true);
  return accion();
}

export function estaEnLinea(): boolean {
  return onlineManager.isOnline();
}

export function useEnLinea(): boolean {
  return useSyncExternalStore(
    (escuchar) => onlineManager.subscribe(() => escuchar()),
    () => onlineManager.isOnline(),
    () => true,
  );
}

// Revisa GET /api/v1/salud. Si responde OK:
// 1) Ejecuta el gancho previo (renovarSesion si aplica).
// 2) Solo cuando la renovación termina bien (o no hay sesión), pasa onlineManager a true.
// 3) Devuelve true si se confirmó reconexión y conviene refrescar consultas activas.
export async function comprobarSaludYReconectar(alReconectar?: () => void): Promise<boolean> {
  if (onlineManager.isOnline()) return true;
  if (comprobacionEnCurso) return comprobacionEnCurso;

  comprobacionEnCurso = (async () => {
    const destino = urlSalud();
    if (!destino) return false;
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), LIMITE_SALUD_MS);
    try {
      const respuesta = await fetch(destino, { method: 'GET', signal: control.signal });
      if (!respuesta.ok) return false;
    } catch {
      return false;
    } finally {
      clearTimeout(limite);
    }

    if (antesDeReconectar) {
      const { continuar, refrescar } = await antesDeReconectar();
      if (!continuar) return false;
      onlineManager.setOnline(true);
      if (refrescar) alReconectar?.();
      return true;
    }

    onlineManager.setOnline(true);
    alReconectar?.();
    return true;
  })().finally(() => {
    comprobacionEnCurso = null;
  });

  return comprobacionEnCurso;
}

// Vigila /api/v1/salud mientras la app está offline: cada 30 s solo en primer plano, se detiene en
// segundo plano y vuelve a comprobar de inmediato al regresar al primer plano (AppState).
export function useMonitorConexion(): void {
  const enLinea = useEnLinea();
  const clienteConsultas = useQueryClient();

  useEffect(() => {
    if (enLinea) return;

    const refrescar = () => {
      void clienteConsultas.invalidateQueries({ refetchType: 'active' });
    };

    let temporizador: ReturnType<typeof setInterval> | null = null;
    const detener = () => {
      if (temporizador !== null) {
        clearInterval(temporizador);
        temporizador = null;
      }
    };
    const iniciar = () => {
      detener();
      temporizador = setInterval(() => {
        void comprobarSaludYReconectar(refrescar);
      }, INTERVALO_SALUD_MS);
    };

    if (AppState.currentState === 'active') {
      iniciar();
    }

    let anterior = AppState.currentState;
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active') {
        if (anterior !== 'active') {
          void comprobarSaludYReconectar(refrescar);
        }
        iniciar();
      } else {
        detener();
      }
      anterior = siguiente;
    });

    return () => {
      detener();
      suscripcion.remove();
    };
  }, [enLinea, clienteConsultas]);
}

// Solo para pruebas: deja el gestor limpio entre casos.
export function reiniciarConexionParaPruebas(): void {
  antesDeReconectar = undefined;
  renovacionPendiente = false;
  comprobacionEnCurso = null;
  onlineManager.setOnline(true);
}
