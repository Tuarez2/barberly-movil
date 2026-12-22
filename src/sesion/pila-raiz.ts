// D-115: quien entra con cuenta desde «Explorar sin cuenta» deja en la pila raíz las pantallas del
// invitado (y las de acceso). Estas utilidades las detectan y rearman la pila en UNA acción atómica
// (resetearPilaAtomica), nunca con dismiss seguido de push o replace.
import {
  type NavegadorConReset,
  type RutaEstadoNavegacion,
  resetearPilaAtomica,
} from '@/reserva/navegacion-reserva';

export type GrupoRaiz = '(cliente)' | '(barbero)';

// true si la pila raíz ya trae un grupo de cliente o de barbero (p. ej. el del invitado) debajo.
export function hayPilaAjena(navegacion: NavegadorConReset | undefined | null): boolean {
  const rutas = navegacion?.getState?.()?.routes;
  return rutas?.some((ruta) => ruta.name === '(cliente)' || ruta.name === '(barbero)') ?? false;
}

// Deja la pila raíz con un solo grupo cuyas pantallas son `hijos` (la última queda arriba).
export function rearmarPilaRaiz(
  navegacion: NavegadorConReset | undefined | null,
  grupo: GrupoRaiz,
  hijos: RutaEstadoNavegacion[],
): boolean {
  return resetearPilaAtomica(navegacion, [
    { name: grupo, state: { index: hijos.length - 1, routes: hijos } },
  ]);
}
