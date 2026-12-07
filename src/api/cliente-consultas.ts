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
      mutations: { retry: false, networkMode: 'online' },
    },
  });
  aplicarDefaultsPersistencia(cliente);
  return cliente;
}
