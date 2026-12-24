// Filtros de Explorar y "Ver todas" (BUS-03, BUS-04, D-58): una sola fuente en memoria para que la
// lista completa use los mismos filtros. La ubicación (RN-BUS-A) vive aquí y solo aquí: nunca se
// escribe en el disco.
import { useSyncExternalStore } from 'react';

import type { FiltrosBarberias, OrdenBarberias } from '@/api/barberias';
import { type Coordenadas, olvidarUbicacion } from '@/utilidades/ubicacion';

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

// Lectura puntual, fuera de un componente (pruebas y cierre de sesión).
export function filtrosActuales(): EstadoFiltros {
  return estado;
}

export function cambiarFiltros(cambios: Partial<EstadoFiltros>): void {
  estado = { ...estado, ...cambios };
  oyentes.forEach((oyente) => oyente());
}

export function reiniciarFiltros(): void {
  olvidarUbicacion();
  cancelarBusquedaUbicacion();
  estado = INICIAL;
  oyentes.forEach((oyente) => oyente());
}

// D-140: la búsqueda de «Cerca de ti» en curso vive junto a los filtros para que «Quitar filtros»
// la cancele desde cualquier pantalla.
let solicitud = 0;
let inicios = 0;
let buscando = false;

export function useBuscandoUbicacion(): boolean {
  return useSyncExternalStore(suscribir, () => buscando);
}

export function estaBuscandoUbicacion(): boolean {
  return buscando;
}

// Cuántas búsquedas se han iniciado: la posición pasiva se descarta si hubo una nueva.
export function busquedasIniciadas(): number {
  return inicios;
}

// Devuelve si esta búsqueda sigue valiendo (nadie la canceló ni empezó otra).
export function iniciarBusquedaUbicacion(): () => boolean {
  const propia = (solicitud += 1);
  inicios += 1;
  buscando = true;
  oyentes.forEach((oyente) => oyente());
  return () => propia === solicitud;
}

export function terminarBusquedaUbicacion(): void {
  buscando = false;
  oyentes.forEach((oyente) => oyente());
}

// También descarta la posición nueva que aún venga en segundo plano.
export function cancelarBusquedaUbicacion(): void {
  solicitud += 1;
  if (buscando) terminarBusquedaUbicacion();
}

// D-118: la posición que llega sin que nadie toque «Cerca de ti». No cambia el orden ni marca chips,
// y si es la misma que ya había no avisa a nadie (la consulta no se repite).
export function fijarUbicacionPasiva(coordenadas: Coordenadas): void {
  const actual = estado.ubicacion;
  if (actual && actual.lat === coordenadas.lat && actual.lng === coordenadas.lng) return;
  cambiarFiltros({ ubicacion: coordenadas });
}

// «Quitar filtros»: vacía texto, filtros y orden, pero conserva la ubicación que ya se tenía para que
// las tarjetas sigan mostrando la distancia (D-118). Al cerrar sesión se usa reiniciarFiltros.
export function quitarFiltros(): void {
  cancelarBusquedaUbicacion();
  estado = { ...INICIAL, ubicacion: estado.ubicacion };
  oyentes.forEach((oyente) => oyente());
}

// D-118: «Todo» está elegido cuando no hay servicio, abierta, libre hoy, favoritas ni un orden
// distinto del de nombre. El texto del buscador y la ubicación no cuentan.
export function esTodo(filtros: EstadoFiltros): boolean {
  return (
    filtros.servicio === undefined &&
    !filtros.abierta &&
    !filtros.libreHoy &&
    !filtros.favoritas &&
    filtros.orden === 'nombre'
  );
}

// Toque en «Todo»: quita servicio, abierta, libre hoy, favoritas y el orden, y conserva el texto y la
// ubicación. Devuelve false si ya estaba elegido (no hace nada).
export function mostrarTodo(): boolean {
  if (esTodo(estado)) return false;
  cancelarBusquedaUbicacion();
  cambiarFiltros({
    servicio: undefined,
    abierta: false,
    libreHoy: false,
    favoritas: false,
    orden: 'nombre',
  });
  return true;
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
