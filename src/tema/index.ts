import { useColorScheme } from 'react-native';

import { colores, type ColoresTema } from './colores';
import { espacios } from './espacios';
import { movimiento } from './movimiento';
import { radios } from './radios';
import { sombras } from './sombras';
import { tipografia } from './tipografia';

export { colores, espacios, movimiento, radios, sombras, tipografia };
export { fuentes } from './tipografia';

export interface Tema {
  modo: 'claro' | 'oscuro';
  colores: ColoresTema;
}

export function useTema(): Tema {
  const modo = useColorScheme() === 'dark' ? 'oscuro' : 'claro';
  return { modo, colores: colores[modo] };
}
