import { QueryClient } from '@tanstack/react-query';

import { ErrorApi } from './cliente';
import { aplicarDefaultsPersistencia } from './persistencia-cache';

// Errores de negocio (4xx) no se reintentan; los de red y servidor, hasta 2 veces.
// networkMode 'online' (D-73): sin conexión las consultas quedan en pausa sin reintentos en bucle.
export function crearClienteConsultas(): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        networkMode: 'online',
        retry: (fallos, error) =>
          !(error instanceof ErrorApi && error.http >= 400 && error.http < 500) && fallos < 2,
      },
      // D-73: ninguna acción que cambie datos se encola sin red (networkMode 'always' evita que
      // TanStack pause y encolé mutaciones para cuando vuelva la red).
      mutations: { retry: false, networkMode: 'always' },
    },
  });
  aplicarDefaultsPersistencia(cliente);
  return cliente;
}
