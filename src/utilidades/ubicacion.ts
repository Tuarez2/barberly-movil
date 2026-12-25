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
  | {
      estado: 'ok';
      coordenadas: Coordenadas;
      // D-140: cuando se respondió con una posición reciente, la nueva sigue en camino: llega si
      // cambió de forma apreciable y null si no.
      actualizacion?: Promise<Coordenadas | null>;
    }
  // El cliente no dio permiso.
  | { estado: 'negada' }
  // La versión instalada de la app no trae el módulo nativo (build de desarrollo vieja).
  | { estado: 'no-disponible' }
  // Pasaron TIEMPO_LIMITE_UBICACION ms sin posición.
  | { estado: 'tiempo-agotado' }
  // La ubicación del teléfono está apagada.
  | { estado: 'apagada' }
  // Permiso dado y ubicación encendida, pero no hubo posición.
  | { estado: 'error' };

// Tope de espera de la posición (el GPS en interiores puede no responder nunca).
export const TIEMPO_LIMITE_UBICACION = 10_000;
// D-118: una posición conocida de hace menos de esto sirve para mostrar la distancia sin encender el GPS.
export const EDAD_MAXIMA_POSICION = 5 * 60_000;
// D-140: si la posición nueva falla o no llega a tiempo, sirve una conocida de hasta un día.
export const EDAD_MAXIMA_RESPALDO = 24 * 60 * 60_000;
// Menos que esto no cambia el orden de la lista.
export const DISTANCIA_APRECIABLE_M = 250;

// La última posición, solo en memoria (RN-BUS-A). Se olvida al cerrar sesión o cambiar de cuenta.
let ultima: { coordenadas: Coordenadas; en: number } | null = null;
let generacion = 0;

export function olvidarUbicacion(): void {
  ultima = null;
  generacion += 1;
}

// La posición que ya está en memoria, de hasta un día: no enciende el GPS ni consulta el permiso
// (RN-BUS-A, D-145).
export function ubicacionConocida(): Coordenadas | null {
  return ultima && Date.now() - ultima.en <= EDAD_MAXIMA_RESPALDO ? ultima.coordenadas : null;
}

// Metros entre dos puntos (haversine).
export function metrosEntre(a: Coordenadas, b: Coordenadas): number {
  const radianes = (grados: number) => (grados * Math.PI) / 180;
  const seno = (grados: number) => Math.sin(radianes(grados) / 2) ** 2;
  const h =
    seno(b.lat - a.lat) +
    Math.cos(radianes(a.lat)) * Math.cos(radianes(b.lat)) * seno(b.lng - a.lng);
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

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
  timestamp?: number;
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

// Guarda en memoria la posición y la devuelve redondeada. `deGeneracion` es la de cuando se pidió:
// si mientras tanto se cerró la sesión, no se guarda.
function recordar(posicion: PosicionNativa, deGeneracion: number): Coordenadas {
  const coordenadas = coordenadasDe(posicion);
  const en = posicion.timestamp ?? Date.now();
  if (deGeneracion === generacion && (!ultima || en >= ultima.en)) ultima = { coordenadas, en };
  return coordenadas;
}

// La que ya está en memoria o la última conocida del teléfono, si no es más vieja que `edad`.
async function conocida(modulo: ModuloUbicacion, edad: number): Promise<Coordenadas | null> {
  if (ultima && Date.now() - ultima.en <= edad) return ultima.coordenadas;
  if (typeof modulo.getLastKnownPositionAsync !== 'function') return null;
  const deGeneracion = generacion;
  try {
    const posicion = await modulo.getLastKnownPositionAsync({ maxAge: edad });
    return posicion ? recordar(posicion, deGeneracion) : null;
  } catch {
    return null;
  }
}

async function nueva(modulo: ModuloUbicacion): Promise<Coordenadas | null> {
  const deGeneracion = generacion;
  const posicion = await posicionActual(modulo);
  return posicion ? recordar(posicion, deGeneracion) : null;
}

async function estaApagada(modulo: ModuloUbicacion): Promise<boolean> {
  if (typeof modulo.hasServicesEnabledAsync !== 'function') return false;
  try {
    return (await modulo.hasServicesEnabledAsync()) === false;
  } catch {
    return false;
  }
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
    // Aquí manda el teléfono y no la memoria: deslizar para actualizar renueva la posición.
    const deGeneracion = generacion;
    const reciente =
      typeof modulo.getLastKnownPositionAsync === 'function'
        ? await modulo.getLastKnownPositionAsync({ maxAge: EDAD_MAXIMA_POSICION })
        : null;
    const coordenadas = reciente ? recordar(reciente, deGeneracion) : await nueva(modulo);
    return coordenadas ? { estado: 'ok', coordenadas } : { estado: 'error' };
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
  // D-140: con una reciente se responde al instante y la nueva se pide en segundo plano.
  const reciente = await conocida(modulo, EDAD_MAXIMA_POSICION);
  if (reciente) {
    const actualizacion = nueva(modulo)
      .then((otra) => (otra && metrosEntre(reciente, otra) > DISTANCIA_APRECIABLE_M ? otra : null))
      .catch(() => null);
    return { estado: 'ok', coordenadas: reciente, actualizacion };
  }
  let fallo: 'tiempo-agotado' | 'error' = 'tiempo-agotado';
  try {
    const coordenadas = await nueva(modulo);
    if (coordenadas) return { estado: 'ok', coordenadas };
  } catch {
    // Android sin señal no agota el tiempo: rechaza («Current location is unavailable»).
    fallo = 'error';
  }
  // D-140: apagada manda; si no, la última conocida de hasta un día; sin ninguna, el fallo.
  if (await estaApagada(modulo)) return { estado: 'apagada' };
  const respaldo = await conocida(modulo, EDAD_MAXIMA_RESPALDO);
  return respaldo ? { estado: 'ok', coordenadas: respaldo } : { estado: fallo };
}
