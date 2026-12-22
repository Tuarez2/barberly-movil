// Navegación compartida para pantallas de Perfil y Bandeja Premium (E4D.AF, T10.148, D-114).
// Centraliza «volver o ir al respaldo» y el destino de Perfil según el grupo activo.
import type { Href } from 'expo-router';

export interface RouterVolver {
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: Href) => void;
}

export function volverORespaldo(router: RouterVolver, respaldo: Href): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(respaldo);
  }
}

export function respaldoPerfilDeGrupo(segmentos: readonly string[]): Href {
  return segmentos[0] === '(barbero)'
    ? '/(barbero)/agenda/(pestanas)/perfil'
    : '/(cliente)/(pestanas)/perfil';
}
