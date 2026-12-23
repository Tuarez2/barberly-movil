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
  // D-128: ya está en la galería del cliente.
  guardada?: boolean;
}

interface Estado {
  consultaId: string;
  simuladas: Record<string, SimulacionGuardada>;
  restantes: PruebasRestantes | null;
  // Ya no hace falta preguntar al salir (la cita se reservó).
  sinAviso?: boolean;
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
  actual = {
    ...estado,
    simuladas: { ...estado.simuladas, [clave]: simulacion },
    sinAviso: false,
  };
  avisar();
}

export function marcarSimulacionGuardada(consultaId: string, clave: string): void {
  const simulacion = simulacionesDe(consultaId)[clave];
  if (!actual || !simulacion) return;
  actual = {
    ...actual,
    simuladas: { ...actual.simuladas, [clave]: { ...simulacion, guardada: true } },
  };
  avisar();
}

// D-128: las que se perderían al salir del asesor.
export function simulacionesSinGuardar(consultaId: string): [string, SimulacionGuardada][] {
  if (actual?.consultaId !== consultaId || actual.sinAviso) return [];
  return Object.entries(actual.simuladas).filter(([, simulacion]) => !simulacion.guardada);
}

export function noPreguntarPorSimulaciones(): void {
  if (actual) actual = { ...actual, sinAviso: true };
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
