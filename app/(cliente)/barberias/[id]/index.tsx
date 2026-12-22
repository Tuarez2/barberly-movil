// Detalle público de barbería (BUS-05 a BUS-10, D-26, T10.57).
import { Image } from 'expo-image';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useAlternarFavorita,
  useBarberia,
  useBarberosBarberia,
  useServiciosBarberia,
} from '@/api/barberias';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type {
  BarberoBarberia,
  DetalleBarberia as Detalle,
  Resena,
  ServicioBarberia,
} from '@/api/contrato';
import { formatearPromedioCorto, resumenCalificacion, useResenasBarberia } from '@/api/resenas';
import { type PrimerTurno, type TurnoBarbero, useTurnosBarberos } from '@/barberos/proximos-turnos';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { BotonFavorita } from '@/componentes/boton-favorita';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { EnlacesRedesSociales } from '@/componentes/enlaces-redes-sociales';
import { PortadaVacia } from '@/componentes/fila-barberia';
import { algunServicioConFoto, FilaServicio } from '@/componentes/fila-servicio';
import { Icono } from '@/componentes/icono';
import { LogoWhatsapp } from '@/componentes/logo-whatsapp';
import { ALTO_SEGMENTADO, Segmentado } from '@/componentes/segmentado';
import { Tarjeta } from '@/componentes/tarjeta';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { TransicionDetalleBarberia } from '@/explorar/transicion-detalle-barberia';
import { rutaPaso } from '@/reserva/estado-reserva';
import { usePedirCuenta } from '@/sesion/pedir-cuenta';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import {
  colores as paleta,
  coloresDeSeleccion,
  espacios,
  movimiento,
  radios,
  tipografia,
  useTema,
} from '@/tema';
import { estadoAperturaBarberia, horarioDeHoy } from '@/utilidades/apertura';
import { urlWhatsappContacto } from '@/utilidades/contacto-barberia';
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';
import { cuandoLocal, diaMesLocal, fechaLocal, sumarDias } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { agruparHorarioSemanal, pausaVisible } from '@/utilidades/horario-barberia';
import { urlComoLlegar } from '@/utilidades/mapas';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';

const ALTO_FILA_CABECERA_FIJA = 56;
const TAMANO_ATRAS = 44;
const TAMANO_PUNTO = 8;
const t = textos.detalleBarberia;

type Pestana = keyof typeof t.pestanas;
const PESTANAS = (Object.keys(t.pestanas) as Pestana[]).map((clave) => ({
  clave,
  etiqueta: t.pestanas[clave],
}));

export default function DetalleBarberia() {
  return (
    <TransicionDetalleBarberia>
      <EstadoDetalle />
    </TransicionDetalleBarberia>
  );
}

