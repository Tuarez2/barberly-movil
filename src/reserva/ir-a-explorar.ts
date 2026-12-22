// Navegación atómica hacia Explorar sin duplicar la ruta `(pestanas)` en el Stack `(cliente)`
// (E4D.AF, T10.149, D-114). Reutiliza `rutaPestanasEnExplorar` y `resetearPilaAtomica`.
import type { RouterVolver } from '@/utilidades/navegacion';

import {
  type NavegadorConReset,
  type RutaEstadoNavegacion,
  resetearPilaAtomica,
  rutaPestanasEnExplorar,
} from './navegacion-reserva';

// Las pestañas guardan por dónde se pasó (`history`: Explorar → Perfil). Si se conserva, el primer
// atrás en Explorar no hace nada; sin él, el router lo rehace con Explorar como única entrada.
function sinHistorialDePestanas(ruta: RutaEstadoNavegacion): RutaEstadoNavegacion {
  if (!ruta.state) return ruta;
  return { ...ruta, state: { ...ruta.state, history: undefined } };
}

export function irAExplorarSinDuplicar(
  navegacion: NavegadorConReset | undefined | null,
  router: Pick<RouterVolver, 'replace'>,
): void {
  const rutas = navegacion?.getState?.()?.routes;
  const rutaPestanas = rutaPestanasEnExplorar(rutas);
  const reseteado = resetearPilaAtomica(navegacion, [sinHistorialDePestanas(rutaPestanas)], 0);
  if (!reseteado) {
    router.replace('/explorar');
  }
}
