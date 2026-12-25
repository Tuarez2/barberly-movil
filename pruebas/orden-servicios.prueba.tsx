// E4D.BJ (D-143, T10.312): los servicios van de menor a mayor precio y, con el mismo, por nombre.
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useServiciosBarberia } from '@/api/barberias';

import { crearClienteConsultas } from './utilidades';

const servicio = (nombre: string, precio: string) => ({
  id: nombre,
  nombre,
  descripcion: null,
  precio,
  duracionMinutos: 30,
});

describe('D-143: orden de los servicios', () => {
  it('ordena por precio como número y desempata por nombre', async () => {
    const datos = [
      servicio('Tinte', '100.00'),
      servicio('Corte', '9.00'),
      servicio('Perfilado', '20.00'),
      servicio('Ártico', '9.00'),
    ];
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos }),
    })) as unknown as typeof fetch;
    const cliente = crearClienteConsultas();

    const { result } = await renderHook(() => useServiciosBarberia('b1'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
      ),
    });

    await waitFor(() => expect(result.current.data).toHaveLength(4));
    expect(result.current.data?.map((s) => s.nombre)).toEqual([
      'Ártico',
      'Corte',
      'Perfilado',
      'Tinte',
    ]);
  });
});
