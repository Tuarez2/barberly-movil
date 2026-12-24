// Bandeja de notificaciones compartida entre cliente y barbero (E4D.AF, D-114; E4B.D, D-54,
// RN-NOT-C; E4D.AR, D-126). Agrupa por Hoy, Esta semana y Anteriores en hora local del dispositivo;
// filas iguales separadas por una línea, barra superior con «N sin leer» y «Marcar leídas», cursor
// infinito, refresco solo al deslizar y navegación mediante destinoDeAviso.
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import type { NotificacionUsuario } from '@/api/contrato';
import {
  useMarcarNotificacionLeida,
  useMarcarTodasLeidas,
  useNotificaciones,
} from '@/api/notificaciones';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { EncabezadoPantalla } from '@/componentes/encabezado-pantalla';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { useSesion } from '@/sesion/proveedor-sesion';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';

import { abrirDestinoAviso } from './abrir-aviso';
import { agruparNotificaciones, formatearHoraNotificacion } from './agrupar';
import { FilaNotificacion } from './fila-notificacion';
import { accionDeAviso, datosTocaVolver } from './push';

const t = textos.notificaciones;
const TAMANO_BOTON_AJUSTES = 44;
const TAMANO_ICONO = 20;
const TAMANO_ICONO_BARRA = 18;
const TAMANO_CIRCULO_VACIO = 56;
const ALTO_ESQUELETO = 92;
const UMBRAL_CARGA_SCROLL = 180;
const ALTO_MINIMO_ACCION = 44;

