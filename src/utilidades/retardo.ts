import { useEffect, useState } from 'react';

// Devuelve el valor solo cuando deja de cambiar durante `milisegundos` (busqueda mientras escribe, BUS-02).
export function useValorConRetardo<T>(valor: T, milisegundos: number): T {
  const [retrasado, setRetrasado] = useState(valor);

  useEffect(() => {
    const temporizador = setTimeout(() => setRetrasado(valor), milisegundos);
    return () => clearTimeout(temporizador);
  }, [valor, milisegundos]);

  return retrasado;
}