function EstadoDetalle() {
  const parametros = useLocalSearchParams<{ id: string; aviso?: string }>();
  const id = String(parametros.id);
  const { width: ancho, height: alto } = useWindowDimensions();
  const altoPortada = Math.round(Math.max(200, Math.min(300, ancho * 0.67, alto * 0.36)));
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const pedirCuenta = usePedirCuenta();
  const detalle = useBarberia(id);
  const servicios = useServiciosBarberia(id);
  const barberos = useBarberosBarberia(id);
  const consultas = [detalle, servicios, barberos];
  const noEncontrada = consultas.some(
    (c) => c.error instanceof ErrorApi && c.error.codigo === 'NO_ENCONTRADO',
  );
  // Error de pantalla completa solo si esa consulta no tiene datos; si falla un refresco, se avisa
  // sobre el contenido que ya se ve.
  const fallida = consultas.find((c) => c.isError && c.data === undefined);
  const refrescoFallido = consultas.find((c) => c.isError && c.data !== undefined);

  const volver = () => (router.canGoBack() ? router.back() : router.replace('/explorar'));
  const reintentar = () => {
    void reintentarConRed(() =>
      Promise.all(consultas.filter((c) => c.isError).map((c) => c.refetch())),
    );
  };
  // El círculo de deslizar solo sale cuando la persona desliza; las recargas de fondo no lo muestran (D-122).
  const { refrescando, alRefrescar } = useRefrescoManual(() =>
    reintentarConRed(() => Promise.all(consultas.map((c) => c.refetch()))),
  );

  // BUS-10 (T3.7, D-122): «Reservar» sin servicio elegido abre el paso 1; con un servicio elegido en la
  // lista abre directo el paso 2 con él (tocar un servicio solo lo marca).
  const reservar = () => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(rutaPaso('servicio', { barberiaId: id, servicioId: null, barberoId: null }));
  };
  const reservarServicio = (servicioId: string) => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(
      rutaPaso('barbero', {
        barberiaId: id,
        servicioId,
        barberoId: null,
        sinPasoServicio: true,
      }),
    );
  };
  // D-123: con barbero elegido y sin servicio abre el paso Servicio con solo los servicios de ese barbero
  // (modo D-109); con servicio y barbero va directo a Fecha y hora sin paso Servicio.
  const reservarBarbero = (barberoId: string) => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(
      rutaPaso('servicio', {
        barberiaId: id,
        servicioId: null,
        barberoId,
        barberoFijo: true,
      }),
    );
  };
  const reservarServicioBarbero = (servicioId: string, barberoId: string) => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(
      rutaPaso('fecha-hora', {
        barberiaId: id,
        servicioId,
        barberoId,
        sinPasoServicio: true,
      }),
    );
  };
  // D-124: «Reservar ese turno» abre Fecha y hora con el día y la hora del primer turno; `desdeTurno` hace
  // que esa pantalla compruebe la hora con la disponibilidad real antes de dejar continuar.
  const reservarTurno = (
    servicioId: string,
    barberoId: string | null,
    iniciaEn: string,
    fecha: string,
  ) => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(
      rutaPaso('fecha-hora', {
        barberiaId: id,
        servicioId,
        barberoId,
        sinPasoServicio: true,
        fecha,
        iniciaEn,
        desdeTurno: true,
      }),
    );
  };
  const reservarResena = (resena: Resena) => {
    if (pedirCuenta('reservar')) return;
    if (!enLinea) return;
    router.push(
      rutaPaso('fecha-hora', {
        barberiaId: id,
        servicioId: resena.servicio.id,
        barberoId: resena.barbero.id,
        sinPasoServicio: true,
        desdeResena: true,
      }),
    );
  };
  const abrirAsesor = () => {
    if (pedirCuenta('asesor')) return;
    if (!enLinea) return;
    router.push({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
  };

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

  if (noEncontrada) {
    return marco(
      <Entrada>
        <EstadoVacio
          icono="tienda"
          titulo={t.noDisponibleTitulo}
          mensaje={t.noDisponible}
          etiquetaAccion={textos.volver}
          alAccionar={volver}
          tipoAccion="secundario"
          testID="barberia-no-disponible"
        />
      </Entrada>,
    );
  }

  if (fallida) {
    return marco(
      <EstadoError
        mensaje={mensajeDeError(fallida.error)}
        etiquetaReintentar={t.reintentar}
        cargando={consultas.some((c) => c.isFetching)}
        alReintentar={reintentar}
        testID="error-detalle"
        testIDReintentar="boton-reintentar"
      />,
    );
  }

  if (!detalle.data || !servicios.data || !barberos.data) {
    return <EsqueletoDetalle altoPortada={altoPortada} alVolver={volver} />;
  }

  // Sin servicios activos la API manda "0.00": no es un precio, se usa el mínimo cargado o nada.
  const precioApi = Number(detalle.data.precioDesde) > 0 ? detalle.data.precioDesde : null;
  const desde = precioApi ?? precioMinimo(servicios.data);

  return (
    <PantallaDetalle
      barberia={detalle.data}
      altoPortada={altoPortada}
      servicios={servicios.data}
      barberos={barberos.data}
      desde={desde}
      enLinea={enLinea}
      refrescando={refrescando}
      alRefrescar={alRefrescar}
      aviso={
        <>
          <BandaSinConexion actualizadoEn={detalle.dataUpdatedAt} zona={detalle.data.zonaHoraria} />
          {parametros.aviso === 'barbero-no-disponible' &&
          detalle.data.visibleParaClientes &&
          detalle.data.publicada !== false &&
          detalle.data.activo !== false ? (
            <Aviso
              tipo="informacion"
              mensaje={textos.perfilBarberoReserva.yaNoAtiende}
              testID="aviso-barbero-no-disponible"
            />
          ) : null}
          {refrescoFallido && enLinea ? (
            <Aviso mensaje={mensajeDeError(refrescoFallido.error)} testID="error-refresco" />
          ) : null}
        </>
      }
      alVolver={volver}
      alReservar={reservar}
      alReservarServicio={reservarServicio}
      alReservarBarbero={reservarBarbero}
      alReservarServicioBarbero={reservarServicioBarbero}
      alReservarTurno={reservarTurno}
      alReservarResena={reservarResena}
      alAbrirAsesor={abrirAsesor}
      alVerTrabajos={(barbero) =>
        router.push({
          pathname: '/(cliente)/barberias/[id]/barberos/[perfilId]/trabajos',
          params: { id, perfilId: barbero.id, nombre: barbero.nombreVisible },
        })
      }
    />
  );
}

interface PropiedadesPantallaDetalle {
  barberia: Detalle;
  altoPortada: number;
  servicios: ServicioBarberia[];
  barberos: BarberoBarberia[];
  desde: string | null;
  enLinea: boolean;
  refrescando: boolean;
  alRefrescar: () => void;
  aviso: ReactNode;
  alVolver: () => void;
  alReservar: () => void;
  alReservarServicio: (servicioId: string) => void;
  alReservarBarbero: (barberoId: string) => void;
  alReservarServicioBarbero: (servicioId: string, barberoId: string) => void;
  alReservarTurno: (
    servicioId: string,
    barberoId: string | null,
    iniciaEn: string,
    fecha: string,
  ) => void;
  alReservarResena: (resena: Resena) => void;
  alAbrirAsesor: () => void;
  alVerTrabajos: (barbero: BarberoBarberia) => void;
}

function PantallaDetalle({
  barberia,
  altoPortada,
  servicios,
  barberos,
  desde,
  enLinea,
  refrescando,
  alRefrescar,
  aviso,
  alVolver,
  alReservar,
  alReservarServicio,
  alReservarBarbero,
  alReservarServicioBarbero,
  alReservarTurno,
  alReservarResena,
  alAbrirAsesor,
  alVerTrabajos,
}: PropiedadesPantallaDetalle) {
  const { colores, modo } = useTema();
  const margenes = useSafeAreaInsets();
  const enfocada = useIsFocused();
  const favorita = useAlternarFavorita();
  const pedirCuenta = usePedirCuenta();
  const [pestana, setPestana] = useState<Pestana>('servicios');
  const [resenaElegidaId, setResenaElegidaId] = useState<string | null>(null);
  // Servicio marcado en la lista (D-122): vive aquí para conservarse al cambiar de pestaña y al volver
  // desde elegir barbero.
  const [servicioElegidoId, setServicioElegidoId] = useState<string | null>(null);
  // Barbero marcado en la pestaña Barberos (D-123): se conserva igual que el servicio.
  const [barberoElegidoId, setBarberoElegidoId] = useState<string | null>(null);
  const consultaResenas = useResenasBarberia(barberia.id, pestana === 'resenas');
  const resenas = consultaResenas.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const resenaElegida =
    enfocada && pestana === 'resenas' && barberia.visibleParaClientes
      ? resenas.find((resena) => resena.id === resenaElegidaId)
      : undefined;
  const servicioElegido = servicios.find((servicio) => servicio.id === resenaElegida?.servicio.id);
  const corteElegido =
    resenaElegida && servicioElegido
      ? {
          resena: resenaElegida,
          nombre: t.corteResena(servicioElegido.nombre, resenaElegida.barbero.nombreVisible),
          precio: t.precio(servicioElegido.precio),
        }
      : null;
  // Prioridad de la barra: corte elegido en Reseñas, servicio y barbero, solo servicio, solo barbero y
  // «Desde $X».
  const servicioMarcado = barberia.visibleParaClientes
    ? servicios.find((servicio) => servicio.id === servicioElegidoId)
    : undefined;
  const barberoMarcado = barberia.visibleParaClientes
    ? barberos.find((barbero) => barbero.id === barberoElegidoId)
    : undefined;
  const corteConBarbero =
    servicioMarcado && barberoMarcado
      ? {
          nombre: t.corteResena(servicioMarcado.nombre, barberoMarcado.nombreVisible),
          precio: t.precio(servicioMarcado.precio),
        }
      : null;
  const turnos = useTurnosBarberos({
    barberiaId: barberia.id,
    servicioId: servicioMarcado?.id ?? null,
    // La pestaña Horario usa la misma consulta (D-124).
    habilitado: (pestana === 'barberos' || pestana === 'horario') && barberia.visibleParaClientes,
    enfocada,
    zona: barberia.zonaHoraria,
  });
  // Con barbero marcado, el suyo; sin barbero, el más temprano de todos.
  const primerTurno = turnos.primerTurno(barberoMarcado?.id ?? null);
  // La barra de la pestaña Horario ofrece reservar ese turno solo con servicio marcado y turno conocido.
  const barraTurno =
    pestana === 'horario' && !corteElegido && servicioMarcado && primerTurno.tipo === 'turno'
      ? {
          servicio: servicioMarcado,
          nombre: corteConBarbero?.nombre ?? servicioMarcado.nombre,
          turno: primerTurno,
        }
      : null;
  const idSeleccionBarra = corteElegido
    ? `corte:${corteElegido.resena.id}`
    : barraTurno
      ? `turno:${barraTurno.servicio.id}:${barberoMarcado?.id ?? ''}:${barraTurno.turno.iso}`
      : corteConBarbero && servicioMarcado && barberoMarcado
        ? `servicio-barbero:${servicioMarcado.id}:${barberoMarcado.id}`
        : servicioMarcado
          ? `servicio:${servicioMarcado.id}`
          : barberoMarcado
            ? `barbero:${barberoMarcado.id}`
            : null;
  const anuncioBarra = corteElegido
    ? t.anuncioReservaResena(corteElegido.nombre, corteElegido.precio)
    : barraTurno
      ? t.anuncioReservaTurno(barraTurno.nombre, barraTurno.turno.etiqueta)
      : corteConBarbero
        ? t.anuncioReservaServicio(corteConBarbero.nombre, corteConBarbero.precio)
        : servicioMarcado
          ? t.anuncioReservaServicio(servicioMarcado.nombre, t.precio(servicioMarcado.precio))
          : barberoMarcado
            ? t.anuncioReservaBarbero(barberoMarcado.nombreVisible)
            : t.anuncioReservaNormal(desde ? t.precio(desde) : undefined);
  const seleccionAnterior = useRef<string | null>(null);
  // Al quitar al barbero porque no ofrece el servicio nuevo se anuncia todo junto, una sola vez.
  const anuncioPropio = useRef(false);
  const refrescar = () => {
    alRefrescar();
    void turnos.refrescar();
  };

  useEffect(() => {
    if (enfocada) return () => setResenaElegidaId(null);
  }, [enfocada]);

  useEffect(() => {
    const cambio = seleccionAnterior.current !== idSeleccionBarra;
    seleccionAnterior.current = idSeleccionBarra;
    if (!cambio) return;
    if (anuncioPropio.current) {
      anuncioPropio.current = false;
      return;
    }
    if (enfocada) AccessibilityInfo.announceForAccessibility(anuncioBarra);
  }, [anuncioBarra, enfocada, idSeleccionBarra]);

  // Si el servicio elegido deja de existir tras una recarga, la selección se descarta.
  const existeServicioElegido = servicios.some((servicio) => servicio.id === servicioElegidoId);
  if (servicioElegidoId && !existeServicioElegido) setServicioElegidoId(null);
  // Lo mismo con el barbero, y si tras una recarga ya no ofrece el servicio marcado.
  const existeBarberoElegido = barberos.some((barbero) => barbero.id === barberoElegidoId);
  if (barberoElegidoId && !existeBarberoElegido) setBarberoElegidoId(null);
  if (barberoMarcado && servicioMarcado && !barberoMarcado.servicios.includes(servicioMarcado.id)) {
    setBarberoElegidoId(null);
  }

  const elegirPestana = (siguiente: Pestana) => {
    if (siguiente !== 'resenas') setResenaElegidaId(null);
    setPestana(siguiente);
  };
  // La fila ya da el toque háptico (FilaPresionable): aquí no se repite.
  const elegirServicio = (id: string) => {
    const siguiente = servicioElegidoId === id ? null : id;
    setServicioElegidoId(siguiente);
    const nuevo = siguiente ? servicios.find((servicio) => servicio.id === siguiente) : undefined;
    // D-123: un barbero marcado que no ofrece el servicio nuevo se desmarca y se anuncia.
    if (nuevo && barberoMarcado && !barberoMarcado.servicios.includes(nuevo.id)) {
      setBarberoElegidoId(null);
      anuncioPropio.current = true;
      AccessibilityInfo.announceForAccessibility(
        `${t.anuncioBarberoQuitado(barberoMarcado.nombreVisible, nuevo.nombre)} ${t.anuncioReservaServicio(nuevo.nombre, t.precio(nuevo.precio))}`,
      );
    }
  };
  const elegirBarbero = (id: string) => {
    setBarberoElegidoId((actual) => (actual === id ? null : id));
  };
  const elegirResena = (id: string) => {
    haptica.toque();
    setResenaElegidaId((actual) => (actual === id ? null : id));
  };
  const reducir = useReducedMotion();
  const scrollY = useSharedValue(0);
  const alturaPortada = useSharedValue(altoPortada);
  const yPestanas = useSharedValue(Number.POSITIVE_INFINITY);
  const [cabeceras, setCabeceras] = useState(0);

  const altoCabeceraCompacta = margenes.top + ALTO_FILA_CABECERA_FIJA;
  const alDesplazar = useAnimatedScrollHandler((evento) => {
    scrollY.set(evento.contentOffset.y);
  });
  useAnimatedReaction(
    () =>
      scrollY.get() >= alturaPortada.get()
        ? scrollY.get() >= alturaPortada.get() + yPestanas.get() - altoCabeceraCompacta
          ? 2
          : 1
        : 0,
    (visible, previo) => {
      if (visible !== previo) scheduleOnRN(setCabeceras, visible);
    },
  );

  const alMedirPortada = (evento: LayoutChangeEvent) =>
    alturaPortada.set(evento.nativeEvent.layout.height);

  const alMedirPestanas = (evento: LayoutChangeEvent) => yPestanas.set(evento.nativeEvent.layout.y);

  const alternarFavorita = () => {
    if (pedirCuenta('favoritas')) return;
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      {enfocada ? (
        <StatusBar
          style={modo === 'oscuro' || (cabeceras === 0 && barberia.urlPortada) ? 'light' : 'dark'}
        />
      ) : null}
      <Animated.ScrollView
        testID="detalle-barberia"
        onScroll={alDesplazar}
        style={estilos.pantalla}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={refrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
            progressViewOffset={margenes.top}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          !barberia.visibleParaClientes && { paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      >
        <Contenido
          barberia={barberia}
          servicios={servicios}
          barberos={barberos}
          pestana={pestana}
          alElegirPestana={elegirPestana}
          consultaResenas={consultaResenas}
          resenas={resenas}
          idResenaElegida={corteElegido?.resena.id ?? null}
          alElegirResena={elegirResena}
          idServicioElegido={servicioElegidoId}
          alElegirServicio={elegirServicio}
          servicioMarcado={servicioMarcado}
          idBarberoElegido={barberoMarcado?.id ?? null}
          alElegirBarbero={elegirBarbero}
          estadoTurno={turnos.estadoDe}
          primerTurno={primerTurno}
          alMedirPestanas={alMedirPestanas}
          altoPortada={altoPortada}
          alMedirPortada={alMedirPortada}
          alAlternarFavorita={alternarFavorita}
          errorFavorita={favorita.isError ? favorita.error : null}
          aviso={aviso}
          alVolver={alVolver}
          alAbrirAsesor={alAbrirAsesor}
          alVerTrabajos={alVerTrabajos}
        />
      </Animated.ScrollView>
      {cabeceras > 0 ? (
        <Animated.View
          entering={reducir ? undefined : FadeIn.duration(movimiento.duracionRapida)}
          exiting={reducir ? undefined : FadeOut.duration(movimiento.duracionRapida)}
          style={[
            estilos.cabeceraFija,
            {
              backgroundColor: colores.colorSuperficie,
              borderBottomColor: colores.colorBorde,
              paddingTop: margenes.top + espacios.espacio2,
            },
          ]}
          testID="cabecera-fija-barberia"
        >
          <View style={estilos.filaCabeceraFija}>
            <BotonAtras alPresionar={alVolver} testID="boton-volver-fijo" />
            <Text
              numberOfLines={1}
              style={[
                tipografia.tituloTarjeta,
                estilos.tituloCabeceraFija,
                { color: colores.colorTinta },
              ]}
            >
              {barberia.nombre}
            </Text>
            <BotonFavorita
              esFavorita={barberia.esFavorita}
              alAlternar={alternarFavorita}
              testID="boton-favorita-fijo"
            />
          </View>
          {cabeceras > 1 ? (
            <View style={estilos.pestanasFijas} testID="pestanas-fijas-barberia">
              <Segmentado
                opciones={PESTANAS}
                activa={pestana}
                alElegir={elegirPestana}
                testID="pestanas-fijas"
              />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {barberia.visibleParaClientes ? (
        <BarraInferior
          compacta
          testID="barra-reserva-barberia"
          etiqueta={
            corteElegido?.nombre ??
            barraTurno?.nombre ??
            corteConBarbero?.nombre ??
            servicioMarcado?.nombre ??
            (barberoMarcado ? t.con : desde ? t.desde : undefined)
          }
          valor={
            corteElegido?.precio ??
            barraTurno?.turno.etiqueta ??
            corteConBarbero?.precio ??
            (servicioMarcado
              ? t.precio(servicioMarcado.precio)
              : barberoMarcado
                ? barberoMarcado.nombreVisible
                : desde
                  ? t.precio(desde)
                  : undefined)
          }
          lineasEtiqueta={corteElegido || servicioMarcado ? 2 : undefined}
          nota={!enLinea ? <NotaSinConexion /> : undefined}
        >
          <Boton
            etiqueta={
              corteElegido ? t.reservarEsteCorte : barraTurno ? t.reservarEseTurno : t.reservar
            }
            deshabilitado={!enLinea}
            alPresionar={
              corteElegido
                ? () => alReservarResena(corteElegido.resena)
                : barraTurno
                  ? () =>
                      alReservarTurno(
                        barraTurno.servicio.id,
                        barberoMarcado?.id ?? null,
                        barraTurno.turno.iso,
                        fechaLocal(new Date(barraTurno.turno.iso), barberia.zonaHoraria),
                      )
                  : servicioMarcado && barberoMarcado
                    ? () => alReservarServicioBarbero(servicioMarcado.id, barberoMarcado.id)
                    : servicioMarcado
                      ? () => alReservarServicio(servicioMarcado.id)
                      : barberoMarcado
                        ? () => alReservarBarbero(barberoMarcado.id)
                        : alReservar
            }
            testID="boton-reservar"
          />
        </BarraInferior>
      ) : null}
    </View>
  );
}

function precioMinimo(servicios: ServicioBarberia[]): string | null {
  let minimo: ServicioBarberia | null = null;
  for (const servicio of servicios) {
    if (!minimo || Number(servicio.precio) < Number(minimo.precio)) minimo = servicio;
  }
  return minimo?.precio ?? null;
}

function BotonAtras({
  alPresionar,
  flotante = false,
  testID = 'boton-volver',
}: {
  alPresionar: () => void;
  flotante?: boolean;
  testID?: string;
}) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      testID={testID}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[
        estilos.atras,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        flotante && [
          estilos.atrasFlotante,
          { top: margenes.top + espacios.espacio2, left: margenes.left + espacios.espacio5 },
        ],
      ]}
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
  );
}

interface PropiedadesContenido {
  barberia: Detalle;
  servicios: ServicioBarberia[];
  barberos: BarberoBarberia[];
  pestana: Pestana;
  alElegirPestana: (pestana: Pestana) => void;
  consultaResenas: ReturnType<typeof useResenasBarberia>;
  resenas: Resena[];
  idResenaElegida: string | null;
  alElegirResena: (id: string) => void;
  idServicioElegido: string | null;
  alElegirServicio: (id: string) => void;
  // Servicio marcado (nulo con la barbería pausada): los barberos que no lo ofrecen salen atenuados.
  servicioMarcado: ServicioBarberia | undefined;
  idBarberoElegido: string | null;
  alElegirBarbero: (id: string) => void;
  estadoTurno: (barberoId: string) => TurnoBarbero;
  primerTurno: PrimerTurno;
  alMedirPestanas: (evento: LayoutChangeEvent) => void;
  altoPortada: number;
  alMedirPortada: (evento: LayoutChangeEvent) => void;
  alAlternarFavorita: () => void;
  errorFavorita: unknown;
  aviso: ReactNode;
  alVolver: () => void;
  alAbrirAsesor: () => void;
  alVerTrabajos: (barbero: BarberoBarberia) => void;
}

function Contenido({
  barberia,
  servicios,
  barberos,
  pestana,
  alElegirPestana,
  consultaResenas,
  resenas,
  idResenaElegida,
  alElegirResena,
  idServicioElegido,
  alElegirServicio,
  servicioMarcado,
  idBarberoElegido,
  alElegirBarbero,
  estadoTurno,
  primerTurno,
  alMedirPestanas,
  altoPortada,
  alMedirPortada,
  alAlternarFavorita,
  errorFavorita,
  aviso,
  alVolver,
  alAbrirAsesor,
  alVerTrabajos,
}: PropiedadesContenido) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const foto = barberia.urlPortada;
  const oscuro = paleta.oscuro;
  const { fontScale } = useWindowDimensions();
  const tipoTitulo = fontScale > 1.3 ? tipografia.tituloDetalle : tipografia.nombrePortada;
  const nombresServicios = new Map(servicios.map((s) => [s.id, s.nombre]));
  const serviciosConFoto = algunServicioConFoto(servicios);
  const pausada = !barberia.visibleParaClientes;
  const resenaSeleccionable = (resena: Resena) =>
    !pausada && nombresServicios.has(resena.servicio.id);
  const estado = estadoAperturaBarberia(barberia);
  const avisoPausada = pausada
    ? barberia.fechaRegresoEn
      ? t.cerradaTemporalmenteRegreso(diaMesLocal(barberia.fechaRegresoEn, barberia.zonaHoraria))
      : t.cerradaTemporalmenteMensaje
    : null;
  const [errorEnlace, setErrorEnlace] = useState<string | null>(null);
  const intentoEnlace = useRef(0);
  const abrirUrl = async (url: string, mensaje: string) => {
    const intento = ++intentoEnlace.current;
    setErrorEnlace(null);
    try {
      await Linking.openURL(url);
    } catch {
      if (intentoEnlace.current === intento) setErrorEnlace(mensaje);
    }
  };
  // "Cómo llegar": Google Maps con las coordenadas, o con la dirección si no hay (D-58).
  const comoLlegar = () => void abrirUrl(urlComoLlegar(barberia), t.sinApp);
  const whatsapp = urlWhatsappContacto(barberia.telefono);
  const trabajosRecientes = (() => {
    const vistos = new Set<string>();
    const lista: { id: string; url: string; barbero: BarberoBarberia }[] = [];
    for (const barbero of barberos) {
      for (const foto of barbero.miniaturasPortafolio ?? []) {
        if (vistos.has(foto.id)) continue;
        vistos.add(foto.id);
        lista.push({ id: foto.id, url: foto.url, barbero });
        if (lista.length >= 10) return lista;
      }
    }
    return lista;
  })();
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  const metaResenas = consultaResenas.data?.pages[0]?.meta;
  const promedioResumen = formatearPromedioCorto(
    metaResenas?.promedio ?? barberia.calificacionPromedio,
  );
  const totalResumen = metaResenas?.totalResenas ?? barberia.totalResenas;

  return (
    <>
      <View
        onLayout={alMedirPortada}
        testID="marco-portada-barberia"
        style={[
          estilos.portada,
          {
            minHeight: altoPortada,
            paddingTop: margenes.top + TAMANO_ATRAS + espacios.espacio5,
            backgroundColor: foto ? oscuro.colorFondo : colores.colorSuperficie,
          },
        ]}
      >
        {foto ? (
          <>
            <Image
              accessible={false}
              source={{ uri: urlArchivo(foto) }}
              cachePolicy="disk"
              contentFit="cover"
              style={StyleSheet.absoluteFill}
              testID="portada-barberia"
            />
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width="100%" height="100%" accessible={false}>
                <Defs>
                  <LinearGradient
                    id="velo-portada-superior"
                    gradientUnits="userSpaceOnUse"
                    x1={0}
                    y1={margenes.top}
                    x2={0}
                    y2={margenes.top + espacios.espacio7}
                  >
                    <Stop offset="0" stopColor={oscuro.colorVelo} stopOpacity={0.62} />
                    <Stop offset="1" stopColor={oscuro.colorVelo} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#velo-portada-superior)" />
              </Svg>
            </View>
          </>
        ) : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.marcaPortada]}>
            <PortadaVacia alto={altoPortada} nombre={barberia.nombre} />
          </View>
        )}
        <View
          style={[
            estilos.tituloPortada,
            {
              paddingLeft: margenes.left + espacios.espacio5,
              paddingRight: margenes.right + espacios.espacio5,
            },
          ]}
        >
          {foto ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.veloTitulo]}>
              <Svg width="100%" height="100%" accessible={false}>
                <Defs>
                  <LinearGradient
                    id="velo-titulo-barberia"
                    gradientUnits="userSpaceOnUse"
                    x1={0}
                    y1={0}
                    x2={0}
                    y2={espacios.espacio6}
                  >
                    <Stop offset="0" stopColor={oscuro.colorVelo} stopOpacity={0} />
                    <Stop offset="1" stopColor={oscuro.colorVelo} stopOpacity={0.78} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#velo-titulo-barberia)" />
              </Svg>
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            style={[tipoTitulo, { color: foto ? oscuro.colorTinta : colores.colorTinta }]}
          >
            {barberia.nombre}
          </Text>
        </View>
        <BotonAtras alPresionar={alVolver} flotante />
        <BotonFavorita
          flotante
          esFavorita={barberia.esFavorita}
          alAlternar={alAlternarFavorita}
          testID="boton-favorita"
        />
      </View>

      <View
        style={[
          estilos.cuerpo,
          {
            paddingLeft: margenes.left + espacios.espacio5,
            paddingRight: margenes.right + espacios.espacio5,
          },
        ]}
      >
        {aviso}
        {avisoPausada ? (
          <Aviso tipo="espera" mensaje={avisoPausada} testID="aviso-barberia-pausada" />
        ) : null}
        {errorFavorita ? (
          <Aviso
            mensaje={mensajeDeError(errorFavorita, {
              NO_ENCONTRADO: textos.explorar.errorFavorita,
            })}
            testID="aviso-favorita"
          />
        ) : null}
        <Entrada indice={0}>
          <View style={estilos.datos}>
            <View style={estilos.filaEstado}>
              <View style={estilos.estadoBarberia}>
                <View
                  style={[
                    estilos.punto,
                    {
                      backgroundColor:
                        !pausada && barberia.abierta
                          ? colores.colorExito
                          : colores.colorTextoSecundario,
                    },
                  ]}
                />
                <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
                  {estado}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  calificacion.esNueva
                    ? t.nueva
                    : t.etiquetaCalificacion(
                        calificacion.promedioCorto ?? '0.0',
                        barberia.totalResenas,
                      )
                }
                onPress={() => {
                  haptica.toque();
                  alElegirPestana('resenas');
                }}
                testID="calificacion-barberia-detalle"
                style={({ pressed }) => [estilos.botonCalificacion, pressed && estilos.presionado]}
              >
                {!calificacion.esNueva ? (
                  <Icono
                    nombre="estrella"
                    color={colores.colorAcentoTexto}
                    relleno={colores.colorAcentoTexto}
                    tamano={16}
                  />
                ) : null}
                <Text
                  style={[
                    tipografia.ayudaFuerte,
                    estilos.cifra,
                    {
                      color: calificacion.esNueva
                        ? colores.colorTextoSecundario
                        : colores.colorTinta,
                    },
                  ]}
                >
                  {calificacion.esNueva
                    ? calificacion.texto
                    : `${calificacion.promedioCorto} (${barberia.totalResenas})`}
                </Text>
              </Pressable>
            </View>
            <View style={estilos.meta}>
              <Icono nombre="ubicacion" color={colores.colorTextoSecundario} tamano={16} />
              <Text
                style={[
                  tipografia.detalle,
                  estilos.metaTexto,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {barberia.direccion}
              </Text>
            </View>
            <View style={estilos.accionesRapidas}>
              <AccionChica
                etiqueta={t.comoLlegar}
                alPresionar={comoLlegar}
                testID="boton-como-llegar"
              />
              {whatsapp ? (
                <BotonWhatsapp
                  etiqueta={t.whatsapp}
                  alPresionar={() => void abrirUrl(whatsapp, t.sinWhatsapp)}
                  testID="boton-whatsapp-detalle"
                />
              ) : null}
            </View>
            {errorEnlace ? (
              <Aviso tipo="informacion" mensaje={errorEnlace} testID="aviso-sin-app" />
            ) : null}
            <EnlacesRedesSociales redes={[barberia.redesSociales]} variante="detalle-barberia" />
            {barberia.descripcion ? <DescripcionBarberia texto={barberia.descripcion} /> : null}
          </View>
        </Entrada>

        {trabajosRecientes.length > 0 ? (
          <Entrada indice={1}>
            <View style={estilos.trabajos} testID="tira-trabajos-barberia">
              <Text
                accessibilityRole="header"
                style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
              >
                {t.trabajosTitulo}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={estilos.tiraTrabajos}
              >
                {trabajosRecientes.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={item.barbero.nombreVisible}
                    onPress={() => {
                      haptica.toque();
                      alVerTrabajos(item.barbero);
                    }}
                    testID={`trabajo-barberia-${item.id}`}
                    style={({ pressed }) => [pressed && estilos.presionado]}
                  >
                    <Image
                      accessible={false}
                      source={{ uri: urlArchivo(item.url) }}
                      cachePolicy="disk"
                      contentFit="cover"
                      style={[
                        estilos.fotoTrabajo,
                        {
                          backgroundColor: colores.colorSuperficie,
                          borderColor: colores.colorBorde,
                        },
                      ]}
                    />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </Entrada>
        ) : null}

        <View onLayout={alMedirPestanas}>
          <Entrada indice={1}>
            <Segmentado
              opciones={PESTANAS}
              activa={pestana}
              alElegir={alElegirPestana}
              testID="pestanas"
            />
          </Entrada>
        </View>

        {/* La clave hace que el contenido de cada pestaña entre de nuevo (D-26). */}
        <Entrada key={pestana} indice={2}>
          {pestana === 'servicios' ? (
            <View style={{ gap: espacios.espacio3 }} testID="seccion-servicios">
              {servicios.length === 0 ? (
                <Vacio texto={t.sinServicios} />
              ) : (
                servicios.map((servicio) => (
                  <FilaServicio
                    key={servicio.id}
                    servicio={servicio}
                    conFoto={serviciosConFoto}
                    pista={pausada ? undefined : t.pistaServicio}
                    seleccionada={pausada ? undefined : idServicioElegido === servicio.id}
                    alPresionar={pausada ? undefined : () => alElegirServicio(servicio.id)}
                  />
                ))
              )}
              {!pausada ? <TarjetaAsesor origen="barberia" alAbrir={alAbrirAsesor} /> : null}
            </View>
          ) : pestana === 'barberos' ? (
            <View style={{ gap: espacios.espacio3 }} testID="seccion-barberos">
              {barberos.length === 0 ? (
                <Vacio texto={t.sinBarberos} />
              ) : (
                barberos.map((barbero) => (
                  <FilaBarbero
                    key={barbero.id}
                    barbero={barbero}
                    turno={pausada ? undefined : estadoTurno(barbero.id)}
                    elegido={idBarberoElegido === barbero.id}
                    noOfrece={
                      servicioMarcado && !barbero.servicios.includes(servicioMarcado.id)
                        ? servicioMarcado.nombre
                        : null
                    }
                    pista={pausada ? undefined : t.pistaBarbero}
                    alElegir={pausada ? undefined : () => alElegirBarbero(barbero.id)}
                    alVerTrabajos={() => alVerTrabajos(barbero)}
                  />
                ))
              )}
            </View>
          ) : pestana === 'resenas' ? (
            <View style={estilos.resenas} testID="seccion-resenas">
              {totalResumen > 0 ? (
                <Tarjeta relleno="ninguno" estilo={estilos.resumenResenas} testID="resumen-resenas">
                  <Icono
                    nombre="estrella"
                    color={colores.colorAcentoTexto}
                    relleno={colores.colorAcentoTexto}
                    tamano={18}
                  />
                  <Text
                    style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTinta }]}
                  >
                    {t.resumenResenas(promedioResumen, totalResumen)}
                  </Text>
                </Tarjeta>
              ) : null}
              {consultaResenas.isPending ? (
                <View
                  accessibilityLabel={t.cargandoResenas}
                  accessibilityRole="progressbar"
                  style={estilos.resenas}
                  testID="esqueleto-resenas"
                >
                  <Esqueleto alto={84} radio={radios.radioTarjeta} />
                  <Esqueleto alto={84} radio={radios.radioTarjeta} />
                </View>
              ) : consultaResenas.isError && resenas.length === 0 ? (
                <EstadoError
                  mensaje={mensajeDeError(consultaResenas.error)}
                  etiquetaReintentar={t.reintentar}
                  cargando={consultaResenas.isFetching}
                  alReintentar={() => void consultaResenas.refetch()}
                  testID="error-resenas"
                  testIDReintentar="boton-reintentar-resenas"
                />
              ) : resenas.length === 0 ? (
                <Vacio texto={t.sinResenas} />
              ) : (
                <>
                  {resenas.some(resenaSeleccionable) ? (
                    <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                      {t.guiaElegirResena}
                    </Text>
                  ) : null}
                  <Lista>
                    {resenas.map((resena) => (
                      <Separada key={resena.id}>
                        <FilaResena
                          resena={resena}
                          seleccionada={idResenaElegida === resena.id}
                          alElegir={
                            resenaSeleccionable(resena)
                              ? () => alElegirResena(resena.id)
                              : undefined
                          }
                        />
                      </Separada>
                    ))}
                  </Lista>
                  {consultaResenas.hasNextPage ? (
                    <Boton
                      etiqueta={t.cargarMasResenas}
                      tipo="secundario"
                      cargando={consultaResenas.isFetchingNextPage}
                      alPresionar={() => void consultaResenas.fetchNextPage()}
                      testID="boton-cargar-mas-resenas"
                    />
                  ) : null}
                </>
              )}
            </View>
          ) : (
            <HorarioBarberia barberia={barberia} primerTurno={primerTurno} />
          )}
        </Entrada>
      </View>
    </>
  );
}

