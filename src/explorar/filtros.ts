// Filtros de Explorar y "Ver todas" (BUS-03, BUS-04, D-58): una sola fuente en memoria para que la
// lista completa use los mismos filtros. La ubicación (RN-BUS-A) vive aquí y solo aquí: nunca se
// escribe en el disco.
import { useSyncExternalStore } from 'react';

import type { FiltrosBarberias, OrdenBarberias } from '@/api/barberias';
import { type Coordenadas, olvidarUbicacion } from '@/utilidades/ubicacion';

// D-144: una sola opción de «Cuándo» a la vez.
export type Cuando = 'abierta' | 'hoy' | 'manana';

// D-144: distancias de la hoja; «Cerca» de la fila es la mayor.
export const RADIOS_KM = [5, 10, 25] as const;
export const RADIO_CERCA_KM = 25;

export interface EstadoFiltros {
  texto: string;
  servicio?: string;
  cuando?: Cuando;
  radioKm?: number;
  // Calificación 4 o más.
  cuatroMas: boolean;
  favoritas: boolean;
  orden: OrdenBarberias;
  ubicacion?: Coordenadas;
}

// Lo que se quita con «Todo», «Limpiar» y «Quitar filtros».
const SIN_FILTROS = {
  servicio: undefined,
  cuando: undefined,
  radioKm: undefined,
  cuatroMas: false,
  favoritas: false,
  orden: 'recomendado',
} as const;

const INICIAL: EstadoFiltros = { texto: '', ...SIN_FILTROS };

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

// D-144: la posición que llegó con la lista ya deslizada o tocada; no la reordena y espera al
// siguiente cambio de filtro o a deslizar para actualizar.
let enEspera: Coordenadas | undefined;

export function cambiarFiltros(cambios: Partial<EstadoFiltros>): void {
  estado = { ...estado, ...(enEspera ? { ubicacion: enEspera } : {}), ...cambios };
  enEspera = undefined;
  oyentes.forEach((oyente) => oyente());
}

export function reiniciarFiltros(): void {
  olvidarUbicacion();
  cancelarBusquedaUbicacion();
  enEspera = undefined;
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

// D-118: la posición que llega sin que nadie toque «Cerca». No marca chips, y si es la misma que ya
// había no avisa a nadie (la consulta no se repite).
export function fijarUbicacionPasiva(coordenadas: Coordenadas, listaTocada = false): void {
  const actual = estado.ubicacion;
  if (actual && actual.lat === coordenadas.lat && actual.lng === coordenadas.lng) return;
  // Con «Mejor valoradas» y sin radio solo añade la distancia: no mueve nada.
  if (listaTocada && (estado.orden !== 'valoracion' || estado.radioKm !== undefined)) {
    enEspera = coordenadas;
    return;
  }
  enEspera = undefined;
  cambiarFiltros({ ubicacion: coordenadas });
}

export function aplicarUbicacionEnEspera(): void {
  if (enEspera) cambiarFiltros({});
}

// «Quitar filtros»: vacía texto, filtros y orden, pero conserva la ubicación que ya se tenía para que
// las tarjetas sigan mostrando la distancia (D-118). Al cerrar sesión se usa reiniciarFiltros.
export function quitarFiltros(): void {
  cancelarBusquedaUbicacion();
  estado = { ...INICIAL, ubicacion: enEspera ?? estado.ubicacion };
  enEspera = undefined;
  oyentes.forEach((oyente) => oyente());
}

// Cuántos filtros hay puestos (ni el texto ni el orden cuentan): el número del ícono (D-144).
export function contarFiltros(filtros: EstadoFiltros): number {
  return [
    filtros.servicio,
    filtros.cuando,
    filtros.radioKm,
    filtros.cuatroMas,
    filtros.favoritas,
  ].filter(Boolean).length;
}

// D-118, D-144: «Todo» está elegido sin filtros y con «Recomendadas».
export function esTodo(filtros: EstadoFiltros): boolean {
  return contarFiltros(filtros) === 0 && filtros.orden === 'recomendado';
}

// «Todo» y «Limpiar»: quitan los filtros y el orden, y conservan el texto y la ubicación. Cancelan la
// ubicación que se esté buscando, cuyo filtro aún no está puesto. Devuelve false si no había nada
// que quitar.
export function mostrarTodo(): boolean {
  cancelarBusquedaUbicacion();
  if (esTodo(estado)) return false;
  cambiarFiltros(SIN_FILTROS);
  return true;
}

// Consulta de GET /barberias. Con la ubicación se mandan lat y lng aun sin radio, para que cada
// tarjeta muestre la distancia.
export function aConsulta(filtros: EstadoFiltros, busqueda: string): FiltrosBarberias {
  return {
    q: busqueda || undefined,
    servicio: filtros.servicio,
    abierta: filtros.cuando === 'abierta',
    libreHoy: filtros.cuando === 'hoy',
    libreManana: filtros.cuando === 'manana',
    favoritas: filtros.favoritas,
    radioKm: filtros.ubicacion ? filtros.radioKm : undefined,
    calificacionMinima: filtros.cuatroMas ? 4 : undefined,
    orden: filtros.orden,
    lat: filtros.ubicacion?.lat,
    lng: filtros.ubicacion?.lng,
  };
}
