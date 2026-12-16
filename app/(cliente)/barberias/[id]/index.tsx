// Detalle de barbería (App 2.0, nodo 56:132; T2.13 y T2.16): portada con el corte, datos y estado,
// pestañas de servicios, barberos y horario (con la pausa y los cierres próximos), y Reservar fijo
// abajo con el precio desde (BUS-05 a BUS-08, BUS-10, HU-BUS-02, D-26). Acceso propio al asesor de
// estilo (T5.2, IA-01). La API no entrega
// calificación, reseñas ni favoritos: esas partes del diseño no se muestran.
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  type LayoutChangeEvent,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  useNativeGesture,
  usePanGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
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
  HorarioBarberia,
  Resena,
  ServicioBarberia,
} from '@/api/contrato';
import { formatearPromedioCorto, resumenCalificacion, useResenasBarberia } from '@/api/resenas';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { BotonFavorita } from '@/componentes/boton-favorita';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { EnlacesRedesSociales } from '@/componentes/enlaces-redes-sociales';
import { PortadaVacia } from '@/componentes/fila-barberia';
import { FilaServicio } from '@/componentes/fila-servicio';
import { Icono } from '@/componentes/icono';
import { ALTO_SEGMENTADO, Segmentado } from '@/componentes/segmentado';
import { Tarjeta } from '@/componentes/tarjeta';
import { PortadaExpandida } from '@/explorar/portada-expandida';
import {
  ALTO_PORTADA,
  entradaPortada,
  leerMarcoPortada,
  type MarcoPortada,
} from '@/explorar/transicion-portada';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { textosRedesSociales } from '@/textos/redes-sociales';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { estadoAperturaBarberia } from '@/utilidades/apertura';
import { numeroParaLlamar, urlWhatsappBarberia } from '@/utilidades/contacto-barberia';
import { diaMesLocal, rangoLocal } from '@/utilidades/fechas';
import { urlComoLlegar } from '@/utilidades/mapas';
import { formatearTelefono } from '@/utilidades/telefono';

const ALTO_FILA_CABECERA_FIJA = 56;
const TAMANO_ATRAS = 44;
const TAMANO_PUNTO = 8;
// La semana empieza el lunes; diaSemana 0 es el domingo (busqueda.md, Modelo).
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
const t = textos.detalleBarberia;

type Pestana = keyof typeof t.pestanas;
const PESTANAS = (Object.keys(t.pestanas) as Pestana[]).map((clave) => ({
  clave,
  etiqueta: t.pestanas[clave],
}));

