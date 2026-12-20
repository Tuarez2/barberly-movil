// D-82, D-109: solo destinos internos exactos de barbería o perfil de barbero.
const PATRON_BARBERIA =
  /^\/barberias\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATRON_PERFIL_BARBERO =
  /^\/barberias\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/barberos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let destinoPendiente: string | null = null;

export function esRutaBarberiaDeepLink(ruta: string | null | undefined): ruta is string {
  if (!ruta) return false;
  return PATRON_BARBERIA.test(ruta.trim());
}

export function esRutaPerfilBarberoDeepLink(ruta: string | null | undefined): ruta is string {
  return typeof ruta === 'string' && PATRON_PERFIL_BARBERO.test(ruta.trim());
}

export function guardarDestinoPendiente(ruta: string | null | undefined): void {
  if (!esRutaBarberiaDeepLink(ruta) && !esRutaPerfilBarberoDeepLink(ruta)) return;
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
