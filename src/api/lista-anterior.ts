// D-142: con `keepPreviousData`, distingue si lo que se ve es de otro filtro o búsqueda. `clave`
// resume lo pedido; dos claves iguales son la misma lista.
import { useState } from 'react';

interface EstadoConsulta {
  data: unknown;
  isPlaceholderData: boolean;
}

export function useListaAnterior(consulta: EstadoConsulta, clave: string) {
  const [clavePintada, setClavePintada] = useState(clave);
  const propia = !consulta.isPlaceholderData && consulta.data !== undefined;
  if (propia && clavePintada !== clave) setClavePintada(clave);
  return {
    // Lo que se ve no es lo que se pidió.
    desactualizada: consulta.isPlaceholderData && clavePintada !== clave,
    // Cambia cuando llega una lista distinta: la pantalla vuelve al inicio.
    clavePintada,
  };
}
