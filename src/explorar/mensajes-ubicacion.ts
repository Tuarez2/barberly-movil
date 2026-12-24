// Lo que se dice cuando no se pudo usar la ubicación (BUS-04): igual en Explorar y en «Dónde
// hacértelo» (D-135).
import { textos } from '@/textos';

const t = textos.explorar;

export const MENSAJES_UBICACION = {
  negada: t.ubicacionNegada,
  'no-disponible': t.ubicacionNoDisponible,
  'tiempo-agotado': t.ubicacionTiempo,
  apagada: t.ubicacionApagada,
  error: t.ubicacionError,
} as const;
