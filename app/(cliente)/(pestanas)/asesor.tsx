// Asesor: "Elige la barbería" (pestaña Asesor de NavFlotante; sin nodo propio, la lista de Explorar
// 56:20; T5.2, IA-01). GET /barberias con scroll infinito; al elegir una abre
// (cliente)/barberias/[id]/asesor. Reutiliza TarjetaBarberia a lo ancho.
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIMITE_BARBERIAS, useBarberias } from '@/api/barberias';
import type { BarberiaListada } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';

const t = textos.asesor;
const ESQUELETOS = [0, 1, 2];
const SIN_FILTROS = {};

export default function ElegirBarberiaAsesor() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const listaRef = useRef<FlatList<BarberiaListada>>(null);
  const consulta = useBarberias(SIN_FILTROS);
  const barberias = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const esqueletos = (testID: string) => (
    <View
      accessibilityLabel={textos.explorar.cargando}
      accessibilityRole="progressbar"
      style={estilos.lista}
      testID={testID}
    >
      {ESQUELETOS.map((indice) => (
        <EsqueletoTarjetaBarberia key={indice} ancho="100%" />
      ))}
    </View>
  );

  const vacio = () => {
    if (consulta.isPending) return esqueletos('esqueleto-barberias');
    if (consulta.isError) {
      return (
        <View style={estilos.estado} testID="error-asesor">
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
    return (
      <Text
        style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
        testID="sin-barberias"
      >
        {textos.explorar.sinBarberias}
      </Text>
    );
  };

  const pie = () => {
    if (consulta.isFetchingNextPage) return esqueletos('esqueleto-mas');
    if (consulta.isFetchNextPageError) {
      return (
        <View style={estilos.estado} testID="error-mas">
          <Aviso mensaje={`${textos.explorar.errorMas} ${mensajeDeError(consulta.error)}`} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => void consulta.fetchNextPage()}
            testID="boton-reintentar-mas"
          />
        </View>
      );
    }
    return undefined;
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <SubirAlInicio referencia={listaRef} />
      <FlatList
        ref={listaRef}
        testID="asesor-barberias"
        data={barberias}
        keyExtractor={(barberia) => barberia.id}
        ListHeaderComponent={
          <Entrada indice={0}>
            <View style={estilos.encabezado}>
              <TituloDestacado tramos={[t.elige[0], { texto: t.elige[1] }]} />
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {t.eligeSubtitulo}
              </Text>
            </View>
          </Entrada>
        }
        renderItem={({ item, index }) => (
          <Entrada indice={(index % LIMITE_BARBERIAS) + 1}>
            <TarjetaBarberia
              barberia={item}
              ancho="100%"
              alPresionar={() =>
                router.push({
                  pathname: '/(cliente)/barberias/[id]/asesor',
                  params: { id: item.id },
                })
              }
            />
          </Entrada>
        )}
        ListEmptyComponent={vacio()}
        ListFooterComponent={pie()}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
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
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  encabezado: { gap: espacios.espacio2 },
  lista: { gap: espacios.espacio4 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
});
