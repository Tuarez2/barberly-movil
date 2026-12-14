// Destino pendiente en memoria para deep links de barberia sin sesion (E4D.G, T10.30, D-82).
// Solo admite rutas internas exactas /barberias/<uuid> para evitar redirecciones abiertas.
const PATRON_BARBERIA =
  /^\/barberias\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let destinoPendiente: string | null = null;

export function esRutaBarberiaDeepLink(ruta: string | null | undefined): ruta is string {
  if (!ruta) return false;
  return PATRON_BARBERIA.test(ruta.trim());
}

export function guardarDestinoPendiente(ruta: string | null | undefined): void {
  if (!esRutaBarberiaDeepLink(ruta)) return;
  destinoPendiente = ruta.trim();
}

export function verDestinoPendiente(): string | null {
  return destinoPendiente;
}

export function consumirDestinoPendiente(): string | null {
  const actual = destinoPendiente;
  destinoPendiente = null;
  return actual;
}

export function limpiarDestinoPendiente(): void {
  destinoPendiente = null;
}
