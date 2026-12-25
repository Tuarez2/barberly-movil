// Detalle de una cita del cliente (App 2.0: 72:590; hoja de cancelar 72:641, fuera de plazo 72:696 y
// cancelada 72:751; T3.9; RES-09, RES-10, RN-13, RN-16, HU-RES-02, D-26, D-101). GET /citas/:id y
// PATCH /citas/:id/cancelar (docs/especificaciones/reservas.md). La cita va como el ticket de Cita
// lista; la zona horaria y las coordenadas salen de la propia cita (D-59). Tras
// cancelar, la caché guarda un instante la <cita> del PATCH, que no las trae (se usa el detalle de
// la barbería si ya está en caché, sin pedirlo); useCancelarCita invalida la cita y el GET /citas/:id
// devuelve la forma completa.
// Plazo: con `puedeCancelar`, "Puedes cancelar hasta ..." con `cancelableHastaEn`; sin él, o con la
// hora límite ya vencida (se re-evalúa con un temporizador y al volver a la app), la cita activa
// muestra "fuera de plazo" (72:696), nunca una hora límite pasada.
// Foto de referencia (T4.11, RES-14, RN-31): solo en una cita activa; urlFotoReferencia de GET
// /citas/:id y PUT o DELETE /citas/:id/foto-referencia.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { z } from 'zod';