function AccionChica({
  etiqueta,
  alPresionar,
  testID,
}: {
  etiqueta: string;
  alPresionar: () => void;
  testID: string;
}) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      hitSlop={espacios.espacio1}
      testID={testID}
      style={({ pressed }) => [
        estilos.accionChica,
        {
          backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
          borderColor: colores.colorBorde,
        },
      ]}
    >
      <Icono nombre="ubicacion" color={colores.colorTinta} tamano={16} />
      <Text
        style={[tipografia.textoChicoFuerte, estilos.textoAccion, { color: colores.colorTinta }]}
      >
        {etiqueta}
      </Text>
    </Pressable>
  );
}

// WhatsApp: botón redondo de 44 a la derecha de «Cómo llegar», solo ícono (D-122).
function BotonWhatsapp({
  etiqueta,
  alPresionar,
  testID,
}: {
  etiqueta: string;
  alPresionar: () => void;
  testID: string;
}) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      testID={testID}
      style={({ pressed }) => [
        estilos.botonWhatsapp,
        {
          backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
          borderColor: colores.colorBorde,
        },
      ]}
    >
      <LogoWhatsapp color={colores.colorTinta} tamano={20} />
    </Pressable>
  );
}

const LINEAS_DESCRIPCION = 2;

// Descripción a 2 líneas con «Ver más». Las líneas reales se miden con una copia invisible del texto sin
// límite, con el mismo ancho y tipografía: `onTextLayout` sobre el texto con `numberOfLines` puede
// informar solo las líneas visibles según la plataforma. La copia se recalcula sola si cambian el
// texto, el ancho o el tamaño de letra (D-122).
function DescripcionBarberia({ texto }: { texto: string }) {
  const { colores } = useTema();
  const { fontScale } = useWindowDimensions();
  const [expandida, setExpandida] = useState(false);
  const [lineas, setLineas] = useState(0);
  const mostrarVerMas = lineas > LINEAS_DESCRIPCION;

  return (
    <View style={estilos.bloqueDescripcion}>
      <View style={estilos.marcoDescripcion}>
        <Text
          numberOfLines={expandida ? undefined : LINEAS_DESCRIPCION}
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="descripcion-barberia"
        >
          {texto}
        </Text>
        <Text
          key={`${fontScale}`}
          accessible={false}
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          onTextLayout={(evento) => setLineas(evento.nativeEvent.lines.length)}
          pointerEvents="none"
          style={[tipografia.cuerpo, estilos.medidaDescripcion]}
          testID="medida-descripcion"
        >
          {texto}
        </Text>
      </View>
      {mostrarVerMas ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandida }}
          onPress={() => setExpandida((actual) => !actual)}
          testID="boton-ver-mas-descripcion"
          style={estilos.verMas}
        >
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
            {expandida ? t.verMenos : t.verMas}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Lista({ testID, children }: { testID?: string; children: ReactNode }) {
  return <View testID={testID}>{children}</View>;
}

// Cada fila lleva su borde arriba (Figma 56:162).
function Separada({ children }: { children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View style={[estilos.separador, { borderTopColor: colores.colorBorde }]}>{children}</View>
  );
}

function Vacio({ texto }: { texto: string }) {
  const { colores } = useTema();
  return (
    <Text
      style={[tipografia.textoChico, estilos.filaSimple, { color: colores.colorTextoSecundario }]}
    >
      {texto}
    </Text>
  );
}

const ESTRELLAS = [1, 2, 3, 4, 5] as const;

function formatearFechaResena(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
}

function FilaResena({
  resena,
  seleccionada,
  alElegir,
}: {
  resena: Resena;
  seleccionada: boolean;
  alElegir?: () => void;
}) {
  const { colores, modo } = useTema();
  const reducir = useReducedMotion();
  const seleccion = coloresDeSeleccion(modo, colores);
  const invertida = seleccionada && modo === 'oscuro';
  const tinta = invertida ? seleccion.texto : colores.colorTinta;
  const secundario = invertida ? seleccion.texto : colores.colorTextoSecundario;
  const estrellaLlena = invertida ? seleccion.texto : colores.colorAcentoTexto;
  const estrellaVacia = invertida ? seleccion.texto : colores.colorBorde;
  const fecha = formatearFechaResena(resena.creadoEn);
  const testID = `resena-${resena.id}`;
  const contenido = (
    <>
      <View style={estilos.cabeceraResena}>
        <View style={estilos.autorResena}>
          <Text style={[tipografia.cuerpoFuerte, { color: tinta }]}>{resena.autor}</Text>
          {resena.esPropia ? (
            <View
              style={[
                estilos.etiquetaPropia,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorPrimario },
              ]}
              testID={`badge-tu-resena-${resena.id}`}
            >
              <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoPrimario }]}>
                {t.tuResena}
              </Text>
            </View>
          ) : null}
        </View>
        {fecha ? <Text style={[tipografia.ayuda, { color: secundario }]}>{fecha}</Text> : null}
      </View>
      <View
        accessibilityLabel={textos.resenar.estrellaEtiqueta(resena.calificacion)}
        style={estilos.filaEstrellas}
      >
        {ESTRELLAS.map((n) => (
          <Icono
            key={n}
            nombre="estrella"
            tamano={14}
            color={n <= resena.calificacion ? estrellaLlena : estrellaVacia}
            relleno={n <= resena.calificacion ? estrellaLlena : 'none'}
          />
        ))}
        <Text style={[tipografia.ayuda, estilos.servicioResena, { color: secundario }]}>
          {`${resena.servicio.nombre} · ${resena.barbero.nombreVisible}`}
        </Text>
      </View>
      {resena.comentario ? (
        <Text style={[tipografia.textoChico, { color: tinta }]}>{resena.comentario}</Text>
      ) : null}
    </>
  );

  if (!alElegir) {
    return (
      <View style={estilos.filaResena} testID={testID}>
        {contenido}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: seleccionada }}
      accessibilityLabel={t.etiquetaElegirResena(
        resena.autor,
        resena.calificacion,
        resena.servicio.nombre,
        resena.barbero.nombreVisible,
      )}
      accessibilityHint={resena.comentario ?? undefined}
      onPress={alElegir}
      style={({ pressed }) => [
        estilos.filaResena,
        seleccionada && { backgroundColor: seleccion.fondo },
        pressed && estilos.presionado,
      ]}
      testID={testID}
    >
      {seleccionada ? (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no"
          entering={reducir ? undefined : FadeIn.duration(movimiento.duracionRapida)}
          style={[StyleSheet.absoluteFill, estilos.bordeResena, { borderColor: seleccion.borde }]}
        />
      ) : null}
      {contenido}
    </Pressable>
  );
}

