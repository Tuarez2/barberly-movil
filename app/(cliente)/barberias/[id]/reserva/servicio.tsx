// Reserva 1 Servicio (nodo 9:56, T3.7): servicios activos de la barbería; uno solo por cita (RES-01).
// Elegir uno abre el paso 2 con ese servicio.
import { useRouter } from 'expo-router';

import { useServiciosBarberia } from '@/api/barberias';
import { FilaServicio } from '@/componentes/fila-servicio';
import { rutaPaso, useEstadoReserva } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  ListaTarjeta,
  MensajeVacio,
  PantallaPaso,
} from '@/reserva/pantalla-paso';
import { textos } from '@/textos';

const t = textos.reserva.servicio;

export default function ReservaServicio() {
  const router = useRouter();
  const estado = useEstadoReserva();
  const servicios = useServiciosBarberia(estado.barberiaId);

  return (
    <PantallaPaso paso={1} titulo={t.titulo} subtitulo={t.subtitulo} testID="reserva-servicio">
      <ContenidoConsultas consultas={[servicios]} cargando={t.cargando}>
        {() =>
          servicios.data?.length ? (
            <ListaTarjeta>
              {servicios.data.map((servicio) => (
                <FilaServicio
                  key={servicio.id}
                  servicio={servicio}
                  pista={t.pista}
                  alPresionar={() =>
                    router.push(
                      rutaPaso('barbero', {
                        barberiaId: estado.barberiaId,
                        servicioId: servicio.id,
                        barberoId: null,
                      }),
                    )
                  }
                />
              ))}
            </ListaTarjeta>
          ) : (
            <MensajeVacio texto={t.sinServicios} testID="sin-servicios" />
          )
        }
      </ContenidoConsultas>
    </PantallaPaso>
  );
}
