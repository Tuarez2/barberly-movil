// «Dile a tu barbero» en las notas de la cita (D-128, T10.215). La sugerencia viaja solo en memoria,
// atada a la consulta del asesor, y se descarta con el resto del flujo (`flujo-asesor.ts`). Nunca
// reemplaza lo que el cliente escribió y, si la borra o la cambia, no vuelve a aparecer. La API de
// citas no cambia: el barbero la lee porque es la nota del cliente (D-43).
import { useSyncExternalStore } from 'react';

import { MAXIMO_NOTAS_CITA } from '@/api/contrato';

import { registrarDescarteDelFlujo } from './flujo-asesor';

interface Sugerencia {
  consultaEstiloId: string;
  texto: string | null;
  // Lo que se escribió por última vez en las notas; null si no se puso nada.
  aplicada: string | null;
  tocada: boolean;
  // El flujo del asesor ya se descartó: no vuelve a escribir, solo puede quitar lo que puso.
  descartada?: boolean;
}

let actual: Sugerencia | null = null;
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

function cambiar(siguiente: Sugerencia | null): void {
  actual = siguiente;
  avisar();
}

// «Fade bajo: …», cortado en una palabra si pasa del máximo de las notas.
export function textoDeSugerencia(nombre: string, indicacion: string): string {
  const completo = `${nombre}: ${indicacion}`;
  if (completo.length <= MAXIMO_NOTAS_CITA) return completo;
  const corte = completo.slice(0, MAXIMO_NOTAS_CITA - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > 0 ? corte.slice(0, espacio) : corte).trimEnd()}…`;
}

// Se llama al reservar desde los resultados, con el corte abierto.
export function proponerNotaAsesor(
  consultaEstiloId: string,
  nombre: string,
  indicacion: string | null,
): void {
  const texto = indicacion ? textoDeSugerencia(nombre, indicacion) : null;
  cambiar(
    actual && !actual.descartada && actual.consultaEstiloId === consultaEstiloId
      ? { ...actual, texto }
      : { consultaEstiloId, texto, aplicada: null, tocada: false },
  );
}

// Lo que deben pasar a decir las notas del Resumen, o null si no se tocan. Solo se escriben cuando
// están vacías o siguen siendo la sugerencia sin cambios; con otra consulta (o sin ella, al cambiar
// de servicio) la sugerencia se quita.
export function notaParaElResumen(
  consultaEstiloId: string | null | undefined,
  notas: string,
): string | null {
  if (!actual || actual.tocada) return null;
  if (notas !== '' && notas !== actual.aplicada) return null;
  if (actual.descartada) {
    // La nota sigue mientras la reserva sea la de esa consulta; si cambia, se retira.
    if (consultaEstiloId === actual.consultaEstiloId || notas === '') return null;
    cambiar(null);
    return '';
  }
  const sugerida = consultaEstiloId === actual.consultaEstiloId ? actual.texto : null;
  const siguiente = sugerida ?? '';
  if (actual.aplicada !== sugerida) cambiar({ ...actual, aplicada: sugerida });
  return siguiente === notas ? null : siguiente;
}

// El cliente escribió en las notas: desde aquí son suyas.
export function marcarNotaTocada(): void {
  if (!actual || actual.tocada) return;
  cambiar({ ...actual, tocada: true });
}

// Si la sugerencia ya está escrita en unas notas, se recuerda solo para poder retirarla.
export function descartarNotaAsesor(): void {
  if (!actual) return;
  cambiar(actual.aplicada && !actual.tocada ? { ...actual, descartada: true } : null);
}

// La sugerencia puesta y sin tocar, para el pie «Lo sugirió el asesor».
export function useNotaSugerida(): string | null {
  return useSyncExternalStore(suscribir, () => (actual && !actual.tocada ? actual.aplicada : null));
}

registrarDescarteDelFlujo(descartarNotaAsesor);
