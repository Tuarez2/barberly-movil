// Lo elegido (día, hora, «Lo más pronto», Segmentado y calendarios) va en tinta en los dos modos
// (D-137): el rojo queda para las acciones y lo seleccionado no compite con ellas.
import type { ColoresTema } from './colores';

export function coloresDeSeleccion(colores: ColoresTema) {
  return { fondo: colores.colorTinta, borde: colores.colorTinta, texto: colores.colorFondo };
}
