export interface MarcoPortada {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

type ModoEntradaPortada = 'expansion' | 'fundido';

// Cambiar a 'fundido' si la expansión no resulta fluida en el dispositivo.
export const entradaPortada: { modo: ModoEntradaPortada } = { modo: 'expansion' };

export const ALTO_PORTADA = 320;

export function leerMarcoPortada(parametro: unknown): MarcoPortada | null {
  if (typeof parametro !== 'string') return null;
  const partes = parametro.split(',');
  if (partes.length !== 4 || partes.some((parte) => parte.trim() === '')) return null;
  const [x = 0, y = 0, ancho = 0, alto = 0] = partes.map(Number);
  if ([x, y, ancho, alto].some((valor) => !Number.isFinite(valor) || Math.abs(valor) > 4096))
    return null;
  return ancho > 0 && alto > 0 ? { x, y, ancho, alto } : null;
}