import { useAtrasSinHistorial } from '@/utilidades/usar-atras-sin-historial';
import { useFreno } from '@/utilidades/freno';
import { claveBarberia, useBarberosBarberia } from '@/api/barberias';
import { DevolucionAnticipo } from '@/componentes/devolucion-anticipo';
import { AccionesAnticipo, PagoAnticipo, useAnticipo } from '@/componentes/pago-anticipo';
import { releerCita, useCancelarCita, useCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import {
  type BarberoBarberia,
  type Cita,
  type CitaConFoto,
  esquemaCancelarCita,
  MAXIMO_MOTIVO_CANCELACION,
} from '@/api/contrato';
import { validarHoraDisponible } from '@/api/disponibilidad';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraCita } from '@/componentes/barra-cita';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { ZONA_CITAS } from '@/componentes/fila-cita';
import { HojaCambiarCita } from '@/componentes/hoja-cambiar-cita';
import { consultaOtroBarbero } from '@/componentes/vista-cambiar-barbero';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { ParaTuBarbero } from '@/componentes/para-tu-barbero';
import { TarjetaBarberiaCita } from '@/componentes/tarjeta-barberia-cita';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { rutaPaso } from '@/reserva/estado-reserva';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { barberosQueOfrecenServicio } from '@/reserva/seleccion-reserva';
import { tiempoQueFalta } from '@/reserva/tiempo-que-falta';
import { TicketConfirmado } from '@/reserva/ticket-confirmado';
import { textos } from '@/textos';
import { erroresPorCampo, MENSAJES_CITA, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';
import { cuandoLocal, fechaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { urlComoLlegar } from '@/utilidades/mapas';
import { INTERVALO_MINUTO_MS, useAhoraVisible } from '@/utilidades/usar-ahora-visible';

const t = textos.detalleCita;
const MIS_CITAS = '/citas';

const TAMANO_ATRAS = 44;
// setTimeout falla con esperas mayores a 2^31 - 1 ms.
const MAXIMO_ESPERA = 2_147_483_647;

const esquemaMotivo = esquemaCancelarCita.unwrap();
type EntradaMotivo = z.input<typeof esquemaMotivo>;
type SalidaMotivo = z.output<typeof esquemaMotivo>;

// Tras estos rechazos la cita cambió en el servidor: la hoja se cierra y el aviso queda en la pantalla.
const CODIGOS_CIERRAN_HOJA = new Set(['TRANSICION_INVALIDA', 'NO_ENCONTRADO']);

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

// CANCELACION_TARDIA trae el teléfono de la barbería en `detalles` (RN-13).
function telefonoDe(error: ErrorApi): string | null {
  const detalles = error.detalles as { telefono?: unknown } | undefined;
  return typeof detalles?.telefono === 'string' && detalles.telefono ? detalles.telefono : null;
}

// "Cancelada el 30 nov · Me salió un viaje." (72:788); null si no hay nada que decir.
function textoDeCancelacion(cita: Cita, zona: string): string | null {
  if (!cita.canceladaEn) return cita.motivoCancelacion;
  const partes = partesFecha(fechaLocal(new Date(cita.canceladaEn), zona));
  return t.canceladaEl(t.fechaCorta(partes.dia, partes.mesCorto), cita.motivoCancelacion);
}

function esActiva(cita: Cita): boolean {
  return cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA';
}

export default function DetalleCita() {
  const parametros = useLocalSearchParams<{ id: string; cambio?: string }>();
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCita(unico(parametros.id));

  const volver = () =>
    frenar(() => (router.canGoBack() ? router.back() : router.replace(MIS_CITAS)));
  useAtrasSinHistorial(volver);

  if (consulta.data) {
    return (
      <Contenido
        key={consulta.data.id}
        cita={consulta.data}
        actualizadoEn={consulta.dataUpdatedAt}
        alVolver={volver}
        errorRefresco={consulta.isRefetchError ? consulta.error : null}
        // D-146: llega del Resumen cuando el importe que se cobra no es el que mostró.
        anticipoCambio={unico(parametros.cambio)}
      />
    );
  }

  const marco = (contenido: ReactNode) => (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio2 },
      ]}
    >
      <View style={estilos.atras}>
        <BotonAtras alPresionar={volver} />
      </View>
      {contenido}
    </View>
  );

  if (consulta.isError) {
    const noEncontrada =
      consulta.error instanceof ErrorApi && consulta.error.codigo === 'NO_ENCONTRADO';
    if (noEncontrada) {
      return marco(
        <Entrada>
          <EstadoVacio
            icono="calendario"
            titulo={t.noEncontradaTitulo}
            mensaje={mensajeDeError(consulta.error, MENSAJES_CITA)}
            etiquetaAccion={t.irMisCitas}
            alAccionar={() => frenar(() => router.replace(MIS_CITAS))}
            tipoAccion="secundario"
            testID="cita-no-encontrada"
            testIDAccion="boton-mis-citas"
          />
        </Entrada>,
      );
    }
    return marco(
      <EstadoError
        mensaje={mensajeDeError(consulta.error, MENSAJES_CITA)}
        etiquetaReintentar={t.reintentar}
        cargando={consulta.isFetching}
        alReintentar={() => void reintentarConRed(() => consulta.refetch())}
        testID="error-cita"
        testIDReintentar="boton-reintentar"
      />,
    );
  }

  return marco(
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={estilos.esqueleto}
      testID="esqueleto-cita"
    >
      <Esqueleto ancho="40%" alto={26} radio={radios.radioTotal} />
      <Esqueleto ancho="70%" alto={36} />
      <Esqueleto alto={130} radio={radios.radioOpcion} />
      <Esqueleto alto={66} radio={radios.radioOpcion} />
    </View>,
  );
}

function BotonAtras({ alPresionar }: { alPresionar: () => void }) {
  return (
    <BotonCircular
      icono="atras"
      etiqueta={textos.volver}
      tamano={TAMANO_ATRAS}
      alPresionar={alPresionar}
      testID="boton-volver"
    />
  );
}

interface PropiedadesContenido {
  // Tras cancelar, la caché guarda la <cita> sin urlFotoReferencia ni campos de reseña.
  cita: Cita &
    Partial<
      Pick<
        CitaConFoto,
        | 'urlFotoReferencia'
        | 'tieneResena'
        | 'puedeResenar'
        | 'resena'
        | 'cancelableHastaEn'
        | 'anticipoPagado'
      >
    >;
  alVolver: () => void;
  actualizadoEn: number;
  errorRefresco: unknown;
  // D-146: '1' cambió el importe; 'nuevo' no se había pedido.
  anticipoCambio: string | undefined;
}

