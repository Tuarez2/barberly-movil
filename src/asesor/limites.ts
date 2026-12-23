// Límites del asesor (D-128, T10.214): los números llegan de la API en GET /usuarios/yo, la app
// nunca los escribe. Un perfil guardado sin conexión puede no traerlos: entonces no se muestran.
import { useQueryClient } from '@tanstack/react-query';

import type { LimitesIa, PerfilUsuario } from '@/api/contrato';
import { textoAgotadas } from '@/asesor/pruebatelo';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';

const t = textos.asesor;
// Las restantes se avisan solo cuando quedan pocas.
export const AVISAR_DESDE = 2;

export function useLimitesIa(): LimitesIa | undefined {
  return useQueryClient().getQueryData<PerfilUsuario>(CLAVE_PERFIL)?.limitesIa;
}

// La bandera de la simulación solo llega con un resultado: se recuerda el último visto para que las
// pantallas previas al análisis no hablen de simulaciones si está apagada.
let simulacionApagada = false;

export function recordarSimulacionDisponible(disponible: boolean): void {
  simulacionApagada = !disponible;
}

export function simulacionDisponibleRecordada(): boolean {
  return !simulacionApagada;
}

// «5 análisis al día y 6 simulaciones al mes.» y, solo si la primera opción puede simularse, que cada
// análisis usa una.
export function textoLimites(
  limites: LimitesIa | undefined,
  { simulacion, usaUna }: { simulacion: boolean; usaUna: boolean },
): string | null {
  if (!limites) return null;
  if (!simulacion) return t.limitesAnalisis(limites.analisisDiarios);
  const base = t.limitesDelAsesor(limites.analisisDiarios, limites.simulacionesMensuales);
  return usaUna ? `${base} ${t.limitesUsaSimulacion}` : base;
}

// Simulaciones restantes: nada mientras queden más de 2.
export function textoRestantes(
  cantidad: number,
  renuevaEn: string | null,
  limites: LimitesIa | undefined,
): string | null {
  if (cantidad > AVISAR_DESDE) return null;
  if (cantidad === 0) return textoAgotadas(renuevaEn, limites?.simulacionesMensuales);
  return t.simulacionesRestantes(cantidad);
}
