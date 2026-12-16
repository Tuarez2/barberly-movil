// Reserva 1 Servicio (App 2.0, nodo 69:261; T3.7 y T3.10): servicios activos de la barbería; uno solo
// por cita (RES-01). Se elige uno (con su toque háptico) y Continuar abre el paso 2 con él. Desde
// el asesor (RES-13) la reserva empieza en el paso 2 con el servicio ya elegido.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useBarberia, useServiciosBarberia } from '@/api/barberias';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { rutaPaso, useAvisoReserva, useEstadoReserva } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  ListaOpciones,
  MensajeVacio,
  PantallaPaso,
} from '@/reserva/pantalla-paso';
import { textos } from '@/textos';

const t = textos.reserva.servicio;
const tDetalle = textos.detalleBarberia;

export default function ReservaServicio() {
  const router = useRouter();
  const estado = useEstadoReserva();
  // "Reservar de nuevo": el servicio de la cita anterior ya no está activo.
  const aviso = useAvisoReserva();
  const servicios = useServiciosBarberia(estado.barberiaId);
  // Solo para el subtítulo: viene en caché desde el detalle; si falta, el paso sigue igual.
  const barberia = useBarberia(estado.barberiaId);
  const [elegidoId, setElegidoId] = useState(estado.servicioId);
  const elegido = servicios.data?.find((servicio) => servicio.id === elegidoId);

  // T8.59: si llega con servicio elegido (sin aviso de servicio no disponible), salta el paso 1
  // reemplazando la ruta para que "Atrás" vuelva al detalle de la barbería.
  const debeSaltarPaso = Boolean(estado.servicioId && !aviso);
  useEffect(() => {
    if (!debeSaltarPaso || !estado.servicioId) return;
    router.replace(
      rutaPaso('barbero', {
        ...estado,
        sinPasoServicio: true,
      }),
    );
  }, [debeSaltarPaso, estado, router]);

  if (debeSaltarPaso) return null;

  const continuar = () => {
    if (!elegido) return;
    router.push(
      rutaPaso('barbero', {
        barberiaId: estado.barberiaId,
        servicioId: elegido.id,
        barberoId: null,
        // La consulta del asesor (RES-13) sigue solo si se mantiene el servicio recomendado.
        consultaEstiloId: elegido.id === estado.servicioId ? estado.consultaEstiloId : null,
      }),
    );
  };

  return (
    <PantallaPaso
      paso={1}
      titulo={[t.titulo[0], { texto: t.titulo[1] }]}
      subtitulo={barberia.data ? { icono: 'ubicacion', texto: barberia.data.nombre } : undefined}
      hayEleccion={elegidoId !== null}
      testID="reserva-servicio"
      pie={
        servicios.data?.length ? (
          <BarraInferior
            etiqueta={elegido?.nombre}
            valor={elegido ? tDetalle.precio(elegido.precio) : undefined}
          >
            <Boton
              etiqueta={textos.reserva.continuar}
              deshabilitado={!elegido}
              alPresionar={continuar}
              testID="boton-continuar"
            />
          </BarraInferior>
        ) : undefined
      }
    >
      <ContenidoConsultas consultas={[servicios]} cargando={t.cargando}>
        {() =>
          servicios.data?.length ? (
            <>
              {aviso === 'servicio-no-disponible' ? (
                <Aviso
                  tipo="informacion"
                  mensaje={textos.reserva.deNuevo.servicioNoDisponible}
                  testID="aviso-servicio-no-disponible"
                />
              ) : null}
              <ListaOpciones>
                {servicios.data.map((servicio) => {
                  const duracion = tDetalle.duracion(servicio.duracionMinutos);
                  return (
                    <OpcionTarjeta
                      key={servicio.id}
                      titulo={servicio.nombre}
                      estiloVisual="catalogo"
                      cabecera={
                        <FotoTarjeta
                          urls={[servicio.urlMiniatura]}
                          testID={`foto-servicio-${servicio.id}`}
                        />
                      }
                      detalle={servicio.descripcion?.trim() || undefined}
                      lineasDetalle={2}
                      valor={tDetalle.precio(servicio.precio)}
                      subvalor={duracion}
                      seleccionada={servicio.id === elegidoId}
                      alPresionar={() => setElegidoId(servicio.id)}
                      testID={`opcion-servicio-${servicio.id}`}
                    />
                  );
                })}
              </ListaOpciones>
            </>
          ) : (
            <MensajeVacio texto={t.sinServicios} testID="sin-servicios" />
          )
        }
      </ContenidoConsultas>
    </PantallaPaso>
  );
}