const DIAS_CIERRES_PROXIMOS = 30;

type Franja = {
  horario: { horaApertura: string; horaCierre: string };
  pausa: ReturnType<typeof pausaVisible>;
};

// Una fila de la tabla de la semana (D-124): `horas` son las líneas de la derecha y `etiqueta` lo que
// anuncia el lector de pantalla.
function FilaDiaHorario({
  testID,
  nombre,
  esHoy,
  etiqueta,
  apilada,
  children,
}: {
  testID: string;
  nombre: string;
  esHoy: boolean;
  etiqueta: string;
  apilada: boolean;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      testID={testID}
      style={[
        estilos.filaHorario,
        apilada && estilos.filaHorarioApilada,
        { borderLeftColor: esHoy ? colores.colorTinta : colores.colorSuperficie },
      ]}
    >
      <Text
        style={[
          esHoy ? tipografia.textoChicoFuerte : tipografia.textoChico,
          estilos.diaHorario,
          { color: colores.colorTinta },
        ]}
      >
        {nombre}
      </Text>
      <View style={estilos.horasHorario}>{children}</View>
    </View>
  );
}

// D-124: «Primer turno: mañana 09:00» sobre la tabla (punto verde), «Sin turnos en 7 días» (punto gris),
// un esqueleto pequeño mientras carga y nada si falla o la barbería está pausada.
function LineaPrimerTurno({ turno }: { turno: PrimerTurno }) {
  const { colores } = useTema();
  if (turno.tipo === 'oculto') return null;
  if (turno.tipo === 'cargando') {
    return (
      <View
        accessible
        accessibilityLabel={t.buscandoPrimerTurno}
        accessibilityRole="progressbar"
        style={estilos.esqueletoPrimerTurno}
        testID="esqueleto-primer-turno"
      >
        <Esqueleto ancho={180} alto={14} />
      </View>
    );
  }
  const hayTurno = turno.tipo === 'turno';
  const texto = hayTurno ? t.primerTurno(turno.etiqueta) : t.sinTurnos;
  return (
    <View
      accessible
      accessibilityLabel={texto}
      accessibilityLiveRegion="polite"
      style={estilos.primerTurno}
      testID="primer-turno"
    >
      <View
        testID="punto-primer-turno"
        style={[
          estilos.punto,
          { backgroundColor: hayTurno ? colores.colorExito : colores.colorTextoSecundario },
        ]}
      />
      <Text style={[tipografia.textoChicoFuerte, estilos.cifra, { color: colores.colorTinta }]}>
        {texto}
      </Text>
    </View>
  );
}

