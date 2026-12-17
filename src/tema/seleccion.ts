import { conAlfa } from './alfa';
import type { ColoresTema } from './colores';
import type { ModoTema } from './index';

const OPACIDAD_SELECCION_CLARA = 0.08;

export function coloresDeSeleccion(modo: ModoTema, colores: ColoresTema) {
  if (modo === 'claro') {
    return {
      fondo: conAlfa(colores.colorPrimario, OPACIDAD_SELECCION_CLARA),
      borde: colores.colorPrimario,
      texto: colores.colorTextoPrimario,
    };
  }

  return { fondo: colores.colorTinta, borde: colores.colorTinta, texto: colores.colorFondo };
}
