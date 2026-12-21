// Utilidad de navegación atómica sobre Expo Router 58 (T10.131):
// BaseRouter exige un estado completo en RESET (key, routeNames, routeKeySeq, stale: false).
// Partiendo del estado actual del navegador, el reset conserva las claves de las rutas existentes
// que se reutilizan y acuña automáticamente claves nuevas para las rutas añadidas.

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
