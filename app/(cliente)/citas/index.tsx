// Mis citas (nodo 71:509): llega con T3.9. Mientras tanto, la pestaña de NavFlotante abre el
// marcador de rutas pendientes.
import { MarcoNavCliente } from '@/componentes/marco-nav-cliente';
import { PantallaPendiente } from '@/componentes/pantalla-pendiente';

export default function MisCitas() {
  return (
    <MarcoNavCliente seccion="citas">
      <PantallaPendiente />
    </MarcoNavCliente>
  );
}
