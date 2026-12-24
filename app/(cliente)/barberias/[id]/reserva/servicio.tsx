// Reserva 1 Servicio (App 2.0, nodo 69:261; T3.7 y T3.10): servicios activos de la barbería; uno solo
// por cita (RES-01). Se elige uno (con su toque háptico) y Continuar abre el paso 2 con él. Desde
// el asesor (RES-13) la reserva empieza en el paso 2 con el servicio ya elegido.
import { useQueryClient } from '@tanstack/react-query';
import { Redirect, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useFreno } from '@/utilidades/freno';
import { useSigueEnfocada } from '@/utilidades/usar-sigue-enfocada';
import {
  useBarberia,
  useBarberosBarberia,
  usePerfilBarberoReserva,
  useServiciosBarberia,
} from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { validarHoraDisponible } from '@/api/disponibilidad';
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
import {
  irDirectoAResumenConPilaEnOrden,
  type NavegadorConReset,
} from '@/reserva/navegacion-reserva';
import { algunServicioConFoto } from '@/componentes/fila-servicio';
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
  const frenar = useFreno();
  const vigilarFoco = useSigueEnfocada();
  const navegacion = useNavigation();
  const clienteConsultas = useQueryClient();
  const estado = useEstadoReserva();
  const [validandoHora, setValidandoHora] = useState(false);
  const validandoRef = useRef(false);
  // "Reservar de nuevo": el servicio de la cita anterior ya no está activo.
  const aviso = useAvisoReserva();
  const servicios = useServiciosBarberia(estado.barberiaId);
  const barberos = useBarberosBarberia(
    estado.barberiaId,
    undefined,
    undefined,
    estado.cambiar === 'servicio' && !estado.barberoFijo && Boolean(estado.barberoId),
  );
  const perfil = usePerfilBarberoReserva(
    estado.barberiaId,
    estado.barberoFijo ? estado.barberoId : null,
  );
  const enLinea = useEnLinea();
  // Solo para el subtítulo: viene en caché desde el detalle; si falta, el paso sigue igual.
  const barberia = useBarberia(estado.barberiaId);
  const [seleccion, setSeleccion] = useState<{ clave: string; id: string | null } | null>(null);
  const claveInicial = `${estado.cambiar ?? ''}:${estado.servicioId ?? ''}`;
  const elegidoId = seleccion?.clave === claveInicial ? seleccion.id : estado.servicioId;
  const setElegidoId = (id: string | null) => setSeleccion({ clave: claveInicial, id });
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

  // T8.59: si llega con servicio elegido (sin aviso ni «Cambiar» desde Resumen), salta el paso 1
  // reemplazando la ruta para que "Atrás" vuelva al detalle de la barbería.
  const debeSaltarPaso = Boolean(
    !estado.barberoFijo && estado.servicioId && !aviso && estado.cambiar !== 'servicio',
  );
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

  const continuar = async () => {
    if (!elegido || !disponible || validandoRef.current) return;
    const consultaEstiloId = elegido.id === estado.servicioId ? estado.consultaEstiloId : null;
    const estiloConservado = elegido.id === estado.servicioId ? estado.estilo : null;
    if (estado.cambiar === 'servicio') {
      // D-110, T10.132: conserva barbero (si sigue ofreciendo el servicio nuevo o era Cualquiera),
      // fecha y hora. Si la hora sigue libre y sin cruce propio con el nuevo servicio, vuelve
      // directo al Resumen rearmando la pila en orden; si no, abre Fecha y hora con aviso.
      const barberoConservadoValido =
        estado.barberoFijo ||
        estado.barberoId === null ||
        Boolean(
          barberos.data?.find((b) => b.id === estado.barberoId)?.servicios.includes(elegido.id),
        );
      if (!barberoConservadoValido) {
        frenar(() =>
          router.push(
            rutaPaso('barbero', {
              barberiaId: estado.barberiaId,
              servicioId: elegido.id,
              barberoId: null,
              barberoFijo: estado.barberoFijo,
              fecha: estado.fecha,
              iniciaEn: estado.iniciaEn,
              cambiar: 'servicio',
              consultaEstiloId,
              estilo: estiloConservado,
            }),
          ),
        );
        return;
      }

      if (estado.fecha && estado.iniciaEn) {
        validandoRef.current = true;
        setValidandoHora(true);
        const sigueEnfocada = vigilarFoco();
        try {
          const resultado = await validarHoraDisponible(
            clienteConsultas,
            estado.barberiaId,
            {
              servicioId: elegido.id,
              ...(estado.barberoId ? { barberoId: estado.barberoId } : {}),
              fecha: estado.fecha,
              considerarMisCitas: true,
            },
            estado.iniciaEn,
          );
          // D-140: quien regresó mientras se comprobaba no es llevado a otra pantalla.
          if (!sigueEnfocada()) return;
          if (resultado === 'libre') {
            const estadoResumen = {
              barberiaId: estado.barberiaId,
              servicioId: elegido.id,
              barberoId: estado.barberoId,
              barberoFijo: estado.barberoFijo,
              sinPasoServicio: false,
              iniciaEn: estado.iniciaEn,
              consultaEstiloId,
              estilo: estiloConservado,
            };
            const reseteado = irDirectoAResumenConPilaEnOrden(
              navegacion as unknown as NavegadorConReset,
              estadoResumen,
              estado.fecha,
            );
            if (!reseteado) frenar(() => router.push(rutaPaso('resumen', estadoResumen)));
            return;
          }
          if (resultado === 'no-disponible') {
            const destino = rutaPaso('fecha-hora', {
              barberiaId: estado.barberiaId,
              servicioId: elegido.id,
              barberoId: estado.barberoId,
              barberoFijo: estado.barberoFijo,
              fecha: estado.fecha,
              iniciaEn: null,
              consultaEstiloId,
              estilo: estiloConservado,
            });
            frenar(() =>
              router.push({ ...destino, params: { ...destino.params, avisoHora: 'servicio' } }),
            );
            return;
          }
          // Error de red o servidor: ir a Fecha y hora con la hora preseleccionada y sin aviso.
          frenar(() =>
            router.push(
              rutaPaso('fecha-hora', {
                barberiaId: estado.barberiaId,
                servicioId: elegido.id,
                barberoId: estado.barberoId,
                barberoFijo: estado.barberoFijo,
                fecha: estado.fecha,
                iniciaEn: estado.iniciaEn,
                consultaEstiloId,
                estilo: estiloConservado,
              }),
            ),
          );
          return;
        } finally {
          validandoRef.current = false;
          setValidandoHora(false);
        }
      }

      frenar(() =>
        router.push(
          rutaPaso('fecha-hora', {
            barberiaId: estado.barberiaId,
            servicioId: elegido.id,
            barberoId: estado.barberoId,
            barberoFijo: estado.barberoFijo,
            fecha: estado.fecha,
            iniciaEn: null,
            consultaEstiloId,
            estilo: estiloConservado,
          }),
        ),
      );
      return;
    }
    frenar(() =>
      router.push(
        rutaPaso(estado.barberoFijo ? 'fecha-hora' : 'barbero', {
          barberiaId: estado.barberiaId,
          servicioId: elegido.id,
          barberoId: estado.barberoFijo ? estado.barberoId : null,
          barberoFijo: estado.barberoFijo,
          // La consulta del asesor (RES-13) sigue solo si se mantiene el servicio recomendado.
          consultaEstiloId,
        }),
      ),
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
              cargando={validandoHora}
              etiquetaEnCurso={textos.enCurso.comprobando}
              alPresionar={() => void continuar()}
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
          const conFotos = algunServicioConFoto(opciones);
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
                    conFoto={conFotos}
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
