import type { ColoresTema } from '@/tema/colores';

// Tarjeta elegible (D-122, D-123): el mismo sistema para la fila de servicio y la de barbero. Borde de 1
// en reposo (`colorBorde`) y de 2 al elegirla (`colorTinta`); el relleno compensa ese píxel (1 más en
// reposo) para que la tarjeta mida lo mismo y su contenido no se mueva al marcarla.
export const BORDE_REPOSO = 1;
export const BORDE_ELEGIDA = 2;

export function estiloTarjetaElegible(colores: ColoresTema, elegida: boolean, relleno: number) {
  return {
    backgroundColor: colores.colorSuperficie,
    borderColor: elegida ? colores.colorTinta : colores.colorBorde,
    borderWidth: elegida ? BORDE_ELEGIDA : BORDE_REPOSO,
    padding: relleno + (elegida ? 0 : BORDE_ELEGIDA - BORDE_REPOSO),
  };
}
