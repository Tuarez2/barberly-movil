// D-114: la lectura directa de EXPO_PUBLIC permite que Expo incluya cada valor en la compilación.
import { esquemaCorreo } from '@/api/contrato';

import { urlWhatsappContacto } from './contacto-barberia';

export interface CanalSoporte {
  destino: string;
  contacto: string;
}

const HOSTS_WHATSAPP = new Set(['wa.me', 'api.whatsapp.com', 'whatsapp.com']);
const PREFIJO_WHATSAPP = 'https://wa.me/';

// La autoridad admite solo el host, incluso si URL normaliza un puerto por defecto.
// El filtro también cubre los casos en que la implementación nativa de URL no valida la entrada.
const DIRECCION_HTTPS = /^https:\/\/[a-z\d.-]+(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i;

function canalWhatsapp(valor: string): CanalSoporte | null {
  const destinoNumero = urlWhatsappContacto(valor);
  if (destinoNumero) {
    return { destino: destinoNumero, contacto: destinoNumero.slice(PREFIJO_WHATSAPP.length) };
  }

  const direccion = DIRECCION_HTTPS.exec(valor);
  if (!direccion || /[\s\\]/.test(valor)) return null;

  try {
    const url = new URL(valor.replace(/^https:/i, 'https:'));
    const host = url.hostname.toLowerCase();
    if (!HOSTS_WHATSAPP.has(host)) return null;

    const telefono =
      host === 'wa.me' ? direccion[1]?.match(/^\/(\d+)\/?$/)?.[1] : url.searchParams.get('phone');
    const destinoTelefono = urlWhatsappContacto(telefono);
    return {
      destino: valor,
      contacto: destinoTelefono ? destinoTelefono.slice(PREFIJO_WHATSAPP.length) : valor,
    };
  } catch {
    return null;
  }
}

export function canalesSoporte(): { correo: CanalSoporte | null; whatsapp: CanalSoporte | null } {
  const direccion = process.env.EXPO_PUBLIC_SOPORTE_CORREO?.trim() ?? '';
  const whatsapp = process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP?.trim() ?? '';
  return {
    correo: esquemaCorreo.safeParse(direccion).success
      ? {
          destino: `mailto:${encodeURIComponent(direccion)}?subject=Soporte%20Barlis`,
          contacto: direccion,
        }
      : null,
    whatsapp: canalWhatsapp(whatsapp),
  };
}
