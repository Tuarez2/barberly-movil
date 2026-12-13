import {
  createContext,
  createElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { almacenTema, CLAVE_TEMA, type PreferenciaTema } from './almacen-tema';
import { colores, type ColoresTema } from './colores';
import { espacios } from './espacios';
import { movimiento } from './movimiento';
import { radios } from './radios';
import { sombras } from './sombras';
import { tipografia } from './tipografia';

export {
  almacenTema,
  CLAVE_TEMA,
  colores,
  espacios,
  movimiento,
  radios,
  sombras,
  tipografia,
  type PreferenciaTema,
};
export { fuentes } from './tipografia';
export { conAlfa } from './alfa';

export type ModoTema = 'claro' | 'oscuro';

export interface Tema {
  modo: ModoTema;
  colores: ColoresTema;
  preferencia: PreferenciaTema;
  listo: boolean;
  cambiarPreferencia: (preferencia: PreferenciaTema) => void;
}

interface ValorContextoTema {
  preferencia: PreferenciaTema;
  listo: boolean;
  cambiarPreferencia: (preferencia: PreferenciaTema) => void;
}

const ContextoTema = createContext<ValorContextoTema>({
  preferencia: 'sistema',
  listo: true,
  cambiarPreferencia: () => undefined,
});

// Una pantalla que el diseño pinta siempre en un modo (App 2.0: "Cita lista", 70:556, es oscura)
// envuelve su contenido en ForzarModo: todo lo de adentro usa los tokens de ese modo.
const ContextoModo = createContext<ModoTema | null>(null);

export function ForzarModo({ modo, children }: { modo: ModoTema; children: ReactNode }) {
  return createElement(ContextoModo.Provider, { value: modo }, children);
}

// Lee la preferencia guardada en barberly.tema al arrancar (antes de ocultar el splash) y la
// actualiza al instante cuando la persona cambia Apariencia en Perfil (C3, D-79).
export function ProveedorTema({ children }: { children: ReactNode }) {
  const [elegida, setElegida] = useState<PreferenciaTema | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let activo = true;
    void almacenTema.leer().then((guardada) => {
      if (!activo) return;
      setElegida((actual) => actual ?? guardada);
      setListo(true);
    });
    return () => {
      activo = false;
    };
  }, []);

  const cambiarPreferencia = useCallback((nueva: PreferenciaTema) => {
    setElegida(nueva);
    void almacenTema.guardar(nueva);
  }, []);

  const preferencia: PreferenciaTema = elegida ?? 'sistema';
  const valor = useMemo<ValorContextoTema>(
    () => ({ preferencia, listo, cambiarPreferencia }),
    [preferencia, listo, cambiarPreferencia],
  );

  return createElement(ContextoTema.Provider, { value: valor }, children);
}

export function useTema(): Tema {
  const forzado = useContext(ContextoModo);
  const { preferencia, listo, cambiarPreferencia } = useContext(ContextoTema);
  const sistema: ModoTema = useColorScheme() === 'dark' ? 'oscuro' : 'claro';
  const modo: ModoTema = forzado ?? (preferencia === 'sistema' ? sistema : preferencia);
  return { modo, colores: colores[modo], preferencia, listo, cambiarPreferencia };
}
