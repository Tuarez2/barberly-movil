// D-115: lo que ve y puede hacer quien explora sin cuenta. El proveedor solo se monta en el modo
// invitado; fuera de él, `usePedirCuenta()` devuelve una función que no hace nada y responde false,
// así las pantallas comparten el mismo código con y sin sesión.
import { useNavigation, usePathname, useRouter } from 'expo-router';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useFreno } from '@/utilidades/freno';
import { type AccionInvitado, HojaPedirCuenta } from '@/componentes/hoja-pedir-cuenta';
import { CODIGOS_ACCESO, entrarConGoogle } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { guardarDestinoPendiente, limpiarDestinoPendiente } from './destino-pendiente';
import { destinoAlPedirCuenta } from './modo-invitado';
import { rearmarPilaDeAcceso } from './pila-raiz';

type PedirCuenta = (accion: AccionInvitado) => boolean;

const ContextoPedirCuenta = createContext<PedirCuenta>(() => false);
const NADA: PedirCuenta = () => false;

// Devuelve true si estás explorando sin cuenta y se abrió la hoja (la acción no debe seguir).
export function usePedirCuenta(): PedirCuenta {
  return useContext(ContextoPedirCuenta);
}

// `activo` es verdadero solo en el modo invitado. Fuera de él el proveedor sigue montado, para que el
// Stack de (cliente) no se remonte cuando el invitado entra con Google (E4D.AH, D-116), pero no abre
// la hoja ni muestra nada.
export function ProveedorPedirCuenta({
  activo,
  children,
}: {
  activo: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const frenar = useFreno();
  const navegacion = useNavigation() as unknown as NavegadorConReset | undefined;
  const rutaActual = usePathname();
  const [visible, setVisible] = useState(false);
  // Conserva la última acción para que el título no cambie mientras la hoja baja.
  const [accion, setAccion] = useState<AccionInvitado>('reservar');
  // Freno síncrono: dos toques seguidos no abren dos hojas ni dos pantallas.
  const navegando = useRef(false);
  // Google desde la hoja: la barbería en que está decide a dónde seguir (no navega a «/»).
  const google = useAcceso(entrarConGoogle, { irAlInicio: false });
  const googleCancelado = esCodigo(google.error, CODIGOS_ACCESO.googleCancelado);

  const pedir = useCallback<PedirCuenta>(
    (nueva) => {
      setAccion(nueva);
      // El aviso de un intento anterior no se arrastra al reabrir la hoja.
      if (!google.isPending) google.reset();
      setVisible(true);
      return true;
    },
    [google],
  );

  const cerrar = useCallback(() => {
    setVisible(false);
    if (!google.isPending) google.reset();
  }, [google]);

  // Tras crear la cuenta o iniciar sesión se vuelve a la barbería o al perfil del barbero en que
  // estaba; desde Explorar o Ver todas no queda ningún destino anterior.
  const guardarDestino = useCallback(() => {
    limpiarDestinoPendiente();
    guardarDestinoPendiente(destinoAlPedirCuenta(rutaActual));
  }, [rutaActual]);

  const ir = useCallback(
    (ruta: '/registro' | '/iniciar-sesion') => {
      if (navegando.current || google.isPending) return;
      navegando.current = true;
      setVisible(false);
      guardarDestino();
      // D-116: una sola acción atómica deja (autenticacion) con [bienvenida, pantalla] y quita
      // (cliente) de debajo: atrás, con la flecha o con el botón de Android, lleva a la Bienvenida.
      if (!rearmarPilaDeAcceso(navegacion, ruta === '/registro' ? 'registro' : 'iniciar-sesion')) {
        frenar(() => router.push(ruta));
      }
      // El freno se libera tras un momento por si la pantalla sigue montada (el reset falló).
      setTimeout(() => {
        navegando.current = false;
      }, 600);
    },
    [frenar, google.isPending, guardarDestino, navegacion, router],
  );

  const iniciarGoogle = useCallback(() => {
    if (navegando.current || google.isPending) return;
    guardarDestino();
    google.mutate(undefined, {
      // Cancelar no es un error ni deja nada guardado: sigue en la barbería con la hoja abierta.
      onError: () => limpiarDestinoPendiente(),
    });
  }, [google, guardarDestino]);

  const valor = useMemo(() => (activo ? pedir : NADA), [activo, pedir]);

  const avisoGoogle =
    google.isError && !googleCancelado
      ? {
          tipo: esDemasiadosIntentos(google.error) ? ('espera' as const) : ('error' as const),
          mensaje: mensajeDeError(google.error, MENSAJES_ACCESO),
        }
      : null;

  return (
    <ContextoPedirCuenta.Provider value={valor}>
      {children}
      {activo ? (
        <HojaPedirCuenta
          visible={visible}
          accion={accion}
          alCrearCuenta={() => ir('/registro')}
          alIniciarSesion={() => ir('/iniciar-sesion')}
          alGoogle={iniciarGoogle}
          cargandoGoogle={google.isPending}
          avisoGoogle={avisoGoogle}
          alCerrar={cerrar}
        />
      ) : null}
    </ContextoPedirCuenta.Provider>
  );
}
