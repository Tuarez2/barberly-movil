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
import { esFechaLocalValida } from '@/utilidades/fechas';

// Datos que la API pone en cada aviso:
// - Citas (NOT-01, NOT-02, D-51): solo `tipo` y `citaId`.
// - Lista de espera (NOT-04, D-52): `tipo`, `barberiaId`, `servicioId`, `fecha` y `barberoId?`.
// - Reseñas (E4B.F, D-57): `tipo`, `citaId` y `barberiaId`.
// - Retención (E4D.B, D-70): `tipo`, `barberiaId`, `barberoId` y `servicioId`.
export type DatosAviso =
  | {
      tipo: 'CITA_CREADA' | 'CITA_CANCELADA' | 'RECORDATORIO_CITA';
      citaId: string;
    }
  | {
      tipo: 'HORARIO_LIBERADO';
      barberiaId: string;
      servicioId: string;
      fecha: string;
      barberoId?: string;
    }
  | {
      tipo: 'RESENA_SOLICITADA';
      citaId: string;
      barberiaId: string;
    }
  | {
      tipo: 'TOCA_VOLVER';
      barberiaId: string;
      barberoId: string;
      servicioId: string;
    };

export interface DatosTocaVolver {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
}

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor: unknown): valor is string {
  return typeof valor === 'string' && FORMATO_UUID.test(valor);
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

// NOT-03, D-53: tras entrar y en cada apertura con sesión vigente (el token puede cambiar).
// Si el servidor responde 403 TERMINOS_PENDIENTES (u otro error), se ignora en silencio sin marcar
// el token como registrado, para reintentar en la próxima apertura.
export function registrarDispositivo(): Promise<void> {
  const registro = (async () => {
    try {
      const token = await obtenerTokenPush();
      if (!token) return;
      await registrarTokenPush({ token, plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' });
      tokenRegistrado = token;
    } catch {
      // Sin token, sin conexión o TERMINOS_PENDIENTES: la app sigue en silencio y reintenta luego.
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
  const registro = datos as Record<string, unknown>;
  const { tipo } = registro;
  if (tipo === 'CITA_CREADA' || tipo === 'CITA_CANCELADA' || tipo === 'RECORDATORIO_CITA') {
    return typeof registro.citaId === 'string' && registro.citaId.length > 0;
  }
  if (tipo === 'HORARIO_LIBERADO') {
    const barberoValido = registro.barberoId === undefined || esUuid(registro.barberoId);
    return (
      esUuid(registro.barberiaId) &&
      esUuid(registro.servicioId) &&
      esFechaLocalValida(registro.fecha) &&
      barberoValido
    );
  }
  if (tipo === 'RESENA_SOLICITADA') {
    return (
      typeof registro.citaId === 'string' &&
      registro.citaId.length > 0 &&
      typeof registro.barberiaId === 'string' &&
      registro.barberiaId.length > 0
    );
  }
  if (tipo === 'TOCA_VOLVER') {
    return esUuid(registro.barberiaId) && esUuid(registro.barberoId) && esUuid(registro.servicioId);
  }
  return false;
}

export function datosTocaVolver(datos: unknown): DatosTocaVolver | null {
  if (!esDatosAviso(datos) || datos.tipo !== 'TOCA_VOLVER') return null;
  return {
    barberiaId: datos.barberiaId,
    barberoId: datos.barberoId,
    servicioId: datos.servicioId,
  };
}

// Al tocar el aviso: el barbero abre su agenda; el cliente abre el detalle de la cita, Fecha y hora
// con la fecha liberada (NOT-04, D-52), la pantalla de reseñar (E4B.F, D-57) o "Reservar de nuevo"
// (E4D.B, D-70).
export function destinoDeAviso(datos: unknown, comoBarbero: boolean): Href | null {
  if (!esDatosAviso(datos)) return null;
  if (comoBarbero) return '/agenda/hoy';
  if (datos.tipo === 'HORARIO_LIBERADO') {
    const params: {
      id: string;
      servicioId: string;
      fecha: string;
      barberoId?: string;
    } = {
      id: datos.barberiaId,
      servicioId: datos.servicioId,
      fecha: datos.fecha,
    };
    if (datos.barberoId) params.barberoId = datos.barberoId;
    return {
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params,
    };
  }
  if (datos.tipo === 'RESENA_SOLICITADA') {
    return `/citas/${encodeURIComponent(datos.citaId)}/resenar`;
  }
  if (datos.tipo === 'TOCA_VOLVER') {
    return {
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: datos.barberiaId,
        servicioId: datos.servicioId,
        barberoId: datos.barberoId,
      },
    };
  }
  return `/citas/${encodeURIComponent(datos.citaId)}`;
}
