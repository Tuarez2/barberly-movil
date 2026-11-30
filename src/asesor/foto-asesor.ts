// Foto del asesor para "Pruébatelo" (IA-10, D-36, RN-27, RN-IA-B): la foto comprimida, como URI
// data:, solo en la memoria del proceso. Nunca va a la caché de TanStack Query, AsyncStorage,
// SecureStore ni a un archivo. Se reemplaza con cada consulta y se descarta al salir del asesor.
import { useSyncExternalStore } from 'react';

interface FotoAsesor {
  barberiaId: string;
  uri: string;
}

let actual: FotoAsesor | null = null;
const oyentes = new Set<() => void>();

function avisar(): void {
  for (const oyente of oyentes) oyente();
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function guardarFotoAsesor(barberiaId: string, uri: string): void {
  actual = { barberiaId, uri };
  avisar();
}

export function descartarFotoAsesor(): void {
  if (!actual) return;
  actual = null;
  avisar();
}

// Solo la foto de esa barbería: la de otra nunca se mezcla.
export function fotoAsesor(barberiaId: string): string | null {
  return actual?.barberiaId === barberiaId ? actual.uri : null;
}

export function useFotoAsesor(barberiaId: string): string | null {
  return useSyncExternalStore(suscribir, () => fotoAsesor(barberiaId));
}
