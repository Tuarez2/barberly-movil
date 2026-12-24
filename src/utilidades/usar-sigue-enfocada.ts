// D-140: lo que se pidió desde una pantalla solo lleva a otra si sigue a la vista al responder.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

// Se llama al empezar la espera; la función que devuelve dice, al terminar, si la pantalla no se ha
// dejado en ningún momento.
export function useSigueEnfocada(): () => () => boolean {
  const foco = useRef<object | null>({});
  const seguir = useCallback(() => {
    foco.current ??= {};
    return () => {
      foco.current = null;
    };
  }, []);
  // Opcional solo para las pruebas que sustituyen expo-router sin `useFocusEffect`.
  useFocusEffect?.(seguir);
  return useCallback(() => {
    const inicio = foco.current;
    return () => inicio !== null && foco.current === inicio;
  }, []);
}
