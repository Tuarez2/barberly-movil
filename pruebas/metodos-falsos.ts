// D-139: respuesta simulada de useMetodosAcceso.
import type { useMetodosAcceso } from '@/api/metodos-acceso';

type Formas = { correo?: boolean; google?: boolean; correoOcupado?: boolean };

export function metodos(formas: Formas | 'sin-respuesta') {
  const base = { isFetching: false, isFetchedAfterMount: true, refetch: jest.fn() };
  if (formas === 'sin-respuesta') {
    return { ...base, data: undefined, error: new Error('sin respuesta'), isError: true };
  }
  const data = { correo: false, google: false, correoPorConfirmar: false, correoOcupado: false };
  return { ...base, data: { ...data, ...formas }, error: null, isError: false };
}

export type MetodosSimulados = ReturnType<typeof useMetodosAcceso>;
