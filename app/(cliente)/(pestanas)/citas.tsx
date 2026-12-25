// Mis citas (App 2.0: Próximas 71:509, Historial 71:567 y sin citas 71:657; T3.9; RES-07, RES-08,
// HU-RES-03, D-26, D-120). Próximas: la más cercana destacada, «Ese mismo día» y «Más adelante»; Historial:
// filtros por estado y agrupado por mes. Cada cita abre su detalle (/citas/<id>).
// La tarjeta destacada usa la portada real y las fechas, la zona horaria de la barbería (D-59).
// "Reservar de nuevo" revisa lo que sigue disponible antes de abrir Fecha y hora.
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useRefrescoDeViejas } from '@/utilidades/usar-refresco-de-viejas';
import { useFreno } from '@/utilidades/freno';
import { CLAVE_MIS_CITAS, ESTADOS_HISTORIAL, ESTADOS_PROXIMAS, useMisCitas } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { Atenuado } from '@/componentes/atenuado';
import { Entrada, useCascadaInicial } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { fechaCita, FilaCita, ZONA_CITAS } from '@/componentes/fila-cita';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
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
import { useRefrescoManual } from '@/utilidades/usar-refresco-manual';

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

// Fecha local AAAA-MM-DD de una cita en la zona de su propia barbería (D-120).
function fechaLocalDeCita(cita: CitaResumida): string {
  return fechaCita(cita, cita.barberia.zonaHoraria).fecha;
}

// La más cercana va destacada; las que caen el mismo día local que ella, en «Ese mismo día», y las
// demás, en «Más adelante». Se recalcula con todas las páginas cargadas, así que el reparto es el mismo
// al traer más citas y no hay secciones vacías (D-120).
function elementosProximas(citas: CitaResumida[]): Elemento[] {
  const [primera, ...resto] = citas;
  if (!primera) return [];
  const diaDestacada = fechaLocalDeCita(primera);
  const mismoDia = resto.filter((cita) => fechaLocalDeCita(cita) === diaDestacada);
  const despues = resto.filter((cita) => fechaLocalDeCita(cita) !== diaDestacada);
  const filas = (lista: CitaResumida[]) =>
    lista.map((cita) => ({ tipo: 'cita', clave: cita.id, cita, conHora: true }) as const);
  return [
    { tipo: 'destacada', clave: primera.id, cita: primera },
    ...(mismoDia.length > 0
      ? [
          { tipo: 'seccion', clave: 'ese-mismo-dia', texto: t.eseMismoDia } as const,
          ...filas(mismoDia),
        ]
      : []),
    ...(despues.length > 0
      ? [
          { tipo: 'seccion', clave: 'mas-adelante', texto: t.masAdelante } as const,
          ...filas(despues),
        ]
      : []),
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

const CONSULTAS_AL_VOLVER = [{ queryKey: CLAVE_MIS_CITAS }] as const;

export default function MisCitas() {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenNav = useMargenNavFlotante();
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

  const { refrescando, alRefrescar } = useRefrescoManual(consulta.refetch);
  // D-140: al volver, en silencio.
  useRefrescoDeViejas(CONSULTAS_AL_VOLVER);
  // D-142: sin red la lista de otro filtro no se queda como si fuera el resultado.
  const citas =
    consulta.desactualizada && consulta.fetchStatus === 'paused'
      ? []
      : (consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? []);
  const cascada = useCascadaInicial(Boolean(consulta.data));
  useEffect(() => {
    listaRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [consulta.clavePintada]);
  const elementos = enProximas ? elementosProximas(citas) : elementosHistorial(citas);

  const abrir = (cita: CitaResumida) => frenar(() => router.push(rutaDetalle(cita.id)));
  const abrirResenar = (cita: CitaResumida) =>
    frenar(() => router.push(`/citas/${cita.id}/resenar`));
  const reserva = useReservarDeNuevo();

  const cargarMas = () => {
    if (consulta.isPlaceholderData) return;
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
    if ((consulta.isPending || consulta.desactualizada) && consulta.fetchStatus !== 'paused') {
      return esqueletos('esqueleto');
    }
    if (consulta.isError && enLinea) {
      return (
        <EstadoError
          mensaje={mensajeDeError(consulta.error)}
          etiquetaReintentar={t.reintentar}
          cargando={consulta.isFetching}
          alReintentar={() => void reintentarConRed(() => consulta.refetch())}
          testID="error-mis-citas"
          testIDReintentar="boton-reintentar"
        />
      );
    }
    if (!enLinea && citas.length === 0) {
      return (
        <EstadoVacio
          icono="sinConexion"
          mensaje={textos.sinConexion.mensaje}
          testID="mis-citas-sin-conexion"
        />
      );
    }
    if (enProximas) {
      return (
        <Entrada>
          <EstadoVacio
            ilustracion={<PosteBarbero />}
            titulo={t.vacioTitulo}
            mensaje={t.vacioTexto}
            etiquetaAccion={t.explorar}
            alAccionar={() => frenar(() => router.replace('/explorar'))}
            tipoAccion="primario"
            testID="sin-citas"
            testIDAccion="boton-explorar"
          />
        </Entrada>
      );
    }
    return (
      <Entrada>
        <EstadoVacio
          icono="calendario"
          titulo={t.sinHistorialTitulo}
          mensaje={t.sinHistorial[filtro]}
          testID="sin-historial"
        />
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
    // Al final de Próximas, cuando ya se vio todo: seguir reservando (D-120).
    if (enProximas && citas.length > 0 && !consulta.hasNextPage && !consulta.isError) {
      return (
        <View style={estilos.reservarOtra}>
          <Boton
            etiqueta={t.reservarOtraCita}
            tipo="secundario"
            alPresionar={() => frenar(() => router.replace('/explorar'))}
            testID="boton-reservar-otra-cita"
          />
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

  const renderizar = ({ item, index }: { item: Elemento; index: number }) => (
    <Atenuado activo={consulta.desactualizada}>
      <Entrada indice={index + 1} animar={cascada}>
        {fila(item)}
      </Entrada>
    </Atenuado>
  );

  const fila = (item: Elemento) => {
    switch (item.tipo) {
      case 'destacada':
        return <TarjetaProximaCita cita={item.cita} alVer={() => abrir(item.cita)} />;
      case 'seccion':
        return (
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {item.texto}
          </Text>
        );
      case 'mes':
        return (
          <View style={estilos.mes}>
            <Text
              accessibilityRole="header"
              style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
            >
              {item.texto}
            </Text>
            <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
          </View>
        );
      case 'cita':
        return (
          <FilaCita
            cita={item.cita}
            conHora={item.conHora}
            alPresionar={() => abrir(item.cita)}
            alReservarDeNuevo={
              enLinea && (item.cita.estado === 'COMPLETADA' || item.cita.estado === 'CANCELADA')
                ? () => void reserva.reservar(item.cita)
                : undefined
            }
            ocultarEstado={!enProximas && filtro !== 'todas' && !consulta.desactualizada}
            reservando={reserva.cargandoId === item.cita.id}
            alResenar={
              item.cita.puedeResenar || item.cita.tieneResena
                ? () => abrirResenar(item.cita)
                : undefined
            }
          />
        );
    }
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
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
            refreshing={refrescando}
            onRefresh={alRefrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          enProximas ? estilos.contenidoProximas : estilos.contenidoHistorial,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenNav,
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
  reservarOtra: { paddingTop: espacios.espacio3 },
  mes: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingTop: espacios.espacio1,
  },
  linea: { flex: 1, height: StyleSheet.hairlineWidth },
});