function Contenido({
  cita,
  actualizadoEn,
  alVolver,
  errorRefresco,
  anticipoCambio,
}: PropiedadesContenido) {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const clienteConsultas = useQueryClient();
  const barberia = {
    data: clienteConsultas.getQueryData<Partial<CitaConFoto['barberia']>>(
      claveBarberia(cita.barberia.id),
    ),
  };
  // La <cita> del PATCH (tras cancelar) no trae estos datos de la barbería: se completan con el detalle.
  const propia: Partial<CitaConFoto['barberia']> = cita.barberia;
  const zona = propia.zonaHoraria ?? barberia.data?.zonaHoraria ?? ZONA_CITAS;
  const latitud = propia.latitud ?? barberia.data?.latitud ?? null;
  const longitud = propia.longitud ?? barberia.data?.longitud ?? null;
  const reserva = useReservarDeNuevo();
  const mutacion = useCancelarCita();
  const [comprobando, setComprobando] = useState(false);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [hojaCambioAbierta, setHojaCambioAbierta] = useState(false);
  // Reloj del "En 2 h" del ticket: cada minuto con la pantalla visible y al volver (RES-07).
  const instante = useAhoraVisible(INTERVALO_MINUTO_MS);
  // CANCELACION_TARDIA al intentar cancelar: el plazo venció con la pantalla abierta.
  const [telefonoTardio, setTelefonoTardio] = useState<string | null>(null);
  const [avisoCancelar, setAvisoCancelar] = useState<string | null>(null);
  const [sinApp, setSinApp] = useState(false);
  const [sinCalendario, setSinCalendario] = useState(false);
  const calendarioAbierto = useRef(false);
  const [ahora, setAhora] = useState(() => Date.now());
  const formulario = useForm<EntradaMotivo, unknown, SalidaMotivo>({
    resolver: zodResolver(esquemaMotivo),
    defaultValues: { motivo: '' },
  });

  const activa = esActiva(cita);
  const anticipo = useAnticipo(cita);
  const cancelada = cita.estado === 'CANCELADA';
  const limiteMs = cita.cancelableHastaEn ? Date.parse(cita.cancelableHastaEn) : null;
  const vencido = limiteMs !== null && limiteMs <= ahora;
  const fueraDePlazo = activa && (!cita.puedeCancelar || telefonoTardio !== null || vencido);
  // O6 (D-83, Ajuste A): solo con la cita CONFIRMADA y dentro del plazo de cancelación.
  const puedeCambiarServicio = cita.estado === 'CONFIRMADA' && !fueraDePlazo;
  // T10.133: consulta no bloqueante de barberos activos que aceptan reservas (D-109) y ofrecen el
  // servicio, excluyendo al barbero actual. Mientras carga o si falla, la hoja sigue sin esta opción.
  const consultaBarberos = useBarberosBarberia(
    cita.barberia.id,
    undefined,
    undefined,
    activa && !fueraDePlazo,
  );
  const otrosBarberos = barberosQueOfrecenServicio(
    consultaBarberos.data,
    cita.servicio.id,
    cita.barbero.id,
  );
  const puedeAbrirHojaCambio =
    activa && !fueraDePlazo && (puedeCambiarServicio || otrosBarberos.length > 0);
  const telefono = (telefonoTardio ?? cita.barberia.telefono).trim();
  const plazo = activa && cita.puedeCancelar && cita.cancelableHastaEn;

  // El plazo puede vencer con la pantalla abierta: temporizador hasta el límite y al volver a la app.
  useEffect(() => {
    if (!activa || limiteMs === null || limiteMs <= ahora) return;
    const espera = Math.min(limiteMs - ahora + 50, MAXIMO_ESPERA);
    const temporizador = setTimeout(() => setAhora(Date.now()), espera);
    const suscripcion = AppState.addEventListener('change', (estadoApp) => {
      if (estadoApp === 'active') setAhora(Date.now());
    });
    return () => {
      clearTimeout(temporizador);
      suscripcion.remove();
    };
  }, [activa, limiteMs, ahora]);

  const abrir = (url: string) => {
    setSinApp(false);
    Linking.openURL(url).catch(() => setSinApp(true));
  };
  const comoLlegar = () => abrir(urlComoLlegar({ ...cita.barberia, latitud, longitud }));
  const reservarDeNuevo = () => void reserva.reservar(cita);
  const agregarCalendario = async () => {
    // Sin segundo toque mientras la pantalla del sistema sigue abierta.
    if (calendarioAbierto.current) return;
    calendarioAbierto.current = true;
    setSinCalendario(false);
    try {
      const resultado = await agregarAlCalendario({
        titulo: t.tituloEvento(cita.barberia.nombre),
        inicia: cita.iniciaEn,
        termina: cita.terminaEn,
        zonaHoraria: zona,
        ubicacion: cita.barberia.direccion,
        notas: t.notasEvento(cita.servicio.nombre, cita.barbero.nombreVisible),
      });
      if (resultado === 'no-disponible') setSinCalendario(true);
    } finally {
      calendarioAbierto.current = false;
    }
  };
  const abrirResenar = () =>
    frenar(() => router.push(`/citas/${encodeURIComponent(cita.id)}/resenar`));
  const abrirReprogramar = (servicioId?: string) =>
    frenar(() =>
      router.push(
        rutaPaso('fecha-hora', {
          barberiaId: cita.barberia.id,
          // D-146: desde «Cambiar servicio» llega el servicio nuevo.
          servicioId: servicioId ?? cita.servicio.id,
          barberoId: cita.barbero.id,
          reprogramarCitaId: cita.id,
        }),
      ),
    );

  // T10.133: al elegir otro barbero desde la hoja, valida la misma hora con excluirCitaId y
  // considerarMisCitas. Libre → directo a confirmación; no libre → Fecha y hora con aviso; error de
  // red o servidor → Fecha y hora con la hora preseleccionada y sin aviso.
  const elegirBarberoDesdeHoja = async (barbero: BarberoBarberia) => {
    const consulta = consultaOtroBarbero(
      {
        citaId: cita.id,
        barberiaId: cita.barberia.id,
        servicioId: cita.servicio.id,
        iniciaEn: cita.iniciaEn,
        zona,
      },
      barbero.id,
    );
    const fechaCita = consulta.fecha;
    // D-141: la hora pudo ocuparse desde que se abrió la hoja.
    const resultado = await validarHoraDisponible(
      clienteConsultas,
      cita.barberia.id,
      consulta,
      cita.iniciaEn,
      { releer: true },
    );
    setHojaCambioAbierta(false);
    if (resultado === 'libre') {
      frenar(() =>
        router.push({
          pathname: '/(cliente)/citas/[id]/reprogramar',
          params: {
            id: cita.id,
            barberoId: barbero.id,
            iniciaEn: cita.iniciaEn,
          },
        }),
      );
      return;
    }
    if (resultado === 'no-disponible') {
      const destino = rutaPaso('fecha-hora', {
        barberiaId: cita.barberia.id,
        servicioId: cita.servicio.id,
        barberoId: barbero.id,
        fecha: fechaCita,
        iniciaEn: null,
        reprogramarCitaId: cita.id,
      });
      frenar(() =>
        router.push({ ...destino, params: { ...destino.params, avisoHora: 'barbero' } }),
      );
      return;
    }
    frenar(() =>
      router.push(
        rutaPaso('fecha-hora', {
          barberiaId: cita.barberia.id,
          servicioId: cita.servicio.id,
          barberoId: barbero.id,
          fecha: fechaCita,
          iniciaEn: cita.iniciaEn,
          reprogramarCitaId: cita.id,
        }),
      ),
    );
  };

  const abrirHoja = () => {
    mutacion.reset();
    formulario.reset({ motivo: '' });
    setAvisoCancelar(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    // D-140: mientras se comprueba no se cierra: el resultado se dice en la hoja.
    if (!mutacion.isPending && !comprobando) setHojaAbierta(false);
  };

  const confirmar = (datos: SalidaMotivo) => {
    if (enviando.current) return;
    enviando.current = true;
    // Vacío = sin motivo: no se manda el campo.
    const entrada = datos.motivo ? { motivo: datos.motivo } : {};
    mutacion.mutate(
      { id: cita.id, entrada },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          setHojaAbierta(false);
          avisoBreve.mostrar(textos.confirmaciones.citaCancelada);
        },
        onError: async (error) => {
          // D-140: sin respuesta a tiempo se vuelve a leer la cita; si ya quedó cancelada, se dice.
          // Mientras se lee no se puede volver a enviar.
          if (error instanceof ErrorApi && error.codigo === 'SIN_CONFIRMACION') {
            setComprobando(true);
            const data = await releerCita(clienteConsultas, cita.id);
            if (!montada.current) return;
            setComprobando(false);
            if (data?.estado.startsWith('CANCELADA')) {
              enviando.current = false;
              haptica.exito();
              setHojaAbierta(false);
              avisoBreve.mostrar(textos.confirmaciones.citaCancelada);
              return;
            }
          }
          enviando.current = false;
          haptica.error();
          const mensajeMotivo = erroresPorCampo(error).motivo;
          if (mensajeMotivo) {
            formulario.setError('motivo', { message: mensajeMotivo });
            return;
          }
          if (!(error instanceof ErrorApi)) return;
          if (error.codigo === 'CANCELACION_TARDIA') {
            setTelefonoTardio(telefonoDe(error) ?? cita.barberia.telefono);
            setHojaAbierta(false);
          } else if (CODIGOS_CIERRAN_HOJA.has(error.codigo)) {
            setAvisoCancelar(mensajeDeError(error, MENSAJES_CITA));
            setHojaAbierta(false);
          }
        },
      },
    );
  };

  // Los demás rechazos (sin conexión, INTERNO) se muestran en la hoja para reintentar.
  const errorEnHoja =
    hojaAbierta &&
    mutacion.isError &&
    !erroresPorCampo(mutacion.error).motivo &&
    !(
      mutacion.error instanceof ErrorApi &&
      (mutacion.error.codigo === 'CANCELACION_TARDIA' ||
        CODIGOS_CIERRAN_HOJA.has(mutacion.error.codigo))
    );

  const textoCancelada = textoDeCancelacion(cita, zona);
  // E4B.L, D-80: la barbería canceló con menos de 2 horas.
  const tardia = cancelada && cita.cancelacionTardia;

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo, paddingTop: margenes.top }]}
      testID="detalle-cita"
    >
      <ScrollView style={estilos.desplazable} contentContainerStyle={estilos.contenido}>
        <View style={estilos.atras}>
          <BotonAtras alPresionar={alVolver} />
        </View>
        <TicketConfirmado
          cita={cita}
          zona={zona}
          variante="detalle"
          falta={activa ? tiempoQueFalta(cita.iniciaEn, zona, instante) : null}
        />
        <BandaSinConexion actualizadoEn={actualizadoEn} zona={zona} />
        {errorRefresco && enLinea ? (
          <Aviso mensaje={mensajeDeError(errorRefresco, MENSAJES_CITA)} testID="error-refresco" />
        ) : null}
        {cita.politicaAnticipo ? (
          <View style={estilos.anticipo} testID="anticipo-cita">
            {(anticipoCambio === '1' || anticipoCambio === 'nuevo') &&
            cita.estado === 'PENDIENTE' ? (
              <Aviso
                tipo="informacion"
                mensaje={(anticipoCambio === 'nuevo'
                  ? textos.anticipo.seRequiere
                  : textos.anticipo.cambio)(cita.politicaAnticipo.monto)}
                testID="aviso-anticipo-cambio"
              />
            ) : null}
            <PagoAnticipo cita={cita} anticipo={anticipo} />
            {cancelada ? <DevolucionAnticipo citaId={cita.id} /> : null}
          </View>
        ) : null}
        {avisoCancelar ? <Aviso mensaje={avisoCancelar} testID="aviso-cancelar" /> : null}
        <Entrada indice={1}>
          <TarjetaBarberiaCita
            nombre={cita.barberia.nombre}
            direccion={cita.barberia.direccion}
            telefono={telefono}
            alComoLlegar={comoLlegar}
            alAbrir={abrir}
            alAgregarCalendario={activa ? () => void agregarCalendario() : undefined}
          />
        </Entrada>
        {sinApp ? <Aviso tipo="informacion" mensaje={t.sinApp} testID="aviso-sin-app" /> : null}
        {sinCalendario ? (
          <Aviso tipo="informacion" mensaje={t.sinCalendario} testID="aviso-sin-calendario" />
        ) : null}
        {reserva.mensaje ? (
          <Aviso mensaje={reserva.mensaje} testID="error-reservar-de-nuevo" />
        ) : null}

        <Entrada indice={2}>
          <ParaTuBarbero
            citaId={cita.id}
            notas={cita.notas}
            conFoto={activa}
            urlFoto={cita.urlFotoReferencia}
          />
        </Entrada>
      </ScrollView>

      <BarraCita
        activa={activa}
        pago={
          anticipo.vigente && cita.politicaAnticipo ? (
            <AccionesAnticipo
              anticipo={anticipo}
              monto={cita.politicaAnticipo.monto}
              enLinea={enLinea}
            />
          ) : undefined
        }
        fueraDePlazo={fueraDePlazo}
        telefono={telefono}
        enLinea={enLinea}
        limite={plazo ? cuandoLocal(plazo, zona) : null}
        cancelacionTardia={tardia}
        textoCancelada={cancelada ? textoCancelada : null}
        puedeResenar={Boolean(cita.puedeResenar)}
        tieneResena={Boolean(cita.tieneResena || cita.resena)}
        reservando={reserva.cargandoId === cita.id}
        alCambiarCita={
          puedeAbrirHojaCambio ? () => setHojaCambioAbierta(true) : () => abrirReprogramar()
        }
        alCancelar={abrirHoja}
        alResenar={abrirResenar}
        alReservarDeNuevo={reservarDeNuevo}
      />

      <HojaCambiarCita
        visible={hojaCambioAbierta && puedeAbrirHojaCambio}
        citaId={cita.id}
        barberiaId={cita.barberia.id}
        barberoId={cita.barbero.id}
        barberoActual={cita.barbero}
        iniciaEn={cita.iniciaEn}
        zona={zona}
        servicioActualId={cita.servicio.id}
        duracionActual={cita.duracionReserva}
        anticipoPagado={cita.anticipoPagado ?? null}
        puedeCambiarServicio={puedeCambiarServicio}
        otrosBarberos={otrosBarberos}
        alCambiarHora={abrirReprogramar}
        alElegirBarbero={elegirBarberoDesdeHoja}
        alCambiar={() => avisoBreve.mostrar(t.cambiarServicio.avisoExito)}
        alCerrar={() => setHojaCambioAbierta(false)}
      />

      <HojaInferior
        visible={hojaAbierta}
        alCerrar={cerrarHoja}
        etiquetaCerrar={t.hoja.mantener}
        desplazable
        testID="hoja-cancelar"
      >
        <View style={estilos.cabeceraHoja}>
          <TituloDestacado
            tramos={[t.hoja.titulo[0], { texto: t.hoja.titulo[1] }]}
            estilo={tipografia.tituloHoja}
          />
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {t.hoja.texto}
          </Text>
        </View>
        <Controller
          control={formulario.control}
          name="motivo"
          render={({ field, fieldState }) => (
            <CampoTexto
              etiqueta={t.hoja.motivo}
              placeholder={t.hoja.pistaMotivo}
              maxLength={MAXIMO_MOTIVO_CANCELACION}
              editable={!mutacion.isPending && !comprobando}
              returnKeyType="done"
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              testID="campo-motivo"
            />
          )}
        />
        {errorEnHoja ? (
          <Aviso mensaje={mensajeDeError(mutacion.error, MENSAJES_CITA)} testID="aviso-hoja" />
        ) : null}
        <Boton
          etiqueta={t.hoja.confirmar}
          tipo="peligro"
          cargando={mutacion.isPending || comprobando}
          etiquetaEnCurso={textos.enCurso.cancelando}
          alPresionar={() => void formulario.handleSubmit(confirmar)()}
          testID="boton-confirmar-cancelar"
        />
        <Boton
          etiqueta={t.hoja.mantener}
          tipo="secundario"
          deshabilitado={mutacion.isPending || comprobando}
          alPresionar={cerrarHoja}
          testID="boton-mantener"
        />
      </HojaInferior>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  esqueleto: { gap: espacios.espacioOpcion, paddingTop: espacios.espacio4 },
  // La barra va debajo, no encima: el contenido termina sobre ella con aire.
  desplazable: { flex: 1 },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingBottom: espacios.espacio6,
    paddingHorizontal: espacios.espacio5,
    paddingTop: espacios.espacio2,
  },
  atras: { alignSelf: 'flex-start' },
  anticipo: { gap: espacios.espacioOpcion },
  cabeceraHoja: { gap: espacios.espacioIcono },
});
