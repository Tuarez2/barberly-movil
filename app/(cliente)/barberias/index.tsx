// Ver todas (T8.20, BUS-01, BUS-03, BUS-04, BUS-09, D-58): la lista completa de barberías, vertical y
// con scroll infinito, con los mismos filtros que Explorar.
import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAtrasSinHistorial } from '@/utilidades/usar-atras-sin-historial';
import { useRefrescoDeViejas } from '@/utilidades/usar-refresco-de-viejas';
import { useFreno } from '@/utilidades/freno';
import { CLAVE_BARBERIAS, useAlternarFavorita, useAnticiparBarberia } from '@/api/barberias';
import { useEnLinea } from '@/api/conexion';
import type { BarberiaListada } from '@/api/contrato';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Atenuado } from '@/componentes/atenuado';
import { BotonCircular } from '@/componentes/boton-circular';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { cambiarFiltros, quitarFiltros } from '@/explorar/filtros';
import { sinResultados, todasQuedanLejos } from '@/explorar/sin-resultados';
import { useConsultaExplorar } from '@/explorar/usar-consulta-explorar';
import { barberiasUnicas } from '@/explorar/tarjeta';
import { usePedirCuenta } from '@/sesion/pedir-cuenta';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { volverORespaldo } from '@/utilidades/navegacion';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';

const ESQUELETOS = [0, 1, 2];
const t = textos.explorar;

const CONSULTAS_AL_VOLVER = [{ queryKey: [...CLAVE_BARBERIAS, 'lista'] }] as const;

export default function VerTodasBarberias() {
  const router = useRouter();
  const frenar = useFreno();
  const anticipar = useAnticiparBarberia();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const { invitado } = useSesion();
  const pedirCuenta = usePedirCuenta();
  const { aplicados, desactualizada, consulta } = useConsultaExplorar(invitado);
  const ahora = useAhoraVisible();
  const { refrescando, alRefrescar } = useRefrescoManual(consulta.refetch);
  const favorita = useAlternarFavorita();
  // D-140: al volver, en silencio.
  useRefrescoDeViejas(CONSULTAS_AL_VOLVER);
  const barberias =
    desactualizada && consulta.fetchStatus === 'paused'
      ? []
      : barberiasUnicas(consulta.data?.pages);
  const lista = useRef<FlatList<BarberiaListada>>(null);
  // D-142: los resultados nuevos se ven desde el principio.
  useEffect(() => {
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [consulta.clavePintada]);
  const mostrarErrorRefresco =
    barberias.length > 0 && consulta.isRefetchError && !consulta.isFetchNextPageError;
  const [linea1, resto] = textos.verTodas.titulo;
  const volver = () => frenar(() => volverORespaldo(router, '/explorar'));
  useAtrasSinHistorial(volver);

  const alternarFavorita = (barberia: BarberiaListada) => {
    if (pedirCuenta('favoritas')) return;
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );
  };

  const cargarMas = () => {
    if (consulta.isPlaceholderData) return;
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const vacio = () => {
    // D-143: sin red y sin datos, lo mismo que Explorar; no un esqueleto sin fin.
    if (!enLinea) {
      return (
        <EstadoVacio
          icono="sinConexion"
          mensaje={textos.sinConexion.explorarVacio}
          testID="todas-sin-conexion"
        />
      );
    }
    if (consulta.isPending || desactualizada) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-todas"
        >
          {ESQUELETOS.map((indice) => (
            <EsqueletoTarjetaBarberia key={indice} ancho="100%" portadaRecta />
          ))}
        </View>
      );
    }
    if (consulta.isError) {
      return (
        <View style={estilos.estado} testID="error-todas">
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
    const vacioActual = sinResultados(aplicados);
    const accionDe = {
      'ver-manana': () => cambiarFiltros({ cuando: 'manana' }),
      'cualquier-distancia': () => cambiarFiltros({ radioKm: undefined }),
      'quitar-filtros': quitarFiltros,
    };
    return (
      <View style={estilos.estado} testID="sin-resultados-todas">
        <Text style={[tipografia.tituloEstado, { color: colores.colorTinta }]}>
          {t.sinResultadosTitulo}
        </Text>
        <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
          {vacioActual.mensaje}
        </Text>
        {vacioActual.salidas.map((salida) => (
          <Boton
            key={salida}
            etiqueta={t.salidas[salida]}
            tipo="texto"
            alPresionar={accionDe[salida]}
            testID={`boton-${salida}`}
          />
        ))}
      </View>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <FlatList
        ref={lista}
        testID="todas-barberias"
        data={barberias}
        keyExtractor={(barberia) => barberia.id}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={alRefrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        ListHeaderComponent={
          <View style={estilos.cabecera}>
            <BotonCircular
              icono="atras"
              etiqueta={textos.verTodas.atras}
              alPresionar={volver}
              testID="boton-atras"
            />
            <TituloDestacado tramos={[linea1, { texto: resto, resaltado: true }]} />
            {!desactualizada && todasQuedanLejos(aplicados, barberias[0]) ? (
              <Aviso tipo="informacion" mensaje={t.todasLejos} testID="aviso-lejos" />
            ) : null}
            {mostrarErrorRefresco ? (
              <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
            ) : null}
            {favorita.isError ? (
              <Aviso
                mensaje={mensajeDeError(favorita.error, { NO_ENCONTRADO: t.errorFavorita })}
                testID="aviso-favorita"
              />
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <Atenuado activo={desactualizada}>
            <TarjetaBarberia
              barberia={item}
              ahora={ahora}
              ancho="100%"
              portadaRecta
              alAlternarFavorita={alternarFavorita}
              alApoyar={() => anticipar(item.id)}
              alPresionar={() =>
                frenar(() =>
                  router.push({ pathname: '/(cliente)/barberias/[id]', params: { id: item.id } }),
                )
              }
            />
          </Atenuado>
        )}
        ListEmptyComponent={vacio()}
        ListFooterComponent={
          consulta.isFetchingNextPage ? (
            <EsqueletoTarjetaBarberia ancho="100%" portadaRecta />
          ) : consulta.isFetchNextPageError ? (
            <View style={estilos.estado} testID="error-mas">
              <Aviso mensaje={`${t.errorMas} ${mensajeDeError(consulta.error)}`} />
              <Boton
                etiqueta={t.reintentar}
                tipo="secundario"
                alPresionar={() => void consulta.fetchNextPage()}
              />
            </View>
          ) : undefined
        }
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        contentContainerStyle={[
          estilos.lista,
          {
            paddingTop: espacios.espacio4,
            paddingBottom: margenes.bottom + espacios.espacio6,
          },
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  lista: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  cabecera: { alignItems: 'flex-start', gap: espacios.espacio3 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5, width: '100%' },
});
