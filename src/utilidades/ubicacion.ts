// Ubicación del cliente para ordenar por cercanía (BUS-04, RN-BUS-A, D-58). Se pide solo al tocar
// "Cerca de ti", solo en primer plano, y las coordenadas (a 3 decimales) viven únicamente en memoria:
// nunca en AsyncStorage, SecureStore ni en una caché persistente.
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
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<'tiempo'>((resolver) => {
      temporizador = setTimeout(() => resolver('tiempo'), TIEMPO_LIMITE_UBICACION);
    });
    const posicion = await Promise.race([
      modulo.getCurrentPositionAsync({ accuracy: modulo.Accuracy.Balanced }),
      limite,
    ]).finally(() => clearTimeout(temporizador));
    if (posicion === 'tiempo') return { estado: 'tiempo-agotado' };
    return {
      estado: 'ok',
      coordenadas: {
        lat: redondearCoordenada(posicion.coords.latitude),
        lng: redondearCoordenada(posicion.coords.longitude),
      },
    };
  } catch {
    return { estado: 'error' };
  }
}
