// Mis citas (App 2.0: Próximas 71:509, Historial 71:567 y sin citas 71:657; T3.9; RES-07, RES-08,
// HU-RES-03, D-26). Próximas: la más cercana destacada y las demás en "Más adelante"; Historial:
// filtros por estado y agrupado por mes. Cada cita abre su detalle (/citas/<id>).
// La tarjeta destacada usa la portada real y las fechas, la zona horaria de la barbería (D-59).
// "Reservar otra vez" revisa lo que sigue disponible antes de abrir Fecha y hora.
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ESTADOS_HISTORIAL, ESTADOS_PROXIMAS, LIMITE_MIS_CITAS, useMisCitas } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { fechaCita, FilaCita, ZONA_CITAS } from '@/componentes/fila-cita';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { Pestanas } from '@/componentes/pestanas';
import { PosteBarbero } from '@/componentes/poste-barbero';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TarjetaProximaCita } from '@/componentes/tarjeta-proxima-cita';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal } from '@/utilidades/fechas';

const t = textos.misCitas;

type Pestana = 'proximas' | 'historial';
type FiltroHistorial = keyof typeof t.filtros;

const PESTANAS = [
  { clave: 'proximas', etiqueta: t.pestanas.proximas },
  { clave: 'historial', etiqueta: t.pestanas.historial },
] as const;

const ESTADOS_FILTRO: Record<FiltroHistorial, readonly EstadoCita[]> = {
  todas: ESTADOS_HISTORIAL,
  completadas: ['COMPLETADA'],
  canceladas: ['CANCELADA'],
  ausencias: ['AUSENTE'],
};
const FILTROS = Object.keys(ESTADOS_FILTRO) as FiltroHistorial[];

const ALTO_ESQUELETO_FILA = 86;
const ESQUELETOS = [0, 1, 2];

function rutaDetalle(id: string) {
  return `/citas/${id}` as const;
}

// "Noviembre" en el año en curso; "Noviembre de 2025" en otro.
function tituloMes(mesAnio: string, fecha: string): string {
  const anioActual = fechaLocal(new Date(), ZONA_CITAS).slice(0, 4);
  return fecha.startsWith(anioActual) ? mesAnio.replace(/ de \d{4}$/, '') : mesAnio;
}

type Elemento =
  | { tipo: 'destacada'; clave: string; cita: CitaResumida }
  | { tipo: 'seccion'; clave: string; texto: string }
  | { tipo: 'mes'; clave: string; texto: string }
  | { tipo: 'cita'; clave: string; cita: CitaResumida; conHora: boolean };

function elementosProximas(citas: CitaResumida[]): Elemento[] {
  const [primera, ...resto] = citas;
  if (!primera) return [];
  return [
    { tipo: 'destacada', clave: primera.id, cita: primera },
    ...(resto.length > 0
      ? [{ tipo: 'seccion', clave: 'mas-adelante', texto: t.masAdelante } as const]
      : []),
    ...resto.map((cita) => ({ tipo: 'cita', clave: cita.id, cita, conHora: true }) as const),
  ];
}

function elementosHistorial(citas: CitaResumida[]): Elemento[] {
  const elementos: Elemento[] = [];
  let mesAnterior = '';
  for (const cita of citas) {
    const fecha = fechaCita(cita, cita.barberia.zonaHoraria);
    const claveMes = fecha.fecha.slice(0, 7);
    if (claveMes !== mesAnterior) {
      mesAnterior = claveMes;
      elementos.push({
        tipo: 'mes',
        clave: `mes-${claveMes}`,
        texto: tituloMes(fecha.mesAnio, fecha.fecha),
      });
    }
    elementos.push({ tipo: 'cita', clave: cita.id, cita, conHora: false });
  }
  return elementos;
}