function HorarioBarberia({
  barberia,
  primerTurno,
}: {
  barberia: Detalle;
  primerTurno: PrimerTurno;
}) {
  const { colores } = useTema();
  const ahora = useAhoraVisible();
  const zona = barberia.zonaHoraria;
  const hoy = horarioDeHoy(barberia, ahora);
  const { grupos, pausaHabitual } = agruparHorarioSemanal(barberia.horarios, hoy.diaSemana);
  const { fontScale } = useWindowDimensions();
  const apilada = fontScale >= 1.3;
  const limiteCierres = sumarDias(hoy.fecha, DIAS_CIERRES_PROXIMOS);
  const cierres = new Set<string>();
  for (const cierre of barberia.cierres) {
    const inicio = new Date(cierre.iniciaEn);
    const fin = Date.parse(cierre.terminaEn);
    if (fin <= ahora.getTime() || fechaLocal(inicio, zona) > limiteCierres) continue;
    const desde = cuandoLocal(cierre.iniciaEn, zona).dia;
    // El final es exclusivo: si termina a medianoche, esa fecha ya queda fuera.
    const ultimo = new Date(fin - 1).toISOString();
    const hasta = cuandoLocal(ultimo, zona).dia;
    // La tabla ya muestra lo que solo afecta a hoy.
    if (fechaLocal(new Date(fin - 1), zona) <= hoy.fecha) continue;
    cierres.add(desde === hasta ? t.cierre(desde) : t.cierreVariosDias(desde, hasta));
  }

  const lineaHora = (clave: string, texto: string, atenuada = false) => (
    <Text
      key={clave}
      style={[
        tipografia.textoChico,
        estilos.cifra,
        estilos.horaHorario,
        { color: atenuada ? colores.colorTextoSecundario : colores.colorTinta },
      ]}
    >
      {texto}
    </Text>
  );

  const filas = grupos.map(({ dias, horarios, esHoy }) => {
    const primerDia = dias[0];
    const nombre = t.dias[primerDia] ?? '';
    const nombreGrupo = esHoy
      ? t.diaHoy(nombre)
      : dias.length > 1
        ? t.diasAgrupados(nombre, t.dias[dias.at(-1) ?? primerDia] ?? '')
        : nombre;
    const nombreAnunciado = esHoy ? t.etiquetaDiaHoy(nombre) : nombreGrupo;
    const testID = `horario-${primerDia}`;

    if (esHoy && hoy.detalle.tipo !== 'normal') {
      const { detalle } = hoy;
      if (detalle.tipo === 'tramos') {
        return (
          <FilaDiaHorario
            key={primerDia}
            testID={testID}
            nombre={nombreGrupo}
            esHoy
            apilada={apilada}
            etiqueta={[
              nombreAnunciado,
              ...detalle.tramos.map(([desde, hasta]) => t.etiquetaRango(desde, hasta)),
            ].join(', ')}
          >
            {detalle.tramos.map(([desde, hasta]) => lineaHora(desde, t.rango(desde, hasta)))}
          </FilaDiaHorario>
        );
      }
      const especial = detalle.tipo === 'cierre-especial';
      return (
        <FilaDiaHorario
          key={primerDia}
          testID={testID}
          nombre={nombreGrupo}
          esHoy
          apilada={apilada}
          etiqueta={[
            nombreAnunciado,
            especial ? t.etiquetaCierreEspecial : t.cerradoDia.toLowerCase(),
          ].join(', ')}
        >
          {lineaHora('cerrado', especial ? t.cierreEspecial : t.cerradoDia, true)}
        </FilaDiaHorario>
      );
    }

    const franjas: Franja[] = horarios.map((horario) => ({
      horario,
      pausa: pausaVisible(horario, pausaHabitual),
    }));
    const etiqueta =
      franjas.length === 0
        ? [nombreAnunciado, t.cerradoDia.toLowerCase()].join(', ')
        : [
            nombreAnunciado,
            ...franjas.map(({ horario, pausa }) => {
              const rango = t.etiquetaRango(
                horario.horaApertura,
                horario.horaCierre,
                pausa ?? undefined,
              );
              return pausa === null ? [rango, t.sinPausa].join(', ') : rango;
            }),
          ].join(', ');
    return (
      <FilaDiaHorario
        key={primerDia}
        testID={testID}
        nombre={nombreGrupo}
        esHoy={esHoy}
        apilada={apilada}
        etiqueta={etiqueta}
      >
        {franjas.length === 0
          ? lineaHora('cerrado', t.cerradoDia, true)
          : franjas.map(({ horario, pausa }) => (
              <View style={estilos.horasHorario} key={horario.horaApertura}>
                {lineaHora('rango', t.rango(horario.horaApertura, horario.horaCierre))}
                {pausa !== undefined
                  ? lineaHora('pausa', pausa === null ? t.sinPausa : t.pausa(...pausa), true)
                  : null}
              </View>
            ))}
      </FilaDiaHorario>
    );
  });

  return (
    <View style={estilos.horario} testID="seccion-horario">
      <LineaPrimerTurno turno={primerTurno} />
      <Tarjeta relleno="ninguno" testID="tabla-horario">
        {filas.map((fila, indice) => (
          <View
            key={fila.key}
            style={
              indice > 0 ? [estilos.separador, { borderTopColor: colores.colorBorde }] : undefined
            }
          >
            {fila}
          </View>
        ))}
        {pausaHabitual ? (
          <View style={[estilos.separador, { borderTopColor: colores.colorBorde }]}>
            <FilaDiaHorario
              testID="horario-pausa"
              nombre={t.pausaComun}
              esHoy={false}
              apilada={apilada}
              etiqueta={t.etiquetaPausaComun(...pausaHabitual)}
            >
              {lineaHora('pausa-comun', t.rango(...pausaHabitual))}
            </FilaDiaHorario>
          </View>
        ) : null}
      </Tarjeta>
      {cierres.size > 0 ? (
        <View style={estilos.cierres} testID="seccion-cierres">
          <Text
            accessibilityRole="header"
            style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
          >
            {t.cierres}
          </Text>
          <Lista>
            {[...cierres].map((cierre) => (
              <Separada key={cierre}>
                <Text
                  style={[tipografia.textoChico, estilos.filaSimple, { color: colores.colorTinta }]}
                >
                  {cierre}
                </Text>
              </Separada>
            ))}
          </Lista>
        </View>
      ) : null}
    </View>
  );
}

