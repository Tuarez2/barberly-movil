import { createContext, createElement, type ReactNode, useContext } from 'react';
import { useColorScheme } from 'react-native';

import { colores, type ColoresTema } from './colores';
import { espacios } from './espacios';
import { movimiento } from './movimiento';
import { radios } from './radios';
import { sombras } from './sombras';
import { tipografia } from './tipografia';

export { colores, espacios, movimiento, radios, sombras, tipografia };
export { fuentes } from './tipografia';
export { conAlfa } from './alfa';

export type ModoTema = 'claro' | 'oscuro';

export interface Tema {
  modo: ModoTema;
  colores: ColoresTema;
}

// Una pantalla que el diseño pinta siempre en un modo (App 2.0: "Cita lista", 70:556, es oscura)
// envuelve su contenido en ForzarModo: todo lo de adentro usa los tokens de ese modo.
const ContextoModo = createContext<ModoTema | null>(null);

export function ForzarModo({ modo, children }: { modo: ModoTema; children: ReactNode }) {
  return createElement(ContextoModo.Provider, { value: modo }, children);
}

export function useTema(): Tema {
  const forzado = useContext(ContextoModo);
  const sistema = useColorScheme() === 'dark' ? 'oscuro' : 'claro';
  const modo = forzado ?? sistema;
  return { modo, colores: colores[modo] };
}
