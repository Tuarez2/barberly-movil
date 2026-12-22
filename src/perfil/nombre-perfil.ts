// Partición del nombre de usuario para la cabecera abierta de Perfil Premium (E4D.AF, D-114).
// Limpia espacios al inicio, al final y repetidos; con más de una palabra pone la última en cursiva.
import type { TramoTitulo } from '@/componentes/titulo-destacado';

export function partirNombrePerfil(nombre: string): readonly TramoTitulo[] {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [''];
  if (palabras.length === 1) return [palabras[0]!];
  const prefijo = `${palabras.slice(0, -1).join(' ')} `;
  const ultima = palabras[palabras.length - 1]!;
  return [prefijo, { texto: ultima }];
}
