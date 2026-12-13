// Formato local de teléfonos para lectura en pantalla (identidad-visual.md §4, E4B.P T8.58).
// En la base y en la API siempre se guarda el formato internacional (+593...). Esta función es
// solo para mostrar: celulares de Ecuador (+593981000101 -> 098 100 0101), fijos de Ecuador
// (+59342510101 -> 04 251 0101) y cualquier número fuera de Ecuador se devuelve tal cual.
export function formatearTelefono(telefono: string | null | undefined): string {
  const original = (telefono ?? '').trim();
  if (!original) return '';

  const compacto = original.replace(/[\s\-().]/g, '');

  // Celular de Ecuador: +5939XXXXXXXX o 09XXXXXXXX
  const celular = /^(?:\+593|0)(9\d{8})$/.exec(compacto);
  if (celular) {
    const d = celular[1]!;
    return `0${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 9)}`;
  }

  // Teléfono fijo de Ecuador: +593[2-7]XXXXXXX o 0[2-7]XXXXXXX
  const fijo = /^(?:\+593|0)([2-7]\d{7})$/.exec(compacto);
  if (fijo) {
    const d = fijo[1]!;
    return `0${d.slice(0, 1)} ${d.slice(1, 4)} ${d.slice(4, 8)}`;
  }

  return original;
}
