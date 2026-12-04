// Explorar (App 2.0, nodos 56:20 y 76:949; T2.12 y T2.16): búsqueda mientras escribe, filtros por
// servicio y abierta ahora, y carrusel de barberías con scroll infinito (BUS-01, BUS-02, BUS-03,
// HU-BUS-01, HU-BUS-03, D-26). La API no entrega próxima cita, calificación, distancia ni próximo
// horario libre: esas partes del diseño no se muestran hasta que existan.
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

import { LIMITE_BARBERIAS, useBarberias } from '@/api/barberias';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { esPropietario, primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { useValorConRetardo } from '@/utilidades/retardo';

// busqueda.md, Pantallas: se busca 300 ms después de la última tecla.
const RETARDO_BUSQUEDA = 300;
const LARGO_MAXIMO_BUSQUEDA = 80;
const ESQUELETOS = [0, 1, 2];
const ALTO_BUSCADOR = 52;
const TAMANO_CIRCULO_VACIO = 56;
const TAMANO_ICONO_VACIO = 24;
const t = textos.explorar;

export default function Explorar() {
  const { perfil } = useSesion();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [texto, setTexto] = useState('');
  const [servicio, setServicio] = useState<string | undefined>();
  const [abierta, setAbierta] = useState(false);
  const busqueda = useValorConRetardo(texto.trim(), RETARDO_BUSQUEDA);
  const consulta = useBarberias({ q: busqueda || undefined, servicio, abierta });

  if (!perfil) return <PantallaCarga />;

  const barberias = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const hayFiltros = busqueda !== '' || servicio !== undefined || abierta;
  const [linea1, te, haces, hoy] = t.titulo;

  const quitarFiltros = () => {
    haptica.toque();
    setTexto('');
    setServicio(undefined);
    setAbierta(false);
  };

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
    if (consulta.isPending) return esqueletos('esqueleto');
    if (consulta.isError) {
      return (
        <View style={[estilos.estado, estilos.margen]} testID="error-explorar">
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
                value={texto}
                onChangeText={setTexto}
                maxLength={LARGO_MAXIMO_BUSQUEDA}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[tipografia.cuerpoMedio, estilos.entrada, { color: colores.colorTinta }]}
                testID="campo-buscar"
              />
            </View>
          </View>
        </Entrada>

        <Entrada indice={2}>
          <ScrollView
            horizontal
            accessibilityLabel={t.filtros}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={estilos.chips}
          >
            <Chip
              etiqueta={t.abiertaAhora}
              seleccionado={abierta}
              alPresionar={() => setAbierta((actual) => !actual)}
              testID="chip-abierta"
            />
            {t.servicios.map((nombre) => (
              <Chip
                key={nombre}
                etiqueta={nombre}
                seleccionado={servicio === nombre}
                alPresionar={() =>
                  setServicio((actual) => (actual === nombre ? undefined : nombre))
                }
                testID={`chip-servicio-${nombre}`}
              />
            ))}
          </ScrollView>
        </Entrada>

        <View style={estilos.seccion}>
          {barberias.length > 0 ? (
            <>
              <Entrada indice={3}>
                <Text
                  accessibilityRole="header"
                  style={[estilos.margen, tipografia.tituloSeccion, { color: colores.colorTinta }]}
                >
                  {t.seccionBarberias}
                </Text>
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
    paddingRight: espacios.espacio2,
  },
  entrada: { flex: 1, paddingVertical: 0 },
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
