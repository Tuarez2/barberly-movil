// Ubicación del cliente para ordenar por cercanía y mostrar la distancia (BUS-04, RN-BUS-A, D-58,
// D-118). El permiso se pide solo al tocar "Cerca de ti" y solo en primer plano; si ya está concedido,
// Explorar usa la posición sin pedir nada. Las coordenadas (a 3 decimales) viven únicamente en
// memoria: nunca en AsyncStorage, SecureStore, el disco ni los registros.
import { redondearCoordenada } from '@/api/barberias';

export interface Coordenadas {
  lat: number;
  lng: number;
}

export type ResultadoUbicacion =
  | { estado: 'ok'; coordenadas: Coordenadas }
  // El cliente no dio permiso.
  | { estado: 'negada' }
  // La versión instalada de la app no trae el módulo nativo (build de desarrollo vieja).
  | { estado: 'no-disponible' }
  // Pasaron TIEMPO_LIMITE_UBICACION ms sin posición.
  | { estado: 'tiempo-agotado' }
  // Permiso dado, pero no hubo posición (GPS apagado, sin señal).
  | { estado: 'error' };

// Tope de espera de la posición (el GPS en interiores puede no responder nunca).
export const TIEMPO_LIMITE_UBICACION = 10_000;
// D-118: una posición conocida de hace menos de esto sirve para mostrar la distancia sin encender el GPS.
export const EDAD_MAXIMA_POSICION = 5 * 60_000;

type ModuloUbicacion = typeof import('expo-location');

// Carga protegida: sin el módulo nativo, expo-location lanza al importarse y no debe cerrar la app.
function cargarModulo(): ModuloUbicacion | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-location') as ModuloUbicacion;
  } catch {
    return undefined;
  }
}

interface PosicionNativa {
  coords: { latitude: number; longitude: number };
}

function coordenadasDe(posicion: PosicionNativa): Coordenadas {
  return {
    lat: redondearCoordenada(posicion.coords.latitude),
    lng: redondearCoordenada(posicion.coords.longitude),
  };
}

// Posición actual con el tope de espera; null si se agota.
async function posicionActual(modulo: ModuloUbicacion): Promise<PosicionNativa | null> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<'tiempo'>((resolver) => {
    temporizador = setTimeout(() => resolver('tiempo'), TIEMPO_LIMITE_UBICACION);
  });
  const posicion = await Promise.race([
    modulo.getCurrentPositionAsync({ accuracy: modulo.Accuracy.Balanced }),
    limite,
  ]).finally(() => clearTimeout(temporizador));
  return posicion === 'tiempo' ? null : posicion;
}

export type ResultadoUbicacionPasiva =
  | { estado: 'ok'; coordenadas: Coordenadas }
  // Sin permiso, sin decidir o sin el módulo nativo: no se pregunta nada.
  | { estado: 'sin-permiso' }
  | { estado: 'error' };

// D-118, RN-BUS-A: solo CONSULTA el permiso (getForegroundPermissionsAsync); nunca lo pide. Si ya
// está concedido, usa la última posición conocida reciente o, si no hay, la actual con el tope de
// espera. Cualquier fallo es silencioso: el que llama no muestra avisos.
export async function obtenerUbicacionSiHayPermiso(): Promise<ResultadoUbicacionPasiva> {
  const modulo = cargarModulo();
  if (!modulo || typeof modulo.getForegroundPermissionsAsync !== 'function') {
    return { estado: 'sin-permiso' };
  }
  try {
    const permiso = await modulo.getForegroundPermissionsAsync();
    if (permiso.status !== 'granted') return { estado: 'sin-permiso' };
  } catch {
    return { estado: 'sin-permiso' };
  }
  try {
    const reciente =
      typeof modulo.getLastKnownPositionAsync === 'function'
        ? await modulo.getLastKnownPositionAsync({ maxAge: EDAD_MAXIMA_POSICION })
        : null;
    const posicion = reciente ?? (await posicionActual(modulo));
    return posicion ? { estado: 'ok', coordenadas: coordenadasDe(posicion) } : { estado: 'error' };
  } catch {
    return { estado: 'error' };
  }
}

export async function obtenerUbicacion(): Promise<ResultadoUbicacion> {
  const modulo = cargarModulo();
  if (!modulo) return { estado: 'no-disponible' };
  try {
    const permiso = await modulo.requestForegroundPermissionsAsync();
    if (permiso.status !== 'granted') return { estado: 'negada' };
  } catch {
    return { estado: 'no-disponible' };
  }
  try {
    const posicion = await posicionActual(modulo);
    if (!posicion) return { estado: 'tiempo-agotado' };
    return { estado: 'ok', coordenadas: coordenadasDe(posicion) };
  } catch {
    return { estado: 'error' };
  }
}
