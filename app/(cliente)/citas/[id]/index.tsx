// Detalle de una cita del cliente (App 2.0: 72:590; hoja de cancelar 72:641, fuera de plazo 72:696 y
// cancelada 72:751; T3.9; RES-09, RES-10, RN-13, RN-16, HU-RES-02, D-26). GET /citas/:id y
// PATCH /citas/:id/cancelar (docs/especificaciones/reservas.md). La portada y la zona horaria salen
// de la propia cita (D-59: urlPortada, zonaHoraria, latitud, longitud, cancelableHastaEn). Tras
// cancelar, la caché guarda un instante la <cita> del PATCH, que no las trae (se usa el detalle de
// la barbería si ya está en caché, sin pedirlo); useCancelarCita invalida la cita y el GET /citas/:id
// devuelve la forma completa.
// Plazo: con `puedeCancelar`, "Puedes cancelar hasta ..." con `cancelableHastaEn`; sin él, o con la
// hora límite ya vencida (se re-evalúa con un temporizador y al volver a la app), la cita activa
// muestra "fuera de plazo" (72:696), nunca una hora límite pasada.
// Foto de referencia (T4.11, RES-14, RN-31): solo en una cita activa; urlFotoReferencia de GET
// /citas/:id y PUT o DELETE /citas/:id/foto-referencia.
import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { z } from 'zod';

