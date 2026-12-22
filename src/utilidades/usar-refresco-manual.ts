// El círculo de «deslizar para actualizar» solo se muestra mientras dura la recarga que pidió la
// persona al deslizar (D-118). `isRefetching` también es true cuando llega la ubicación y se ven
// datos provisionales, y entonces el círculo aparecería solo.
import { useCallback, useState } from 'react';

export function useRefrescoManual(recargar: () => Promise<unknown>): {
  refrescando: boolean;
  alRefrescar: () => void;
} {
  const [refrescando, setRefrescando] = useState(false);
  const alRefrescar = useCallback(() => {
    setRefrescando(true);
    // Termina con éxito o con error: el círculo nunca se queda girando.
    void Promise.resolve()
      .then(recargar)
      .catch(() => undefined)
      .finally(() => setRefrescando(false));
  }, [recargar]);
  return { refrescando, alRefrescar };
}
