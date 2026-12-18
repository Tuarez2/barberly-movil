// Geometría y estado del anillo que sigue el rostro (D-103, T10.82). Lógica pura: del recuadro del
// rostro en la vista previa (ya convertido, ver vista.ts) sale el óvalo que se dibuja, y de la
// indicación sale el color. Todo en fracciones de la vista previa (0–1).
import { ROSTRO_CADUCA_MS } from './brillo';
import type { LecturasCrudas } from './lecturas';
import type { Indicacion } from './logica';

export interface ObjetivoAnillo {
  // Centro y tamaño del óvalo, como fracción del ancho y del alto de la vista.
  cx: number;
  cy: number;
  ancho: number;
  alto: number;
}

// Sin rostro el anillo descansa en el centro, como invitación a ubicar la cara.
export const ANILLO_EN_REPOSO: ObjetivoAnillo = { cx: 0.5, cy: 0.5, ancho: 0.52, alto: 0.6 };

// El óvalo rodea al rostro con un margen para que no lo tape.
const MARGEN_ANILLO = 1.25;
// Tamaño mínimo y máximo del óvalo (fracción de la vista) para que siempre se vea y no se salga.
const ANCHO_MINIMO = 0.3;
const ALTO_MINIMO = 0.36;

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

export function objetivoAnillo(
  lecturas: Pick<
    LecturasCrudas,
    'rostros' | 'rostrosEn' | 'vistaX' | 'vistaY' | 'vistaAncho' | 'vistaAlto'
  >,
  ahora: number,
): ObjetivoAnillo {
  const { vistaX, vistaY, vistaAncho, vistaAlto } = lecturas;
  if (
    lecturas.rostros !== 1 ||
    ahora - lecturas.rostrosEn > ROSTRO_CADUCA_MS ||
    vistaX === null ||
    vistaY === null ||
    vistaAncho === null ||
    vistaAlto === null
  ) {
    return ANILLO_EN_REPOSO;
  }
  const ancho = acotar(vistaAncho * MARGEN_ANILLO, ANCHO_MINIMO, 1);
  const alto = acotar(vistaAlto * MARGEN_ANILLO, ALTO_MINIMO, 1);
  return {
    cx: acotar(vistaX + vistaAncho / 2, ancho / 2, 1 - ancho / 2),
    cy: acotar(vistaY + vistaAlto / 2, alto / 2, 1 - alto / 2),
    ancho,
    alto,
  };
}

// Verde cuando se cumple todo (quieto contando o ya listo); dorado mientras falta algo.
export function anilloCompleto(indicacion: Indicacion): boolean {
  return indicacion === 'quieto' || indicacion === 'listo';
}
