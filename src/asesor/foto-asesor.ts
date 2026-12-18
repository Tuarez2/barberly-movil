// Foto del asesor para "Pruébatelo" (IA-10, D-36, D-50, RN-27, RN-IA-B): la foto comprimida, como
// URI data:, solo en la memoria del proceso. Nunca va a la caché de TanStack Query, AsyncStorage,
// SecureStore ni a un archivo. Se reemplaza con cada consulta y se descarta con el resto del flujo
// del asesor (al salir de él, al cerrar sesión o tras 10 minutos en segundo plano; ver flujo-asesor).
import { useSyncExternalStore } from 'react';

import { registrarDescarteDelFlujo } from './flujo-asesor';

// Ámbito reservado para el asesor sin barbería (pestaña Asesor, D-48), aislado de cualquier UUID.
export const AMBITO_ASESOR_APP = '__app__';

interface FotoAsesor {
  ambito: string;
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

export function guardarFotoAsesor(ambito: string, uri: string): void {
  actual = { ambito, uri };
  avisar();
}

export function descartarFotoAsesor(): void {
  if (!actual) return;
  actual = null;
  avisar();
}

// Solo la foto de ese ámbito (barbería o app): nunca se mezclan.
export function fotoAsesor(ambito: string): string | null {
  return actual?.ambito === ambito ? actual.uri : null;
}

export function useFotoAsesor(ambito: string): string | null {
  return useSyncExternalStore(suscribir, () => fotoAsesor(ambito));
}

registrarDescarteDelFlujo(descartarFotoAsesor);
