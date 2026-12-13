// Preferencia de apariencia local del teléfono (C3, D-79): claro, oscuro o sistema.
// La clave conserva el prefijo interno barberly.* (D-79).
import * as SecureStore from 'expo-secure-store';

export type PreferenciaTema = 'claro' | 'oscuro' | 'sistema';

export const CLAVE_TEMA = 'barberly.tema';

export function esPreferenciaTema(valor: unknown): valor is PreferenciaTema {
  return valor === 'claro' || valor === 'oscuro' || valor === 'sistema';
}

export const almacenTema = {
  async leer(): Promise<PreferenciaTema> {
    try {
      const guardado = await SecureStore.getItemAsync(CLAVE_TEMA);
      return esPreferenciaTema(guardado) ? guardado : 'sistema';
    } catch {
      return 'sistema';
    }
  },
  async guardar(preferencia: PreferenciaTema): Promise<void> {
    await SecureStore.setItemAsync(CLAVE_TEMA, preferencia).catch(() => undefined);
  },
};
