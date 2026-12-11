// Contacto con la barbería desde una cita (T8.29; RES-10, RES-11, RN-13).
import { normalizarTelefono } from '@/api/contrato';

// El tel: usa el número tal como está guardado, sin el formato (espacios, guiones, paréntesis):
// solo dígitos y "+". Sin ningún dígito no hay a quién llamar.
export function numeroParaLlamar(telefono: string): string | null {
  const numero = telefono.replace(/[^\d+]/g, '');
  return /\d/.test(numero) ? numero : null;
}

// WhatsApp solo para celulares de Ecuador (+5939 y 8 dígitos; 09XXXXXXXX se normaliza igual que en
// el contrato). Un fijo (04…, 02…) no tiene WhatsApp. wa.me pide el número sin "+".
const CELULAR_ECUADOR = /^\+5939\d{8}$/;

export function urlWhatsappBarberia(telefono: string): string | null {
  const normalizado = normalizarTelefono(telefono.replace(/[\s\-.()]/g, ''));
  return CELULAR_ECUADOR.test(normalizado) ? `https://wa.me/${normalizado.slice(1)}` : null;
}