export default function MisCitas() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const listaRef = useRef<FlatList<Elemento>>(null);
  const [pestana, setPestana] = useState<Pestana>('proximas');
  const [filtro, setFiltro] = useState<FiltroHistorial>('todas');
  const enProximas = pestana === 'proximas';
  const consulta = useMisCitas(
    enProximas
      ? { estados: ESTADOS_PROXIMAS, desdeAhora: true }
      : { estados: ESTADOS_FILTRO[filtro] },
  );

  const citas = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const elementos = enProximas ? elementosProximas(citas) : elementosHistorial(citas);

  const abrir = (cita: CitaResumida) => router.push(rutaDetalle(cita.id));
  const abrirResenar = (cita: CitaResumida) => router.push(`/citas/${cita.id}/resenar`);
  const reserva = useReservarDeNuevo();

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  const esqueletos = (prefijo: string) => (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={estilos.lista}
      testID={`${prefijo}-citas`}
    >
      {ESQUELETOS.map((indice) => (
        <Esqueleto key={indice} alto={ALTO_ESQUELETO_FILA} radio={radios.radioOpcion} />
      ))}
    </View>
  );

  const vacio = () => {
    if (consulta.isPending && consulta.fetchStatus !== 'paused') return esqueletos('esqueleto');
    if (consulta.isError && enLinea) {
      return (
        <View style={estilos.estado} testID="error-mis-citas">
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
    if (!enLinea && citas.length === 0) {
      return (
        <View style={estilos.vacio} testID="mis-citas-sin-conexion">
          <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
            {textos.sinConexion.mensaje}
          </Text>
        </View>
      );
    }
    if (enProximas) {
      return (
        <Entrada>
          <View style={estilos.vacio} testID="sin-citas">
            <PosteBarbero />
            <Text
              accessibilityRole="header"
              style={[estilos.tituloVacio, { color: colores.colorTinta }]}
            >
              {t.vacioTitulo}
            </Text>
            <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
              {t.vacioTexto}
            </Text>
            <View style={estilos.botonVacio}>
              <Boton
                etiqueta={t.explorar}
                alPresionar={() => router.replace('/explorar')}
                testID="boton-explorar"
              />
            </View>
          </View>
        </Entrada>
      );
    }
    return (
      <Entrada>
        <View style={estilos.vacio} testID="sin-historial">
          <Text
            accessibilityRole="header"
            style={[estilos.tituloVacio, { color: colores.colorTinta }]}
          >
            {t.sinHistorialTitulo}
          </Text>
          <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
            {t.sinHistorial[filtro]}
          </Text>
        </View>
      </Entrada>
    );
  };

  const pie = () => {
    if (consulta.isFetchingNextPage) return esqueletos('esqueleto-mas');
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
    if (consulta.isRefetchError && citas.length > 0 && enLinea) {
      return (
        <View style={estilos.estado} testID="error-refresco">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
        </View>
      );
    }
    return null;
  };

  const cabecera = (
    <View style={estilos.cabecera}>
      <Entrada indice={0}>
        <View style={estilos.titulo}>
          <TituloDestacado tramos={[t.titulo[0], { texto: t.titulo[1] }]} />
          <Pestanas
            opciones={PESTANAS}
            activa={pestana}
            alElegir={setPestana}
            testID="pestanas-mis-citas"
          />
        </View>
      </Entrada>
      <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt} />
      {reserva.mensaje ? (
        <Aviso mensaje={reserva.mensaje} testID="error-reservar-de-nuevo" />
      ) : null}
      {enProximas ? null : (
        <Entrada indice={1}>
          <ScrollView
            horizontal
            accessibilityLabel={t.etiquetaFiltros}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.chips}
            style={estilos.sangria}
          >
            {FILTROS.map((clave) => (
              <Chip
                key={clave}
                etiqueta={t.filtros[clave]}
                seleccionado={filtro === clave}
                alPresionar={() => setFiltro(clave)}
                testID={`chip-${clave}`}
              />
            ))}
          </ScrollView>
        </Entrada>
      )}
    </View>
  );

  const renderizar = ({ item, index }: { item: Elemento; index: number }) => {
    const indice = (index % LIMITE_MIS_CITAS) + 1;
    switch (item.tipo) {
      case 'destacada':
        return (
          <Entrada indice={indice}>
            <TarjetaProximaCita cita={item.cita} alVer={() => abrir(item.cita)} />
          </Entrada>
        );
      case 'seccion':
        return (
          <Entrada indice={indice}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
            >
              {item.texto}
            </Text>
          </Entrada>
        );
      case 'mes':
        return (
          <Entrada indice={indice}>
            <View style={estilos.mes}>
              <Text
                accessibilityRole="header"
                style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
              >
                {item.texto}
              </Text>
              <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
            </View>
          </Entrada>
        );
      case 'cita':
        return (
          <Entrada indice={indice}>
            <FilaCita
              cita={item.cita}
              conHora={item.conHora}
              alPresionar={() => abrir(item.cita)}
              alReservarOtraVez={
                enLinea && item.cita.estado === 'COMPLETADA'
                  ? () => void reserva.reservar(item.cita)
                  : undefined
              }
              reservando={reserva.cargandoId === item.cita.id}
              alResenar={
                item.cita.puedeResenar || item.cita.tieneResena
                  ? () => abrirResenar(item.cita)
                  : undefined
              }
            />
          </Entrada>
        );
    }
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <SubirAlInicio referencia={listaRef} />
      <FlatList
        ref={listaRef}
        testID="mis-citas"
        data={elementos}
        keyExtractor={(elemento) => elemento.clave}
        renderItem={renderizar}
        ListHeaderComponent={cabecera}
        ListEmptyComponent={vacio()}
        ListFooterComponent={pie() ?? undefined}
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
          enProximas ? estilos.contenidoProximas : estilos.contenidoHistorial,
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
  contenido: { flexGrow: 1, paddingHorizontal: espacios.espacio5 },
  contenidoProximas: { gap: espacios.espacioOpcion },
  contenidoHistorial: { gap: espacios.espacioCompacto },
  cabecera: { gap: espacios.espacio5, paddingBottom: espacios.espacio2 },
  titulo: { gap: espacios.espacio4 },
  // Los filtros se desplazan hasta el borde de la pantalla.
  sangria: { marginHorizontal: -espacios.espacio5 },
  chips: { gap: espacios.espacio2, paddingHorizontal: espacios.espacio5 },
  lista: { gap: espacios.espacioCompacto },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
  mes: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingTop: espacios.espacio1,
  },
  linea: { flex: 1, height: StyleSheet.hairlineWidth },
  vacio: {
    alignItems: 'center',
    gap: espacios.espacio2,
    paddingTop: espacios.espacio7,
  },
  tituloVacio: { ...tipografia.tituloEstado, textAlign: 'center' },
  textoVacio: { ...tipografia.cuerpoMedio, textAlign: 'center' },
  botonVacio: { alignSelf: 'stretch', paddingTop: espacios.espacio5 },
});
