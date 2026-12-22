// D-115: quien entra con cuenta desde «Explorar sin cuenta» deja en la pila raíz las pantallas del
// invitado (y las de acceso). Estas utilidades las detectan y rearman la pila en UNA acción atómica
// (resetearPilaAtomica), nunca con dismiss seguido de push o replace.
import { esRutaBarberiaDeepLink } from './destino-pendiente';
import {
  type NavegadorConReset,
  type RutaEstadoNavegacion,
  resetearPilaAtomica,
} from '@/reserva/navegacion-reserva';

export type GrupoRaiz = '(cliente)' | '(barbero)' | '(autenticacion)';

// true si la pila raíz ya trae un grupo de cliente o de barbero (p. ej. el del invitado) debajo.
export function hayPilaAjena(navegacion: NavegadorConReset | undefined | null): boolean {
  const rutas = navegacion?.getState?.()?.routes;
  return rutas?.some((ruta) => ruta.name === '(cliente)' || ruta.name === '(barbero)') ?? false;
}

// Deja la pila raíz con un solo grupo cuyas pantallas son `hijos` (la última queda arriba).
export function rearmarPilaRaiz(
  navegacion: NavegadorConReset | undefined | null,
  grupo: GrupoRaiz,
  hijos: RutaEstadoNavegacion[],
): boolean {
  return resetearPilaAtomica(navegacion, [
    { name: grupo, state: { index: hijos.length - 1, routes: hijos } },
  ]);
}

// Nombre real de la ruta dentro del Stack de (cliente) para un destino guardado (barbería o perfil
// de barbero).
export function rutaDeDestino(destino: string): RutaEstadoNavegacion {
  const partes = destino.split('/').filter(Boolean);
  if (esRutaBarberiaDeepLink(destino)) {
    return { name: 'barberias/[id]/index', params: { id: partes[1] } };
  }
  return {
    name: 'barberias/[id]/barberos/[perfilId]/index',
    params: { id: partes[1], perfilId: partes[3] },
  };
}

// D-116: desde la hoja del invitado, «Crear cuenta» e «Inicia sesión» dejan la pila raíz con solo
// (autenticacion): Bienvenida y, encima, la pantalla elegida. Atrás lleva siempre a la Bienvenida y
// (cliente) ya no queda debajo.
export function rearmarPilaDeAcceso(
  navegacion: NavegadorConReset | undefined | null,
  pantalla: 'registro' | 'iniciar-sesion',
): boolean {
  return rearmarPilaRaiz(navegacion, '(autenticacion)', [
    { name: 'bienvenida' },
    { name: pantalla },
  ]);
}
