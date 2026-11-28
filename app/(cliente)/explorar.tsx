// Explorar (nodos 4:8 y 22:1517, T2.12): búsqueda mientras escribe, filtros por servicio y abierta
// ahora, y lista paginada con scroll infinito (BUS-01, BUS-02, BUS-03, HU-BUS-01, HU-BUS-03, D-26).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIMITE_BARBERIAS, useBarberias } from '@/api/barberias';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Chip } from '@/componentes/chip';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { EsqueletoFilaBarberia, FilaBarberia } from '@/componentes/fila-barberia';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { esPropietario, primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { useValorConRetardo } from '@/utilidades/retardo';

// busqueda.md, Pantallas: se busca 300 ms después de la última tecla.
const RETARDO_BUSQUEDA = 300;
const LARGO_MAXIMO_BUSQUEDA = 80;
const ESQUELETOS = [0, 1, 2];

export default function Explorar() {
  const { perfil } = useSesion();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const [texto, setTexto] = useState('');
  const [servicio, setServicio] = useState<string | undefined>();
  const [abierta, setAbierta] = useState(false);
  const busqueda = useValorConRetardo(texto.trim(), RETARDO_BUSQUEDA);
  const consulta = useBarberias({ q: busqueda || undefined, servicio, abierta });

  if (!perfil) return <PantallaCarga />;

  const barberias = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const hayFiltros = busqueda !== '' || servicio !== undefined || abierta;

  const quitarFiltros = () => {
    setTexto('');
    setServicio(undefined);
    setAbierta(false);
  };

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const encabezado = (
    <View style={estilos.encabezado}>
      <View style={estilos.saludo}>
        <Entrada indice={0}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
          >
            {textos.explorar.saludo(primerNombre(perfil))}
          </Text>
        </Entrada>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.explorar.perfil}
          testID="boton-perfil"
          onPress={() => router.push('/(cliente)/perfil')}
          style={[estilos.avatar, { borderColor: colores.colorBorde }]}
        >
          <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
            {primerNombre(perfil).charAt(0).toUpperCase()}
          </Text>
        </Pressable>
      </View>
      {/* Identidad visual §6, primer uso del corte: filete bajo el saludo de Explorar. */}
      <CorteDiagonal ancho={88} retraso={120} />
      <Entrada indice={2}>
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {textos.explorar.subtitulo}
        </Text>
      </Entrada>
      {esPropietario(perfil) ? (
        <Entrada indice={3}>
          <Aviso tipo="informacion" mensaje={textos.avisoPanel} testID="aviso-panel" />
        </Entrada>
      ) : null}
      <Entrada indice={3}>
        <CampoTexto
          etiqueta={textos.explorar.buscar}
          placeholder={textos.explorar.pistaBuscar}
          value={texto}
          onChangeText={setTexto}
          maxLength={LARGO_MAXIMO_BUSQUEDA}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          testID="campo-buscar"
        />
      </Entrada>
      <Entrada indice={4}>
        <ScrollView
          horizontal
          accessibilityLabel={textos.explorar.filtros}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={estilos.chips}
          style={estilos.filaChips}
        >
          <Chip
            etiqueta={textos.explorar.abiertaAhora}
            seleccionado={abierta}
            alPresionar={() => setAbierta((actual) => !actual)}
            testID="chip-abierta"
          />
          {textos.explorar.servicios.map((nombre) => (
            <Chip
              key={nombre}
              etiqueta={nombre}
              seleccionado={servicio === nombre}
              alPresionar={() => setServicio((actual) => (actual === nombre ? undefined : nombre))}
              testID={`chip-servicio-${nombre}`}
            />
          ))}
        </ScrollView>
      </Entrada>
    </View>
  );

  const esqueletos = (prefijo: string) => (
    <View
      accessibilityLabel={textos.explorar.cargando}
      accessibilityRole="progressbar"
      style={estilos.lista}
      testID={`${prefijo}-barberias`}
    >
      {ESQUELETOS.map((indice) => (
        <EsqueletoFilaBarberia key={indice} />
      ))}
    </View>
  );

  const vacio = () => {
    if (consulta.isPending) return esqueletos('esqueleto');
    if (consulta.isError) {
      return (
        <View style={estilos.estado} testID="error-explorar">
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
      <Entrada>
        <View style={estilos.estado} testID="sin-resultados">
          <Text
            accessibilityRole="header"
            style={[tipografia.subtitulo, { color: colores.colorTinta }]}
          >
            {textos.explorar.sinResultadosTitulo}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {hayFiltros ? textos.explorar.sinResultados(busqueda) : textos.explorar.sinBarberias}
          </Text>
          {hayFiltros ? (
            <Boton
              etiqueta={textos.explorar.quitarFiltros}
              tipo="secundario"
              alPresionar={quitarFiltros}
              testID="boton-quitar-filtros"
            />
          ) : null}
        </View>
      </Entrada>
    );
  };

  const pie = () => {
    if (consulta.isFetchingNextPage) return esqueletos('esqueleto-mas');
    if (consulta.isFetchNextPageError) {
      return (
        <View style={estilos.estado} testID="error-mas">
          <Aviso mensaje={`${textos.explorar.errorMas} ${mensajeDeError(consulta.error)}`} />
          <Boton
            etiqueta={textos.explorar.reintentar}
            tipo="secundario"
            alPresionar={() => void consulta.fetchNextPage()}
            testID="boton-reintentar-mas"
          />
        </View>
      );
    }
    // Falló el refresco pero quedan los datos anteriores: se avisa sin vaciar la lista.
    if (consulta.isRefetchError && barberias.length > 0) {
      return (
        <View style={estilos.estado} testID="error-refresco">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
        </View>
      );
    }
    return null;
  };

  return (
    <FlatList
      testID="lista-barberias"
      data={barberias}
      keyExtractor={(barberia) => barberia.id}
      renderItem={({ item, index }) => (
        <Entrada indice={index % LIMITE_BARBERIAS}>
          <FilaBarberia
            barberia={item}
            alPresionar={() =>
              router.push({ pathname: '/(cliente)/barberias/[id]', params: { id: item.id } })
            }
          />
        </Entrada>
      )}
      ListHeaderComponent={encabezado}
      ListEmptyComponent={vacio()}
      ListFooterComponent={pie() ?? undefined}
      onEndReached={cargarMas}
      onEndReachedThreshold={0.5}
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
      style={{ backgroundColor: colores.colorFondo }}
      contentContainerStyle={[
        estilos.contenido,
        {
          paddingTop: margenes.top + espacios.espacio6,
          paddingBottom: margenes.bottom + espacios.espacio6,
        },
      ]}
    />
  );
}

const TAMANO_AVATAR = 44;

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio4 },
  encabezado: { gap: espacios.espacio3, marginBottom: espacios.espacio2 },
  saludo: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  avatar: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: TAMANO_AVATAR,
    justifyContent: 'center',
    width: TAMANO_AVATAR,
  },
  // Los chips van de borde a borde de la pantalla al deslizar.
  filaChips: { marginHorizontal: -espacios.espacio4 },
  chips: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio1,
  },
  lista: { gap: espacios.espacio4 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
});
