// Barberías favoritas Premium (T8.20, T10.149, BUS-09, D-58, D-114):
// GET /barberias?favoritas=true con portadaRecta; el corazón la quita (DELETE /barberias/:id/favorito).
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { useAlternarFavorita, useAnticiparBarberia, useBarberias } from '@/api/barberias';
import { reintentarConRed } from '@/api/conexion';
import type { BarberiaListada } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { EncabezadoPantalla } from '@/componentes/encabezado-pantalla';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { irAExplorarSinDuplicar } from '@/reserva/ir-a-explorar';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { espacios, tipografia, useTema } from '@/tema';
import { barberiasUnicas } from '@/explorar/tarjeta';
import { textos } from '@/textos';
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';
import { mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

const t = textos.favoritas;
const FILTRO = { favoritas: true } as const;
const ESQUELETOS = [0, 1];
const RESPALDO_PERFIL = '/(cliente)/(pestanas)/perfil' as const;

export default function BarberiasFavoritas() {
  const router = useRouter();
  const frenar = useFreno();
  const anticipar = useAnticiparBarberia();
  const navegacion = useNavigation();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useBarberias(FILTRO);
  const favorita = useAlternarFavorita();
  // D-140: el círculo de recarga solo sale al deslizar, no al ponerse al día tras un corazón.
  const { refrescando, alRefrescar } = useRefrescoManual(consulta.refetch);
  const barberias = barberiasUnicas(consulta.data?.pages);
  const [linea1, resto] = t.titulo;
  const navegandoExplorarRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navegandoExplorarRef.current = false;
    }, []),
  );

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

  const abrirExplorar = () => {
    if (navegandoExplorarRef.current) return;
    navegandoExplorarRef.current = true;
    frenar(() => irAExplorarSinDuplicar(navegacion as unknown as NavegadorConReset, router));
  };

  const hayBarberias = barberias.length > 0;
  const mostrarErrorRefresco =
    hayBarberias && consulta.isRefetchError && !consulta.isFetchNextPageError;

  const vacio = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={textos.explorar.cargando}
          accessibilityRole="progressbar"
          style={estilos.esqueletos}
          testID="esqueleto-favoritas"
        >
          {ESQUELETOS.map((indice) => (
            <EsqueletoTarjetaBarberia key={indice} ancho="100%" portadaRecta />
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
            alPresionar={() => void reintentarConRed(() => consulta.refetch())}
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
        <Boton etiqueta={t.explorar} alPresionar={abrirExplorar} testID="boton-explorar" />
      </View>
    );
  };

  const pie = () => {
    if (!hayBarberias) return undefined;
    if (consulta.isFetchingNextPage) {
      return <EsqueletoTarjetaBarberia ancho="100%" portadaRecta />;
    }
    if (consulta.isFetchNextPageError) {
      return (
        <View style={estilos.estado} testID="error-mas">
          <Aviso mensaje={`${textos.explorar.errorMas} ${mensajeDeError(consulta.error)}`} />
          <Boton
            etiqueta={textos.explorar.reintentar}
            tipo="secundario"
            alPresionar={() => void reintentarConRed(() => consulta.fetchNextPage())}
            testID="boton-reintentar-mas"
          />
        </View>
      );
    }
    return undefined;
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
            refreshing={refrescando}
            onRefresh={alRefrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        ListHeaderComponent={
          <View style={estilos.cabecera}>
            <EncabezadoPantalla
              tramos={[linea1, { texto: resto }]}
              respaldoVolver={RESPALDO_PERFIL}
            />
            {mostrarErrorRefresco ? (
              <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
            ) : null}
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
            portadaRecta
            alAlternarFavorita={quitar}
            alApoyar={() => anticipar(item.id)}
            alPresionar={() =>
              frenar(() =>
                router.push({ pathname: '/(cliente)/barberias/[id]', params: { id: item.id } }),
              )
            }
          />
        )}
        ListEmptyComponent={vacio()}
        ListFooterComponent={pie()}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        contentContainerStyle={[
          estilos.lista,
          {
            paddingTop: espacios.espacio5,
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
  esqueletos: { gap: espacios.espacio4 },
  cabecera: {
    gap: espacios.espacio4,
    paddingBottom: espacios.separacionEncabezadoPremium - espacios.espacio4,
  },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5, width: '100%' },
});
