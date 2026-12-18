// Simulaciones de «Pruébatelo» del análisis en curso (IA-10, D-72, D-103, RN-27, RN-IA-B): la imagen
// generada y cuántas pruebas quedan, solo en la memoria del proceso. Nunca van a disco, a la caché de
// TanStack Query ni a parámetros de ruta. Sirven para no perder la imagen al ir a «Dónde hacértelo» o
// a reservar y volver; se descartan con el resto del flujo (ver `flujo-asesor.ts`).
import { useSyncExternalStore } from 'react';

import { registrarDescarteDelFlujo } from './flujo-asesor';
import type { PruebasRestantes } from './pruebatelo';

export interface SimulacionGuardada {
  dataUri: string;
  base64: string;
  tipoMime: string;
}

interface Estado {
  consultaId: string;
  simuladas: Record<string, SimulacionGuardada>;
  restantes: PruebasRestantes | null;
}

const SIN_SIMULACIONES: Record<string, SimulacionGuardada> = {};

let actual: Estado | null = null;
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

// Un análisis nuevo (otra consulta) empieza sin lo del anterior.
function deLaConsulta(consultaId: string): Estado {
  if (actual?.consultaId !== consultaId) actual = { consultaId, simuladas: {}, restantes: null };
  return actual;
}

export function guardarSimulacion(
  consultaId: string,
  clave: string,
  simulacion: SimulacionGuardada,
): void {
  const estado = deLaConsulta(consultaId);
  actual = { ...estado, simuladas: { ...estado.simuladas, [clave]: simulacion } };
  avisar();
}

export function guardarRestantes(consultaId: string, restantes: PruebasRestantes): void {
  actual = { ...deLaConsulta(consultaId), restantes };
  avisar();
}

export function descartarSimulaciones(): void {
  if (!actual) return;
  actual = null;
  avisar();
}

export function simulacionesDe(consultaId: string): Record<string, SimulacionGuardada> {
  return actual?.consultaId === consultaId ? actual.simuladas : SIN_SIMULACIONES;
}

export function useSimulacionesAsesor(consultaId: string): Record<string, SimulacionGuardada> {
  return useSyncExternalStore(suscribir, () => simulacionesDe(consultaId));
}

export function useRestantesAsesor(consultaId: string): PruebasRestantes | null {
  return useSyncExternalStore(suscribir, () =>
    actual?.consultaId === consultaId ? actual.restantes : null,
  );
}

registrarDescarteDelFlujo(descartarSimulaciones);
