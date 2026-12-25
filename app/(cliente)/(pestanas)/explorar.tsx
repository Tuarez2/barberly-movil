// Explorar (App 2.0, nodos 56:20 y 76:949; T2.12, T2.16 y T8.20): búsqueda mientras escribe, ticket de
// la próxima cita, accesos rápidos (cerca de ti, abierta ahora, libre hoy, mejor valoradas y
// favoritas), hoja de filtros, tarjeta del asesor y carrusel con corazón de favorita, estrellas,
// distancia y "Libre hoy" (BUS-01, BUS-02, BUS-03, BUS-04, BUS-09, RN-BUS-A, D-26, D-58).
import { useFocusEffect, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useRefrescoDeViejas } from '@/utilidades/usar-refresco-de-viejas';
import { useFreno } from '@/utilidades/freno';
import {
  CLAVE_BARBERIAS,
  useAlternarFavorita,
  useAnticiparBarberia,
  type OrdenBarberias,
} from '@/api/barberias';
import { CLAVE_MIS_CITAS, ESTADOS_PROXIMAS, useMisCitas } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Chip } from '@/componentes/chip';
import { Atenuado } from '@/componentes/atenuado';
import { Entrada, useCascadaInicial } from '@/componentes/entrada';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaHorizontalDesvanecida } from '@/componentes/fila-horizontal-desvanecida';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaFiltrosExplorar } from '@/componentes/hoja-filtros-explorar';
import { Icono } from '@/componentes/icono';
import { DURACION_ENTRADA_INICIO, ESCALONADO_INICIO } from '@/componentes/inicio/constantes-corte';
import { useInicio } from '@/componentes/inicio/contexto-inicio';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import {
  ANCHO_TARJETA_BARBERIA,
  EsqueletoTarjetaBarberia,
  TarjetaBarberia,
} from '@/componentes/tarjeta-barberia';
import { TicketProximaCita } from '@/componentes/ticket-proxima-cita';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import {
  aplicarUbicacionEnEspera,
  cambiarFiltros,
  contarFiltros,
  type Cuando,
  type EstadoFiltros,
  RADIO_CERCA_KM,
  esTodo,
  fijarUbicacionPasiva,
  mostrarTodo,
  quitarFiltros as quitarTodosLosFiltros,
  busquedasIniciadas,
  cancelarBusquedaUbicacion,
  estaBuscandoUbicacion,
  iniciarBusquedaUbicacion,
  terminarBusquedaUbicacion,
  useBuscandoUbicacion,
} from '@/explorar/filtros';
import { useConsultaExplorar } from '@/explorar/usar-consulta-explorar';
import { sinResultados, todasQuedanLejos } from '@/explorar/sin-resultados';
import { barberiasUnicas } from '@/explorar/tarjeta';
import { usePedirCuenta } from '@/sesion/pedir-cuenta';
import { useSesion } from '@/sesion/proveedor-sesion';
import { esPropietario, primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import type { BarberiaListada } from '@/api/contrato';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';
import { MENSAJES_UBICACION } from '@/explorar/mensajes-ubicacion';
import { obtenerUbicacion, obtenerUbicacionSiHayPermiso } from '@/utilidades/ubicacion';

const LARGO_MAXIMO_BUSQUEDA = 80;
const ESQUELETOS = [0, 1, 2];
const ALTO_BUSCADOR = 52;
const TAMANO_BOTON_FILTROS = 44;
const ANCHO_MINIMO_TARJETA = 180;
const TAMANO_CIRCULO_VACIO = 56;
const TAMANO_ICONO_VACIO = 24;
const t = textos.explorar;

// D-140: lo que se pone al día al volver a Explorar.
const CONSULTAS_AL_VOLVER = [
  { queryKey: [...CLAVE_BARBERIAS, 'lista'] },
  { queryKey: CLAVE_MIS_CITAS },
] as const;

export default function Explorar() {
  const { perfil, invitado } = useSesion();
  const pedirCuenta = usePedirCuenta();
  const router = useRouter();
  const frenar = useFreno();
  const anticipar = useAnticiparBarberia();
  const { colores, modo } = useTema();
  const margenes = useSafeAreaInsets();
  const margenNav = useMargenNavFlotante();
  const { width: anchoVentana } = useWindowDimensions();
  const enLinea = useEnLinea();
  const { splashActivo, contenidoListoParaEntrar } = useInicio();
  const [desdeSplash] = useState(splashActivo);
  const pasoEntrada = desdeSplash ? ESCALONADO_INICIO : undefined;
  const duracionEntrada = desdeSplash ? DURACION_ENTRADA_INICIO : undefined;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // D-115: sin cuenta no hay favoritas. D-144: la búsqueda y los toques seguidos se agrupan.
  const { filtros, aplicados, pendiente, desactualizada, consulta } = useConsultaExplorar(invitado);
  const ahora = useAhoraVisible();
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const activos = contarFiltros(filtros);
  // Lo elegido mientras se busca la ubicación: se aplica junto al llegar.
  const pendientes = useRef<Partial<EstadoFiltros>>({});

  // D-116: como invitado, atrás de Android en Explorar lleva a la Bienvenida en vez de cerrar la app.
  // Solo con Explorar enfocada (en una barbería, un perfil o Ver todas atrás funciona como siempre) y
  // si hay una hoja abierta o el teclado visible, primero se cierran. Con sesión no cambia nada.
  useFocusEffect(
    useCallback(() => {
      if (!invitado) return undefined;
      const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
        if (filtrosAbiertos) {
          setFiltrosAbiertos(false);
          return true;
        }
        if (Keyboard.isVisible()) {
          Keyboard.dismiss();
          return true;
        }
        router.replace('/bienvenida');
        return true;
      });
      return () => suscripcion.remove();
    }, [filtrosAbiertos, invitado, router]),
  );
  const filaChips = useRef<ComponentRef<typeof ScrollView>>(null);
  const buscandoUbicacion = useBuscandoUbicacion();
  // D-144: la posición que llega sola no reordena una lista que la persona ya deslizó o tocó.
  const tocada = useRef(false);
  const montada = useRef(false);
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | undefined>();
  const { refrescando, alRefrescar } = useRefrescoManual(consulta.refetch);
  const proximas = useMisCitas({
    estados: ESTADOS_PROXIMAS,
    desdeAhora: true,
    habilitada: !invitado,
  });
  const favorita = useAlternarFavorita();
  useRefrescoDeViejas(CONSULTAS_AL_VOLVER);
  const cascada = useCascadaInicial(Boolean(consulta.data));
  const carrusel = useRef<FlatList<BarberiaListada>>(null);
  // D-142: los resultados nuevos se ven desde el principio.
  useEffect(() => {
    carrusel.current?.scrollToOffset({ offset: 0, animated: false });
    tocada.current = false;
  }, [consulta.clavePintada]);

  // D-118, D-144, RN-BUS-A: si el permiso ya estaba concedido, la ubicación llega sola y en segundo
  // plano; nunca se pide aquí (solo al tocar un filtro que la necesita). No marca ningún chip, no
  // reordena una lista ya deslizada o tocada y, si otra búsqueda está en curso, se descarta sin avisos.
  const actualizarUbicacionPasiva = useCallback(async () => {
    if (estaBuscandoUbicacion()) return;
    const antes = busquedasIniciadas();
    const resultado = await obtenerUbicacionSiHayPermiso();
    if (resultado.estado !== 'ok') return;
    if (!montada.current || estaBuscandoUbicacion() || antes !== busquedasIniciadas()) return;
    fijarUbicacionPasiva(resultado.coordenadas, tocada.current);
  }, []);

  useEffect(() => {
    montada.current = true;
    if (!filtros.ubicacion) void actualizarUbicacionPasiva();
    return () => {
      montada.current = false;
    };
    // Solo al abrir Explorar: el resto de renovaciones son el deslizar para actualizar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // D-115: el invitado no tiene perfil y Explorar le sirve igual.
  if (!perfil && !invitado) return <PantallaCarga />;

  // D-142: sin red la lista anterior no se queda como si fuera el resultado.
  const barberias =
    desactualizada && consulta.fetchStatus === 'paused'
      ? []
      : barberiasUnicas(consulta.data?.pages);
  const buscandoTexto = filtros.texto.trim() !== '';
  const proxima = proximas.data?.pages[0]?.datos[0];
  const [linea1, te, haces, hoy] = t.titulo;
  const anchoDisponible = anchoVentana - margenes.left - margenes.right;
  const anchoTarjeta = Math.max(
    ANCHO_MINIMO_TARJETA,
    Math.min(ANCHO_TARJETA_BARBERIA, anchoDisponible - 2 * espacios.espacio5 - espacios.espacio6),
  );

  const quitarFiltros = () => {
    haptica.toque();
    setAvisoUbicacion(undefined);
    quitarTodosLosFiltros();
  };

  const alternarFavorita = (barberia: BarberiaListada) => {
    if (pedirCuenta('favoritas')) return;
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );
  };

  // RN-BUS-A: el permiso se pide solo al tocar «Cerca», una distancia o «Más cercanas»; la posición
  // queda en memoria.
  const conUbicacion = async (cambios: Partial<EstadoFiltros>) => {
    setAvisoUbicacion(undefined);
    if (filtros.ubicacion) {
      cambiarFiltros(cambios);
      return;
    }
    if (estaBuscandoUbicacion()) {
      pendientes.current = { ...pendientes.current, ...cambios };
      return;
    }
    pendientes.current = cambios;
    const vigente = iniciarBusquedaUbicacion();
    const resultado = await obtenerUbicacion();
    // Cancelada o con los filtros quitados mientras tanto: la respuesta tardía se descarta.
    if (!vigente()) return;
    terminarBusquedaUbicacion();
    if (resultado.estado !== 'ok') {
      setAvisoUbicacion(MENSAJES_UBICACION[resultado.estado]);
      return;
    }
    cambiarFiltros({ ...pendientes.current, ubicacion: resultado.coordenadas });
    const nueva = await resultado.actualizacion;
    if (nueva && vigente()) fijarUbicacionPasiva(nueva, tocada.current);
  };

  const elegirRadio = (radioKm: number | undefined) => {
    if (radioKm !== undefined) {
      void conUbicacion({ radioKm });
      return;
    }
    // Si se buscaba la ubicación también para «Más cercanas», esa búsqueda sigue.
    delete pendientes.current.radioKm;
    if (!pendientes.current.orden) cancelarBusquedaUbicacion();
    setAvisoUbicacion(undefined);
    cambiarFiltros({ radioKm: undefined });
  };

  const alternarCerca = () => {
    // D-140: un segundo toque mientras busca cancela la búsqueda.
    if (estaBuscandoUbicacion()) {
      cancelarBusquedaUbicacion();
      return;
    }
    elegirRadio(filtros.radioKm === undefined ? RADIO_CERCA_KM : undefined);
  };

  const elegirOrden = (orden: OrdenBarberias) => {
    if (orden === 'cercania') {
      void conUbicacion({ orden });
      return;
    }
    // Si se buscaba la ubicación para otra cosa, esa sigue (D-144: el orden no quita «Cerca»).
    delete pendientes.current.orden;
    cambiarFiltros({ orden });
  };

  const alternarCuando = (cuando: Cuando) =>
    cambiarFiltros({ cuando: filtros.cuando === cuando ? undefined : cuando });

  const alternarFavoritas = () => {
    // D-115: las favoritas son de una cuenta; la hoja se cierra para que se vea la invitación.
    if (invitado) setFiltrosAbiertos(false);
    if (pedirCuenta('favoritas')) return;
    cambiarFiltros({ favoritas: !filtros.favoritas });
  };

  // D-118: «Todo» quita los filtros de la fila, conserva el texto y la ubicación y vuelve al inicio.
  const mostrarTodoEnLista = () => {
    if (!mostrarTodo()) return;
    setAvisoUbicacion(undefined);
    filaChips.current?.scrollTo({ x: 0, animated: true });
  };

  const tocarLista = () => {
    tocada.current = true;
  };
  const vacioActual = sinResultados(aplicados);
  const accionDe = {
    'ver-manana': () => cambiarFiltros({ cuando: 'manana' }),
    'cualquier-distancia': () => cambiarFiltros({ radioKm: undefined }),
    'quitar-filtros': quitarFiltros,
  };

  const cargarMas = () => {
    if (consulta.isPlaceholderData) return;
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const esqueletos = (prefijo: string) => (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={[estilos.carrusel, estilos.esqueletos]}
      testID={`${prefijo}-barberias`}
    >
      {ESQUELETOS.map((indice) => (
        <EsqueletoTarjetaBarberia key={indice} ancho={anchoTarjeta} portadaRecta />
      ))}
    </View>
  );

  const vacio = () => {
    if (!enLinea && barberias.length === 0) {
      return (
        <EstadoVacio
          icono="sinConexion"
          mensaje={textos.sinConexion.explorarVacio}
          testID="explorar-sin-conexion"
        />
      );
    }
    // Si antes no había nada que conservar, se carga como la primera vez.
    if (consulta.isPending || desactualizada) return esqueletos('esqueleto');
    if (consulta.isError) {
      return (
        <EstadoError
          mensaje={mensajeDeError(consulta.error)}
          etiquetaReintentar={t.reintentar}
          cargando={consulta.isFetching}
          alReintentar={() => void reintentarConRed(() => consulta.refetch())}
          estilo={estilos.margen}
          testID="error-explorar"
          testIDReintentar="boton-reintentar"
        />
      );
    }
    const [primera, segunda] = vacioActual.salidas;
    return (
      <Entrada>
        <EstadoVacio
          ilustracion={
            <View
              style={[
                estilos.circulo,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="icono-sin-resultados"
            >
              <Icono nombre="buscar" color={colores.colorTinta} tamano={TAMANO_ICONO_VACIO} />
            </View>
          }
          titulo={t.sinResultadosTitulo}
          mensaje={vacioActual.mensaje}
          etiquetaAccion={primera ? t.salidas[primera] : undefined}
          alAccionar={primera ? accionDe[primera] : undefined}
          tipoAccion="texto"
          testID="sin-resultados"
          testIDAccion={`boton-${primera}`}
          etiquetaSegunda={segunda ? t.salidas[segunda] : undefined}
          alAccionarSegunda={segunda ? accionDe[segunda] : undefined}
          testIDSegunda={`boton-${segunda}`}
        />
      </Entrada>
    );
  };

  const pie = () => {
    if (consulta.isFetchNextPageError) {
      return (
        <View style={estilos.estado} testID="error-mas">
          <Aviso mensaje={`${t.errorMas} ${mensajeDeError(consulta.error)}`} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => void reintentarConRed(() => consulta.fetchNextPage())}
            testID="boton-reintentar-mas"
          />
        </View>
      );
    }
    // Falló el refresco pero quedan los datos anteriores: se avisa sin vaciar la lista.
    if (consulta.isRefetchError && barberias.length > 0 && enLinea) {
      return (
        <View style={estilos.estado} testID="error-refresco">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
        </View>
      );
    }
    return null;
  };

  const avisoPie = pie();

  return (
    <View
      style={[
        estilos.pantalla,
        {
          backgroundColor: colores.colorFondo,
          paddingLeft: margenes.left,
          paddingRight: margenes.right,
        },
      ]}
    >
      {modo === 'oscuro' ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="luz-explorar" cx="90%" cy="4%" rx="68%" ry="28%">
                <Stop offset="0" stopColor={colores.colorAcento} stopOpacity={0.08} />
                <Stop offset="0.55" stopColor={colores.colorAcento} stopOpacity={0.035} />
                <Stop offset="1" stopColor={colores.colorAcento} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#luz-explorar)" />
          </Svg>
        </View>
      ) : null}
      <FondoBarraEstado />
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="explorar"
        onScrollBeginDrag={tocarLista}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => {
              // D-144: actualizar aplica la ubicación que esperaba y vuelve a ordenar.
              tocada.current = false;
              aplicarUbicacionEnEspera();
              void actualizarUbicacionPasiva();
              alRefrescar();
            }}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenNav,
          },
        ]}
      >
        <Entrada
          indice={0}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          <View style={[estilos.margen, estilos.cabecera]}>
            <View style={estilos.saludo}>
              <Text style={[tipografia.textoChicoMedio, { color: colores.colorTextoSecundario }]}>
                {perfil ? t.saludo(primerNombre(perfil)) : t.saludoInvitado}
              </Text>
              <TituloDestacado
                tramos={[linea1, { texto: te }, { texto: haces, resaltado: true }, { texto: hoy }]}
                estilo={tipografia.tituloDetalle}
              />
            </View>
            {invitado ? null : <CampanaNotificaciones destino="/(cliente)/notificaciones" />}
          </View>
        </Entrada>

        {!enLinea ? (
          <View style={estilos.margen}>
            <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt || proximas.dataUpdatedAt} />
          </View>
        ) : null}

        {perfil && esPropietario(perfil) ? (
          <Entrada
            indice={1}
            paso={pasoEntrada}
            duracion={duracionEntrada}
            activo={contenidoListoParaEntrar}
          >
            <View style={estilos.margen}>
              <Aviso tipo="informacion" mensaje={textos.avisoPanel} testID="aviso-panel" />
            </View>
          </Entrada>
        ) : null}

        <Entrada
          indice={1}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          <View style={estilos.margen}>
            <View
              style={[
                estilos.buscador,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Icono nombre="buscar" color={colores.colorTextoSecundario} tamano={20} />
              <TextInput
                accessibilityLabel={t.buscar}
                placeholder={t.pistaBuscar}
                placeholderTextColor={colores.colorTextoSecundario}
                cursorColor={colores.colorPrimario}
                selectionColor={colores.colorPrimario}
                value={filtros.texto}
                onChangeText={(texto) => cambiarFiltros({ texto })}
                maxLength={LARGO_MAXIMO_BUSQUEDA}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[tipografia.cuerpoMedio, estilos.entrada, { color: colores.colorTinta }]}
                testID="campo-buscar"
              />
              {filtros.texto ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.borrarBusqueda}
                  onPress={() => {
                    haptica.toque();
                    cambiarFiltros({ texto: '' });
                  }}
                  style={estilos.botonFiltros}
                  testID="boton-borrar-busqueda"
                >
                  <Icono nombre="cerrar" color={colores.colorTextoSecundario} tamano={18} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={activos ? t.abrirFiltrosActivos(activos) : t.abrirFiltros}
                onPress={() => {
                  haptica.toque();
                  setFiltrosAbiertos(true);
                }}
                style={estilos.botonFiltros}
                testID="boton-filtros"
              >
                <Icono nombre="filtro" color={colores.colorTinta} tamano={20} />
                {activos ? (
                  <View
                    style={[estilos.contadorFiltros, { backgroundColor: colores.colorPrimario }]}
                    testID="contador-filtros"
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={[tipografia.ayuda, { color: colores.colorSobrePrimario }]}
                    >
                      {activos}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            </View>
          </View>
        </Entrada>

        {/* D-140: al buscar, la lista sube: ni la próxima cita ni el asesor la empujan. */}
        {proxima && !invitado && !buscandoTexto ? (
          <Entrada
            indice={2}
            paso={pasoEntrada}
            duracion={duracionEntrada}
            activo={contenidoListoParaEntrar}
          >
            <View style={estilos.margen}>
              <TicketProximaCita
                cita={proxima}
                alAbrir={() => frenar(() => router.push(`/citas/${proxima.id}`))}
              />
            </View>
          </Entrada>
        ) : null}

        <Entrada
          indice={3}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          {/* T8.30: degradado a la derecha mientras queden chips por ver. */}
          <FilaHorizontalDesvanecida
            accessibilityLabel={t.accesos}
            contentContainerStyle={estilos.chips}
            refDesplazamiento={filaChips}
            testID="fila-chips"
          >
            <Chip
              etiqueta={t.accesoTodo}
              seleccionado={esTodo(filtros)}
              alPresionar={mostrarTodoEnLista}
              testID="chip-todo"
            />
            <Chip
              etiqueta={
                buscandoUbicacion
                  ? t.buscandoUbicacion
                  : filtros.radioKm !== undefined && filtros.radioKm !== RADIO_CERCA_KM
                    ? t.accesoHastaKm(filtros.radioKm)
                    : t.accesoCerca
              }
              seleccionado={filtros.radioKm !== undefined}
              alPresionar={alternarCerca}
              testID="chip-cerca"
            />
            <Chip
              etiqueta={t.accesoLibreHoy}
              seleccionado={filtros.cuando === 'hoy'}
              alPresionar={() => alternarCuando('hoy')}
              testID="chip-libre-hoy"
            />
            <Chip
              etiqueta={t.abiertaAhora}
              seleccionado={filtros.cuando === 'abierta'}
              alPresionar={() => alternarCuando('abierta')}
              testID="chip-abierta"
            />
            <Chip
              etiqueta={t.accesoLibreManana}
              seleccionado={filtros.cuando === 'manana'}
              alPresionar={() => alternarCuando('manana')}
              testID="chip-libre-manana"
            />
            <Chip
              etiqueta={t.accesoCuatroMas}
              etiquetaAccesible={t.cuatroMasAccesible}
              seleccionado={filtros.cuatroMas}
              alPresionar={() => cambiarFiltros({ cuatroMas: !filtros.cuatroMas })}
              testID="chip-cuatro-mas"
            />
            <Chip
              etiqueta={t.accesoFavoritas}
              seleccionado={!invitado && filtros.favoritas}
              alPresionar={alternarFavoritas}
              testID="chip-favoritas"
            />
          </FilaHorizontalDesvanecida>
        </Entrada>

        {avisoUbicacion ? (
          <View style={estilos.margen}>
            <Aviso mensaje={avisoUbicacion} testID="aviso-ubicacion" />
          </View>
        ) : null}
        {favorita.isError ? (
          <View style={estilos.margen}>
            <Aviso
              mensaje={mensajeDeError(favorita.error, { NO_ENCONTRADO: t.errorFavorita })}
              testID="aviso-favorita"
            />
          </View>
        ) : null}

        {buscandoTexto ? null : (
          <Entrada
            indice={4}
            paso={pasoEntrada}
            duracion={duracionEntrada}
            activo={contenidoListoParaEntrar}
          >
            <TarjetaAsesor
              alAbrir={() => {
                if (pedirCuenta('asesor')) return;
                frenar(() => router.push('/(cliente)/(pestanas)/asesor'));
              }}
            />
          </Entrada>
        )}

        <View style={estilos.seccion} onTouchStart={tocarLista}>
          {barberias.length > 0 ? (
            <>
              <Entrada
                indice={5}
                paso={pasoEntrada}
                duracion={duracionEntrada}
                activo={contenidoListoParaEntrar}
              >
                <View style={[estilos.margen, estilos.tituloSeccion]}>
                  <Text
                    accessibilityRole="header"
                    style={[
                      tipografia.tituloEstado,
                      estilos.tituloBarberias,
                      { color: colores.colorTinta },
                    ]}
                  >
                    {t.seccionBarberias}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t.etiquetaVerTodas}
                    style={estilos.enlaceSeccion}
                    onPress={() => {
                      haptica.toque();
                      frenar(() => router.push('/(cliente)/barberias'));
                    }}
                    testID="ver-todas"
                  >
                    <Text style={[tipografia.enlace, { color: colores.colorTextoSecundario }]}>
                      {t.verTodas}
                    </Text>
                  </Pressable>
                </View>
              </Entrada>
              {!desactualizada && todasQuedanLejos(aplicados, barberias[0]) ? (
                <View style={estilos.margen}>
                  <Aviso tipo="informacion" mensaje={t.todasLejos} testID="aviso-lejos" />
                </View>
              ) : null}
              <Atenuado activo={desactualizada}>
                <FlatList
                  ref={carrusel}
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  testID="lista-barberias"
                  onScrollBeginDrag={tocarLista}
                  data={barberias}
                  keyExtractor={(barberia) => barberia.id}
                  renderItem={({ item, index }) => (
                    <Entrada indice={index} animar={cascada}>
                      <TarjetaBarberia
                        barberia={item}
                        ahora={ahora}
                        ancho={anchoTarjeta}
                        portadaRecta
                        alAlternarFavorita={alternarFavorita}
                        alApoyar={() => anticipar(item.id)}
                        alPresionar={() =>
                          frenar(() =>
                            router.push({
                              pathname: '/(cliente)/barberias/[id]',
                              params: { id: item.id },
                            }),
                          )
                        }
                      />
                    </Entrada>
                  )}
                  ListFooterComponent={
                    consulta.isFetchingNextPage ? esqueletos('esqueleto-mas') : undefined
                  }
                  onEndReached={cargarMas}
                  onEndReachedThreshold={0.5}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={estilos.carrusel}
                />
              </Atenuado>
            </>
          ) : (
            vacio()
          )}
          {avisoPie ? <View style={estilos.margen}>{avisoPie}</View> : null}
        </View>
      </ScrollView>
      <HojaFiltrosExplorar
        visible={filtrosAbiertos}
        alCerrar={() => setFiltrosAbiertos(false)}
        filtros={filtros}
        total={
          pendiente || desactualizada || consulta.isError
            ? undefined
            : consulta.data?.pages[0]?.meta.total
        }
        aviso={avisoUbicacion}
        buscando={buscandoUbicacion}
        alCambiar={cambiarFiltros}
        alElegirRadio={elegirRadio}
        alElegirOrden={elegirOrden}
        alAlternarFavoritas={alternarFavoritas}
        alLimpiar={mostrarTodoEnLista}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio4 },
  margen: { paddingHorizontal: espacios.espacio5 },
  cabecera: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  saludo: { flex: 1, gap: espacios.espacio2 },
  buscador: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    minHeight: ALTO_BUSCADOR,
    paddingLeft: espacios.espacio4,
    paddingRight: espacios.espacio1,
    paddingVertical: espacios.espacio1,
  },
  botonFiltros: {
    alignItems: 'center',
    height: TAMANO_BOTON_FILTROS,
    justifyContent: 'center',
    width: TAMANO_BOTON_FILTROS,
  },
  contadorFiltros: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    justifyContent: 'center',
    minWidth: 18,
    paddingHorizontal: 4,
    position: 'absolute',
    right: 2,
    top: 2,
  },
  entrada: { flex: 1, minHeight: TAMANO_BOTON_FILTROS, paddingVertical: espacios.espacio2 },
  tituloSeccion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  tituloBarberias: { flexShrink: 1 },
  enlaceSeccion: { justifyContent: 'center', minHeight: 44 },
  chips: { gap: espacios.espacio2, paddingHorizontal: espacios.espacio5 },
  seccion: { gap: espacios.espacio1 },
  carrusel: { flexDirection: 'row', gap: espacios.espacio3, paddingHorizontal: espacios.espacio5 },
  esqueletos: { overflow: 'hidden' },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5, width: '100%' },
  circulo: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: TAMANO_CIRCULO_VACIO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO_VACIO,
  },
});
