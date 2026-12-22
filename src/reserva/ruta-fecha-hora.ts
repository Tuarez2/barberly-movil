// Constructor único de la ruta hacia Reserva · Fecha y hora (E4D.AF, T10.149, D-114).
// Reutilizado por destinoDeAviso (HORARIO_LIBERADO, TOCA_VOLVER) y por Lista de espera.
import type { Href } from 'expo-router';

export interface ParametrosRutaFechaHora {
  barberiaId: string;
  servicioId: string;
  barberoId?: string | null;
  fecha?: string;
}

export function rutaFechaHora({
  barberiaId,
  servicioId,
  barberoId,
  fecha,
}: ParametrosRutaFechaHora): Href {
  const params: {
    id: string;
    servicioId: string;
    barberoId?: string;
    fecha?: string;
  } = {
    id: barberiaId,
    servicioId,
  };
  if (fecha) params.fecha = fecha;
  if (barberoId) params.barberoId = barberoId;
  return {
    pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
    params,
  };
}
