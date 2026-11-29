// Un token de color con transparencia (App 2.0: fondos y bordes de avisos, 69:520). Solo recibe
// colores del tema en #RRGGBB.
export function conAlfa(color: string, alfa: number): string {
  const canal = Math.round(Math.min(Math.max(alfa, 0), 1) * 255);
  return `${color.slice(0, 7)}${canal.toString(16).padStart(2, '0')}`;
}
