import { useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';

export function useServiciosDelBarbero(barberiaId: string, barberoId: string) {
  const catalogo = useServiciosBarberia(barberiaId);
  const barberos = useBarberosBarberia(barberiaId);
  const propios = barberos.data?.find((barbero) => barbero.id === barberoId)?.servicios ?? [];

  return {
    datos:
      catalogo.data && barberos.data
        ? catalogo.data.filter((servicio) => propios.includes(servicio.id))
        : undefined,
    error: catalogo.error ?? barberos.error,
    cargando: catalogo.isFetching || barberos.isFetching,
    reintentar: () => Promise.all([catalogo.refetch(), barberos.refetch()]),
  };
}
