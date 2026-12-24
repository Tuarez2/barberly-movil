// D-135: cómo se escribe un monto. En toda la app «18» si es exacto y «18.50» si no; con dos decimales
// solo donde hay sumas de pago (ticket, resumen con anticipo y cobros).
export function montoCorto(precio: string): string {
  const numero = Number(precio);
  if (precio.trim() === '' || !Number.isFinite(numero)) return precio;
  return Number.isInteger(numero) ? String(numero) : numero.toFixed(2);
}

export function montoExacto(precio: string): string {
  const numero = Number(precio);
  if (precio.trim() === '' || !Number.isFinite(numero)) return precio;
  return numero.toFixed(2);
}
