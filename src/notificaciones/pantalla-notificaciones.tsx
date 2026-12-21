// Bandeja de notificaciones compartida entre cliente y barbero (E4B.D, D-54, RN-NOT-C, T8.10).
// Agrupa por Hoy, Esta semana y Anteriores en hora local del dispositivo; soporta cursor infinito,
// pull-to-refresh, "Marcar todas como leídas" y navegación mediante destinoDeAviso.
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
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

import type { NotificacionUsuario } from '@/api/contrato';
import {
  useMarcarNotificacionLeida,
  useMarcarTodasLeidas,
  useNotificaciones,
} from '@/api/notificaciones';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { useSesion } from '@/sesion/proveedor-sesion';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

import { agruparNotificaciones, formatearHoraNotificacion } from './agrupar';
import { abrirDestinoAviso } from './abrir-aviso';
import { datosTocaVolver } from './push';

const t = textos.notificaciones;
const TAMANO_ATRAS = 44;
const MARGEN_TACTIL = 2;
const TAMANO_ICONO = 20;
const TAMANO_ICONO_AVISO = 18;
const TAMANO_CIRCULO_AVISO = 36;
const TAMANO_CIRCULO_VACIO = 56;
const TAMANO_PUNTO = 8;
const ALTO_ESQUELETO = 92;
const UMBRAL_CARGA_SCROLL = 180;

function iconoDeNotificacion(tipo: string): NombreIcono {
  if (tipo === 'CITA_CANCELADA') return 'alerta';
  if (tipo === 'CITA_SERVICIO_CAMBIADO') return 'tijera';
  if (tipo === 'HORARIO_LIBERADO') return 'reloj';
  if (tipo === 'RESENA_SOLICITADA') return 'estrella';
  if (tipo === 'TOCA_VOLVER') return 'tijera';
  if (tipo === 'BLOQUEO_RECHAZADO') return 'alerta';
  if (tipo === 'BLOQUEO_CREADO' || tipo === 'BLOQUEO_POR_APROBAR') return 'reloj';
  if (tipo === 'CITA_CREADA' || tipo === 'RECORDATORIO_CITA') return 'calendario';
  return 'campana';
}