import { claveBarberia } from '@/api/barberias';
import { DevolucionAnticipo } from '@/componentes/devolucion-anticipo';
import { PagoAnticipo } from '@/componentes/pago-anticipo';
import { useCancelarCita, useCita } from '@/api/citas';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import {
  type Cita,
  type CitaConFoto,
  esquemaCancelarCita,
  MAXIMO_MOTIVO_CANCELACION,
} from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { ContactoBarberia } from '@/componentes/contacto-barberia';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { PortadaVacia } from '@/componentes/fila-barberia';
import { fechaCita, tonoEstadoCita, ZONA_CITAS } from '@/componentes/fila-cita';
import { FilaDato } from '@/componentes/fila-dato';
import { FotoReferenciaGuardada } from '@/componentes/foto-referencia-cita';
import { HojaCambiarServicio } from '@/componentes/hoja-cambiar-servicio';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { Tarjeta } from '@/componentes/tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { rutaPaso } from '@/reserva/estado-reserva';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { textos } from '@/textos';
import { erroresPorCampo, MENSAJES_CITA, mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';
import { numeroParaLlamar } from '@/utilidades/contacto-barberia';
import { cuandoLocal, fechaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { urlComoLlegar } from '@/utilidades/mapas';

const t = textos.detalleCita;
const tEstados = textos.reserva.exito.estados;
const MIS_CITAS = '/citas';

// Medidas del diseño (72:590): portada de 190 px con el corte de 9° que baja hacia la derecha; el
// contenido arranca 42 px sobre el final de la portada.
const ALTO_PORTADA = 190;
const CORTE = { alto: 80, sobrante: 40, arriba: 161, giro: '9deg' } as const;
const SUBE_CONTENIDO = 42;
const TAMANO_ATRAS = 44;
const ALFA_ATRAS = 0.92;
const TAMANO_FOTO = 40;
const TAMANO_RELOJ = 14;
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
  const parametros = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCita(unico(parametros.id));

  const volver = () => (router.canGoBack() ? router.back() : router.replace(MIS_CITAS));

  if (consulta.data) {
    return (
      <Contenido
        cita={consulta.data}
        actualizadoEn={consulta.dataUpdatedAt}
        alVolver={volver}
        errorRefresco={consulta.isRefetchError ? consulta.error : null}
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
      <BotonAtras alPresionar={volver} />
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
            alAccionar={() => router.replace(MIS_CITAS)}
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

function BotonAtras({
  alPresionar,
  flotante = false,
}: {
  alPresionar: () => void;
  flotante?: boolean;
}) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      testID="boton-volver"
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[
        estilos.atras,
        { backgroundColor: conAlfa(colores.colorFondo, ALFA_ATRAS) },
        flotante && [estilos.atrasFlotante, { top: margenes.top + espacios.espacio2 }],
      ]}
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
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
}

function Contenido({ cita, actualizadoEn, alVolver, errorRefresco }: PropiedadesContenido) {
  const router = useRouter();
  const { colores } = useTema();
  const reducir = useReducedMotion();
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
  const urlPortada = propia.urlPortada ?? barberia.data?.urlPortada ?? null;
  const latitud = propia.latitud ?? barberia.data?.latitud ?? null;
  const longitud = propia.longitud ?? barberia.data?.longitud ?? null;
  const reserva = useReservarDeNuevo();
  const mutacion = useCancelarCita();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [hojaServicioAbierta, setHojaServicioAbierta] = useState(false);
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

  const fecha = fechaCita(cita, zona);
  const estado = tEstados[cita.estado];
  const activa = esActiva(cita);
  const cancelada = cita.estado === 'CANCELADA';
  const limiteMs = cita.cancelableHastaEn ? Date.parse(cita.cancelableHastaEn) : null;
  const vencido = limiteMs !== null && limiteMs <= ahora;
  const fueraDePlazo = activa && (!cita.puedeCancelar || telefonoTardio !== null || vencido);
  // O6 (D-83, Ajuste A): solo con la cita CONFIRMADA y dentro del plazo de cancelación.
  const puedeCambiarServicio = cita.estado === 'CONFIRMADA' && !fueraDePlazo;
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
  const duracion = textos.detalleBarberia.duracion(cita.duracionReserva);

  const abrir = (url: string) => {
    setSinApp(false);
    Linking.openURL(url).catch(() => setSinApp(true));
  };
  const numero = numeroParaLlamar(telefono);
  const llamar = () => numero && abrir(`tel:${numero}`);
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
  const abrirResenar = () => router.push(`/citas/${encodeURIComponent(cita.id)}/resenar`);
  const abrirReprogramar = () =>
    router.push(
      rutaPaso('fecha-hora', {
        barberiaId: cita.barberia.id,
        servicioId: cita.servicio.id,
        barberoId: cita.barbero.id,
        reprogramarCitaId: cita.id,
      }),
    );

  const abrirHoja = () => {
    mutacion.reset();
    formulario.reset({ motivo: '' });
    setAvisoCancelar(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!mutacion.isPending) setHojaAbierta(false);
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
        },
        onError: (error) => {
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

  const barra = () => {
    if (activa && fueraDePlazo) {
      return (
        <BarraInferior
          testID="barra-fuera-de-plazo"
          nota={
            <Aviso
              tipo="espera"
              mensaje={t.fueraDePlazo(numero !== null)}
              testID="aviso-fuera-de-plazo"
            />
          }
        >
          <ContactoBarberia telefono={telefono} ocultarLlamar={Boolean(numero)} />
        </BarraInferior>
      );
    }
    if (activa) {
      const limite = plazo ? cuandoLocal(plazo, zona) : null;
      return (
        <BarraInferior
          nota={
            !enLinea ? (
              <NotaSinConexion />
            ) : limite ? (
              <View style={estilos.politica} testID="nota-plazo">
                <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
                <Text
                  style={[
                    tipografia.ayuda,
                    estilos.textoPolitica,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {t.puedesCancelarHasta(limite.dia, limite.hora)}
                </Text>
              </View>
            ) : undefined
          }
        >
          <View style={estilos.accionesBarra} testID="acciones-barra-cita">
            <View style={estilos.accionBarra}>
              <Boton
                etiqueta={t.cambiarHora}
                tipo="secundario"
                unaLinea
                deshabilitado={!enLinea}
                alPresionar={abrirReprogramar}
                testID="boton-cambiar-hora"
              />
            </View>
            <View style={estilos.accionBarra}>
              <Boton
                etiqueta={t.cancelar}
                tipo="peligro"
                unaLinea
                deshabilitado={!enLinea}
                alPresionar={abrirHoja}
                testID="boton-cancelar"
              />
            </View>
          </View>
        </BarraInferior>
      );
    }
    return (
      <BarraInferior
        nota={
          !enLinea ? (
            <NotaSinConexion />
          ) : tardia ? (
            <Aviso tipo="espera" mensaje={t.canceladaTardia} testID="aviso-cancelacion-tardia" />
          ) : cancelada && textoCancelada ? (
            <View style={estilos.politica} testID="nota-cancelada">
              <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
              <Text
                style={[
                  tipografia.ayuda,
                  estilos.textoPolitica,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {textoCancelada}
              </Text>
            </View>
          ) : undefined
        }
      >
        <View style={estilos.accionesBarra} testID="acciones-barra-cita">
          {cita.puedeResenar ? (
            <View style={estilos.accionBarra}>
              <Boton
                etiqueta={t.calificaTuVisita}
                tipo="secundario"
                unaLinea
                deshabilitado={!enLinea}
                alPresionar={abrirResenar}
                testID="boton-calificar-cita"
              />
            </View>
          ) : cita.tieneResena || cita.resena ? (
            <View style={estilos.accionBarra}>
              <Boton
                etiqueta={t.verTuResena}
                tipo="secundario"
                unaLinea
                deshabilitado={!enLinea}
                alPresionar={abrirResenar}
                testID="boton-ver-resena"
              />
            </View>
          ) : null}
          <View style={estilos.accionBarra}>
            <Boton
              etiqueta={tardia ? t.elegirOtraHora : t.reservarDeNuevo}
              unaLinea
              cargando={reserva.cargandoId === cita.id}
              deshabilitado={!enLinea}
              alPresionar={reservarDeNuevo}
              testID="boton-reservar-de-nuevo"
            />
          </View>
        </View>
      </BarraInferior>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="detalle-cita">
      <ScrollView contentContainerStyle={estilos.contenido}>
        <View style={estilos.portada}>
          {urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: urlArchivo(urlPortada) }}
              cachePolicy="disk"
              contentFit="cover"
              transition={reducir ? 0 : movimiento.duracionBase}
              style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorSuperficie }]}
              testID="portada-cita"
            />
          ) : (
            <PortadaVacia alto={ALTO_PORTADA} nombre={cita.barberia.nombre} />
          )}
          <View style={[estilos.corte, { backgroundColor: colores.colorFondo }]} />
          <BotonAtras alPresionar={alVolver} flotante />
        </View>

        <View style={estilos.cuerpo}>
          <Entrada indice={0}>
            <View style={estilos.cabecera}>
              <EtiquetaEstado texto={estado} tono={tonoEstadoCita(cita.estado)} conPunto={false} />
              <Text
                accessibilityRole="header"
                accessibilityLabel={t.etiquetaFecha(estado, fecha.cuando)}
                style={[
                  tipografia.tituloCita,
                  cancelada
                    ? [estilos.tachada, { color: colores.colorTextoSecundario }]
                    : { color: colores.colorTinta },
                ]}
                testID="fecha-cita"
              >
                {fecha.cuando}
              </Text>
            </View>
          </Entrada>

          <BandaSinConexion actualizadoEn={actualizadoEn} zona={zona} />
          {errorRefresco && enLinea ? (
            <Aviso mensaje={mensajeDeError(errorRefresco, MENSAJES_CITA)} testID="error-refresco" />
          ) : null}
          {cita.politicaAnticipo ? <PagoAnticipo key={cita.id} cita={cita} /> : null}
          {cancelada && cita.politicaAnticipo ? <DevolucionAnticipo citaId={cita.id} /> : null}
          {avisoCancelar ? <Aviso mensaje={avisoCancelar} testID="aviso-cancelar" /> : null}

          <Entrada indice={1}>
            <Tarjeta relleno="ninguno" estilo={[estilos.tarjeta, estilos.datos]}>
              <View
                accessible
                accessibilityLabel={t.etiquetaServicio(
                  cita.servicio.nombre,
                  cita.barbero.nombreVisible,
                  duracion,
                )}
                style={estilos.fila}
              >
                <FotoBarbero cita={cita} />
                <View style={estilos.textos}>
                  <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>
                    {cita.servicio.nombre}
                  </Text>
                  <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                    {t.conBarbero(cita.barbero.nombreVisible, duracion)}
                  </Text>
                </View>
              </View>
              <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
              <FilaDato
                etiqueta={t.precio}
                valor={textos.detalleBarberia.precio(cita.precioReserva)}
              />
              {puedeCambiarServicio ? (
                <>
                  <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
                  <Boton
                    etiqueta={t.cambiarServicio.boton}
                    tipo="texto"
                    deshabilitado={!enLinea}
                    alPresionar={() => setHojaServicioAbierta(true)}
                    testID="boton-cambiar-servicio"
                  />
                </>
              ) : null}
            </Tarjeta>
          </Entrada>

          <Entrada indice={2}>
            <Tarjeta relleno="ninguno" estilo={[estilos.tarjeta, estilos.lugar]}>
              <View
                accessible
                accessibilityLabel={t.etiquetaLugar(cita.barberia.nombre, cita.barberia.direccion)}
                style={estilos.textoLugar}
              >
                <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>
                  {cita.barberia.nombre}
                </Text>
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {cita.barberia.direccion}
                </Text>
              </View>
              <BotonCircular
                icono="ubicacion"
                etiqueta={t.comoLlegar(cita.barberia.nombre)}
                etiquetaVisible={t.etiquetaMapa}
                alPresionar={comoLlegar}
                testID="boton-como-llegar"
              />
              {numero ? (
                <BotonCircular
                  icono="telefono"
                  etiqueta={t.llamarA(cita.barberia.nombre)}
                  etiquetaVisible={t.etiquetaLlamar}
                  alPresionar={llamar}
                  testID="boton-llamar-barberia"
                />
              ) : null}
              {/* T8.28: tercera acción redonda, solo en una cita activa. */}
              {activa ? (
                <BotonCircular
                  icono="calendario"
                  etiqueta={t.agregarAlCalendario}
                  etiquetaVisible={t.etiquetaCalendario}
                  alPresionar={() => void agregarCalendario()}
                  testID="boton-agregar-calendario"
                />
              ) : null}
            </Tarjeta>
          </Entrada>
          {sinApp ? <Aviso tipo="informacion" mensaje={t.sinApp} testID="aviso-sin-app" /> : null}
          {sinCalendario ? (
            <Aviso tipo="informacion" mensaje={t.sinCalendario} testID="aviso-sin-calendario" />
          ) : null}
          {reserva.mensaje ? (
            <Aviso mensaje={reserva.mensaje} testID="error-reservar-de-nuevo" />
          ) : null}

          {cita.notas ? (
            <Entrada indice={3}>
              <View style={estilos.notas}>
                <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                  {t.notas}
                </Text>
                <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>
                  {cita.notas}
                </Text>
              </View>
            </Entrada>
          ) : null}

          {activa ? (
            <Entrada indice={4}>
              <FotoReferenciaGuardada citaId={cita.id} url={cita.urlFotoReferencia} />
            </Entrada>
          ) : null}
        </View>
      </ScrollView>

      {barra()}

      <HojaCambiarServicio
        visible={hojaServicioAbierta}
        citaId={cita.id}
        barberiaId={cita.barberia.id}
        barberoId={cita.barbero.id}
        servicioActualId={cita.servicio.id}
        anticipoPagado={cita.anticipoPagado ?? null}
        puedeReprogramar
        alReprogramar={abrirReprogramar}
        alCambiar={() => avisoBreve.mostrar(t.cambiarServicio.avisoExito)}
        alCerrar={() => setHojaServicioAbierta(false)}
      />

      <HojaInferior
        visible={hojaAbierta}
        alCerrar={cerrarHoja}
        etiquetaCerrar={t.hoja.mantener}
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
              editable={!mutacion.isPending}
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
          cargando={mutacion.isPending}
          alPresionar={() => void formulario.handleSubmit(confirmar)()}
          testID="boton-confirmar-cancelar"
        />
        <Boton
          etiqueta={t.hoja.mantener}
          tipo="secundario"
          deshabilitado={mutacion.isPending}
          alPresionar={cerrarHoja}
          testID="boton-mantener"
        />
      </HojaInferior>
    </View>
  );
}

// Foto del barbero o su inicial (72:605).
function FotoBarbero({ cita }: { cita: Cita }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  if (cita.barbero.urlFoto) {
    return (
      <Image
        accessible={false}
        source={{ uri: urlArchivo(cita.barbero.urlFoto) }}
        cachePolicy="disk"
        contentFit="cover"
        transition={reducir ? 0 : movimiento.duracionBase}
        style={[estilos.fotoBarbero, { backgroundColor: colores.colorFondo }]}
        testID="foto-barbero"
      />
    );
  }
  return (
    <View style={[estilos.fotoBarbero, estilos.inicial, { borderColor: colores.colorBorde }]}>
      <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
        {cita.barbero.nombreVisible.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  esqueleto: { gap: espacios.espacioOpcion, paddingTop: espacios.espacio4 },
  contenido: { paddingBottom: espacios.espacio5 },
  portada: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  // Más ancho que la pantalla para que el giro cubra las esquinas en cualquier ancho.
  corte: {
    height: CORTE.alto,
    left: -CORTE.sobrante,
    position: 'absolute',
    right: -CORTE.sobrante,
    top: CORTE.arriba,
    transform: [{ rotate: CORTE.giro }],
  },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  atrasFlotante: { left: espacios.espacio4, position: 'absolute' },
  cuerpo: {
    gap: espacios.espacioOpcion,
    marginTop: -SUBE_CONTENIDO,
    paddingHorizontal: espacios.espacio5,
  },
  cabecera: { alignItems: 'flex-start', gap: espacios.espacioIcono },
  tachada: { textDecorationLine: 'line-through' },
  tarjeta: { borderRadius: radios.radioOpcion },
  datos: {
    gap: espacios.espacioCompacto,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  textos: { flex: 1 },
  linea: { height: 1 },
  lugar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingLeft: espacios.espacio4,
    paddingRight: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  textoLugar: { flex: 1, gap: espacios.espacio1 },
  notas: { gap: espacios.espacio1, paddingLeft: espacios.espacio1 },
  fotoBarbero: { borderRadius: radios.radioTotal, height: TAMANO_FOTO, width: TAMANO_FOTO },
  inicial: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  politica: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  textoPolitica: { flexShrink: 1 },
  cabeceraHoja: { gap: espacios.espacioIcono },
  accionesBarra: { flexDirection: 'row', gap: espacios.espacio2 },
  accionBarra: { flex: 1 },
});
