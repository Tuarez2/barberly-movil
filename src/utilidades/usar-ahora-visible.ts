// Reloj vivo para cuentas regresivas (T10.6): solo corre mientras la pantalla está enfocada y la
// app en primer plano. Se actualiza de inmediato al recuperar foco o volver del segundo plano.
// En pruebas aisladas sin NavigationContainer se asume enfocada; con `ahoraFijo` no registra
// temporizadores ni oyentes.
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export const INTERVALO_MINUTO_MS = 60_000;

function esEstadoActivo(estado: AppStateStatus | string | null | undefined): boolean {
  return estado !== 'background' && estado !== 'inactive';
}

export function useAhoraVisible(intervaloMs = INTERVALO_MINUTO_MS, ahoraFijo?: Date): Date {
  const navegacion = useContext(NavigationContext);
  const [ahora, setAhora] = useState(() => ahoraFijo ?? new Date());
  const [enfocada, setEnfocada] = useState(() =>
    navegacion && typeof navegacion.isFocused === 'function' ? navegacion.isFocused() : true,
  );
  const [appActiva, setAppActiva] = useState(() => esEstadoActivo(AppState.currentState));

  useEffect(() => {
    if (ahoraFijo || !navegacion || typeof navegacion.addListener !== 'function') return;
    const quitarFoco = navegacion.addListener('focus', () => {
      setEnfocada(true);
      setAhora(new Date());
    });
    const quitarDesenfoque = navegacion.addListener('blur', () => {
      setEnfocada(false);
    });
    return () => {
      quitarFoco();
      quitarDesenfoque();
    };
  }, [ahoraFijo, navegacion]);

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