export function PantallaNotificaciones() {
  const router = useRouter();
  const frenar = useFreno();
  const clienteConsultas = useQueryClient();
  const avisoBreve = useAvisoBreve();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { perfil, activa } = useSesion();
  const esBarbero = activa !== null && activa !== undefined;

  const consulta = useNotificaciones();
  const { refrescando, alRefrescar } = useRefrescoManual(consulta.refetch);
  const marcarLeida = useMarcarNotificacionLeida();
  const marcarTodas = useMarcarTodasLeidas();
  const reservaDeNuevo = useReservarDeNuevo();
  const [errorReservaId, setErrorReservaId] = useState<string | null>(null);
  const focoRef = useRef<symbol | null>(null);
  useFocusEffect(
    useCallback(() => {
      focoRef.current = Symbol();
      return () => {
        focoRef.current = null;
      };
    }, []),
  );

  const notificaciones = useMemo(() => {
    const vistas = new Set<string>();
    const lista: NotificacionUsuario[] = [];
    for (const pagina of consulta.data?.pages ?? []) {
      for (const item of pagina.datos) {
        if (vistas.has(item.id)) continue;
        vistas.add(item.id);
        lista.push(item);
      }
    }
    return lista;
  }, [consulta.data]);

  const grupos = useMemo(() => agruparNotificaciones(notificaciones), [notificaciones]);

  const noLeidasMeta = consulta.data?.pages[0]?.meta.noLeidas;
  const totalNoLeidas =
    noLeidasMeta !== undefined ? noLeidasMeta : (perfil?.notificacionesNoLeidas ?? 0);
  // D-126: la barra se ve siempre que haya avisos: «N sin leer» o «Todo leído» con el mismo alto.
  const mostrarResumen =
    !consulta.isPending && !(consulta.isError && !consulta.data) && notificaciones.length > 0;
  const reservando = reservaDeNuevo.cargandoId !== null;

  const alTocarNotificacion = (item: NotificacionUsuario) => {
    if (reservaDeNuevo.cargandoId !== null) return;
    const foco = focoRef.current;
    if (foco === null) return;
    const sigueEnBandeja = () => focoRef.current === foco;
    haptica.toque();
    reservaDeNuevo.limpiarMensaje();
    setErrorReservaId(null);
    if (item.leidaEn === null) {
      marcarLeida.mutate(item.id);
    }
    if (!esBarbero) {
      const tocaVolver = datosTocaVolver(item.datos);
      if (tocaVolver) {
        setErrorReservaId(item.id);
        void reservaDeNuevo.reservar(
          {
            id: item.id,
            barberia: { id: tocaVolver.barberiaId },
            servicio: { id: tocaVolver.servicioId },
            barbero: { id: tocaVolver.barberoId },
          },
          sigueEnBandeja,
        );
        return;
      }
    }
    void abrirDestinoAviso(item.datos, esBarbero, {
      clienteConsultas,
      navegar: (destino) => {
        if (sigueEnBandeja()) frenar(() => router.navigate(destino));
      },
      avisar: (mensaje) => {
        if (sigueEnBandeja()) avisoBreve.mostrar(mensaje);
      },
    });
  };

  const alMarcarTodas = () => {
    if (marcarTodas.isPending) return;
    haptica.toque();
    marcarTodas.mutate(undefined, {
      onSuccess: () => haptica.exito(),
      onError: () => haptica.error(),
    });
  };

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage) {
      void consulta.fetchNextPage();
    }
  };

  const alDesplazar = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = evento.nativeEvent;
    const distanciaAlFinal = contentSize.height - (layoutMeasurement.height + contentOffset.y);
    if (distanciaAlFinal <= UMBRAL_CARGA_SCROLL) {
      cargarMas();
    }
  };

  const botonAjustes = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.ajustesAvisos}
      onPress={() => {
        haptica.toque();
        frenar(() =>
          router.push(
            esBarbero
              ? '/(barbero)/agenda/perfil/notificaciones'
              : '/(cliente)/perfil/notificaciones',
          ),
        );
      }}
      style={[estilos.botonAjustes, { backgroundColor: colores.colorSuperficie }]}
      testID="boton-ajustes-avisos"
    >
      <Icono nombre="tuerca" color={colores.colorTinta} tamano={TAMANO_ICONO} />
    </Pressable>
  );

  const contenido = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.esqueletos}
          testID="esqueleto-notificaciones"
        >
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
        </View>
      );
    }

    if (consulta.isError && !consulta.data) {
      return (
        <View style={estilos.esqueletos} testID="error-notificaciones">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar"
          />
        </View>
      );
    }

    if (notificaciones.length === 0) {
      return (
        <Entrada indice={1}>
          <View style={estilos.vacio} testID="sin-notificaciones">
            <View
              style={[
                estilos.circuloVacio,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Icono nombre="campana" color={colores.colorTextoSecundario} tamano={24} />
            </View>
            <Text
              accessibilityRole="header"
              style={[estilos.tituloVacio, { color: colores.colorTinta }]}
            >
              {t.vacioTitulo}
            </Text>
            <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
              {esBarbero ? t.vacioTextoBarbero : t.vacioTexto}
            </Text>
          </View>
        </Entrada>
      );
    }

    return (
      <View style={estilos.grupos}>
        {marcarTodas.isError ? (
          <Aviso mensaje={mensajeDeError(marcarTodas.error)} testID="error-marcar-todas" />
        ) : null}

        {grupos.map((grupo) => (
          <View key={grupo.clave} style={estilos.grupo} testID={`grupo-${grupo.clave}`}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
            >
              {grupo.titulo}
            </Text>
            <View>
              {grupo.elementos.map((item, indice) => {
                const esUltima = indice === grupo.elementos.length - 1;
                const sinLeer = item.leidaEn === null;
                const tieneErrorReserva =
                  errorReservaId === item.id && Boolean(reservaDeNuevo.mensaje);
                const fecha = formatearHoraNotificacion(item.creadoEn);
                const accion = accionDeAviso(item.datos, {
                  comoBarbero: esBarbero,
                  leida: !sinLeer,
                });

                return (
                  <View key={item.id}>
                    <FilaNotificacion
                      item={item}
                      fecha={fecha}
                      accion={accion}
                      ocupada={reservaDeNuevo.cargandoId === item.id}
                      bloqueada={reservando}
                      alPresionar={() => alTocarNotificacion(item)}
                    />
                    {tieneErrorReserva && reservaDeNuevo.mensaje ? (
                      <View style={estilos.errorBajoFila}>
                        <Aviso mensaje={reservaDeNuevo.mensaje} testID="error-reservar-de-nuevo" />
                      </View>
                    ) : null}
                    {!esUltima ? (
                      <View
                        style={[estilos.separador, { backgroundColor: colores.colorBorde }]}
                        testID={`separador-notificacion-${item.id}`}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {consulta.hasNextPage ? (
          <Boton
            etiqueta={t.cargarMas}
            tipo="secundario"
            cargando={consulta.isFetchingNextPage}
            etiquetaEnCurso={textos.enCurso.cargando}
            alPresionar={cargarMas}
            testID="boton-cargar-mas"
          />
        ) : null}

        {consulta.isRefetchError ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </View>
    );
  };

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        testID="pantalla-notificaciones"
        style={estilos.raiz}
        onScroll={alDesplazar}
        scrollEventThrottle={120}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={alRefrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <View style={estilos.bloqueEncabezado}>
          <EncabezadoPantalla
            tramos={[t.titulo[0], { texto: t.titulo[1] }]}
            accionDerecha={botonAjustes}
            respaldoVolver={esBarbero ? '/agenda/hoy' : '/explorar'}
          />
          {mostrarResumen ? (
            <View style={estilos.barraResumen} testID="barra-sin-leer">
              {totalNoLeidas > 0 ? (
                <>
                  <Text
                    style={[tipografia.textoChicoFuerte, { color: colores.colorTextoSecundario }]}
                    testID="contador-sin-leer"
                  >
                    {t.contadorSinLeer(totalNoLeidas)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.marcarTodas}
                    accessibilityState={{
                      disabled: marcarTodas.isPending,
                      busy: marcarTodas.isPending,
                    }}
                    disabled={marcarTodas.isPending}
                    onPress={alMarcarTodas}
                    style={[
                      estilos.botonMarcarTodas,
                      marcarTodas.isPending && estilos.cargandoMarcarTodas,
                    ]}
                    testID="boton-marcar-todas"
                  >
                    <Icono
                      nombre="dobleCheck"
                      color={colores.colorTinta}
                      tamano={TAMANO_ICONO_BARRA}
                    />
                    <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>
                      {t.marcarLeidas}
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Text
                  style={[tipografia.textoChicoFuerte, { color: colores.colorTextoSecundario }]}
                  testID="texto-todo-leido"
                >
                  {t.todoLeido}
                </Text>
              )}
            </View>
          ) : null}
        </View>
        {contenido()}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  bloqueEncabezado: { gap: espacios.espacio3 },
  botonAjustes: {
    alignItems: 'center',
    borderRadius: TAMANO_BOTON_AJUSTES / 2,
    height: TAMANO_BOTON_AJUSTES,
    justifyContent: 'center',
    width: TAMANO_BOTON_AJUSTES,
  },
  barraResumen: {
    alignItems: 'center',
    columnGap: espacios.espacio3,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    minHeight: ALTO_MINIMO_ACCION,
    rowGap: espacios.espacio2,
  },
  botonMarcarTodas: {
    alignItems: 'center',
    columnGap: espacios.espacio1,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_ACCION,
  },
  cargandoMarcarTodas: { opacity: 0.5 },
  esqueletos: { gap: espacios.espacioOpcion },
  grupos: { gap: espacios.espacio5 },
  grupo: { gap: espacios.espacio3 },
  separador: { height: StyleSheet.hairlineWidth },
  errorBajoFila: {
    marginTop: espacios.espacio2,
  },
  vacio: {
    alignItems: 'center',
    gap: espacios.espacioCompacto,
    paddingTop: espacios.espacio6,
  },
  circuloVacio: {
    alignItems: 'center',
    borderRadius: TAMANO_CIRCULO_VACIO / 2,
    borderWidth: 1,
    height: TAMANO_CIRCULO_VACIO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO_VACIO,
  },
  tituloVacio: { ...tipografia.tituloEstado, textAlign: 'center' },
  textoVacio: { ...tipografia.cuerpoMedio, textAlign: 'center' },
});
