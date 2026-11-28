// Estado de la reserva compartido entre los pasos (T3.7): viaja en los parámetros de la ruta, así
// sobrevive a Volver y a abrir un paso directo (BUS-10). Los objetos se resuelven desde la caché de
// TanStack Query (servicios y barberos de la barbería), sin otra fuente de verdad.
import { useLocalSearchParams } from 'expo-router';

export const TOTAL_PASOS = 4;

export interface EstadoReserva {
  barberiaId: string;
  servicioId: string | null;
  // null = Cualquiera disponible (RES-02): POST /citas sin barberoId (CU-07 A3).
  barberoId: string | null;
}

export type PasoReserva = 'servicio' | 'barbero' | 'fecha-hora';

const RUTAS = {
  servicio: '/(cliente)/barberias/[id]/reserva/servicio',
  barbero: '/(cliente)/barberias/[id]/reserva/barbero',
  'fecha-hora': '/(cliente)/barberias/[id]/reserva/fecha-hora',
} as const;

type Parametro = string | string[] | undefined;

function unico(valor: Parametro): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return texto ? texto : null;
}

export function useEstadoReserva(): EstadoReserva {
  const parametros = useLocalSearchParams<{
    id: string;
    servicioId?: string;
    barberoId?: string;
  }>();
  return {
    barberiaId: unico(parametros.id) ?? '',
    servicioId: unico(parametros.servicioId),
    barberoId: unico(parametros.barberoId),
  };
}

// Ruta tipada de un paso con lo elegido hasta ahí; lo que falta no se envía.
export function rutaPaso(paso: PasoReserva, estado: EstadoReserva) {
  const params: { id: string; servicioId?: string; barberoId?: string } = {
    id: estado.barberiaId,
  };
  if (estado.servicioId) params.servicioId = estado.servicioId;
  if (estado.barberoId) params.barberoId = estado.barberoId;
  return { pathname: RUTAS[paso], params };
}
