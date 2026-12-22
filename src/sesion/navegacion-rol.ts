import { type NavegadorConReset, resetearPilaAtomica } from '@/reserva/navegacion-reserva';
import type { RouterVolver } from '@/utilidades/navegacion';

import type { MembresiaActiva } from './barberia-activa';
import { rutaInicial } from './rol';

export function abrirInicioDelRol(
  activa: MembresiaActiva,
  desdeBarbero: boolean,
  navegacion: NavegadorConReset | undefined,
  router: Pick<RouterVolver, 'replace'>,
): void {
  // Una ruta nueva descarta las pestañas anteriores y el día que tenían abierto (AUT-09).
  if (desdeBarbero && activa && resetearPilaAtomica(navegacion, [{ name: 'agenda/(pestanas)' }])) {
    return;
  }
  router.replace(rutaInicial(activa));
}
