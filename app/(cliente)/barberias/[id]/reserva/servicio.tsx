// Reserva 1 Servicio (App 2.0, nodo 69:261; T3.7 y T3.10): servicios activos de la barbería; uno solo
// por cita (RES-01). Se elige uno (con su toque háptico) y Continuar abre el paso 2 con él. Desde
// el asesor (RES-13) la reserva empieza en el paso 2 con el servicio ya elegido.
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useBarberia, usePerfilBarberoReserva, useServiciosBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import {
  progresoPaso,
  rutaPaso,
  useAvisoReserva,
  useEstadoReserva,
} from '@/reserva/estado-reserva';
import { OpcionServicioReserva } from '@/reserva/opcion-servicio-reserva';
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
  const perfil = usePerfilBarberoReserva(
    estado.barberiaId,
    estado.barberoFijo ? estado.barberoId : null,
  );
  const enLinea = useEnLinea();
  // Solo para el subtítulo: viene en caché desde el detalle; si falta, el paso sigue igual.
  const barberia = useBarberia(estado.barberiaId);
  const [elegidoId, setElegidoId] = useState(estado.servicioId);
  const opciones = estado.barberoFijo
    ? servicios.data?.filter((servicio) =>
        perfil.data?.servicios.some(({ id }) => id === servicio.id),
      )
    : servicios.data;
  const elegido = opciones?.find((servicio) => servicio.id === elegidoId);
  const perfilAceptaReservas = perfil.data?.aceptaReservas === true;
  const disponible =
    !estado.barberoFijo ||
    (perfilAceptaReservas && enLinea && !perfil.isError && !servicios.isError);

  // T8.59: si llega con servicio elegido (sin aviso de servicio no disponible), salta el paso 1
  // reemplazando la ruta para que "Atrás" vuelva al detalle de la barbería.
  const debeSaltarPaso = Boolean(!estado.barberoFijo && estado.servicioId && !aviso);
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

  if (
    estado.barberoFijo &&
    (!estado.barberoId ||
      (perfil.error instanceof ErrorApi && perfil.error.codigo === 'NO_ENCONTRADO'))
  ) {
    return (
      <Redirect
        href={{
          pathname: '/(cliente)/barberias/[id]',
          params: { id: estado.barberiaId, aviso: 'barbero-no-disponible' },
        }}
      />
    );
  }

  const continuar = () => {
    if (!elegido || !disponible) return;
    router.push(
      rutaPaso(estado.barberoFijo ? 'fecha-hora' : 'barbero', {
        barberiaId: estado.barberiaId,
        servicioId: elegido.id,
        barberoId: estado.barberoFijo ? estado.barberoId : null,
        barberoFijo: estado.barberoFijo,
        // La consulta del asesor (RES-13) sigue solo si se mantiene el servicio recomendado.
        consultaEstiloId: elegido.id === estado.servicioId ? estado.consultaEstiloId : null,
      }),
    );
  };

  const progreso = progresoPaso(1, false, estado.barberoFijo);
  const nombre = perfil.data?.nombreVisible ?? barberia.data?.nombre;

  return (
    <PantallaPaso
      paso={progreso.paso}
      totalPasos={progreso.totalPasos}
      titulo={[t.titulo[0], { texto: t.titulo[1] }]}
      subtitulo={
        nombre ? { icono: perfil.data ? 'usuario' : 'ubicacion', texto: nombre } : undefined
      }
      hayEleccion={estado.barberoFijo ? Boolean(elegido) : elegidoId !== null}
      testID="reserva-servicio"
      pie={
        opciones?.length ? (
          <BarraInferior
            etiqueta={elegido?.nombre}
            valor={elegido ? tDetalle.precio(elegido.precio) : undefined}
          >
            <Boton
              etiqueta={textos.reserva.continuar}
              deshabilitado={!elegido || !disponible}
              alPresionar={continuar}
              testID="boton-continuar"
            />
          </BarraInferior>
        ) : undefined
      }
    >
      {estado.barberoFijo ? <BandaSinConexion /> : null}
      <ContenidoConsultas
        consultas={estado.barberoFijo ? [servicios, perfil] : [servicios]}
        cargando={t.cargando}
        esqueleto={estado.barberoFijo && !enLinea ? <></> : undefined}
        mostrarDatosTrasError={!estado.barberoFijo}
      >
        {() => {
          if (estado.barberoFijo && !perfilAceptaReservas) {
            return (
              <Aviso
                tipo="informacion"
                mensaje={textos.perfilBarberoReserva.reservasNoDisponibles}
              />
            );
          }
          if (!opciones?.length) {
            return (
              <MensajeVacio
                texto={
                  estado.barberoFijo ? textos.perfilBarberoReserva.sinServicios : t.sinServicios
                }
                testID="sin-servicios"
              />
            );
          }
          return (
            <>
              {aviso === 'servicio-no-disponible' ? (
                <Aviso
                  tipo="informacion"
                  mensaje={textos.reserva.deNuevo.servicioNoDisponible}
                  testID="aviso-servicio-no-disponible"
                />
              ) : null}
              <ListaOpciones>
                {opciones.map((servicio) => (
                  <OpcionServicioReserva
                    key={servicio.id}
                    servicio={servicio}
                    seleccionada={servicio.id === elegidoId}
                    alPresionar={() => setElegidoId(servicio.id)}
                  />
                ))}
              </ListaOpciones>
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}