// Misma forma que el detalle mientras cargan las tres consultas (D-26).
function EsqueletoDetalle({
  altoPortada,
  alVolver,
}: {
  altoPortada: number;
  alVolver: () => void;
}) {
  const { colores } = useTema();
  return (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="esqueleto-detalle"
    >
      <Esqueleto alto={altoPortada} radio={0} />
      <BotonAtras alPresionar={alVolver} flotante />
      <View style={[estilos.cuerpo, estilos.cuerpoEsqueleto]}>
        <Esqueleto ancho="30%" alto={tipografia.ayuda.lineHeight} />
        <Esqueleto ancho="75%" alto={tipografia.tituloPantalla.lineHeight} />
        <Esqueleto ancho="55%" alto={tipografia.detalle.lineHeight} />
        <Esqueleto alto={ALTO_SEGMENTADO} radio={radios.radioTotal} />
        {[0, 1, 2].map((fila) => (
          <View key={fila} style={estilos.filaEsqueleto}>
            <Esqueleto ancho={72} alto={72} radio={radios.radioBoton} />
            <View style={estilos.datosEsqueleto}>
              <Esqueleto ancho="60%" alto={tipografia.titulo.lineHeight} />
              <Esqueleto ancho="90%" alto={tipografia.textoChico.lineHeight} />
              <Esqueleto ancho="35%" alto={tipografia.textoChico.lineHeight} />
            </View>
            <Esqueleto ancho={48} alto={tipografia.cuerpoFuerte.lineHeight} />
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabeceraFija: {
    borderBottomWidth: 1,
    left: 0,
    paddingBottom: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 10,
  },
  filaCabeceraFija: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  tituloCabeceraFija: { flex: 1 },
  pestanasFijas: { marginTop: espacios.espacio2 },
  marco: { flex: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  contenido: { paddingBottom: espacios.espacio5 },
  portada: { justifyContent: 'flex-end', overflow: 'hidden' },
  tituloPortada: { paddingBottom: espacios.espacio4 },
  veloTitulo: { top: -espacios.espacio6 },
  marcaPortada: { opacity: 0.12 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    borderWidth: 1,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  atrasFlotante: { position: 'absolute' },
  cuerpo: {
    gap: espacios.espacio4,
    paddingTop: espacios.espacio4,
    paddingHorizontal: espacios.espacio5,
  },
  cuerpoEsqueleto: { marginTop: espacios.espacio4 },
  datos: { gap: espacios.espacioCompacto },
  filaEstado: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  botonCalificacion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: TAMANO_ATRAS,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio1,
  },
  presionado: { opacity: 0.72 },
  accionesRapidas: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    marginTop: espacios.espacio1,
  },
  botonWhatsapp: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  accionChica: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: espacios.espacioIcono,
    minHeight: TAMANO_ATRAS,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  bloqueDescripcion: { gap: espacios.espacio1, marginTop: espacios.espacio1 },
  marcoDescripcion: { overflow: 'hidden' },
  // Copia invisible: no ocupa espacio, no recibe toques y el lector de pantalla no la ve.
  medidaDescripcion: { left: 0, opacity: 0, position: 'absolute', right: 0, top: 0 },
  verMas: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: TAMANO_ATRAS },
  trabajos: { gap: espacios.espacio2 },
  tiraTrabajos: { gap: espacios.espacio2 },
  fotoTrabajo: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    aspectRatio: 1,
    width: 88,
  },
  textoAccion: { flexShrink: 1, textAlign: 'center' },
  estadoBarberia: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: espacios.espacioIcono,
  },
  resenas: { gap: espacios.espacio3 },
  resumenResenas: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  filaResena: {
    borderRadius: radios.radioTarjeta,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio3,
  },
  bordeResena: { borderRadius: radios.radioTarjeta, borderWidth: 1 },
  cabeceraResena: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  autorResena: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 1,
    gap: espacios.espacio2,
  },
  etiquetaPropia: {
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio1,
  },
  filaEstrellas: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  servicioResena: { flexShrink: 1, marginLeft: espacios.espacio2 },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  meta: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  metaTexto: { flexShrink: 1 },
  horario: { gap: espacios.espacio4 },
  cierres: { gap: espacios.espacio2 },
  separador: { borderTopWidth: 1 },
  filaSimple: { paddingVertical: espacios.espacio3 },
  primerTurno: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  esqueletoPrimerTurno: { paddingVertical: espacios.espacio1 },
  filaHorario: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderLeftWidth: espacios.espacio1 / 2,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio2,
  },
  filaHorarioApilada: { flexDirection: 'column', alignItems: 'stretch' },
  diaHorario: { flexShrink: 1 },
  horasHorario: { alignItems: 'flex-end' },
  horaHorario: { textAlign: 'right' },
  cifra: { fontVariant: ['tabular-nums'] },
  filaEsqueleto: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 96,
    padding: espacios.espacio3,
  },
  datosEsqueleto: { flex: 1, gap: espacios.espacio1 },
});
