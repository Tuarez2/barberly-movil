// D-140: dos toques seguidos abren una sola pantalla y regresan una sola vez. Cada pantalla tiene su
// freno: se suelta al volver a ella y, por si la navegación no llegó a ocurrir, pasado un segundo.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

export const DURACION_FRENO_MS = 1000;

let vuelta = 0;

// Suelta todos los frenos, como si la persona hubiera vuelto a la pantalla. Lo usan las pruebas que
// sustituyen la navegación y por eso nunca salen de la pantalla.
export function soltarFrenos(): void {
  vuelta += 1;
}

export function useFreno() {
  const freno = useRef({ hasta: 0, vuelta: 0 });
  const soltar = useCallback(() => {
    freno.current.hasta = 0;
  }, []);
  // Opcional solo para las pruebas que sustituyen expo-router sin `useFocusEffect`.
  useFocusEffect?.(soltar);
  return useCallback((accion: () => void) => {
    const ahora = Date.now();
    if (freno.current.vuelta === vuelta && ahora < freno.current.hasta) return;
    freno.current = { hasta: ahora + DURACION_FRENO_MS, vuelta };
    accion();
  }, []);
}
