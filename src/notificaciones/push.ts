// Avisos push de citas (NOT-02, NOT-03, D-21, D-30, T2.14). Sin permiso, sin token (emulador,
// Expo Go en Android o sin projectId de EAS) o con un error, no se registra nada y la app sigue.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { borrarTokenPush, registrarTokenPush } from '@/api/notificaciones';
import { textos } from '@/textos';

// Datos que la API pone en cada aviso: solo `tipo` y `citaId` (NOT-01, NOT-02, D-51).
export interface DatosAviso {
  tipo: 'CITA_CREADA' | 'CITA_CANCELADA' | 'RECORDATORIO_CITA';
  citaId: string;
}

// El token vive solo en memoria: se vuelve a pedir a Expo en cada apertura con sesión.
let tokenRegistrado: string | null = null;

// Con la app abierta el aviso también se muestra. Lo llama el layout raíz al montar.
export function mostrarAvisosConAppAbierta(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function idProyecto(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

// Pide el permiso con el diálogo del sistema y devuelve el token de Expo, o null si no hay.
export async function obtenerTokenPush(): Promise<string | null> {
  if (!Device.isDevice || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return null;
  const projectId = idProyecto();
  if (!projectId) return null;
  // Android 13+: sin un canal creado, el sistema no muestra el diálogo de permiso.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: textos.notificaciones.canal,
      importance: AndroidImportance.DEFAULT,
    });
  }
  const actual = await Notifications.getPermissionsAsync();
  const permiso =
    actual.granted || !actual.canAskAgain ? actual : await Notifications.requestPermissionsAsync();
  if (!permiso.granted) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data || null;
}

// Registro en curso: al cerrar sesión se espera, para no dejar el token asignado a quien salió.
let registroEnCurso: Promise<void> | null = null;

// Al cerrar sesión no se espera más que esto al servidor: luego la sesión se cierra igual.
export const ESPERA_MAXIMA_OLVIDAR_MS = 3000;

// NOT-03: tras entrar y en cada apertura con sesión vigente (el token puede cambiar).
export function registrarDispositivo(): Promise<void> {
  const registro = (async () => {
    try {
      const token = await obtenerTokenPush();
      if (!token) return;
      tokenRegistrado = token;
      await registrarTokenPush({ token, plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' });
    } catch {
      // Sin token o sin conexión: la app sigue sin avisos hasta la próxima apertura.
    }
  })();
  registroEnCurso = registro;
  void registro.then(() => {
    if (registroEnCurso === registro) registroEnCurso = null;
  });
  return registro;
}

// NOT-03: antes de cerrar sesión; si falla o tarda más de ESPERA_MAXIMA_OLVIDAR_MS, se cierra igual.
export async function olvidarDispositivo(): Promise<void> {
  let vencida = false;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<void>((resolver) => {
    temporizador = setTimeout(() => {
      vencida = true;
      resolver();
    }, ESPERA_MAXIMA_OLVIDAR_MS);
  });
  const borrado = (async () => {
    await registroEnCurso;
    // Si ya venció la espera, la sesión pudo cerrarse (o abrirse otra): no se toca el token.
    if (vencida) return;
    const token = tokenRegistrado;
    tokenRegistrado = null;
    if (!token) return;
    await borrarTokenPush(token).catch(() => undefined);
  })();
  try {
    await Promise.race([borrado, limite]);
  } finally {
    clearTimeout(temporizador);
  }
}

function esDatosAviso(datos: unknown): datos is DatosAviso {
  if (typeof datos !== 'object' || datos === null) return false;
  const { tipo, citaId } = datos as Record<string, unknown>;
  return (
    (tipo === 'CITA_CREADA' || tipo === 'CITA_CANCELADA' || tipo === 'RECORDATORIO_CITA') &&
    typeof citaId === 'string' &&
    citaId.length > 0
  );
}

// Al tocar el aviso: el cliente abre el detalle de la cita; el barbero, su agenda. Otros datos, nada.
export function destinoDeAviso(datos: unknown, comoBarbero: boolean): Href | null {
  if (!esDatosAviso(datos)) return null;
  return comoBarbero ? '/hoy' : `/citas/${encodeURIComponent(datos.citaId)}`;
}
