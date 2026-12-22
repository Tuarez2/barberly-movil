// Estado de la pestaña Reseñas del detalle (D-125): la lista completa, la lista de un barbero y el
// filtro elegido. Vive en la pantalla del detalle para que el filtro se conserve al cambiar de pestaña.
import { useState } from 'react';

import type { MetaResenas, PromedioBarberoResenas, Resena } from '@/api/contrato';
import { useResenasBarberia } from '@/api/resenas';

// El filtro solo se ofrece si hay reseñas de al menos dos barberos.
export const MINIMO_BARBEROS_FILTRO = 2;

export function useResenasDetalle(barberiaId: string, activa: boolean) {
  const [filtroElegido, setFiltroElegido] = useState<string | null>(null);
  const todas = useResenasBarberia(barberiaId, activa);
  // `meta` es siempre el de toda la barbería, también en la consulta filtrada (lo calcula el servidor).
  const metaTodas = todas.data?.pages[0]?.meta;
  // null mientras no se sabe quiénes tienen reseñas: ahí no se descarta el filtro.
  const barberos: PromedioBarberoResenas[] | null = metaTodas
    ? (metaTodas.porBarbero ?? []).filter((barbero) => barbero.total > 0)
    : null;
  // Si ese barbero se queda sin reseñas, vuelve a «Todas».
  if (
    filtroElegido &&
    barberos &&
    !barberos.some((barbero) => barbero.barberoId === filtroElegido)
  ) {
    setFiltroElegido(null);
  }
  const filtro =
    filtroElegido && barberos?.some((barbero) => barbero.barberoId === filtroElegido)
      ? filtroElegido
      : null;
  const filtrada = useResenasBarberia(barberiaId, activa && filtro !== null, filtro);
  const consulta = filtro ? filtrada : todas;
  const meta: MetaResenas | undefined = metaTodas ?? filtrada.data?.pages[0]?.meta;
  const resenas: Resena[] = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];

  // Deslizar para actualizar: la lista completa y, si hay filtro, la filtrada. Fuera de la pestaña no se
  // piden reseñas. Si fallan, TanStack conserva los datos que ya se ven.
  const refrescar = () =>
    activa
      ? Promise.all([todas.refetch(), filtro !== null ? filtrada.refetch() : undefined])
      : Promise.resolve();

  return {
    refrescar,
    filtro,
    // Tocar el barbero que ya está elegido vuelve a «Todas».
    elegirFiltro: (barberoId: string | null) =>
      setFiltroElegido((actual) => (barberoId === actual ? null : barberoId)),
    barberos: barberos ?? [],
    mostrarFiltro: (barberos?.length ?? 0) >= MINIMO_BARBEROS_FILTRO,
    consulta,
    meta,
    resenas,
  };
}

export type EstadoResenasDetalle = ReturnType<typeof useResenasDetalle>;
