// D-140: si la app se abrió desde un enlace no hay pantalla debajo y el «atrás» de Android la
// cerraría. En ese caso hace lo mismo que la flecha.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

export function useAtrasSinHistorial(volver: () => void): void {
  const router = useRouter();
  const alEnfocar = useCallback(() => {
    const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      volver();
      return true;
    });
    return () => suscripcion.remove();
  }, [router, volver]);
  // Opcional solo para las pruebas que sustituyen expo-router sin `useFocusEffect`.
  useFocusEffect?.(alEnfocar);
}
