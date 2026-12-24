// Utilidades de pruebas: cada render con su propio cliente de consultas, sin reintentos.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, type screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { CAPA_VISUAL } from '@/componentes/presion';

type Elemento = ReturnType<typeof screen.getByTestId>;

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

// E4D.BG (D-140): en un `Presionable` el elemento con el testID es la zona táctil fija y lo que se ve
// (fondo, borde, opacidad, medidas) está en su capa visual, su hija directa. Con cualquier otro
// elemento, él mismo.
export function capaVisual(elemento: Elemento): Elemento {
  const capa = elemento.children.find(
    (hijo): hijo is Elemento => typeof hijo !== 'string' && hijo.props.testID === CAPA_VISUAL,
  );
  return capa ?? elemento;
}
