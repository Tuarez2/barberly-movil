// D-115: lo que ve y puede hacer quien explora sin cuenta. El proveedor solo se monta en el modo
// invitado; fuera de él, `usePedirCuenta()` devuelve una función que no hace nada y responde false,
// así las pantallas comparten el mismo código con y sin sesión.
import { useRouter } from 'expo-router';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

import { type AccionInvitado, HojaPedirCuenta } from '@/componentes/hoja-pedir-cuenta';

type PedirCuenta = (accion: AccionInvitado) => boolean;

const ContextoPedirCuenta = createContext<PedirCuenta>(() => false);

// Devuelve true si estás explorando sin cuenta y se abrió la hoja (la acción no debe seguir).
export function usePedirCuenta(): PedirCuenta {
  return useContext(ContextoPedirCuenta);
}

export function ProveedorPedirCuenta({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  // Conserva la última acción para que el título no cambie mientras la hoja baja.
  const [accion, setAccion] = useState<AccionInvitado>('reservar');
  // Freno síncrono: dos toques seguidos no abren dos hojas ni dos pantallas.
  const navegando = useRef(false);

  const pedir = useCallback<PedirCuenta>((nueva) => {
    setAccion(nueva);
    setVisible(true);
    return true;
  }, []);

  const cerrar = useCallback(() => setVisible(false), []);

  const ir = useCallback(
    (ruta: '/registro' | '/iniciar-sesion') => {
      if (navegando.current) return;
      navegando.current = true;
      setVisible(false);
      router.push(ruta);
      // El freno se libera al volver a esta pantalla (p. ej. con atrás desde el registro).
      setTimeout(() => {
        navegando.current = false;
      }, 600);
    },
    [router],
  );

  const valor = useMemo(() => pedir, [pedir]);

  return (
    <ContextoPedirCuenta.Provider value={valor}>
      {children}
      <HojaPedirCuenta
        visible={visible}
        accion={accion}
        alCrearCuenta={() => ir('/registro')}
        alIniciarSesion={() => ir('/iniciar-sesion')}
        alCerrar={cerrar}
      />
    </ContextoPedirCuenta.Provider>
  );
}
