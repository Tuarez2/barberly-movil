// D-140: el corazón con toques seguidos y con errores.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { almacenSesion } from '@/api/almacen-sesion';
import { claveBarberia, claveServicios, useAlternarFavorita } from '@/api/barberias';
import { pedir } from '@/api/cliente';

jest.mock('@/api/cliente', () => ({ pedir: jest.fn(), ErrorApi: class extends Error {} }));

const pedirSimulado = pedir as jest.MockedFunction<typeof pedir>;

interface Envio {
  id: string;
  metodo: string;
  responder: () => void;
  fallar: () => void;
}
let envios: Envio[] = [];
let cliente: QueryClient;

const CLAVE_LISTA = ['barberias', 'lista', {}] as const;

beforeEach(() => {
  onlineManager.setOnline(true);
  envios = [];
  pedirSimulado.mockImplementation(
    (ruta, opciones) =>
      new Promise((resolver, rechazar) => {
        envios.push({
          id: ruta.split('/')[2] ?? '',
          metodo: opciones?.metodo ?? 'GET',
          responder: () => resolver({ datos: undefined } as never),
          fallar: () => rechazar(new Error('fallo')),
        });
      }),
  );
  cliente = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  cliente.setQueryData(CLAVE_LISTA, {
    pages: [
      {
        datos: [
          { id: 'a', esFavorita: false },
          { id: 'b', esFavorita: false },
        ],
      },
    ],
    pageParams: [1],
  });
  cliente.setQueryData(claveBarberia('a'), { id: 'a', esFavorita: false });
  cliente.setQueryData(claveServicios('a'), []);
});

afterEach(() => cliente.clear());

const envolver = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
);

const corazones = () =>
  cliente
    .getQueryData<{ pages: { datos: { esFavorita: boolean }[] }[] }>(CLAVE_LISTA)
    ?.pages[0]?.datos.map((b) => b.esFavorita);

async function montar() {
  return (await renderHook(() => useAlternarFavorita(), { wrapper: envolver })).result;
}

type Alternar = Awaited<ReturnType<typeof montar>>;

async function tocar(alternar: Alternar, id: string, esFavorita: boolean) {
  await act(async () => {
    alternar.current.mutate({ id, esFavorita });
  });
}

async function contestar(indice: number, como: 'responder' | 'fallar') {
  await waitFor(() => expect(envios.length).toBeGreaterThan(indice));
  await act(async () => {
    envios[indice]?.[como]();
  });
}

describe('D-140: corazón de favorita', () => {
  it('dos toques seguidos van en orden y gana el último', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await tocar(alternar, 'a', false);

    expect(corazones()).toEqual([false, false]);
    // El segundo no sale hasta que responde el primero.
    expect(envios.map((e) => e.metodo)).toEqual(['PUT']);
    await contestar(0, 'responder');
    await waitFor(() => expect(envios.map((e) => e.metodo)).toEqual(['PUT', 'DELETE']));
    await contestar(1, 'responder');
    expect(corazones()).toEqual([false, false]);
  });

  it('si falla el primero y el segundo sigue en camino, manda el segundo', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await tocar(alternar, 'a', false);
    await tocar(alternar, 'a', true);

    await contestar(0, 'fallar');
    expect(corazones()).toEqual([true, false]);
    await contestar(1, 'responder');
    await contestar(2, 'responder');
    expect(corazones()).toEqual([true, false]);
  });

  it('si falla el último, vuelve a lo que confirmó el servidor', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await tocar(alternar, 'a', false);

    await contestar(0, 'responder');
    await contestar(1, 'fallar');

    await waitFor(() => expect(corazones()).toEqual([true, false]));
    expect(cliente.getQueryData(claveBarberia('a'))).toEqual({ id: 'a', esFavorita: true });
  });

  it('el fallo de un corazón no deshace el de otra barbería', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await tocar(alternar, 'b', true);
    await waitFor(() => expect(envios).toHaveLength(2));

    await contestar(1, 'responder');
    await contestar(0, 'fallar');

    await waitFor(() => expect(corazones()).toEqual([false, true]));
  });

  it('lo que esperaba turno no se envía si la sesión cambió', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await tocar(alternar, 'a', false);
    await waitFor(() => expect(envios).toHaveLength(1));

    await act(async () => {
      await almacenSesion.limpiar();
    });
    cliente.clear();
    await contestar(0, 'responder');

    expect(envios).toHaveLength(1);
  });

  it('al terminar pone al día los listados y el detalle, no los servicios', async () => {
    const alternar = await montar();
    await tocar(alternar, 'a', true);
    await contestar(0, 'responder');

    const marcada = (clave: readonly unknown[]) => cliente.getQueryState(clave)?.isInvalidated;
    await waitFor(() => expect(marcada(CLAVE_LISTA)).toBe(true));
    expect(marcada(claveBarberia('a'))).toBe(true);
    expect(marcada(claveServicios('a'))).toBe(false);
  });
});
