// Contacto con la barbería desde una cita (T8.29; RES-10, RES-11, RN-13).
import { esquemaTelefono, normalizarTelefono } from '@/api/contrato';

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

const NUMERO_NACIONAL_ECUADOR = /^(?:[2-7]\d{7}|9\d{8})$/;
const PREFIJO_ECUADOR = /^\+?5930?/;

// Contacto público del local: acepta fijos y móviles ecuatorianos, o un prefijo internacional explícito.
export function urlWhatsappContacto(telefono: string | null | undefined): string | null {
  const limpio = telefono?.replace(/[\s\-.()]/g, '').replace(/^00/, '+');
  const resultado = esquemaTelefono.safeParse(limpio);
  if (!resultado.success) return null;

  const numero = resultado.data;
  const sinPrefijoLocal = numero.replace(/^0/, '');
  if (NUMERO_NACIONAL_ECUADOR.test(sinPrefijoLocal)) {
    return `https://wa.me/593${sinPrefijoLocal}`;
  }
  if (PREFIJO_ECUADOR.test(numero)) {
    const nacional = numero.replace(PREFIJO_ECUADOR, '');
    return NUMERO_NACIONAL_ECUADOR.test(nacional) ? `https://wa.me/593${nacional}` : null;
  }
  return /^\+[1-9]\d+$/.test(numero) ? `https://wa.me/${numero.slice(1)}` : null;
}
