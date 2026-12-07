// Tokens de la sesion (AUT-04, §11.4). El de renovacion vive solo en expo-secure-store;
// el de acceso dura 15 minutos y vive solo en memoria. La membresía activa (AUT-09) se recuerda
// junto a la sesión y se borra con ella.
import * as SecureStore from 'expo-secure-store';

const CLAVE_RENOVACION = 'barberly.tokenRenovacion';
const CLAVE_MEMBRESIA_ACTIVA = 'barberly.membresiaActiva';
const CLAVE_USUARIO_ID = 'barberly.usuarioId';
const PREFIJO_BIENVENIDA_USO = 'barberly.bienvenidaUso.';
const PREFIJO_ELECCION_USO_PENDIENTE = 'barberly.eleccionUsoPendiente.';

let tokenAcceso: string | null = null;

export const almacenSesion = {
  tokenAcceso: () => tokenAcceso,
  async guardar(tokens: {
    tokenAcceso: string;
    tokenRenovacion: string;
    usuario?: { id: string };
  }): Promise<void> {
    tokenAcceso = tokens.tokenAcceso;
    await SecureStore.setItemAsync(CLAVE_RENOVACION, tokens.tokenRenovacion);
    if (tokens.usuario?.id) {
      await SecureStore.setItemAsync(CLAVE_USUARIO_ID, tokens.usuario.id);
    }
  },
  tokenRenovacion: () => SecureStore.getItemAsync(CLAVE_RENOVACION),
  usuarioId: () => SecureStore.getItemAsync(CLAVE_USUARIO_ID),
  guardarUsuarioId: (id: string) => SecureStore.setItemAsync(CLAVE_USUARIO_ID, id),
  membresiaActiva: () => SecureStore.getItemAsync(CLAVE_MEMBRESIA_ACTIVA),
  guardarMembresiaActiva: (eleccion: string) =>
    SecureStore.setItemAsync(CLAVE_MEMBRESIA_ACTIVA, eleccion),
  // La elección puede ser de otra cuenta (en iOS el llavero sobrevive a una reinstalación).
  olvidarMembresiaActiva: () => SecureStore.deleteItemAsync(CLAVE_MEMBRESIA_ACTIVA),
  // D-53: "¿Cómo usarás Barberly?" se muestra una sola vez por usuarioId; nunca se guarda rol en servidor.
  bienvenidaUsoVista: async (usuarioId: string): Promise<boolean> =>
    (await SecureStore.getItemAsync(`${PREFIJO_BIENVENIDA_USO}${usuarioId}`).catch(() => null)) ===
    '1',
  // Al elegir una opción termina la elección pendiente de este usuario.
  marcarBienvenidaUsoVista: async (usuarioId: string): Promise<void> => {
    await SecureStore.setItemAsync(`${PREFIJO_BIENVENIDA_USO}${usuarioId}`, '1').catch(
      () => undefined,
    );
    await SecureStore.deleteItemAsync(`${PREFIJO_ELECCION_USO_PENDIENTE}${usuarioId}`).catch(
      () => undefined,
    );
  },
  // D-53: la elección empieza al completar el primer registro en este teléfono y sigue pendiente,
  // aunque se cierre la app, hasta que el usuario elige una opción.
  eleccionUsoPendiente: async (usuarioId: string): Promise<boolean> => {
    const pendiente = await SecureStore.getItemAsync(
      `${PREFIJO_ELECCION_USO_PENDIENTE}${usuarioId}`,
    ).catch(() => null);
    return pendiente === '1' && !(await almacenSesion.bienvenidaUsoVista(usuarioId));
  },
  marcarEleccionUsoPendiente: async (usuarioId: string): Promise<void> => {
    await SecureStore.setItemAsync(`${PREFIJO_ELECCION_USO_PENDIENTE}${usuarioId}`, '1').catch(
      () => undefined,
    );
  },
  // Cada borrado se intenta aunque el otro falle.
  async limpiar(): Promise<void> {
    tokenAcceso = null;
    await Promise.allSettled([
      SecureStore.deleteItemAsync(CLAVE_RENOVACION),
      SecureStore.deleteItemAsync(CLAVE_MEMBRESIA_ACTIVA),
      SecureStore.deleteItemAsync(CLAVE_USUARIO_ID),
    ]);
  },
};
