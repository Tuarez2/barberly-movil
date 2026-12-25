// D-142: llama a `accion` cuando el dedo se apoya en algo que abre otra pantalla, no al deslizar la
// lista. Si el desplazamiento se queda con el toque, `Pressable` avisa la salida a los 130 ms como
// muy tarde; por eso la espera es mayor. Un toque corto la llama al pulsar.
import { useEffect, useRef } from 'react';

export const ESPERA_AL_APOYAR_MS = 150;

export function useAlApoyar(accion?: () => void) {
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const soltar = () => clearTimeout(espera.current);

  useEffect(() => () => clearTimeout(espera.current), []);

  return {
    apoyar: () => {
      soltar();
      if (accion) espera.current = setTimeout(accion, ESPERA_AL_APOYAR_MS);
    },
    soltar,
    pulsar: () => {
      soltar();
      accion?.();
    },
  };
}
