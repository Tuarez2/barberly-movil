// Asesor de estilo (nodo 73:665): llega con la etapa 3 (T5.x). Mientras tanto, la pestaña de
// NavFlotante abre el marcador de rutas pendientes.
import { MarcoNavCliente } from '@/componentes/marco-nav-cliente';
import { PantallaPendiente } from '@/componentes/pantalla-pendiente';

export default function Asesor() {
  return (
    <MarcoNavCliente seccion="asesor">
      <PantallaPendiente />
    </MarcoNavCliente>
  );
}
