import type { ServicioBarberia } from '@/api/contrato';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { textos } from '@/textos';

interface PropiedadesOpcionServicioReserva {
  servicio: ServicioBarberia;
  seleccionada: boolean;
  alPresionar: () => void;
}

export function OpcionServicioReserva({
  servicio,
  seleccionada,
  alPresionar,
}: PropiedadesOpcionServicioReserva) {
  return (
    <OpcionTarjeta
      titulo={servicio.nombre}
      estiloVisual="catalogo"
      cabecera={
        <FotoTarjeta urls={[servicio.urlMiniatura]} testID={`foto-servicio-${servicio.id}`} />
      }
      detalle={servicio.descripcion?.trim() || undefined}
      lineasDetalle={2}
      valor={textos.detalleBarberia.precio(servicio.precio)}
      subvalor={textos.detalleBarberia.duracion(servicio.duracionMinutos)}
      seleccionada={seleccionada}
      alPresionar={alPresionar}
      testID={`opcion-servicio-${servicio.id}`}
    />
  );
}
