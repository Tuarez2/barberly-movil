// D-115: lo único que el invitado (sin cuenta) puede abrir: Explorar, Ver todas, Detalle de barbería,
// Perfil del barbero y sus trabajos. Cualquier otra ruta, incluida la reserva por enlace directo,
// lo lleva a la Bienvenida. Las rutas llegan sin grupos, como las devuelve usePathname.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATRONES_INVITADO = [
  /^\/explorar$/,
  /^\/barberias$/,
  new RegExp(`^/barberias/${UUID}$`, 'i'),
  new RegExp(`^/barberias/${UUID}/barberos/${UUID}$`, 'i'),
  new RegExp(`^/barberias/${UUID}/barberos/${UUID}/trabajos$`, 'i'),
] as const;

export function rutaPermitidaParaInvitado(ruta: string | null | undefined): boolean {
  if (!ruta) return false;
  const limpia = ruta.trim().split(/[?#]/)[0] ?? '';
  const sinBarraFinal = limpia.length > 1 ? limpia.replace(/\/+$/, '') : limpia;
  return PATRONES_INVITADO.some((patron) => patron.test(sinBarraFinal));
}
