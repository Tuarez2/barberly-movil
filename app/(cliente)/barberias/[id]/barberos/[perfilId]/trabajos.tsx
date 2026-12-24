// Galería pública de trabajos de un barbero (E4D.F, T10.25, D-74).
// Abierta desde "Trabajos (N)" en el detalle de barbería. Cuadrícula paginada con filtro por
// estilo (ESTILOS_CORTE) e imágenes públicas con expo-image cachePolicy="disk".
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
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

import { useAtrasSinHistorial } from '@/utilidades/usar-atras-sin-historial';
import { useFreno } from '@/utilidades/freno';
import { urlArchivo } from '@/api/cliente';
import { ESTILOS_CORTE, type CodigoEstiloCorte } from '@/api/contrato';
import { nombreEstiloCorte, usePortafolioBarbero } from '@/api/portafolio';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EnlacesRedesSociales } from '@/componentes/enlaces-redes-sociales';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.portafolio;
const TAMANO_VOLVER = 44;

export default function GaleriaBarbero() {
  const parametros = useLocalSearchParams<{ id?: string; perfilId?: string; nombre?: string }>();
  const barberiaId = typeof parametros.id === 'string' ? parametros.id : '';
  const perfilId = typeof parametros.perfilId === 'string' ? parametros.perfilId : '';
  const nombreBarbero =
    typeof parametros.nombre === 'string' && parametros.nombre.trim().length > 0
      ? parametros.nombre.trim()
      : null;

  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const [estiloActivo, setEstiloActivo] = useState<CodigoEstiloCorte | undefined>(undefined);

  const consulta = usePortafolioBarbero(barberiaId, perfilId, estiloActivo);
  // D-131: solo se ofrecen los estilos con fotos. Sale de la consulta sin filtro, que no cambia al
  // elegir uno.
  const sinFiltro = usePortafolioBarbero(barberiaId, perfilId);
  const conFotos = new Set(sinFiltro.data?.pages[0]?.meta.estilosConFotos);
  const filtros = ESTILOS_CORTE.filter(
    (estilo) => estilo.codigo === estiloActivo || conFotos.has(estilo.codigo),
  );
  const fotos = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const total = consulta.data?.pages[0]?.meta.total ?? fotos.length;

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) frenar(() => router.back());
    else
      frenar(() =>
        router.replace({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } }),
      );
  };
  useAtrasSinHistorial(volver);

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="pantalla-galeria-barbero"
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-galeria"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[tipografia.ayudaFuerte, estilos.cifra, { color: colores.colorTextoSecundario }]}
          testID="total-galeria"
        >
          {t.verTrabajos(total)}
        </Text>
      </View>

      <FlatList
        testID="lista-galeria-barbero"
        data={fotos}
        numColumns={2}
        keyExtractor={(foto) => foto.id}
        columnWrapperStyle={estilos.filaCuadricula}
        ListHeaderComponent={
          <Entrada indice={0}>
            <View style={estilos.encabezado}>
              <TituloDestacado
                tramos={
                  nombreBarbero
                    ? ['Trabajos de ', { texto: nombreBarbero }]
                    : ['Portafolio de ', { texto: 'trabajos.' }]
                }
              />
              <EnlacesRedesSociales redes={[consulta.data?.pages[0]?.meta.redesSociales]} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={estilos.filtros}
                testID="filtros-estilo-galeria"
              >
                <Chip
                  etiqueta={t.todosEstilos}
                  seleccionado={estiloActivo === undefined}
                  alPresionar={() => setEstiloActivo(undefined)}
                  testID="filtro-estilo-todos"
                />
                {filtros.map((estilo) => (
                  <Chip
                    key={estilo.codigo}
                    etiqueta={estilo.nombre}
                    seleccionado={estiloActivo === estilo.codigo}
                    alPresionar={() => setEstiloActivo(estilo.codigo)}
                    testID={`filtro-estilo-${estilo.codigo}`}
                  />
                ))}
              </ScrollView>
            </View>
          </Entrada>
        }
        renderItem={({ item }) => {
          const nombreEstilo = nombreEstiloCorte(item.estilo);
          return (
            <View
              style={[
                estilos.tarjetaFoto,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID={`foto-galeria-${item.id}`}
            >
              <View style={estilos.marcoFoto}>
                <Image
                  accessibilityLabel={t.altFoto(nombreEstilo)}
                  source={{ uri: urlArchivo(item.url) }}
                  cachePolicy="disk"
                  contentFit="cover"
                  style={StyleSheet.absoluteFill}
                  testID={`imagen-galeria-${item.id}`}
                />
              </View>
              <View style={estilos.pieFoto}>
                <Text
                  numberOfLines={1}
                  style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}
                >
                  {nombreEstilo}
                </Text>
                {item.descripcion ? (
                  <Text
                    numberOfLines={2}
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  >
                    {item.descripcion}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          consulta.isPending ? (
            <View style={estilos.esqueletos} testID="esqueleto-galeria">
              <Esqueleto alto={180} ancho="48%" />
              <Esqueleto alto={180} ancho="48%" />
            </View>
          ) : consulta.isError ? (
            <View style={estilos.estado} testID="error-galeria">
              <Aviso mensaje={mensajeDeError(consulta.error)} />
              <Boton
                etiqueta={t.reintentar}
                tipo="secundario"
                alPresionar={() => void consulta.refetch()}
                testID="boton-reintentar-galeria"
              />
            </View>
          ) : (
            <View style={estilos.estado} testID="vacio-galeria">
              <Icono nombre="imagen" color={colores.colorTextoSecundario} tamano={32} />
              <Text
                style={[tipografia.tituloSeccion, estilos.centrado, { color: colores.colorTinta }]}
              >
                {t.vacioClienteTitulo}
              </Text>
              <Text
                style={[
                  tipografia.cuerpoMedio,
                  estilos.centrado,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {estiloActivo ? t.vacioFiltroTexto : t.vacioClienteTexto}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          consulta.hasNextPage ? (
            <View style={estilos.pieLista}>
              <Boton
                etiqueta={t.cargarMas}
                tipo="secundario"
                cargando={consulta.isFetchingNextPage}
                etiquetaEnCurso={textos.enCurso.cargando}
                alPresionar={cargarMas}
                testID="boton-cargar-mas-galeria"
              />
            </View>
          ) : undefined
        }
        onEndReached={cargarMas}
        onEndReachedThreshold={0.4}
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
          { paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio4,
    paddingBottom: espacios.espacio2,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  cifra: { fontVariant: ['tabular-nums'] },
  contenido: { gap: espacios.espacio3, paddingHorizontal: espacios.espacio5 },
  encabezado: { gap: espacios.espacio3, paddingBottom: espacios.espacio2 },
  filtros: { gap: espacios.espacio2, paddingVertical: espacios.espacio1 },
  filaCuadricula: { gap: espacios.espacio3 },
  tarjetaFoto: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flex: 1,
    maxWidth: '48.5%',
    overflow: 'hidden',
  },
  marcoFoto: { aspectRatio: 1, position: 'relative', width: '100%' },
  pieFoto: { gap: 2, padding: espacios.espacio2 },
  esqueletos: { flexDirection: 'row', gap: espacios.espacio3 },
  estado: {
    alignItems: 'center',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio6,
  },
  centrado: { textAlign: 'center' },
  pieLista: { paddingTop: espacios.espacio2 },
});
