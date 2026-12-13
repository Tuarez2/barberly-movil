// Reloj vivo para cuentas regresivas (T10.6, E4B.P T8.66): solo corre mientras la pantalla está
// enfocada y la app en primer plano. Usa useIsFocused() (sin llamar isFocused() durante el render)
// y se actualiza de inmediato al recuperar foco o volver del segundo plano. En pruebas aisladas sin
// árbol de rutas se asume enfocada; con `ahoraFijo` no registra temporizadores ni oyentes.
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export const INTERVALO_MINUTO_MS = 60_000;

function esEstadoActivo(estado: AppStateStatus | string | null | undefined): boolean {
  return estado !== 'background' && estado !== 'inactive';
}

function useEnfocada(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

export function useAhoraVisible(intervaloMs = INTERVALO_MINUTO_MS, ahoraFijo?: Date): Date {
  const enfocada = useEnfocada();
  const enfocadaAntes = useRef(enfocada);
  const [ahora, setAhora] = useState(() => ahoraFijo ?? new Date());
  const [appActiva, setAppActiva] = useState(() => esEstadoActivo(AppState.currentState));

  useEffect(() => {
    const estabaEnfocada = enfocadaAntes.current;
    enfocadaAntes.current = enfocada;
    if (!ahoraFijo && !estabaEnfocada && enfocada) {
      setAhora(new Date());
    }
  }, [ahoraFijo, enfocada]);

  useEffect(() => {
    if (ahoraFijo) return;
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      const activa = esEstadoActivo(siguiente);
      setAppActiva(activa);
      if (activa) setAhora(new Date());
    });
    return () => suscripcion.remove();
  }, [ahoraFijo]);

  const visible = enfocada && appActiva;

  useEffect(() => {
    if (ahoraFijo || !visible) return;
    const temporizador = setInterval(() => setAhora(new Date()), intervaloMs);
    return () => clearInterval(temporizador);
  }, [ahoraFijo, intervaloMs, visible]);

  return ahoraFijo ?? ahora;
}
