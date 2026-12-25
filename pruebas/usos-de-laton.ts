// D-137: dónde aparece el latón en el árbol dibujado. `colorAviso` comparte tono: no cuentan un fondo
// opaco de ese color ni el «N libres» de un día (D-145).
import { StyleSheet } from 'react-native';

import type { ColoresTema } from '@/tema/colores';

interface Nodo {
  type: string;
  props: Record<string, unknown>;
  children: (Nodo | string)[] | null;
}

// react-native-svg entrega los colores ya procesados como { type, payload } en ARGB.
function comoHex(valor: unknown): string | null {
  if (typeof valor === 'string') return valor.toUpperCase();
  const argb = (valor as { payload?: unknown } | null)?.payload ?? valor;
  if (typeof argb !== 'number') return null;
  const hex = (argb >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return hex.startsWith('FF') ? `#${hex.slice(2)}` : `#${hex.slice(2)}${hex.slice(0, 2)}`;
}

export function usosDeLaton(
  arbol: unknown,
  paleta: ColoresTema,
  excluidos: readonly string[] = [],
): string[] {
  const latones = [paleta.colorAcento.toUpperCase(), paleta.colorAcentoTexto.toUpperCase()];
  const usos: string[] = [];
  const recorrer = (nodo: Nodo | string) => {
    if (typeof nodo === 'string') return;
    const testID = typeof nodo.props.testID === 'string' ? nodo.props.testID : undefined;
    if (testID && excluidos.includes(testID)) return;
    const estilo = (StyleSheet.flatten(nodo.props.style as never) ?? {}) as Record<string, unknown>;
    const valores: [string, unknown][] = [
      ['color', estilo.color],
      ['borderColor', estilo.borderColor],
      ['backgroundColor', estilo.backgroundColor],
      ['color', nodo.props.color],
      ['stroke', nodo.props.stroke],
      ['fill', nodo.props.fill],
    ];
    for (const [propiedad, valor] of valores) {
      const hex = comoHex(valor);
      if (!hex || !latones.some((laton) => hex.startsWith(laton))) continue;
      const esAviso = hex === paleta.colorAviso.toUpperCase();
      if (esAviso && (propiedad === 'backgroundColor' || testID?.endsWith('-libres'))) continue;
      const texto = (nodo.children ?? []).filter((hijo) => typeof hijo === 'string').join('');
      usos.push(`${testID ?? nodo.type}:${propiedad}${texto ? `:${texto}` : ''}`);
    }
    (nodo.children ?? []).forEach(recorrer);
  };
  [arbol].flat().forEach((nodo) => recorrer(nodo as Nodo));
  return usos;
}
