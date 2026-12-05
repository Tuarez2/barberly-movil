// Filtros de Explorar y "Ver todas" (BUS-03, BUS-04, D-58): una sola fuente en memoria para que la
// lista completa use los mismos filtros. La ubicación (RN-BUS-A) vive aquí y solo aquí: nunca se
// escribe en el disco.
import { useSyncExternalStore } from 'react';

import type { FiltrosBarberias, OrdenBarberias } from '@/api/barberias';
import type { Coordenadas } from '@/utilidades/ubicacion';

export interface EstadoFiltros {
  texto: string;
  servicio?: string;
  abierta: boolean;
  libreHoy: boolean;
  favoritas: boolean;
  orden: OrdenBarberias;
  ubicacion?: Coordenadas;
}

const INICIAL: EstadoFiltros = {
  texto: '',
  abierta: false,
  libreHoy: false,
  favoritas: false,
  orden: 'nombre',
};

let estado: EstadoFiltros = INICIAL;
const oyentes = new Set<() => void>();

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function useFiltrosExplorar(): EstadoFiltros {
  return useSyncExternalStore(suscribir, () => estado);
}

export function cambiarFiltros(cambios: Partial<EstadoFiltros>): void {
  estado = { ...estado, ...cambios };
  oyentes.forEach((oyente) => oyente());
}

export function reiniciarFiltros(): void {
  estado = INICIAL;
  oyentes.forEach((oyente) => oyente());
}

// Hay algo que quitar: texto, un filtro o un orden distinto del de nombre.
export function hayFiltrosActivos(
  filtros: EstadoFiltros,
  busqueda = filtros.texto.trim(),
): boolean {
  return (
    busqueda !== '' ||
    filtros.servicio !== undefined ||
    filtros.abierta ||
    filtros.libreHoy ||
    filtros.favoritas ||
    filtros.orden !== 'nombre'
  );
}

// Consulta de GET /barberias. Con la ubicación se mandan lat y lng aun con orden por nombre, para
// que cada tarjeta muestre la distancia.
export function aConsulta(filtros: EstadoFiltros, busqueda: string): FiltrosBarberias {
  return {
    q: busqueda || undefined,
    servicio: filtros.servicio,
    abierta: filtros.abierta,
    libreHoy: filtros.libreHoy,
    favoritas: filtros.favoritas,
    orden: filtros.orden,
    lat: filtros.ubicacion?.lat,
    lng: filtros.ubicacion?.lng,
  };
}
