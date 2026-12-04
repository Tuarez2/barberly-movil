// Tokens de la sesion (AUT-04, §11.4). El de renovacion vive solo en expo-secure-store;
// el de acceso dura 15 minutos y vive solo en memoria. La membresía activa (AUT-09) se recuerda
// junto a la sesión y se borra con ella.
import * as SecureStore from 'expo-secure-store';

const CLAVE_RENOVACION = 'barberly.tokenRenovacion';
const CLAVE_MEMBRESIA_ACTIVA = 'barberly.membresiaActiva';
const PREFIJO_BIENVENIDA_USO = 'barberly.bienvenidaUso.';

let tokenAcceso: string | null = null;

export const almacenSesion = {
  tokenAcceso: () => tokenAcceso,
  async guardar(tokens: { tokenAcceso: string; tokenRenovacion: string }): Promise<void> {
    tokenAcceso = tokens.tokenAcceso;
    await SecureStore.setItemAsync(CLAVE_RENOVACION, tokens.tokenRenovacion);
  },
  tokenRenovacion: () => SecureStore.getItemAsync(CLAVE_RENOVACION),
  membresiaActiva: () => SecureStore.getItemAsync(CLAVE_MEMBRESIA_ACTIVA),
  guardarMembresiaActiva: (eleccion: string) =>
    SecureStore.setItemAsync(CLAVE_MEMBRESIA_ACTIVA, eleccion),
  // La elección puede ser de otra cuenta (en iOS el llavero sobrevive a una reinstalación).
  olvidarMembresiaActiva: () => SecureStore.deleteItemAsync(CLAVE_MEMBRESIA_ACTIVA),
  // D-53: "¿Cómo usarás Barberly?" se muestra una sola vez por usuarioId; nunca se guarda rol en servidor.
  bienvenidaUsoVista: async (usuarioId: string): Promise<boolean> =>
    (await SecureStore.getItemAsync(`${PREFIJO_BIENVENIDA_USO}${usuarioId}`).catch(() => null)) ===
    '1',
  marcarBienvenidaUsoVista: async (usuarioId: string): Promise<void> => {
    await SecureStore.setItemAsync(`${PREFIJO_BIENVENIDA_USO}${usuarioId}`, '1').catch(
      () => undefined,
    );
  },
  // Cada borrado se intenta aunque el otro falle.
  async limpiar(): Promise<void> {
    tokenAcceso = null;
    await Promise.allSettled([
      SecureStore.deleteItemAsync(CLAVE_RENOVACION),
      SecureStore.deleteItemAsync(CLAVE_MEMBRESIA_ACTIVA),
    ]);
  },
};
