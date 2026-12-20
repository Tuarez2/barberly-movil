// Almacenamiento local de la bandera de primera apertura del splash ("El corte").
// Conserva el prefijo interno barberly.* (D-79), usando expo-secure-store en nativo
// (como src/tema/almacen-tema.ts) y localStorage como respaldo seguro en web.
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const CLAVE_SPLASH_VISTO = 'barberly.splashVisto';

function leerWeb(): string | null {
  try {
    return typeof globalThis.localStorage !== 'undefined'
      ? globalThis.localStorage.getItem(CLAVE_SPLASH_VISTO)
      : null;
  } catch {
    return null;
  }
}

function guardarWeb(valor: string): void {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(CLAVE_SPLASH_VISTO, valor);
    }
  } catch {
    // Modo privado o almacenamiento bloqueado: la app sigue con el valor en memoria.
  }
}

export const almacenInicio = {
  async fueVisto(): Promise<boolean> {
    if (Platform.OS === 'web') return leerWeb() === '1';
    try {
      return (await SecureStore.getItemAsync(CLAVE_SPLASH_VISTO)) === '1';
    } catch {
      return false;
    }
  },
  async marcarVisto(): Promise<void> {
    if (Platform.OS === 'web') {
      guardarWeb('1');
      return;
    }
    await SecureStore.setItemAsync(CLAVE_SPLASH_VISTO, '1').catch(() => undefined);
  },
};

const RUTAS_INICIO_NORMALES = new Set(['', '/', '/bienvenida', '/explorar']);

// Determina si un URL inicial corresponde a un enlace profundo real de la app (ignorando
// el esquema interno de expo-dev-client y las rutas raíz normales).
export function esEnlaceProfundoInicial(url: string | null | undefined): boolean {
  if (!url) return false;
  const limpia = url.trim();
  if (!limpia || limpia.includes('expo-development-client')) return false;
  try {
    const analizada = Linking.parse(limpia);
    const ruta = analizada.path ? `/${analizada.path.replace(/^\/+/, '')}` : '/';
    if (RUTAS_INICIO_NORMALES.has(ruta)) return false;
    return true;
  } catch {
    return false;
  }
}

// Detecta si la app se abrió en frío desde una notificación push o un enlace profundo.
export async function detectarEntradaExterna(): Promise<boolean> {
  try {
    const urlInicial = await Linking.getInitialURL();
    if (esEnlaceProfundoInicial(urlInicial)) return true;
  } catch {
    // Ignorar fallo de Linking en entornos sin esquema configurado.
  }

  if (Platform.OS !== 'web') {
    try {
      if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
        const respuesta = await Notifications.getLastNotificationResponseAsync();
        if (respuesta?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
          return true;
        }
      }
    } catch {
      // Ignorar si expo-notifications no está disponible en el entorno actual.
    }
  }

  return false;
}
