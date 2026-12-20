// Almacén en memoria del flujo de reserva (D-110, D-72, D2, RN-27): conserva las notas, la foto
// de referencia elegida de galería y la clave de idempotencia mientras el cliente navega con
// «Cambiar» entre pasos dentro de la misma barbería. Nunca se persiste a disco; se limpia al
// confirmar la cita o al salir del flujo (desmontar el Stack de reserva o cerrar con X).
import { useSyncExternalStore } from 'react';

import { descartarFoto, type FotoPreparada } from '@/componentes/foto-referencia-cita';
import { generarUuid } from '@/utilidades/uuid';

interface IdempotenciaBorrador {
  firma: string;
  clave: string;
}

interface EstadoBorradorReserva {
  barberiaId: string | null;
  notas: string;
  foto: FotoPreparada | null;
  idempotencia: IdempotenciaBorrador | null;
}

let actual: EstadoBorradorReserva = {
  barberiaId: null,
  notas: '',
  foto: null,
  idempotencia: null,
};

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

function reiniciarParaBarberia(barberiaId: string): void {
  if (actual.barberiaId === barberiaId) return;
  if (actual.foto) descartarFoto(actual.foto);
  actual = {
    barberiaId,
    notas: '',
    foto: null,
    idempotencia: null,
  };
  avisar();
}

export function limpiarBorradorReserva(): void {
  if (actual.foto) descartarFoto(actual.foto);
  if (
    actual.barberiaId === null &&
    actual.notas === '' &&
    actual.foto === null &&
    actual.idempotencia === null
  ) {
    return;
  }
  actual = {
    barberiaId: null,
    notas: '',
    foto: null,
    idempotencia: null,
  };
  avisar();
}

export function obtenerNotasBorrador(barberiaId: string): string {
  return actual.barberiaId === barberiaId ? actual.notas : '';
}

export function guardarNotasBorrador(barberiaId: string, notas: string): void {
  reiniciarParaBarberia(barberiaId);
  if (actual.notas === notas) return;
  actual = { ...actual, notas };
  avisar();
}

export function obtenerFotoBorrador(barberiaId: string): FotoPreparada | null {
  return actual.barberiaId === barberiaId ? actual.foto : null;
}

export function guardarFotoBorrador(barberiaId: string, foto: FotoPreparada | null): void {
  reiniciarParaBarberia(barberiaId);
  if (actual.foto && actual.foto !== foto) descartarFoto(actual.foto);
  actual = { ...actual, foto };
  avisar();
}

// Entrega la foto para subirla tras crear la cita sin borrar sus temporales al limpiar el borrador.
export function soltarFotoBorrador(barberiaId: string): FotoPreparada | null {
  if (actual.barberiaId !== barberiaId || !actual.foto) return null;
  const entregada = actual.foto;
  actual = { ...actual, foto: null };
  avisar();
  return entregada;
}

export function useFotoBorrador(barberiaId: string): FotoPreparada | null {
  return useSyncExternalStore(suscribir, () => obtenerFotoBorrador(barberiaId));
}

export function firmaReserva(datos: {
  servicioId: string;
  barberoId: string | null;
  iniciaEn: string;
}): string {
  return `${datos.servicioId}|${datos.barberoId ?? ''}|${datos.iniciaEn}`;
}

// D2 y D-110: conserva la misma clave de idempotencia mientras los datos (servicio, barbero, hora)
// no cambien; si cualquiera cambia al volver de «Cambiar», genera una clave nueva.
export function obtenerClaveIdempotenciaBorrador(barberiaId: string, firma: string): string {
  reiniciarParaBarberia(barberiaId);
  if (actual.idempotencia?.firma === firma) return actual.idempotencia.clave;
  const clave = generarUuid();
  actual = { ...actual, idempotencia: { firma, clave } };
  return clave;
}