export default function DetalleBarberia() {
  const parametros = useLocalSearchParams<{ id: string; origenPortada?: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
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
  const refrescar = () => {
    void reintentarConRed(() => Promise.all(consultas.map((c) => c.refetch())));
  };

  // BUS-10 (T3.7): Reservar abre el paso 1; un servicio abre directo el paso 2 con él elegido.
  const reservar = () => {
    if (!enLinea) return;
    router.push(rutaPaso('servicio', { barberiaId: id, servicioId: null, barberoId: null }));
  };
  const reservarServicio = (servicioId: string) => {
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
  const abrirAsesor = () => {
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
    return <EsqueletoDetalle alVolver={volver} />;
  }

  // Sin servicios activos la API manda "0.00": no es un precio, se usa el mínimo cargado o nada.
  const precioApi = Number(detalle.data.precioDesde) > 0 ? detalle.data.precioDesde : null;
  const desde = precioApi ?? precioMinimo(servicios.data);

  return (
    <PantallaDetalle
      barberia={detalle.data}
      origenPortada={leerMarcoPortada(parametros.origenPortada)}
      servicios={servicios.data}
      barberos={barberos.data}
      desde={desde}
      enLinea={enLinea}
      refrescando={consultas.some((c) => c.isRefetching)}
      alRefrescar={refrescar}
      aviso={
        <>
          <BandaSinConexion actualizadoEn={detalle.dataUpdatedAt} zona={detalle.data.zonaHoraria} />
          {refrescoFallido && enLinea ? (
            <Aviso mensaje={mensajeDeError(refrescoFallido.error)} testID="error-refresco" />
          ) : null}
        </>
      }
      alVolver={volver}
      alReservar={reservar}
      alReservarServicio={reservarServicio}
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
  origenPortada: MarcoPortada | null;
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
  alAbrirAsesor: () => void;
  alVerTrabajos: (barbero: BarberoBarberia) => void;
}

function PantallaDetalle({
  barberia,
  origenPortada,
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
  alAbrirAsesor,
  alVerTrabajos,
}: PropiedadesPantallaDetalle) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const favorita = useAlternarFavorita();
  const [pestana, setPestana] = useState<Pestana>('servicios');
  const reducir = useReducedMotion();
  const scrollY = useSharedValue(0);
  const tironAndroid = useSharedValue(0);
  const inicioEnPortada = useSharedValue(false);
  const yPestanas = useSharedValue(Number.POSITIVE_INFINITY);
  const [cabeceras, setCabeceras] = useState(0);
  const [expandida, setExpandida] = useState(false);
  const fundido = useSharedValue(0);
  const terminarExpansion = useCallback(() => setExpandida(true), []);
  const expandiendo =
    !reducir &&
    !expandida &&
    entradaPortada.modo === 'expansion' &&
    origenPortada &&
    barberia.urlPortada;

  const altoCabeceraCompacta = margenes.top + ALTO_FILA_CABECERA_FIJA;
  const alDesplazar = useAnimatedScrollHandler((evento) => {
    scrollY.set(evento.contentOffset.y);
  });
  // Android no informa posiciones negativas al tirar al inicio del ScrollView.
  const gestoScroll = useNativeGesture();
  const gestoEstirar = usePanGesture({
    enabled: Platform.OS === 'android' && !reducir && Boolean(barberia.urlPortada),
    activeOffsetY: espacios.espacio2,
    failOffsetX: [-espacios.espacio3, espacios.espacio3],
    onBegin: () => {
      'worklet';
      inicioEnPortada.set(scrollY.get() <= 0);
    },
    onUpdate: ({ translationY }) => {
      'worklet';
      if (inicioEnPortada.get() && scrollY.get() <= 0) {
        tironAndroid.set(Math.min(Math.max(translationY, 0) * 0.4, espacios.espacio7));
      } else {
        tironAndroid.set(0);
      }
    },
    onFinalize: () => {
      'worklet';
      tironAndroid.set(withTiming(0, { duration: movimiento.duracionRapida }));
    },
  });
  const gestosPortada = useSimultaneousGestures(gestoScroll, gestoEstirar);
  useAnimatedReaction(
    () =>
      scrollY.get() >= ALTO_PORTADA
        ? scrollY.get() >= yPestanas.get() - altoCabeceraCompacta
          ? 2
          : 1
        : 0,
    (visible, previo) => {
      if (visible !== previo) scheduleOnRN(setCabeceras, visible);
    },
    [altoCabeceraCompacta],
  );

  useEffect(() => {
    if (!reducir && entradaPortada.modo === 'fundido') {
      fundido.set(withTiming(1, { duration: movimiento.duracionBase }));
    }
  }, [fundido, reducir]);

  const estiloEstirar = useAnimatedStyle(() => ({
    transform: [{ translateY: reducir ? 0 : Math.min(scrollY.get(), 0) }],
  }));
  const estiloFoto = useAnimatedStyle(() => {
    const y = reducir ? 0 : scrollY.get();
    const avance = reducir || entradaPortada.modo !== 'fundido' ? 1 : fundido.get();
    const tiron = reducir ? 0 : Math.max(-y, tironAndroid.get(), 0);
    const escala = 1 + Math.min(tiron, ALTO_PORTADA) / ALTO_PORTADA;
    return {
      opacity: avance,
      transform: [
        { translateY: Math.max(y, 0) * 0.5 },
        {
          scale:
            escala *
            (movimiento.escalaEntradaPortada + (1 - movimiento.escalaEntradaPortada) * avance),
        },
      ],
    };
  });

  const alMedirPestanas = (evento: LayoutChangeEvent) =>
    yPestanas.set(ALTO_PORTADA + evento.nativeEvent.layout.y);

  const alternarFavorita = () =>
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );

  return (
    <GestureHandlerRootView style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <GestureDetector gesture={gestosPortada}>
        <Animated.ScrollView
          testID="detalle-barberia"
          onScroll={alDesplazar}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refrescando}
              onRefresh={alRefrescar}
              colors={[colores.colorPrimario]}
              tintColor={colores.colorPrimario}
              progressBackgroundColor={colores.colorSuperficie}
              progressViewOffset={margenes.top}
            />
          }
          contentContainerStyle={estilos.contenido}
        >
          <Contenido
            barberia={barberia}
            servicios={servicios}
            barberos={barberos}
            pestana={pestana}
            alElegirPestana={setPestana}
            alMedirPestanas={alMedirPestanas}
            estiloEstirar={estiloEstirar}
            estiloFoto={estiloFoto}
            alAlternarFavorita={alternarFavorita}
            errorFavorita={favorita.isError ? favorita.error : null}
            aviso={aviso}
            alVolver={alVolver}
            alReservarServicio={alReservarServicio}
            alAbrirAsesor={alAbrirAsesor}
            alVerTrabajos={alVerTrabajos}
          />
        </Animated.ScrollView>
      </GestureDetector>
      {expandiendo && origenPortada && barberia.urlPortada ? (
        <PortadaExpandida
          origen={origenPortada}
          url={barberia.urlPortada}
          alTerminar={terminarExpansion}
        />
      ) : null}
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
                alElegir={setPestana}
                testID="pestanas-fijas"
              />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {barberia.visibleParaClientes ? (
        <BarraInferior
          etiqueta={desde ? t.desde : undefined}
          valor={desde ? t.precio(desde) : undefined}
          nota={!enLinea ? <NotaSinConexion /> : undefined}
        >
          <Boton
            etiqueta={t.reservar}
            deshabilitado={!enLinea}
            alPresionar={alReservar}
            testID="boton-reservar"
          />
        </BarraInferior>
      ) : null}
    </GestureHandlerRootView>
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
        { backgroundColor: colores.colorFondo },
        flotante && [estilos.atrasFlotante, { top: margenes.top + espacios.espacio2 }],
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
  alMedirPestanas: (evento: LayoutChangeEvent) => void;
  estiloEstirar: ReturnType<typeof useAnimatedStyle>;
  estiloFoto: ReturnType<typeof useAnimatedStyle>;
  alAlternarFavorita: () => void;
  errorFavorita: unknown;
  aviso: ReactNode;
  alVolver: () => void;
  alReservarServicio: (servicioId: string) => void;
  alAbrirAsesor: () => void;
  alVerTrabajos: (barbero: BarberoBarberia) => void;
}

