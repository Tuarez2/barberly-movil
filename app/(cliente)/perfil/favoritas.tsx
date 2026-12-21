// Barberías favoritas (T8.20, BUS-09, D-58): GET /barberias?favoritas=true; el corazón la quita
// (DELETE /barberias/:id/favorito). Sin nodo en Figma: usa los componentes App 2.0.
import { useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAlternarFavorita, useBarberias } from '@/api/barberias';
import type { BarberiaListada } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.favoritas;
const FILTRO = { favoritas: true } as const;
const ESQUELETOS = [0, 1];

export default function BarberiasFavoritas() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useBarberias(FILTRO);
  const favorita = useAlternarFavorita();
  const barberias = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const [linea1, resto] = t.titulo;

  const volver = () => (router.canGoBack() ? router.back() : router.replace('/perfil'));
  const quitar = (barberia: BarberiaListada) =>
    favorita.mutate(
      { id: barberia.id, esFavorita: !barberia.esFavorita },
      { onError: () => haptica.error() },
    );
  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const vacio = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={textos.explorar.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-favoritas"
        >
          {ESQUELETOS.map((indice) => (
            <EsqueletoTarjetaBarberia key={indice} ancho="100%" />
          ))}
        </View>
      );
    }
    if (consulta.isError) {
      return (
        <View style={estilos.estado} testID="error-favoritas">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={textos.explorar.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    return (
      <View style={estilos.estado} testID="favoritas-vacio">
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
        >
          {t.vacioTitulo}
        </Text>
        <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
          {t.vacio}
        </Text>
        <Boton
          etiqueta={t.explorar}
          alPresionar={() => router.replace('/explorar')}
          testID="boton-explorar"
        />
      </View>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <FlatList
        testID="lista-favoritas"
        data={barberias}
        keyExtractor={(barberia) => barberia.id}
        refreshControl={
          <RefreshControl
            refreshing={consulta.isRefetching && !consulta.isFetchingNextPage}
            onRefresh={() => void consulta.refetch()}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        ListHeaderComponent={
          <View style={estilos.cabecera}>
            <BotonCircular
              icono="atras"
              etiqueta={t.atras}
              alPresionar={volver}
              testID="boton-atras"
            />
            <TituloDestacado tramos={[linea1, { texto: resto, resaltado: true }]} />
            {favorita.isError ? (
              <Aviso
                mensaje={mensajeDeError(favorita.error, {
                  NO_ENCONTRADO: textos.explorar.errorFavorita,
                })}
                testID="aviso-favorita"
              />
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <TarjetaBarberia
            barberia={item}
            ancho="100%"
            alAlternarFavorita={quitar}
            alPresionar={() =>
              router.push({ pathname: '/(cliente)/barberias/[id]', params: { id: item.id } })
            }
          />
        )}
        ListEmptyComponent={vacio()}
        ListFooterComponent={
          consulta.isFetchingNextPage ? <EsqueletoTarjetaBarberia ancho="100%" /> : undefined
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
