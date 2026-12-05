// "Cómo llegar" (BUS-06, D-58): Google Maps con las coordenadas de la barbería o, si no las tiene,
// con su nombre y dirección. Lo comparten el detalle de la barbería y el de la cita.
interface DestinoMapa {
  nombre: string;
  direccion: string;
  latitud?: number | null;
  longitud?: number | null;
}

export function urlComoLlegar({ nombre, direccion, latitud, longitud }: DestinoMapa): string {
  const consulta =
    latitud != null && longitud != null ? `${latitud},${longitud}` : `${nombre}, ${direccion}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
}
