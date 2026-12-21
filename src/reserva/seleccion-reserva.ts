// Lo elegido en la reserva, validado contra los datos de la API (T3.7; lo reutiliza T3.8). Los
// parámetros de la ruta se pueden manipular: un servicio que no está entre los activos, o un barbero
// que no existe o no ofrece el servicio (RN-23), no se aceptan y se pide volver a elegir. El backend
// valida igual al consultar la disponibilidad y al crear la cita.
import { useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';
import type { BarberoBarberia, ServicioBarberia } from '@/api/contrato';
import { useEstadoReserva, type EstadoReserva } from '@/reserva/estado-reserva';

// 'servicio': hay que volver al paso 1; 'barbero': al paso 2.
export type ProblemaSeleccion = 'servicio' | 'barbero' | null;

export interface SeleccionReserva {
  estado: EstadoReserva;
  servicios: ReturnType<typeof useServiciosBarberia>;
  barberos: ReturnType<typeof useBarberosBarberia>;
  servicio: ServicioBarberia | undefined;
  // Barberos que ofrecen el servicio elegido (RN-23).
  ofrecen: BarberoBarberia[];
  // undefined si se eligió Cualquiera disponible o si el barbero no es válido.
  barbero: BarberoBarberia | undefined;
  problema: ProblemaSeleccion;
}

// Barberos activos que aceptan reservas (filtrados por GET /barberias/:id/barberos, D-109) y
// ofrecen el servicio (RN-23), excluyendo opcionalmente a un barbero (p. ej. el actual).
export function barberosQueOfrecenServicio(
  barberos: readonly BarberoBarberia[] | undefined,
  servicioId: string,
  excluirBarberoId?: string,
): BarberoBarberia[] {
  if (!Array.isArray(barberos)) return [];
  return barberos.filter((b) => b.id !== excluirBarberoId && b.servicios.includes(servicioId));
}

export function useSeleccionReserva(priorizarMiniaturas = false): SeleccionReserva {
  const estado = useEstadoReserva();
  const servicios = useServiciosBarberia(estado.barberiaId);
  const servicio = servicios.data?.find((s) => s.id === estado.servicioId);
  const barberos = useBarberosBarberia(
    estado.barberiaId,
    estado.estilo ?? undefined,
    priorizarMiniaturas ? servicio?.id : undefined,
    !priorizarMiniaturas || servicio !== undefined,
  );
  const ofrecen = servicio ? barberosQueOfrecenServicio(barberos.data, servicio.id) : [];
  const barbero = estado.barberoId ? ofrecen.find((b) => b.id === estado.barberoId) : undefined;
  const cargado =
    servicios.data !== undefined &&
    (barberos.data !== undefined || (priorizarMiniaturas && !servicio));

  let problema: ProblemaSeleccion = null;
  if (cargado && !servicio) problema = 'servicio';
  else if (cargado && (estado.barberoId || estado.barberoFijo) && !barbero) problema = 'barbero';

  return { estado, servicios, barberos, servicio, ofrecen, barbero, problema };
}
