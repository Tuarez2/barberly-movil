import type { ServicioBarberia } from '@/api/contrato';
import { FilaServicio } from '@/componentes/fila-servicio';

interface PropiedadesOpcionServicioReserva {
  servicio: ServicioBarberia;
  seleccionada: boolean;
  alPresionar: () => void;
  // Si la lista lleva columna de fotos (algún servicio con foto, D-122).
  conFoto?: boolean;
}

// Servicio elegible del paso Servicio y de «Nueva cita»: la misma fila del detalle (D-122), como radio.
export function OpcionServicioReserva({
  servicio,
  seleccionada,
  alPresionar,
  conFoto,
}: PropiedadesOpcionServicioReserva) {
  return (
    <FilaServicio
      servicio={servicio}
      rol="radio"
      seleccionada={seleccionada}
      alPresionar={alPresionar}
      conFoto={conFoto}
      testID={`opcion-servicio-${servicio.id}`}
    />
  );
}
