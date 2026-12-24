import { MutationCache, QueryClient } from '@tanstack/react-query';

import { ErrorApi } from './cliente';
import { aplicarDefaultsPersistencia } from './persistencia-cache';

// Errores de negocio (4xx) no se reintentan; los de red, tiempo y servidor, una vez (D-140: con el
// límite de lectura, la espera total no pasa de unos 30 s).
// networkMode 'online' (D-73): sin conexión las consultas quedan en pausa sin reintentos en bucle.
export function crearClienteConsultas(): QueryClient {
  const cliente: QueryClient = new QueryClient({
    // D-140: si no hubo respuesta al guardar, puede que sí se haya guardado: se vuelve a leer.
    mutationCache: new MutationCache({
      onError: (error) => {
        if (error instanceof ErrorApi && error.codigo === 'SIN_CONFIRMACION') {
          void cliente.invalidateQueries();
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        networkMode: 'online',
        retry: (fallos, error) =>
          !(error instanceof ErrorApi && error.http >= 400 && error.http < 500) && fallos < 1,
      },
      // D-73: ninguna acción que cambie datos se encola sin red (networkMode 'always' evita que
      // TanStack pause y encolé mutaciones para cuando vuelva la red).
      mutations: { retry: false, networkMode: 'always' },
    },
  });
  aplicarDefaultsPersistencia(cliente);
  return cliente;
}