export function PantallaNotificaciones() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const avisoBreve = useAvisoBreve();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { activa } = useSesion();
  const esBarbero = activa !== null && activa !== undefined;

  const consulta = useNotificaciones();
  const marcarLeida = useMarcarNotificacionLeida();
  const marcarTodas = useMarcarTodasLeidas();
  const reservaDeNuevo = useReservarDeNuevo();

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

  const noLeidasEnPrimeraPagina = consulta.data?.pages[0]?.meta.noLeidas ?? 0;
  const hayNoLeidas =
    noLeidasEnPrimeraPagina > 0 || notificaciones.some((item) => item.leidaEn === null);

  const volver = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(esBarbero ? '/agenda/hoy' : '/explorar');
  };

  const alTocarNotificacion = (item: NotificacionUsuario) => {
    haptica.toque();
    if (item.leidaEn === null) {
      marcarLeida.mutate(item.id);
    }
    if (!esBarbero) {
      const tocaVolver = datosTocaVolver(item.datos);
      if (tocaVolver) {
        void reservaDeNuevo.reservar({
          id: item.id,
          barberia: { id: tocaVolver.barberiaId },
          servicio: { id: tocaVolver.servicioId },
          barbero: { id: tocaVolver.barberoId },
        });
        return;
      }
    }
    void abrirDestinoAviso(item.datos, esBarbero, {
      clienteConsultas,
      navegar: (destino) => router.navigate(destino),
      avisar: avisoBreve.mostrar,
    });
  };

  const alMarcarTodas = () => {
    if (marcarTodas.isPending) return;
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

  const contenido = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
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
        <View style={estilos.lista} testID="error-notificaciones">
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
              {t.vacioTexto}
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
        {reservaDeNuevo.mensaje ? (
          <Aviso mensaje={reservaDeNuevo.mensaje} testID="error-reservar-de-nuevo" />
        ) : null}
        {grupos.map((grupo) => (
          <View key={grupo.clave} style={estilos.grupo} testID={`grupo-${grupo.clave}`}>
            <Text
              accessibilityRole="header"
              style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
            >
              {grupo.titulo}
            </Text>
            <View style={estilos.lista}>
              {grupo.elementos.map((item) => {
                const sinLeer = item.leidaEn === null;
                const fecha = formatearHoraNotificacion(item.creadoEn);
                const icono = iconoDeNotificacion(item.tipo);
                const etiqueta = sinLeer
                  ? `${t.sinLeer}. ${item.titulo}. ${item.cuerpo}. ${fecha}`
                  : `${item.titulo}. ${item.cuerpo}. ${fecha}`;

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={etiqueta}
                    onPress={() => alTocarNotificacion(item)}
                    testID={`notificacion-${item.id}`}
                    style={({ pressed }) => [
                      estilos.tarjeta,
                      {
                        backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
                        borderColor: colores.colorBorde,
                      },
                    ]}
                  >
                    <View
                      style={[
                        estilos.circuloIcono,
                        {
                          backgroundColor: colores.colorFondo,
                          borderColor: colores.colorBorde,
                        },
                      ]}
                    >
                      <Icono
                        nombre={icono}
                        color={colores.colorTextoSecundario}
                        tamano={TAMANO_ICONO_AVISO}
                      />
                    </View>
                    <View style={estilos.cuerpoTarjeta}>
                      <View style={estilos.filaSuperior}>
                        <Text
                          style={[
                            sinLeer ? tipografia.cuerpoFuerte : tipografia.cuerpoMedio,
                            estilos.tituloTarjeta,
                            { color: colores.colorTinta },
                          ]}
                        >
                          {item.titulo}
                        </Text>
                        <View style={estilos.marcaHora}>
                          <Text
                            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
                          >
                            {fecha}
                          </Text>
                          {sinLeer ? (
                            <View
                              style={[
                                estilos.puntoSinLeer,
                                { backgroundColor: colores.colorPrimario },
                              ]}
                              testID={`punto-sin-leer-${item.id}`}
                            />
                          ) : null}
                        </View>
                      </View>
                      <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                        {item.cuerpo}
                      </Text>
                    </View>
                  </Pressable>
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
            refreshing={consulta.isRefetching && !consulta.isFetchingNextPage}
            onRefresh={() => void consulta.refetch()}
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
        <View style={estilos.encabezado}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textos.volver}
            hitSlop={MARGEN_TACTIL}
            testID="boton-volver"
            onPress={() => {
              haptica.toque();
              volver();
            }}
            style={[estilos.atras, { backgroundColor: colores.colorSuperficie }]}
          >
            <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO} />
          </Pressable>
          <Entrada indice={0}>
            <View style={estilos.cabeceraTexto}>
              <TituloDestacado
                tramos={[t.titulo[0], { texto: t.titulo[1] }]}
                testID="titulo-pantalla"
              />
              {hayNoLeidas ? (
                <View style={estilos.accionMarcarTodas}>
                  <Boton
                    etiqueta={t.marcarTodas}
                    tipo="texto"
                    cargando={marcarTodas.isPending}
                    alPresionar={alMarcarTodas}
                    testID="boton-marcar-todas"
                  />
                </View>
              ) : null}
            </View>
          </Entrada>
        </View>
        {contenido()}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  encabezado: { gap: espacios.espacio5 },
  cabeceraTexto: { gap: espacios.espacio1 },
  accionMarcarTodas: { alignSelf: 'flex-start', marginLeft: -espacios.espacio2 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  grupos: { gap: espacios.espacio5 },
  grupo: { gap: espacios.espacio3 },
  lista: { gap: espacios.espacioOpcion },
  tarjeta: {
    alignItems: 'flex-start',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  circuloIcono: {
    alignItems: 'center',
    borderRadius: TAMANO_CIRCULO_AVISO / 2,
    borderWidth: 1,
    height: TAMANO_CIRCULO_AVISO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO_AVISO,
  },
  cuerpoTarjeta: { flex: 1, gap: espacios.espacioIcono },
  filaSuperior: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  tituloTarjeta: { flex: 1 },
  marcaHora: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  puntoSinLeer: {
    borderRadius: TAMANO_PUNTO / 2,
    height: TAMANO_PUNTO,
    width: TAMANO_PUNTO,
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
