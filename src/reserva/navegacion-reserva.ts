// Utilidad de navegación atómica sobre Expo Router 58 (T10.131, T10.132):
// BaseRouter exige un estado completo en RESET (key, routeNames, routeKeySeq, stale: false).
// Partiendo del estado actual del navegador, el reset conserva las claves de las rutas existentes
// que se reutilizan y acuña automáticamente claves nuevas para las rutas añadidas.
import { type EstadoReserva, rutaPaso } from './estado-reserva';

export interface RutaEstadoNavegacion {
  key?: string;
  name: string;
  params?: Record<string, unknown>;
  state?: EstadoNavegacion;
}

export interface EstadoNavegacion {
  key?: string;
  index: number;
  routes: RutaEstadoNavegacion[];
  routeNames?: string[];
  routeKeySeq?: number;
  type?: string;
  stale?: boolean;
  history?: unknown[];
}

export interface NavegadorConReset {
  getState?: () => EstadoNavegacion | undefined;
  reset?: (estado: EstadoNavegacion) => void;
}

// Reemplaza la pila del navegador en una sola acción atómica (sin carreras entre dismiss y push/replace).
export function resetearPilaAtomica(
  navegador: NavegadorConReset | undefined | null,
  rutas: RutaEstadoNavegacion[],
  indice = rutas.length - 1,
): boolean {
  if (!navegador?.reset) return false;
  const actual = navegador.getState?.();
  if (!actual) return false;
  navegador.reset({
    ...actual,
    index: indice,
    routes: rutas,
    stale: false,
  });
  return true;
}

// Reutiliza la ruta `(pestanas)` existente (misma key y estado interno, con `explorar` activa) para
// que Explorar no se remonte ni pierda su estado; si no existe (p. ej. entrada por notificación),
// crea una ruta `(pestanas)` nueva que abrirá su ancla `explorar`.
export function rutaPestanasEnExplorar(
  rutasPadre: readonly RutaEstadoNavegacion[] | undefined,
): RutaEstadoNavegacion {
  const actual = rutasPadre?.find((ruta) => ruta.name === '(pestanas)');
  if (!actual) return { name: '(pestanas)' };
  const estado = actual.state;
  if (!estado?.routes) return actual;
  const indiceExplorar = estado.routes.findIndex((ruta) => ruta.name === 'explorar');
  if (indiceExplorar < 0 || estado.index === indiceExplorar) return actual;
  return {
    ...actual,
    state: { ...estado, index: indiceExplorar },
  };
}

// T10.132: al cambiar servicio o barbero desde el Resumen y conservar la hora, rearma la pila de
// la reserva en orden con un solo reset (servicio → barbero si aplica → fecha-hora con la fecha y
// hora preseleccionadas → resumen), para que Atrás desde el Resumen vuelva a Fecha y hora sin
// saltar pasos ni desmontar el Stack de la reserva (se conservan notas y foto del borrador).
export function irDirectoAResumenConPilaEnOrden(
  navegador: NavegadorConReset | undefined | null,
  estadoResumen: EstadoReserva,
  fecha: string,
): boolean {
  const baseSinCambiar: EstadoReserva = { ...estadoResumen, cambiar: null };
  const rutas: RutaEstadoNavegacion[] = [];

  if (!baseSinCambiar.sinPasoServicio) {
    // Sin servicioId en params para que, si el cliente retrocede hasta el paso 1, no dispare el
    // salto automático de servicio preseleccionado.
    rutas.push({
      name: 'servicio',
      params: rutaPaso('servicio', {
        barberiaId: baseSinCambiar.barberiaId,
        servicioId: null,
        barberoId: baseSinCambiar.barberoFijo ? baseSinCambiar.barberoId : null,
        barberoFijo: baseSinCambiar.barberoFijo,
      }).params,
    });
  }

  if (!baseSinCambiar.barberoFijo) {
    rutas.push({
      name: 'barbero',
      params: rutaPaso('barbero', { ...baseSinCambiar, fecha: null, iniciaEn: null }).params,
    });
  }

  rutas.push({
    name: 'fecha-hora',
    params: rutaPaso('fecha-hora', { ...baseSinCambiar, fecha }).params,
  });

  rutas.push({
    name: 'resumen',
    params: rutaPaso('resumen', { ...baseSinCambiar, fecha: null }).params,
  });

  return resetearPilaAtomica(navegador, rutas, rutas.length - 1);
}