function Contenido({
  barberia,
  servicios,
  barberos,
  pestana,
  alElegirPestana,
  alMedirPestanas,
  estiloEstirar,
  estiloFoto,
  alAlternarFavorita,
  errorFavorita,
  aviso,
  alVolver,
  alReservarServicio,
  alAbrirAsesor,
  alVerTrabajos,
}: PropiedadesContenido) {
  const { colores } = useTema();
  const { width: anchoPantalla } = useWindowDimensions();
  const nombresServicios = new Map(servicios.map((s) => [s.id, s.nombre]));
  const pausada = !barberia.visibleParaClientes;
  const estado = estadoAperturaBarberia(barberia);
  const avisoPausada = pausada
    ? barberia.fechaRegresoEn
      ? t.cerradaTemporalmenteRegreso(diaMesLocal(barberia.fechaRegresoEn, barberia.zonaHoraria))
      : t.cerradaTemporalmenteMensaje
    : null;
  const [sinApp, setSinApp] = useState(false);
  const [descripcionExpandida, setDescripcionExpandida] = useState(false);
  const [descripcionTrunca, setDescripcionTrunca] = useState(false);
  const abrirUrl = (url: string) => {
    setSinApp(false);
    Linking.openURL(url).catch(() => setSinApp(true));
  };
  // "Cómo llegar": Google Maps con las coordenadas, o con la dirección si no hay (D-58).
  const comoLlegar = () => abrirUrl(urlComoLlegar(barberia));
  const numero = numeroParaLlamar(barberia.telefono);
  const whatsapp = urlWhatsappBarberia(barberia.telefono);
  const mostrarVerMas =
    descripcionTrunca || Boolean(barberia.descripcion && barberia.descripcion.trim().length > 120);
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
  const consultaResenas = useResenasBarberia(barberia.id, pestana === 'resenas');
  const resenas = consultaResenas.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const metaResenas = consultaResenas.data?.pages[0]?.meta;
  const promedioResumen = formatearPromedioCorto(
    metaResenas?.promedio ?? barberia.calificacionPromedio,
  );
  const totalResumen = metaResenas?.totalResenas ?? barberia.totalResenas;

  return (
    <>
      <Animated.View
        style={[estilos.portada, { backgroundColor: colores.colorSuperficie }, estiloEstirar]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, estiloFoto]}>
          {barberia.urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: urlArchivo(barberia.urlPortada) }}
              cachePolicy="disk"
              contentFit="cover"
              style={StyleSheet.absoluteFill}
              testID="portada-barberia"
            />
          ) : (
            <PortadaVacia alto={ALTO_PORTADA} nombre={barberia.nombre} />
          )}
        </Animated.View>
        {barberia.urlPortada ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" accessible={false}>
              <Defs>
                <LinearGradient id="velo-portada-detalle" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colores.colorVelo} stopOpacity={0.35} />
                  <Stop offset="0.44" stopColor={colores.colorVelo} stopOpacity={0.18} />
                  <Stop offset="1" stopColor={colores.colorVelo} stopOpacity={0.94} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#velo-portada-detalle)" />
            </Svg>
          </View>
        ) : null}
        <View style={estilos.tituloPortada} pointerEvents="none">
          <Text
            accessibilityRole="header"
            adjustsFontSizeToFit
            numberOfLines={2}
            minimumFontScale={0.48}
            style={[
              tipografia.nombrePortada,
              {
                color: barberia.urlPortada ? colores.colorSobrePrimario : colores.colorTinta,
              },
            ]}
          >
            {barberia.nombre}
          </Text>
          <View style={estilos.filo} pointerEvents="none">
            <CorteDiagonal
              ancho={anchoPantalla * 0.86}
              retraso={movimiento.duracionBase}
              sentido="baja"
            />
          </View>
        </View>
        <BotonAtras alPresionar={alVolver} flotante />
        <BotonFavorita
          flotante
          esFavorita={barberia.esFavorita}
          alAlternar={alAlternarFavorita}
          testID="boton-favorita"
        />
      </Animated.View>

      <View style={estilos.cuerpo}>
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
        {sinApp ? <Aviso tipo="informacion" mensaje={t.sinApp} testID="aviso-sin-app" /> : null}
        <Entrada indice={0}>
          <View style={estilos.datos}>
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
            <View style={estilos.filaNombreCalificacion}>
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
                hitSlop={{
                  top: espacios.espacioIcono,
                  bottom: espacios.espacioIcono,
                  left: espacios.espacio1,
                  right: espacios.espacio1,
                }}
                testID="calificacion-barberia-detalle"
                style={({ pressed }) => [estilos.botonCalificacion, pressed && estilos.presionado]}
              >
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
                  {calificacion.texto}
                </Text>
              </Pressable>
            </View>
            <View style={estilos.meta}>
              <Icono nombre="ubicacion" color={colores.colorAcentoTexto} tamano={16} />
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
            {barberia.telefono ? (
              <Text
                accessibilityLabel={t.telefono(formatearTelefono(barberia.telefono))}
                selectable
                style={[tipografia.detalle, estilos.cifra, { color: colores.colorTextoSecundario }]}
              >
                {formatearTelefono(barberia.telefono)}
              </Text>
            ) : null}
            <View style={estilos.accionesRapidas}>
              <AccionChica
                icono="ubicacion"
                etiqueta={t.comoLlegar}
                alPresionar={comoLlegar}
                testID="boton-como-llegar"
              />
              {numero ? (
                <AccionChica
                  icono="telefono"
                  etiqueta={t.llamar}
                  alPresionar={() => abrirUrl(`tel:${numero}`)}
                  testID="boton-llamar-detalle"
                />
              ) : null}
              {whatsapp ? (
                <AccionChica
                  icono="mensaje"
                  etiqueta={t.whatsapp}
                  alPresionar={() => abrirUrl(whatsapp)}
                  testID="boton-whatsapp-detalle"
                />
              ) : null}
            </View>
            <EnlacesRedesSociales redes={[barberia.redesSociales]} />
            <EnlacesRedesSociales
              redes={barberia.redesPropietarios ?? []}
              titulo={textosRedesSociales.propietario}
            />
            {barberia.descripcion ? (
              <View style={estilos.bloqueDescripcion}>
                <Text
                  numberOfLines={descripcionExpandida ? undefined : 3}
                  onTextLayout={(evento) => {
                    if (!descripcionExpandida && evento.nativeEvent.lines.length > 3) {
                      setDescripcionTrunca(true);
                    }
                  }}
                  style={[tipografia.textoChico, { color: colores.colorTinta }]}
                  testID="descripcion-barberia"
                >
                  {barberia.descripcion}
                </Text>
                {mostrarVerMas ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setDescripcionExpandida((actual) => !actual)}
                    testID="boton-ver-mas-descripcion"
                    style={estilos.verMas}
                  >
                    <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
                      {descripcionExpandida ? t.verMenos : t.verMas}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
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

        {!pausada ? (
          <Entrada indice={1}>
            <AccesoAsesor alPresionar={alAbrirAsesor} />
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
                    pista={pausada ? undefined : t.pistaServicio}
                    alPresionar={pausada ? undefined : () => alReservarServicio(servicio.id)}
                  />
                ))
              )}
            </View>
          ) : pestana === 'barberos' ? (
            <Lista testID="seccion-barberos">
              {barberos.length === 0 ? (
                <Vacio texto={t.sinBarberos} />
              ) : (
                barberos.map((barbero) => (
                  <Separada key={barbero.id}>
                    <FilaBarbero
                      barbero={barbero}
                      servicios={barbero.servicios
                        .map((servicioId) => nombresServicios.get(servicioId))
                        .filter((nombre): nombre is string => nombre !== undefined)}
                      alVerTrabajos={() => alVerTrabajos(barbero)}
                    />
                  </Separada>
                ))
              )}
            </Lista>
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
                  <Lista>
                    {resenas.map((resena) => (
                      <Separada key={resena.id}>
                        <FilaResena resena={resena} />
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
            <View style={estilos.horario}>
              <Lista testID="seccion-horario">
                {ORDEN_DIAS.map((dia) => (
                  <Separada key={dia}>
                    <FilaHorario
                      dia={dia}
                      horarios={barberia.horarios.filter((h) => h.diaSemana === dia)}
                    />
                  </Separada>
                ))}
              </Lista>
              {barberia.cierres.length > 0 ? (
                <View style={estilos.cierres} testID="seccion-cierres">
                  <Text
                    accessibilityRole="header"
                    style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
                  >
                    {t.cierres}
                  </Text>
                  <Lista>
                    {barberia.cierres.map((cierre, indice) => {
                      const [desde, hasta] = rangoLocal(
                        cierre.iniciaEn,
                        cierre.terminaEn,
                        barberia.zonaHoraria,
                      );
                      return (
                        <Separada key={`${cierre.iniciaEn}-${indice}`}>
                          <Text
                            style={[
                              tipografia.textoChico,
                              estilos.filaSimple,
                              estilos.cifra,
                              { color: colores.colorTinta },
                            ]}
                          >
                            {t.cierre(desde, hasta)}
                          </Text>
                        </Separada>
                      );
                    })}
                  </Lista>
                </View>
              ) : null}
            </View>
          )}
        </Entrada>
      </View>
    </>
  );
}

