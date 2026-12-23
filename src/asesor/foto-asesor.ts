// Fotos del asesor para "Pruébatelo" (IA-10, D-36, D-50, D-131, RN-27, RN-IA-B): la de frente y, si se
// tomó, la de perfil, comprimidas y como URI data:, solo en la memoria del proceso. Nunca van a la
// caché de TanStack Query, AsyncStorage, SecureStore ni a un archivo. Se reemplazan con cada consulta y
// se descartan con el resto del flujo del asesor (al salir de él, al cerrar sesión o tras 10 minutos en
// segundo plano; ver flujo-asesor).
import { useSyncExternalStore } from 'react';

import { type CodigoEstiloCorte, ESTILOS_CORTE } from '@/api/contrato';

import { registrarDescarteDelFlujo } from './flujo-asesor';

// Ámbito reservado para el asesor sin barbería (pestaña Asesor, D-48), aislado de cualquier UUID.
export const AMBITO_ASESOR_APP = '__app__';

export interface FotosDelAsesor {
  frente: string;
  perfil: string | null;
}

// D-131: cada corte dice con qué vista se entiende mejor.
const VISTAS = new Map<CodigoEstiloCorte, 'frente' | 'perfil'>(
  ESTILOS_CORTE.map((estilo) => [estilo.codigo, estilo.vista]),
);

// La foto con la que se simula un corte: la de su vista y, sin la de perfil, la de frente. «Antes» y
// «Después» salen de la misma.
export function fotoDeCorte(fotos: FotosDelAsesor, corte: CodigoEstiloCorte | null): string {
  const conPerfil = corte !== null && VISTAS.get(corte) === 'perfil';
  return conPerfil && fotos.perfil ? fotos.perfil : fotos.frente;
}

let actual: { ambito: string; fotos: FotosDelAsesor } | null = null;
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

export function guardarFotoAsesor(
  ambito: string,
  frente: string,
  perfil: string | null = null,
): void {
  actual = { ambito, fotos: { frente, perfil } };
  avisar();
}

export function descartarFotoAsesor(): void {
  if (!actual) return;
  actual = null;
  avisar();
}

// Solo las fotos de ese ámbito (barbería o app): nunca se mezclan.
function fotosAsesor(ambito: string): FotosDelAsesor | null {
  return actual?.ambito === ambito ? actual.fotos : null;
}

// La que corresponde al corte; sin corte, la de frente.
export function fotoAsesor(ambito: string, corte: CodigoEstiloCorte | null = null): string | null {
  const fotos = fotosAsesor(ambito);
  return fotos ? fotoDeCorte(fotos, corte) : null;
}

export function useFotosAsesor(ambito: string): FotosDelAsesor | null {
  return useSyncExternalStore(suscribir, () => fotosAsesor(ambito));
}

registrarDescarteDelFlujo(descartarFotoAsesor);
