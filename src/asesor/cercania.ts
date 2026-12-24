// «Dónde hacértelo» (D-135): qué aviso y qué separadores le tocan a la lista. La API ya la entrega
// por cercanía, con las barberías sin coordenadas al final, así que basta mirar las distancias.
export const LEJOS_KM = 50;

interface OpcionConDistancia {
  barberia: { distanciaKm: number | null };
}

// Un solo aviso a la vez.
export type AvisoCercania = 'unica' | 'unica-lejos' | 'todas-lejos' | null;
export type SeccionCercania = 'mas-lejos' | 'sin-ubicacion' | null;

const estaLejos = (km: number | null | undefined) => typeof km === 'number' && km > LEJOS_KM;

export function avisoCercania(
  opciones: readonly OpcionConDistancia[],
  total: number,
): AvisoCercania {
  const primera = opciones[0];
  if (!primera) return null;
  const lejos = estaLejos(primera.barberia.distanciaKm);
  if (total === 1) return lejos ? 'unica-lejos' : 'unica';
  // La primera es la más cercana: si ella está lejos, todas lo están.
  return lejos ? 'todas-lejos' : null;
}

// El título que va encima de la fila `indice`, sobre la lista ya unida de todas las páginas. Solo con
// distancias (`conUbicacion`): sin ellas todas vienen en null y no se sabe nada de la lejanía.
export function seccionCercania(
  opciones: readonly OpcionConDistancia[],
  indice: number,
  conUbicacion: boolean,
): SeccionCercania {
  const actual = opciones[indice];
  if (!conUbicacion || !actual) return null;
  const anterior = indice > 0 ? opciones[indice - 1] : undefined;
  const km = actual.barberia.distanciaKm;
  if (km === null) {
    return anterior && anterior.barberia.distanciaKm === null ? null : 'sin-ubicacion';
  }
  // «Más lejos» solo separa cuando antes hubo alguna cercana.
  return estaLejos(km) && anterior && !estaLejos(anterior.barberia.distanciaKm)
    ? 'mas-lejos'
    : null;
}
