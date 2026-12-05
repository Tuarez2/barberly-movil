// RN-BUS-A, D-58: una build de desarrollo vieja no trae el módulo nativo de ubicación; la app no se
// cierra, avisa con "no-disponible".
import { obtenerUbicacion } from '@/utilidades/ubicacion';

jest.mock('expo-location', () => {
  throw new Error("Cannot find native module 'ExpoLocation'");
});

describe('obtenerUbicacion sin módulo nativo', () => {
  it('da no-disponible en vez de lanzar', async () => {
    await expect(obtenerUbicacion()).resolves.toEqual({ estado: 'no-disponible' });
  });
});