function AccionChica({
  icono,
  etiqueta,
  alPresionar,
  testID,
}: {
  icono: 'ubicacion' | 'telefono' | 'mensaje';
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
      <Icono nombre={icono} color={colores.colorTinta} tamano={16} />
      <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>{etiqueta}</Text>
    </Pressable>
  );
}

// Abre el asesor de estilo con esta barbería (asesor.md, Pantallas: acceso propio desde el detalle).
function AccesoAsesor({ alPresionar }: { alPresionar: () => void }) {
  const { colores } = useTema();
  return (
    <Tarjeta
      relleno="ninguno"
      alPresionar={alPresionar}
      etiquetaAccesible={`${t.asesor}. ${t.asesorDetalle}`}
      pistaAccesible={textos.asesor.pistaBarberia}
      estilo={estilos.asesor}
      testID="boton-abrir-asesor"
    >
      <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={22} />
      <View style={estilos.asesorTexto}>
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{t.asesor}</Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {t.asesorDetalle}
        </Text>
      </View>
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={20} />
    </Tarjeta>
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

function FilaResena({ resena }: { resena: Resena }) {
  const { colores } = useTema();
  const fecha = formatearFechaResena(resena.creadoEn);
  return (
    <View style={estilos.filaResena} testID={`resena-${resena.id}`}>
      <View style={estilos.cabeceraResena}>
        <View style={estilos.autorResena}>
          <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
            {resena.autor}
          </Text>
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
        {fecha ? (
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{fecha}</Text>
        ) : null}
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
            color={n <= resena.calificacion ? colores.colorAcentoTexto : colores.colorBorde}
            relleno={n <= resena.calificacion ? colores.colorAcentoTexto : 'none'}
          />
        ))}
        <Text
          style={[
            tipografia.ayuda,
            estilos.servicioResena,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {`${resena.servicio.nombre} · ${resena.barbero.nombreVisible}`}
        </Text>
      </View>
      {resena.comentario ? (
        <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>
          {resena.comentario}
        </Text>
      ) : null}
    </View>
  );
}

// BUS-08: un día sin fila no atiende; la pausa va debajo del rango.
function FilaHorario({ dia, horarios }: { dia: number; horarios: HorarioBarberia[] }) {
  const { colores } = useTema();
  const nombre = t.dias[dia] ?? '';
  const etiqueta =
    horarios.length === 0
      ? t.etiquetaDiaCerrado(nombre)
      : [
          nombre,
          ...horarios.map((h) =>
            t.etiquetaRango(
              h.horaApertura,
              h.horaCierre,
              h.inicioPausa && h.finPausa ? [h.inicioPausa, h.finPausa] : undefined,
            ),
          ),
        ].join(', ');

  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      testID={`horario-${dia}`}
      style={estilos.filaHorario}
    >
      <Text style={[tipografia.cuerpoFuerte, estilos.dia, { color: colores.colorTinta }]}>
        {nombre}
      </Text>
      <View style={estilos.horas}>
        {horarios.length === 0 ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {t.cerradoDia}
          </Text>
        ) : (
          horarios.map((horario) => (
            <View key={horario.horaApertura} style={estilos.rango}>
              <Text style={[tipografia.textoChico, estilos.cifra, { color: colores.colorTinta }]}>
                {t.rango(horario.horaApertura, horario.horaCierre)}
              </Text>
              {horario.inicioPausa && horario.finPausa ? (
                <Text
                  style={[
                    tipografia.textoChico,
                    estilos.cifra,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {t.pausa(horario.inicioPausa, horario.finPausa)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

// Misma forma que el detalle mientras cargan las tres consultas (D-26).
function EsqueletoDetalle({ alVolver }: { alVolver: () => void }) {
  const { colores } = useTema();
  return (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="esqueleto-detalle"
    >
      <Esqueleto alto={ALTO_PORTADA} radio={0} />
      <BotonAtras alPresionar={alVolver} flotante />
      <View style={[estilos.cuerpo, estilos.cuerpoEsqueleto]}>
        <Esqueleto ancho="30%" alto={tipografia.ayuda.lineHeight} />
        <Esqueleto ancho="75%" alto={tipografia.tituloPantalla.lineHeight} />
        <Esqueleto ancho="55%" alto={tipografia.detalle.lineHeight} />
        <Esqueleto alto={ALTO_SEGMENTADO} radio={radios.radioTotal} />
        {[0, 1, 2].map((fila) => (
          <View key={fila} style={estilos.filaEsqueleto}>
            <Esqueleto ancho="50%" alto={tipografia.cuerpoFuerte.lineHeight} />
            <Esqueleto ancho="80%" alto={tipografia.textoChico.lineHeight} />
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
  portada: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  tituloPortada: {
    position: 'absolute',
    left: espacios.espacio5,
    right: espacios.espacio5,
    bottom: espacios.espacio5,
  },
  filo: {
    position: 'absolute',
    left: -espacios.espacio3,
    right: 0,
    top: '55%',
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
    gap: espacios.espacio4,
    paddingTop: espacios.espacio4,
    paddingHorizontal: espacios.espacio5,
  },
  cuerpoEsqueleto: { marginTop: espacios.espacio4 },
  datos: { gap: espacios.espacio2 },
  filaNombreCalificacion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  botonCalificacion: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio1,
  },
  presionado: { opacity: 0.72 },
  accionesRapidas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    marginTop: espacios.espacio1,
  },
  accionChica: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: 40,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  bloqueDescripcion: { gap: espacios.espacio1, marginTop: espacios.espacio1 },
  verMas: { alignSelf: 'flex-start', paddingVertical: espacios.espacio1 },
  trabajos: { gap: espacios.espacio2 },
  tiraTrabajos: { gap: espacios.espacio2 },
  fotoTrabajo: {
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    height: 88,
    width: 88,
  },
  estadoBarberia: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  resenas: { gap: espacios.espacio3 },
  resumenResenas: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  filaResena: { gap: espacios.espacio2, paddingVertical: espacios.espacio3 },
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
  horario: { gap: espacios.espacio5 },
  asesor: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: TAMANO_ATRAS,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  asesorTexto: { flex: 1, gap: espacios.espacio1 },
  cierres: { gap: espacios.espacio2 },
  separador: { borderTopWidth: 1 },
  filaSimple: { paddingVertical: espacios.espacio3 },
  filaHorario: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  dia: { flexShrink: 0, minWidth: espacios.espacio7 * 2 },
  horas: { alignItems: 'flex-end', flex: 1, gap: espacios.espacio1 },
  rango: { alignItems: 'flex-end', gap: espacios.espacio1 },
  cifra: { fontVariant: ['tabular-nums'] },
  filaEsqueleto: { gap: espacios.espacio2, paddingVertical: espacios.espacio2 },
});
