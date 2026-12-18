// Almacén en memoria para pasar la simulación de Pruébatelo como foto de referencia preseleccionada
// hacia la reserva (D-72, IA-10, RES-14, RN-27, RN-31). Nunca va en parámetros de ruta, caché de
// TanStack Query ni almacenamiento persistente; se descarta al terminar la reserva o salir del flujo.
import { useSyncExternalStore } from 'react';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import type { FotoPreparada } from '@/componentes/foto-referencia-cita';

import { registrarDescarteDelFlujo } from './flujo-asesor';
import { escribirImagenTemporal } from './guardar-galeria';

export interface FotoPruebateloReserva {
  consultaEstiloId: string;
  dataUri: string;
  base64: string;
  tipoMime: string;
  temporales: string[];
}

let actual: FotoPruebateloReserva | null = null;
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

export function guardarFotoPruebateloReserva(entrada: {
  consultaEstiloId: string;
  dataUri: string;
  base64: string;
  tipoMime: string;
}): void {
  if (actual && actual.temporales.length > 0) {
    borrarTemporales(actual.temporales);
  }
  actual = { ...entrada, temporales: [] };
  avisar();
}

export function descartarFotoPruebateloReserva(): void {
  if (!actual) return;
  if (actual.temporales.length > 0) {
    borrarTemporales(actual.temporales);
  }
  actual = null;
  avisar();
}

registrarDescarteDelFlujo(descartarFotoPruebateloReserva);

// Solo devuelve la imagen si corresponde a la misma consulta del asesor (o si no se exige filtro).
export function fotoPruebateloReserva(
  consultaEstiloId?: string | null,
): FotoPruebateloReserva | null {
  if (!actual) return null;
  if (consultaEstiloId !== undefined) {
    if (!consultaEstiloId || actual.consultaEstiloId !== consultaEstiloId) return null;
  }
  return actual;
}

export function useFotoPruebateloReserva(
  consultaEstiloId?: string | null,
): FotoPruebateloReserva | null {
  return useSyncExternalStore(suscribir, () => fotoPruebateloReserva(consultaEstiloId));
}

// Escribe la simulación en Paths.cache y la comprime a JPEG (< 5 MB, SEG-14) para subirla por
// PUT /citas/:id/foto-referencia. Quien la recibe borra los temporales con descartarFoto().
export async function prepararFotoPruebateloParaSubir(
  foto: Pick<FotoPruebateloReserva, 'base64' | 'tipoMime'>,
): Promise<FotoPreparada> {
  const temporales: string[] = [];
  try {
    const uriOrigen = await escribirImagenTemporal(foto.base64, foto.tipoMime);
    temporales.push(uriOrigen);
    const { uri } = await comprimirFoto(uriOrigen, temporales);
    return { uri, temporales };
  } catch (error) {
    borrarTemporales(temporales);
    throw error;
  }
}
