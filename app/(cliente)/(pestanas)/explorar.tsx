// Explorar (App 2.0, nodos 56:20 y 76:949; T2.12, T2.16 y T8.20): búsqueda mientras escribe, ticket de
// la próxima cita, accesos rápidos (cerca de ti, abierta ahora, libre hoy, mejor valoradas y
// favoritas), hoja de filtros, tarjeta del asesor y carrusel con corazón de favorita, estrellas,
// distancia y "Libre hoy" (BUS-01, BUS-02, BUS-03, BUS-04, BUS-09, RN-BUS-A, D-26, D-58).
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIMITE_BARBERIAS, useAlternarFavorita, useBarberias } from '@/api/barberias';
import { ESTADOS_PROXIMAS, useMisCitas } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { FilaHorizontalDesvanecida } from '@/componentes/fila-horizontal-desvanecida';
import { HojaFiltrosExplorar } from '@/componentes/hoja-filtros-explorar';
import { Icono } from '@/componentes/icono';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TicketProximaCita } from '@/componentes/ticket-proxima-cita';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import {
  aConsulta,
  cambiarFiltros,
  hayFiltrosActivos,
  reiniciarFiltros,
  useFiltrosExplorar,
} from '@/explorar/filtros';
import { useSesion } from '@/sesion/proveedor-sesion';
import { esPropietario, primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import type { BarberiaListada } from '@/api/contrato';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { useValorConRetardo } from '@/utilidades/retardo';
import { obtenerUbicacion } from '@/utilidades/ubicacion';

// busqueda.md, Pantallas: se busca 300 ms después de la última tecla.
const RETARDO_BUSQUEDA = 300;
const LARGO_MAXIMO_BUSQUEDA = 80;
const ESQUELETOS = [0, 1, 2];
const ALTO_BUSCADOR = 52;
const TAMANO_CIRCULO_VACIO = 56;
const TAMANO_ICONO_VACIO = 24;
const t = textos.explorar;
const MENSAJES_UBICACION = {
  negada: t.ubicacionNegada,
  'no-disponible': t.ubicacionNoDisponible,
  'tiempo-agotado': t.ubicacionTiempo,
  error: t.ubicacionError,
} as const;

export default function Explorar() {
  const { perfil } = useSesion();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const filtros = useFiltrosExplorar();
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [buscandoUbicacion, setBuscandoUbicacion] = useState(false);
  const buscandoRef = useRef(false);
  const solicitudUbicacion = useRef(0);
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | undefined>();
  const busqueda = useValorConRetardo(filtros.texto.trim(), RETARDO_BUSQUEDA);
  const consulta = useBarberias(aConsulta(filtros, busqueda));
  const proximas = useMisCitas({ estados: ESTADOS_PROXIMAS, desdeAhora: true });
  const favorita = useAlternarFavorita();

  if (!perfil) return <PantallaCarga />;

  const barberias = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const hayFiltros = hayFiltrosActivos(filtros, busqueda);
  const proxima = proximas.data?.pages[0]?.datos[0];
  const [linea1, te, haces, hoy] = t.titulo;

  const quitarFiltros = () => {
    haptica.toque();
    // Descarta una ubicación que aún esté en camino.
    solicitudUbicacion.current += 1;
    buscandoRef.current = false;
    setBuscandoUbicacion(false);
    setAvisoUbicacion(undefined);
    reiniciarFiltros();
  };

  const alternarFavorita = (barberia: BarberiaListada) =>
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );

  // RN-BUS-A: el permiso se pide solo aquí, al tocar "Cerca de ti"; la posición queda en memoria.
  const alternarCerca = async () => {
    // Mientras llega la ubicación, los toques repetidos no hacen nada.
    if (buscandoRef.current) return;
    setAvisoUbicacion(undefined);
    if (filtros.orden === 'cercania') {
      cambiarFiltros({ orden: 'nombre', ubicacion: undefined });
      return;
    }
    const solicitud = (solicitudUbicacion.current += 1);
    buscandoRef.current = true;
    setBuscandoUbicacion(true);
    const resultado = await obtenerUbicacion();
    // Quitar filtros mientras tanto invalida la solicitud: la respuesta tardía se descarta.
    if (solicitud !== solicitudUbicacion.current) return;
    buscandoRef.current = false;
    setBuscandoUbicacion(false);
    if (resultado.estado === 'ok') {
      cambiarFiltros({ orden: 'cercania', ubicacion: resultado.coordenadas });
    } else {
      setAvisoUbicacion(MENSAJES_UBICACION[resultado.estado]);
    }
  };

  const alternarValoradas = () =>
    cambiarFiltros({ orden: filtros.orden === 'valoracion' ? 'nombre' : 'valoracion' });

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const esqueletos = (prefijo: string) => (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={estilos.carrusel}
      testID={`${prefijo}-barberias`}
    >
      {ESQUELETOS.map((indice) => (
        <EsqueletoTarjetaBarberia key={indice} />
      ))}
    </View>
  );

  const vacio = () => {
    if (!enLinea && barberias.length === 0) {
      return (
        <View style={estilos.sinResultados} testID="explorar-sin-conexion">
          <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
            {textos.sinConexion.explorarVacio}
          </Text>
        </View>
      );
    }
    if (consulta.isPending) return esqueletos('esqueleto');
    if (consulta.isError) {
      return (
        <View style={[estilos.estado, estilos.margen]} testID="error-explorar">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void reintentarConRed(() => consulta.refetch())}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    return (
      <Entrada>
        <View style={estilos.sinResultados} testID="sin-resultados">
          <View
            style={[
              estilos.circulo,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
            testID="icono-sin-resultados"
          >
            <Icono nombre="buscar" color={colores.colorTinta} tamano={TAMANO_ICONO_VACIO} />
          </View>
          <Text
            accessibilityRole="header"
            style={[estilos.tituloVacio, { color: colores.colorTinta }]}
          >
            {t.sinResultadosTitulo}
          </Text>
          <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
            {hayFiltros ? t.sinResultados(busqueda) : t.sinBarberias}
          </Text>
          {hayFiltros ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.quitarFiltros}
              hitSlop={espacios.espacio3}
              onPress={quitarFiltros}
              testID="boton-quitar-filtros"
            >
              <Text style={[tipografia.enlace, { color: colores.colorTextoPrimario }]}>
                {t.quitarFiltros}
              </Text>
            </Pressable>
          ) : null}
        </View>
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
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="explorar"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
            paddingTop: margenes.top + espacios.espacio5,
            paddingBottom: margenes.bottom + MARGEN_NAV_FLOTANTE,
          },
        ]}
      >
        <Entrada indice={0}>
          <View style={[estilos.margen, estilos.cabecera]}>
            <View style={estilos.saludo}>
              <Text style={[tipografia.textoChicoMedio, { color: colores.colorTextoSecundario }]}>
                {t.saludo(primerNombre(perfil))}
              </Text>
              <TituloDestacado
                tramos={[linea1, { texto: te }, { texto: haces, resaltado: true }, { texto: hoy }]}
              />
            </View>
            <CampanaNotificaciones destino="/(cliente)/notificaciones" />
          </View>
        </Entrada>

        {!enLinea ? (
          <View style={estilos.margen}>
            <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt || proximas.dataUpdatedAt} />
          </View>
        ) : null}

        {esPropietario(perfil) ? (
          <Entrada indice={1}>
            <View style={estilos.margen}>
              <Aviso tipo="informacion" mensaje={textos.avisoPanel} testID="aviso-panel" />
            </View>
          </Entrada>
        ) : null}

        <Entrada indice={1}>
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
              <BotonCircular
                icono="filtro"
                etiqueta={t.abrirFiltros}
                alPresionar={() => setFiltrosAbiertos(true)}
                testID="boton-filtros"
              />
            </View>
          </View>
        </Entrada>

        {proxima ? (
          <Entrada indice={2}>
            <View style={estilos.margen}>
              <TicketProximaCita
                cita={proxima}
                alAbrir={() => router.push(`/citas/${proxima.id}`)}
              />
            </View>
          </Entrada>
        ) : null}

        <Entrada indice={3}>
          {/* T8.30: degradado a la derecha mientras queden chips por ver. */}
          <FilaHorizontalDesvanecida
            accessibilityLabel={t.accesos}
            contentContainerStyle={estilos.chips}
            testID="fila-chips"
          >
            <Chip
              etiqueta={buscandoUbicacion ? t.buscandoUbicacion : t.accesoCerca}
              seleccionado={filtros.orden === 'cercania'}
              alPresionar={() => void alternarCerca()}
              testID="chip-cerca"
            />
            <Chip
              etiqueta={t.abiertaAhora}
              seleccionado={filtros.abierta}
              alPresionar={() => cambiarFiltros({ abierta: !filtros.abierta })}
              testID="chip-abierta"
            />
            <Chip
              etiqueta={t.accesoLibreHoy}
              seleccionado={filtros.libreHoy}
              alPresionar={() => cambiarFiltros({ libreHoy: !filtros.libreHoy })}
              testID="chip-libre-hoy"
            />
            <Chip
              etiqueta={t.accesoMejorValoradas}
              seleccionado={filtros.orden === 'valoracion'}
              alPresionar={alternarValoradas}
              testID="chip-valoradas"
            />
            <Chip
              etiqueta={t.accesoFavoritas}
              seleccionado={filtros.favoritas}
              alPresionar={() => cambiarFiltros({ favoritas: !filtros.favoritas })}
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

        <Entrada indice={4}>
          <TarjetaAsesor alAbrir={() => router.push('/(cliente)/(pestanas)/asesor')} />
        </Entrada>

        <View style={estilos.seccion}>
          {barberias.length > 0 ? (
            <>
              <Entrada indice={5}>
                <View style={[estilos.margen, estilos.tituloSeccion]}>
                  <Text
                    accessibilityRole="header"
                    style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
                  >
                    {t.seccionBarberias}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t.etiquetaVerTodas}
                    hitSlop={espacios.espacio3}
                    onPress={() => {
                      haptica.toque();
                      router.push('/(cliente)/barberias');
                    }}
                    testID="ver-todas"
                  >
                    <Text style={[tipografia.enlace, { color: colores.colorTextoPrimario }]}>
                      {t.verTodas}
                    </Text>
                  </Pressable>
                </View>
              </Entrada>
              <FlatList
                horizontal
                testID="lista-barberias"
                data={barberias}
                keyExtractor={(barberia) => barberia.id}
                renderItem={({ item, index }) => (
                  <Entrada indice={index % LIMITE_BARBERIAS}>
                    <TarjetaBarberia
                      barberia={item}
                      alAlternarFavorita={alternarFavorita}
                      alPresionar={() =>
                        router.push({
                          pathname: '/(cliente)/barberias/[id]',
                          params: { id: item.id },
                        })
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
        servicio={filtros.servicio}
        abierta={filtros.abierta}
        alElegirServicio={(servicio) => cambiarFiltros({ servicio })}
        alCambiarAbierta={(abierta) => cambiarFiltros({ abierta })}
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
  saludo: { flex: 1, gap: espacios.espacio1 },
  buscador: {
    alignItems: 'center',
    borderRadius: ALTO_BUSCADOR / 2,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    height: ALTO_BUSCADOR,
    paddingLeft: espacios.espacio4,
    paddingRight: espacios.espacio1,
  },
  entrada: { flex: 1, paddingVertical: 0 },
  tituloSeccion: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chips: { gap: espacios.espacio2, paddingHorizontal: espacios.espacio5 },
  seccion: { gap: espacios.espacio3 },
  carrusel: { flexDirection: 'row', gap: espacios.espacio3, paddingHorizontal: espacios.espacio5 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5, width: '100%' },
  sinResultados: {
    alignItems: 'center',
    gap: espacios.espacioCompacto,
    paddingHorizontal: espacios.espacio5,
    paddingTop: espacios.espacio6,
    width: '100%',
  },
  circulo: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: TAMANO_CIRCULO_VACIO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO_VACIO,
  },
  tituloVacio: { ...tipografia.tituloEstado, textAlign: 'center' },
  textoVacio: { ...tipografia.cuerpoMedio, textAlign: 'center' },
});
