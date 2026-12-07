// Utilidades de pruebas: cada render con su propio cliente de consultas, sin reintentos.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

export function crearClienteConsultas() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, refetchOnReconnect: false },
      mutations: { retry: false, gcTime: Infinity, networkMode: 'always' },
    },
  });
}

// `cliente` permite dejar datos en la caché antes de renderizar.
export function renderConConsultas(elemento: ReactElement, cliente = crearClienteConsultas()) {
  return render(<QueryClientProvider client={cliente}>{elemento}</QueryClientProvider>);
}

// Deja en pausa las respuestas del fetch simulado hasta llamar a la funcion devuelta. Sirve para
// comprobar el esqueleto de carga sin carreras: con la maquina cargada, una respuesta inmediata
// podia llegar antes de la primera comprobacion y la prueba fallaba a veces.
export function pausarRespuestas<A extends unknown[], R>(
  simulado: jest.Mock<Promise<R>, A>,
): () => Promise<void> {
  const responder = simulado.getMockImplementation();
  if (!responder)
    throw new Error('pausarRespuestas: define antes las respuestas del fetch simulado');
  let liberar!: () => void;
  const enPausa = new Promise<void>((resolver) => {
    liberar = resolver;
  });
  simulado.mockImplementation(async (...argumentos: A) => {
    await enPausa;
    return responder(...argumentos);
  });
  return () =>
    act(async () => {
      liberar();
    });
}
