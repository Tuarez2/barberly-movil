// "Dónde hacértelo" por estilo (T5.12, D-48, D-49, IA-05, RES-13).
// Lista paginada de barberías publicadas que ofrecen el estilo recomendado (GET /asesor-estilo/barberias),
// por cercanía si hay ubicación y si no por precio (D-135). Arriba, el corte, cuántas lo hacen y la
// simulación si está en memoria; los avisos de lejanía y de única opción salen de `cercania.ts`.
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type BarberiaPorEstilo,
  LIMITE_BARBERIAS_ESTILO,
  useBarberiasPorEstilo,
} from '@/api/asesor';
import { urlArchivo } from '@/api/cliente';
import { esCodigoEstiloCorte, ESTILOS_CORTE } from '@/api/contrato';
import { avisoCercania, seccionCercania } from '@/asesor/cercania';
import { useSimulacionesAsesor } from '@/asesor/simulaciones-asesor';
import { useUbicacionCercanas } from '@/asesor/usar-ubicacion-cercanas';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { EsqueletoTarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { estadoBarberia, estaDisponibleAhora } from '@/explorar/tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { irAExplorarSinDuplicar } from '@/reserva/ir-a-explorar';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const tExplorar = textos.explorar;
const TAMANO_VOLVER = 44;
const ESQUELETOS = [0, 1, 2];
const ALTO_PORTADA = 112;
const ANCHO_SIMULACION = 88;
// Con letra grande la simulación baja: al lado del título no caben.
const ESCALA_LETRA_GRANDE = 1.3;

export default function DondeHacertelo() {
  const parametros = useLocalSearchParams<{ estilo?: string; consultaEstiloId?: string }>();
  const codigo =
    typeof parametros.estilo === 'string' && esCodigoEstiloCorte(parametros.estilo)
      ? parametros.estilo
      : null;
  const consultaEstiloId =
    typeof parametros.consultaEstiloId === 'string' && parametros.consultaEstiloId.length > 0
      ? parametros.consultaEstiloId
      : undefined;
  const infoEstilo = codigo ? ESTILOS_CORTE.find((item) => item.codigo === codigo) : undefined;

  const router = useRouter();
  const navegacion = useNavigation();
  const abriendoExplorar = useRef(false);
  useFocusEffect(
    useCallback(() => {
      abriendoExplorar.current = false;
    }, []),
  );

  const abrirExplorar = () => {
    if (abriendoExplorar.current) return;
    abriendoExplorar.current = true;
    irAExplorarSinDuplicar(navegacion as unknown as NavegadorConReset, router);
  };
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const ubicacion = useUbicacionCercanas();
  const consulta = useBarberiasPorEstilo(codigo, ubicacion.coordenadas, !ubicacion.esperando);
  const opciones = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const total = consulta.data?.pages[0]?.meta.total ?? 0;
  // Mientras llega la lista ordenada se ve la anterior, que no trae distancias.
  const ordenando = consulta.isPlaceholderData && consulta.isFetching;
  const conUbicacion = ubicacion.coordenadas !== null && !consulta.isPlaceholderData;
  const aviso = avisoCercania(opciones, total);
  // RN-27, RN-IA-B: la simulación solo sale de la memoria del asesor, nunca de la ruta.
  const simulacion = useSimulacionesAsesor(consultaEstiloId ?? '')[codigo ?? ''];

  const lista = useRef<FlatList<BarberiaPorEstilo>>(null);
  const subirAlLlegar = useRef(false);
  const irAlInicio = () => lista.current?.scrollToOffset({ offset: 0, animated: false });
  useEffect(() => {
    if (!subirAlLlegar.current || !conUbicacion) return;
    subirAlLlegar.current = false;
    irAlInicio();
  }, [conUbicacion]);

  const verCercanas = () => {
    subirAlLlegar.current = true;
    irAlInicio();
    void ubicacion.verCercanas();
  };

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) router.back();
    else router.replace('/(cliente)/(pestanas)/asesor');
  };

  const abrirReserva = (opcion: BarberiaPorEstilo) => {
    haptica.toque();
    router.push(
      rutaPaso('barbero', {
        barberiaId: opcion.barberia.id,
        servicioId: opcion.servicio.id,
        barberoId: null,
        consultaEstiloId,
        estilo: codigo ?? undefined,
        sinPasoServicio: true,
      }),
    );
  };

  const cargarMas = () => {
    if (consulta.isPlaceholderData) return;
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const esqueletos = (testID: string) => (
    <View
      accessibilityLabel={t.dondeHacerteloCargando}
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
    if (!codigo) {
      return (
        <View style={estilos.estado} testID="donde-hacertelo-vacio">
          <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
            {t.dondeHacerteloVacioTitulo}
          </Text>
          <Boton etiqueta={t.explorarBarberias} alPresionar={abrirExplorar} />
        </View>
      );
    }
    if (ubicacion.esperando || consulta.isPending) return esqueletos('esqueleto-donde-hacertelo');
    if (consulta.isError) {
      return (
        <View style={estilos.estado} testID="error-donde-hacertelo">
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
      <View style={estilos.estado} testID="donde-hacertelo-vacio">
        <View style={[estilos.circuloVacio, { backgroundColor: colores.colorSuperficie }]}>
          <Icono nombre="tijera" color={colores.colorAcentoTexto} tamano={28} />
        </View>
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, estilos.centrado, { color: colores.colorTinta }]}
        >
          {t.dondeHacerteloVacioTitulo}
        </Text>
        <Text
          style={[
            tipografia.cuerpoMedio,
            estilos.centrado,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {t.dondeHacerteloVacioTexto}
        </Text>
        <Boton
          etiqueta={t.explorarBarberias}
          alPresionar={abrirExplorar}
          testID="boton-explorar-barberias"
        />
      </View>
    );
  };

  const pie = () => {
    if (consulta.isFetchingNextPage) return esqueletos('esqueleto-mas');
    if (consulta.isFetchNextPageError) {
      return (
        <View style={estilos.estado} testID="error-mas">
          <Aviso mensaje={`${tExplorar.errorMas} ${mensajeDeError(consulta.error)}`} />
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
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="asesor-donde-hacertelo"
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-donde-hacertelo"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
      </View>

      <FlatList
        ref={lista}
        testID="lista-donde-hacertelo"
        data={opciones}
        keyExtractor={(opcion) => `${opcion.barberia.id}-${opcion.servicio.id}`}
        ListHeaderComponent={
          <Entrada indice={0}>
            <View style={estilos.encabezado}>
              <View style={fontScale >= ESCALA_LETRA_GRANDE ? estilos.columna : estilos.filaTitulo}>
                <View style={fontScale >= ESCALA_LETRA_GRANDE ? undefined : estilos.flexible}>
                  <TituloDestacado
                    tramos={[t.dondeHacerteloTitulo[0], { texto: t.dondeHacerteloTitulo[1] }]}
                  />
                  {infoEstilo ? (
                    <Text style={[tipografia.opcion, { color: colores.colorTinta }]}>
                      {infoEstilo.nombre}
                    </Text>
                  ) : null}
                  {total > 0 ? (
                    <Text
                      style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
                      testID="total-barberias"
                    >
                      {t.dondeHacerteloTotal(total)}
                    </Text>
                  ) : null}
                </View>
                {simulacion ? (
                  <View
                    accessible
                    accessibilityLabel={`${t.asiTeQuedaria}. ${t.imagenSimulada}`}
                    style={estilos.simulacion}
                    testID="simulacion-donde-hacertelo"
                  >
                    <Image
                      source={{ uri: simulacion.dataUri }}
                      cachePolicy="none"
                      contentFit="cover"
                      style={[estilos.imagenSimulacion, { borderColor: colores.colorBorde }]}
                      testID="imagen-simulacion"
                    />
                    <Text
                      style={[
                        tipografia.ayudaFuerte,
                        estilos.centrado,
                        { color: colores.colorTinta },
                      ]}
                    >
                      {t.asiTeQuedaria}
                    </Text>
                    <Text
                      style={[
                        tipografia.ayuda,
                        estilos.centrado,
                        { color: colores.colorTextoSecundario },
                      ]}
                    >
                      {t.imagenSimulada}
                    </Text>
                  </View>
                ) : null}
              </View>
              {aviso ? (
                <View style={estilos.bloqueAviso}>
                  <Aviso
                    tipo="informacion"
                    mensaje={
                      aviso === 'todas-lejos'
                        ? t.sinCercanas
                        : aviso === 'unica'
                          ? t.unicaBarberia
                          : t.unicaBarberiaLejos
                    }
                    testID={`aviso-${aviso}`}
                  />
                  <Boton
                    etiqueta={t.verOtrasOpciones}
                    tipo="secundario"
                    alPresionar={volver}
                    testID="boton-otras-opciones"
                  />
                </View>
              ) : null}
              {opciones.length > 0 && !conUbicacion ? (
                <Boton
                  etiqueta={t.verCercanas}
                  tipo="textoTinta"
                  cargando={ubicacion.pidiendo || ordenando}
                  iconoIzquierdo={
                    <Icono nombre="ubicacion" color={colores.colorTinta} tamano={16} />
                  }
                  alPresionar={verCercanas}
                  testID="boton-ver-cercanas"
                />
              ) : null}
              {ubicacion.aviso ? (
                <Aviso tipo="informacion" mensaje={ubicacion.aviso} testID="aviso-ubicacion" />
              ) : null}
            </View>
          </Entrada>
        }
        renderItem={({ item, index }) => {
          const seccion = seccionCercania(opciones, index, conUbicacion);
          return (
            <Entrada indice={(index % LIMITE_BARBERIAS_ESTILO) + 1}>
              <View style={estilos.fila}>
                {seccion ? (
                  <Text
                    accessibilityRole="header"
                    style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
                    testID={`seccion-${seccion}`}
                  >
                    {seccion === 'mas-lejos' ? t.masLejos : t.sinUbicacion}
                  </Text>
                ) : null}
                <TarjetaBarberiaEstilo opcion={item} alPresionar={() => abrirReserva(item)} />
              </View>
            </Entrada>
          );
        }}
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
          { paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      />
    </View>
  );
}

function TarjetaBarberiaEstilo({
  opcion,
  alPresionar,
}: {
  opcion: BarberiaPorEstilo;
  alPresionar: () => void;
}) {
  const { colores } = useTema();
  const [fallidas, setFallidas] = useState<Record<string, string>>({});
  const fotos = (opcion.fotosPortafolio ?? [])
    .filter((foto) => foto.url && fallidas[foto.id] !== foto.url)
    .slice(0, 3);
  const { barberia, servicio, precioDesde, duracionMinutos } = opcion;
  const estado = estadoBarberia(barberia);
  const disponible = estaDisponibleAhora(barberia);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${barberia.nombre}, ${servicio.nombre}, ${tDetalle.precio(precioDesde)}, ${tDetalle.duracion(duracionMinutos)}, ${estado}`}
      accessibilityHint={t.dondeHacerteloPista}
      onPress={alPresionar}
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID={`barberia-estilo-${barberia.id}`}
    >
      {barberia.urlPortada ? (
        <Image
          accessible={false}
          source={{ uri: urlArchivo(barberia.urlPortada) }}
          cachePolicy="disk"
          contentFit="cover"
          style={estilos.portada}
        />
      ) : null}
      <View style={estilos.cuerpoTarjeta}>
        <View style={estilos.filaSuperior}>
          <Text
            numberOfLines={1}
            style={[tipografia.opcion, estilos.flexible, { color: colores.colorTinta }]}
          >
            {barberia.nombre}
          </Text>
          <View
            style={[
              estilos.estadoChip,
              {
                backgroundColor: conAlfa(
                  disponible ? colores.colorExito : colores.colorTextoSecundario,
                  0.14,
                ),
              },
            ]}
          >
            <View
              style={[
                estilos.puntoEstado,
                {
                  backgroundColor: disponible ? colores.colorExito : colores.colorTextoSecundario,
                },
              ]}
            />
            <Text
              style={[
                tipografia.ayudaFuerte,
                {
                  color: disponible ? colores.colorExito : colores.colorTextoSecundario,
                },
              ]}
            >
              {estado}
            </Text>
          </View>
        </View>
        <Text numberOfLines={1} style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {barberia.direccion}
        </Text>
        {fotos.length > 0 ? (
          <View style={estilos.filaFotosEstilo} testID={`fotos-estilo-barberia-${barberia.id}`}>
            {fotos.map((foto) => (
              <Image
                key={foto.id}
                accessible={false}
                source={{ uri: urlArchivo(foto.url) }}
                onError={() => setFallidas((actuales) => ({ ...actuales, [foto.id]: foto.url }))}
                cachePolicy="disk"
                contentFit="cover"
                style={[
                  estilos.fotoEstilo,
                  { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
                ]}
                testID={`foto-estilo-${foto.id}`}
              />
            ))}
          </View>
        ) : null}
        <View style={[estilos.divisor, { backgroundColor: colores.colorBorde }]} />
        <View style={estilos.filaServicio}>
          <View style={estilos.flexible}>
            <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
              {servicio.nombre}
            </Text>
            <Text
              style={[tipografia.ayuda, estilos.numeros, { color: colores.colorTextoSecundario }]}
            >
              {t.dondeHacerteloDesde(
                tDetalle.precio(precioDesde),
                tDetalle.duracion(duracionMinutos),
              )}
            </Text>
          </View>
          <Text style={[tipografia.detalleFuerte, { color: colores.colorPrimario }]}>
            {tDetalle.reservarServicio}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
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
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  encabezado: { gap: espacios.espacio3, paddingTop: espacios.espacio1 },
  filaTitulo: { alignItems: 'flex-start', flexDirection: 'row', gap: espacios.espacio3 },
  columna: { gap: espacios.espacio3 },
  simulacion: { alignItems: 'center', gap: espacios.espacio1, width: ANCHO_SIMULACION },
  imagenSimulacion: {
    aspectRatio: 3 / 4,
    borderRadius: radios.radioHora,
    borderWidth: 1,
    width: ANCHO_SIMULACION,
  },
  bloqueAviso: { gap: espacios.espacio2 },
  fila: { gap: espacios.espacio3 },
  lista: { gap: espacios.espacio4 },
  estado: {
    alignItems: 'center',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio6,
  },
  circuloVacio: {
    alignItems: 'center',
    borderRadius: radios.radioNav,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  centrado: { textAlign: 'center' },
  tarjeta: {
    borderRadius: radios.radioCita,
    borderWidth: 1,
    overflow: 'hidden',
  },
  portada: { height: ALTO_PORTADA, width: '100%' },
  cuerpoTarjeta: { gap: espacios.espacio2, padding: espacios.espacio4 },
  filaSuperior: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  flexible: { flex: 1 },
  estadoChip: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: 3,
  },
  puntoEstado: { borderRadius: 3, height: 6, width: 6 },
  filaFotosEstilo: {
    flexDirection: 'row',
    gap: espacios.espacio2,
    marginTop: espacios.espacio1,
  },
  fotoEstilo: {
    aspectRatio: 1,
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flex: 1,
    maxWidth: 92,
  },
  divisor: { height: 1, marginVertical: espacios.espacio1 },
  filaServicio: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  numeros: { fontVariant: ['tabular-nums'] },
});
