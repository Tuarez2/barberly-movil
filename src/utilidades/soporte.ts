// Canales de soporte para la pantalla Ayuda (E4B.E, D-56).
// Se leen desde variables de entorno al usar para que las pruebas puedan fijarlas o borrarlas.
// Si una variable falta o queda vacía, esa opción de contacto se oculta en la interfaz.
import { Linking } from 'react-native';

export function correoSoporte(): string | null {
  const valor = process.env.EXPO_PUBLIC_SOPORTE_CORREO?.trim();
  return valor ? valor : null;
}

export function whatsappSoporte(): string | null {
  const valor = process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP?.trim();
  return valor ? valor : null;
}

export function urlWhatsappSoporte(): string | null {
  const valor = whatsappSoporte();
  if (!valor) return null;
  if (/^https?:\/\//i.test(valor)) return valor;
  const digitos = valor.replace(/\D/g, '');
  return digitos ? `https://wa.me/${digitos}` : null;
}

export async function abrirCorreoSoporte(): Promise<boolean> {
  const correo = correoSoporte();
  if (!correo) return false;
  await Linking.openURL(`mailto:${encodeURIComponent(correo)}?subject=Soporte%20Barberly`);
  return true;
}

export async function abrirWhatsappSoporte(): Promise<boolean> {
  const destino = urlWhatsappSoporte();
  if (!destino) return false;
  await Linking.openURL(destino);
  return true;
}
