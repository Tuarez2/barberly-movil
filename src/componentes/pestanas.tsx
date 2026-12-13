import { ALTO_SEGMENTADO, Segmentado, type OpcionSegmentado } from './segmentado';

interface PropiedadesPestanas<Clave extends string> {
  opciones: readonly OpcionSegmentado<Clave>[];
  activa: Clave;
  alElegir: (clave: Clave) => void;
  testID?: string;
}

export const ALTO_PESTANAS = ALTO_SEGMENTADO;

// Alias sobre Segmentado para conservar compatibilidad con pantallas y pruebas existentes (T8.58).
export function Pestanas<Clave extends string>(propiedades: PropiedadesPestanas<Clave>) {
  return <Segmentado {...propiedades} />;
}
