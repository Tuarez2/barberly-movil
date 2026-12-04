// Enlaces al panel web (D-53): /terminos, /privacidad y acceso para propietarios ("Tengo una
// barberia"). Se abren con expo-web-browser; si EXPO_PUBLIC_URL_PANEL falta, se ocultan los enlaces.
import * as WebBrowser from 'expo-web-browser';

// Se lee al usar para que las pruebas puedan fijarla o borrarla en process.env.
export function urlPanel(): string | null {
  const valor = process.env.EXPO_PUBLIC_URL_PANEL?.trim().replace(/\/+$/, '');
  return valor ? valor : null;
}

export function enlacePanel(ruta = ''): string | null {
  const base = urlPanel();
  if (!base) return null;
  if (!ruta) return base;
  return `${base}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
}

export async function abrirEnlacePanel(ruta = ''): Promise<boolean> {
  const destino = enlacePanel(ruta);
  if (!destino) return false;
  await WebBrowser.openBrowserAsync(destino);
  return true;
}
