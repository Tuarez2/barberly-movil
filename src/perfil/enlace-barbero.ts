// Enlace público de reserva de un barbero (D-109, D-82): `<origen>/b/:barberiaId/barbero/:perfilId`.
// El origen sale de EXPO_PUBLIC_URL_BASE_PUBLICA (el mismo que VITE_URL_BASE_PUBLICA del panel).
// Todo es local: no hay llamadas a la API y funciona sin conexión.
import QRCode from 'qrcode';

// Se lee al usar para que las pruebas puedan fijarla o borrarla en process.env.
export function origenPublico(): string | null {
  const configurado = process.env.EXPO_PUBLIC_URL_BASE_PUBLICA?.trim();
  if (!configurado) return null;
  try {
    const url = new URL(configurado);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

// null si falta o no es válida la base: en ese caso no se ofrece compartir.
export function urlEnlaceBarbero(barberiaId: string, perfilId: string): string | null {
  const origen = origenPublico();
  if (!origen) return null;
  return `${origen}/b/${encodeURIComponent(barberiaId)}/barbero/${encodeURIComponent(perfilId)}`;
}

export interface MatrizQr {
  tamano: number;
  // Fila a fila, true = módulo oscuro.
  oscuros: boolean[];
}

// Matriz del QR generada en el teléfono (qrcode@1.5.4, igual que el panel), con corrección M.
export function matrizQr(texto: string): MatrizQr {
  const { size, data } = QRCode.create(texto, { errorCorrectionLevel: 'M' }).modules;
  return { tamano: size, oscuros: Array.from(data, (modulo) => modulo === 1) };
}
