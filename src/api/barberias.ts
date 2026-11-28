// Listado publico de barberias, GET /barberias (BUS-01 a BUS-03, D-07). Exige sesion (Pub, §10.2).
import { useInfiniteQuery } from '@tanstack/react-query';

import { pedir } from './cliente';
import type { BarberiaListada, MetaPaginacion, RespuestaListadoBarberias } from './contrato';

export interface FiltrosBarberias {
  // 1 a 80 caracteres tras recortar; vacio no se envia (la API lo rechaza con DATOS_INVALIDOS).
  q?: string;
  servicio?: string;
  abierta?: boolean;
}

export const LIMITE_BARBERIAS = 10;
export const CLAVE_BARBERIAS = ['barberias'] as const;

function consulta(filtros: FiltrosBarberias, pagina: number, limite: number): string {
  const parametros: [string, string][] = [];
  const q = filtros.q?.trim();
  const servicio = filtros.servicio?.trim();
  if (q) parametros.push(['q', q]);
  if (servicio) parametros.push(['servicio', servicio]);
  if (filtros.abierta) parametros.push(['abierta', 'true']);
  parametros.push(['pagina', String(pagina)], ['limite', String(limite)]);
  return parametros.map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`).join('&');
}

export async function listarBarberias(
  filtros: FiltrosBarberias,
  pagina = 1,
  limite = LIMITE_BARBERIAS,
): Promise<RespuestaListadoBarberias> {
  const { datos, meta } = await pedir<BarberiaListada[]>(
    `/barberias?${consulta(filtros, pagina, limite)}`,
    { autenticado: true },
  );
  return { datos, meta: meta ?? { pagina, limite, total: datos.length } };
}

// Hay pagina siguiente mientras lo recibido no alcance el total (BUS-01, HU-BUS-01).
export function paginaSiguiente({ pagina, limite, total }: MetaPaginacion): number | undefined {
  return pagina * limite < total ? pagina + 1 : undefined;
}

export function useBarberias(filtros: FiltrosBarberias) {
  return useInfiniteQuery({
    queryKey: [...CLAVE_BARBERIAS, filtros],
    queryFn: ({ pageParam }) => listarBarberias(filtros, pageParam),
    initialPageParam: 1,
    getNextPageParam: (ultima) => paginaSiguiente(ultima.meta),
  });
}
