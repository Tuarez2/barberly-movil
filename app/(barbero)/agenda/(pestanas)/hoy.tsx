// Hoy del barbero (App 2.0: Hoy 60:151 y sin citas 77:1047; T4.6; AGE-01, AGE-03, AGE-06, AGE-11,
// HU-AGE-01, D-26, D-108). GET /barberias/:id/agenda?fecha cada 30 s y al volver al primer plano:
// resumen del día, la agenda en lista (citas, bloqueos y huecos; lo que ya terminó, plegado en «Antes»)
// y la próxima cita destacada (la calcula la app). Desde Semana se abre otro día con
// `?fecha=AAAA-MM-DD` y se vuelve a hoy con un toque. Tocar una cita abre su detalle (T4.7).
import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  citasVisibles,
  claveAgenda,
  consultarAgenda,
  esFechaValida,
  horaDeMinutos,
  hoyLocal,
  minutosEnDia,
  huecosLibres,
  proximaCita,
  resumenDia,
  useAgenda,
  useAhora,
} from '@/agenda/agenda';
import { puedeCerrarCita, type AccionCita } from '@/agenda/acciones-cita';
import { AgendaLista } from '@/agenda/agenda-lista';
import { CierreDia } from '@/agenda/cierre-dia';
import { cierreIniciado, citasPorCerrar } from '@/agenda/cierre';
import { CitaDelMomento } from '@/agenda/cita-del-momento';
import { rutaBloquear } from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { fraseContextoHoy } from '@/agenda/contexto-hoy';
import { bloqueoQueCubreDia, jornadaHabitualDia } from '@/agenda/franja-dia';
import { HojaPausaRapida } from '@/agenda/hoja-pausa-rapida';
import { HojaTramoLibre, type TramoLibreElegido } from '@/agenda/hoja-tramo-libre';
import { ResumenDiaBarbero } from '@/agenda/resumen-dia-barbero';
import { TarjetaCitaSinCerrar } from '@/agenda/tarjeta-cita-sin-cerrar';
import { useCambiarEstadoCita, useCitasSinCerrar } from '@/api/citas';
import type { CitaAgenda } from '@/api/contrato';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { mayuscula, partesFecha, sumarDias } from '@/utilidades/fechas';

const t = textos.agenda;
const tAusente = textos.citaBarbero.hojaAusente;

const TAMANO_ILUSTRACION = 120;
const TAMANO_TIJERA = 48;
const TAMANO_VOLVER = 16;
const ALTO_VOLVER = 32;
const ALTOS_ESQUELETO = [42, 66, 66, 42];

export default function Hoy() {
  const { perfil, activa } = useSesion();
  // El layout ya exige una membresía de barbero (BARBERO o PROPIETARIO que atiende) con barberoId.
  if (!perfil || !activa || !activa.barberoId)
    return <PantallaCarga mensaje={textos.cargaAgenda} />;
  const barberoId = activa.barberoId;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <AgendaDia
          nombre={primerNombre(perfil)}
          barberiaId={activa.barberia.id}
          barberoId={barberoId}
          zona={zona}
        />
      )}
    </ConZona>
  );
}

function AgendaDia({
  nombre,
  barberiaId,
  barberoId,
  zona,
}: {
  nombre: string;
  barberiaId: string;
  barberoId: string;
  zona: string;
}) {
  const router = useRouter();
  const enfocada = useIsFocused();
  const clienteConsultas = useQueryClient();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const margenNav = useMargenNavFlotante();
  const enLinea = useEnLinea();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const reducir = useReducedMotion();
  const [posicionLinea, setPosicionLinea] = useState<{ fecha: string; y: number }>();
  const [posicionAncla, setPosicionAncla] = useState<{ clave: string; y: number }>();
  const cicloDesplazamiento = useRef<{ fecha: string; hecho: boolean } | null>(null);
  const [pausaCerrada, setPausaCerrada] = useState<string>();
  const [verDiaCompleto, setVerDiaCompleto] = useState(false);
  const [tramoLibre, setTramoLibre] = useState<TramoLibreElegido | null>(null);
  const [avisoAccion, setAvisoAccion] = useState<{ mensaje: string; exito: boolean } | null>(null);
  const ausente = useCambiarEstadoCita();
  // D-105: Ausente se confirma en una hoja; guarda la cita pedida y el error que ve dentro de ella.
  const [ausentePendiente, setAusentePendiente] = useState<CitaAgenda | null>(null);
  const [errorAusente, setErrorAusente] = useState<string | null>(null);
  const parametros = useLocalSearchParams<{ fecha?: string; pausa?: string; cita?: string }>();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const fecha = esFechaValida(parametros.fecha) ? parametros.fecha : hoy;
  const esHoy = fecha === hoy;
  const pausaAbierta = esHoy && Boolean(parametros.pausa && parametros.pausa !== pausaCerrada);
  const consulta = useAgenda(barberiaId, { fecha, barberoId });
  // AGE-11, RN-20: acceso a Citas sin cerrar solo si hay alguna; abre la primera cita sin cerrar.
  const consultaSinCerrar = useCitasSinCerrar(barberiaId, barberoId, hoy);
  const sinCerrar = consultaSinCerrar.citas.length;
  const primeraSinCerrar = consultaSinCerrar.citas[0];

  // D-73 (T10.17): cuando Hoy carga con conexión, precarga la agenda de mañana para que quede guardada.
  useEffect(() => {
    if (!esHoy || !enLinea || !consulta.isSuccess) return;
    const manana = sumarDias(hoy, 1);
    void clienteConsultas.prefetchQuery({
      queryKey: claveAgenda(barberiaId, { fecha: manana, barberoId }),
      queryFn: () => consultarAgenda(barberiaId, { fecha: manana, barberoId }),
    });
  }, [esHoy, enLinea, consulta.isSuccess, barberiaId, barberoId, hoy, clienteConsultas]);

  const abrirCita = (cita: CitaAgenda, ficha = false) =>
    router.push({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: cita.id, ...(ficha ? { seccion: 'ficha' } : {}) },
    });

  const completar = (cita: CitaAgenda) =>
    router.push({ pathname: '/(barbero)/agenda/citas/[id]/pago', params: { id: cita.id } });

  const accionarCita = (cita: CitaAgenda, accion: AccionCita) => {
    if (!enLinea || !puedeCerrarCita(cita, new Date())) return;
    if (accion === 'completar') {
      completar(cita);
      return;
    }
    if (ausente.isPending) return;
    setErrorAusente(null);
    setAusentePendiente(cita);
  };

  const confirmarAusente = async () => {
    if (!ausentePendiente) return;
    setErrorAusente(null);
    try {
      await ausente.mutateAsync({
        id: ausentePendiente.id,
        barberiaId,
        entrada: { estado: 'AUSENTE' },
      });
      haptica.exito();
      setAusentePendiente(null);
      setAvisoAccion({ mensaje: t.avisosBreves.citaAusente, exito: true });
    } catch (error) {
      haptica.error();
      setErrorAusente(mensajeDeError(error));
    }
  };

  const dia = consulta.data?.dias.find((elemento) => elemento.fecha === fecha);
  const citas = dia ? citasVisibles(dia) : [];
  // D-113 (T10.138): consulta horarios solo si no hay jornada ni citas pero sí bloqueos, para
  // distinguir un día bloqueado de uno sin citas.
  const necesitaHorariosBloqueo =
    dia !== undefined && dia.jornada === null && citas.length === 0 && dia.bloqueos.length > 0;
  const horarios = useHorariosBarbero(barberiaId, necesitaHorariosBloqueo);
  const bloqueoDiaCompleto =
    necesitaHorariosBloqueo && dia
      ? bloqueoQueCubreDia(dia, zona, jornadaHabitualDia(fecha, horarios.data, barberoId))
      : null;
  const resumen = resumenDia(dia, ahora);
  const destacada = esHoy ? proximaCita(citas, ahora) : null;
  // D-107: tras registrar una cita llega `cita=<id>`. Si el refresco ya la trae, Hoy baja hasta ella;
  // si no aparece al terminar de refrescar, no espera más y usa el ancla normal.
  const idCitaPedida = parametros.cita || null;
  const citaPedida = idCitaPedida ? citas.find((cita) => cita.id === idCitaPedida) : undefined;
  const esperandoCita = Boolean(idCitaPedida) && !citaPedida && consulta.isFetching;
  const citaAncla =
    citaPedida ?? (esHoy ? citas.find((cita) => cita.id === destacada?.id) : citas[0]);
  const minutoAncla = citaAncla
    ? minutosEnDia(citaAncla.iniciaEn, fecha, zona)
    : esHoy
      ? minutosEnDia(ahora.toISOString(), fecha, zona)
      : null;
  const claveAncla = `${fecha}:${consulta.dataUpdatedAt}:${minutoAncla}`;
  const ubicarAncla = useCallback(
    (y: number) => setPosicionAncla({ clave: claveAncla, y }),
    [claveAncla],
  );

  useEffect(() => {
    if (!enfocada) {
      cicloDesplazamiento.current = null;
      return;
    }
    if (cicloDesplazamiento.current?.fecha !== fecha) {
      cicloDesplazamiento.current = { fecha, hecho: false };
    }
    if (
      esperandoCita ||
      cicloDesplazamiento.current.hecho ||
      posicionLinea?.fecha !== fecha ||
      posicionAncla?.clave !== claveAncla ||
      !scrollRef.current
    )
      return;

    cicloDesplazamiento.current.hecho = true;
    scrollRef.current.scrollTo({
      y: Math.max(0, posicionLinea.y + posicionAncla.y - espacios.espacio4),
      animated: !reducir,
    });
    // La cita pedida ya cumplió su función: volver a Hoy más tarde no repite el desplazamiento.
    if (idCitaPedida) router.setParams({ cita: undefined });
  }, [
    claveAncla,
    enfocada,
    esperandoCita,
    fecha,
    idCitaPedida,
    posicionAncla,
    posicionLinea,
    reducir,
    router,
  ]);

  // Si el refresco terminó y la cita no está en la respuesta, se suelta el parámetro y queda el ancla normal.
  useEffect(() => {
    if (enfocada && idCitaPedida && !citaPedida && !consulta.isFetching) {
      router.setParams({ cita: undefined });
    }
  }, [citaPedida, consulta.isFetching, enfocada, idCitaPedida, router]);

  const ingresosDia = dia?.ingresos ?? '0.00';
  // D-104, T10.92: pasada la jornada y la última cita activa, Hoy se vuelve el cierre del día.
  const enCierre = esHoy && Boolean(dia) && cierreIniciado(citas, dia?.jornada, fecha, ahora, zona);
  const porCerrar = enCierre ? citasPorCerrar(citas, consultaSinCerrar.citas, ahora) : [];
  const ausentes = citas.filter((cita) => cita.estado === 'AUSENTE').length;
  const partes = partesFecha(fecha);
  const [diaSemana = ''] = partes.completa.split(',');
  const titulo = esHoy
    ? t.titulo(nombre)
    : fecha === sumarDias(hoy, -1)
      ? t.tituloAyer
      : fecha === sumarDias(hoy, 1)
        ? t.tituloManana
        : t.tituloDia(mayuscula(diaSemana), partes.dia);
  const esPasado = fecha < hoy;
  // D-104, T10.95: con citas, el resumen se muestra; en un día pasado toma la forma del cierre.
  const mostrarResumen = Boolean(dia) && citas.length > 0;

  const contenido = () => {
    if (consulta.isPending && consulta.fetchStatus !== 'paused') {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.esqueletos}
          testID="esqueleto-agenda"
        >
          {ALTOS_ESQUELETO.map((alto, indice) => (
            <Esqueleto key={indice} alto={alto} radio={radios.radioHora} />
          ))}
        </View>
      );
    }
    if (consulta.isError && !dia && enLinea) {
      return (
        <EstadoError
          mensaje={mensajeDeError(consulta.error)}
          etiquetaReintentar={t.reintentar}
          cargando={consulta.isFetching}
          alReintentar={() => void reintentarConRed(() => consulta.refetch())}
          testID="error-agenda"
          testIDReintentar="boton-reintentar"
        />
      );
    }
    if (!enLinea && !dia) {
      return (
        <EstadoVacio
          icono="sinConexion"
          mensaje={textos.sinConexion.mensaje}
          testID="hoy-sin-conexion"
        />
      );
    }
    if (citas.length === 0) {
      if (bloqueoDiaCompleto) {
        const detalleBloqueo =
          bloqueoDiaCompleto.barberoId === null
            ? [textos.disponibilidad.todaLaBarberia, bloqueoDiaCompleto.motivo]
                .filter(Boolean)
                .join(' · ')
            : (bloqueoDiaCompleto.motivo ?? undefined);
        return (
          <Entrada indice={2}>
            <EstadoVacio
              icono="candado"
              titulo={t.diaBloqueado}
              mensaje={detalleBloqueo}
              testID="dia-bloqueado-hoy"
            />
          </Entrada>
        );
      }
      return (
        <Entrada indice={2}>
          <EstadoVacio
            ilustracion={
              <View style={[estilos.ilustracion, { backgroundColor: colores.colorSuperficie }]}>
                <Icono nombre="tijera" color={colores.colorAcento} tamano={TAMANO_TIJERA} />
              </View>
            }
            titulo={esHoy ? t.vacioTitulo : esPasado ? t.vacioPasado : t.vacioFuturo}
            mensaje={esPasado ? undefined : t.vacioTexto}
            etiquetaAccion={esPasado ? undefined : t.bloquearHorario}
            alAccionar={esPasado ? undefined : () => router.push(rutaBloquear({ fecha }))}
            tipoAccion="secundario"
            deshabilitadoAccion={!enLinea}
            testID="sin-citas"
            testIDAccion="boton-bloquear"
          />
        </Entrada>
      );
    }
    const linea = (
      <View
        key={fecha}
        onLayout={(evento) => setPosicionLinea({ fecha, y: evento.nativeEvent.layout.y })}
        testID="contenedor-linea-tiempo"
      >
        <AgendaLista
          fecha={fecha}
          zona={zona}
          citas={citas}
          bloqueos={dia?.bloqueos ?? []}
          libres={huecosLibres(dia?.huecos ?? null, fecha, ahora, zona)}
          destacada={destacada}
          minutoAncla={minutoAncla}
          alUbicarAncla={ubicarAncla}
          ahora={esHoy ? ahora : null}
          jornada={dia?.jornada ?? null}
          alAccionarCita={enLinea ? accionarCita : undefined}
          alPresionarCita={abrirCita}
          // Sin conexión los huecos se ven sin «+» y no responden (D-108).
          alPresionarLibre={
            enLinea
              ? (tramo) =>
                  setTramoLibre({
                    desde: horaDeMinutos(tramo.inicio),
                    hasta: horaDeMinutos(tramo.fin),
                  })
              : undefined
          }
          // Cierre del día: «Ver el día completo» muestra todo, con lo pasado ya abierto.
          pasadoAbiertoInicial={enCierre}
          sinCerrarAparte={!enCierre}
        />
      </View>
    );
    if (!enCierre) return linea;
    return (
      <View style={estilos.diaCompleto}>
        <Boton
          etiqueta={verDiaCompleto ? t.cierre.ocultarDia : t.cierre.verDiaCompleto}
          tipo="texto"
          expandido={verDiaCompleto}
          alPresionar={() => {
            // Abrir el día no debe llevar la vista a la cita ancla.
            cicloDesplazamiento.current = { fecha, hecho: true };
            setVerDiaCompleto((abierto) => !abierto);
          }}
          testID="boton-ver-dia-completo"
        />
        {verDiaCompleto ? linea : null}
      </View>
    );
  };

  return (
    <GestureHandlerRootView
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo, paddingTop: margenes.top }]}
    >
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="agenda-hoy"
        onScrollBeginDrag={() => {
          cicloDesplazamiento.current = { fecha, hecho: true };
        }}
        refreshControl={
          <RefreshControl
            refreshing={consulta.isRefetching}
            onRefresh={() => void consulta.refetch()}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenNav + espacios.espacio3,
          },
        ]}
      >
        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <View style={estilos.saludo}>
              <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                {partes.completa.replace(',', '')}
              </Text>
              <View style={estilos.filaTitulo}>
                <View style={estilos.tituloDia}>
                  <TituloDestacado tramos={titulo} estilo={estilos.titulo} testID="titulo-agenda" />
                </View>
                {esHoy ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.volverHoy}
                    hitSlop={espacios.espacio2}
                    onPress={() => {
                      haptica.toque();
                      router.replace('/agenda/hoy');
                    }}
                    style={[estilos.volverHoy, { borderColor: colores.colorBorde }]}
                    testID="boton-volver-hoy"
                  >
                    <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_VOLVER} />
                    <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                      {t.volverHoyCorto}
                    </Text>
                  </Pressable>
                )}
              </View>
              {esHoy && dia ? (
                <Text
                  style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
                  testID="contexto-hoy"
                >
                  {fraseContextoHoy(citas, ahora, zona)}
                </Text>
              ) : null}
            </View>
            <CampanaNotificaciones destino="/(barbero)/agenda/notificaciones" />
          </View>
        </Entrada>
        <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt} zona={zona} />
        {esHoy && citas.length > 0 ? (
          <CitaDelMomento
            citas={citas}
            enLinea={enLinea}
            alCompletar={completar}
            alVerFicha={(cita) => abrirCita(cita, true)}
          />
        ) : null}
        {dia && enCierre ? (
          <Entrada indice={1}>
            <CierreDia
              resumen={resumen}
              ausentes={ausentes}
              ingresos={ingresosDia}
              animar={enfocada}
              porCerrar={porCerrar}
              fecha={fecha}
              zona={zona}
              ahora={ahora}
              enLinea={enLinea}
              alAbrir={(cita) => abrirCita(cita)}
              alAccionar={accionarCita}
            />
          </Entrada>
        ) : mostrarResumen ? (
          <Entrada indice={1}>
            <ResumenDiaBarbero
              key={fecha}
              resumen={resumen}
              ingresos={ingresosDia}
              ausentes={esPasado ? ausentes : undefined}
              animar={enfocada}
            />
          </Entrada>
        ) : null}
        {esHoy && primeraSinCerrar && !enCierre ? (
          <TarjetaCitaSinCerrar
            cita={primeraSinCerrar}
            total={sinCerrar}
            zona={zona}
            ahora={ahora}
            enLinea={enLinea}
            enfasis={!destacada}
            alAbrir={(cita) => abrirCita(cita)}
            alAccionar={accionarCita}
            alVerTodas={() => router.push('/(barbero)/agenda/citas-sin-cerrar')}
          />
        ) : null}
        {avisoAccion ? (
          <Aviso mensaje={avisoAccion.mensaje} tipo={avisoAccion.exito ? 'informacion' : 'error'} />
        ) : null}
        {contenido()}
        {consulta.isRefetchError && dia && enLinea ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </ScrollView>
      <HojaConfirmar
        visible={ausentePendiente !== null}
        titulo={tAusente.titulo}
        texto={tAusente.texto(ausentePendiente?.cliente.nombre?.trim() || t.cliente)}
        etiquetaConfirmar={tAusente.confirmar}
        etiquetaCancelar={tAusente.cancelar}
        cargando={ausente.isPending}
        error={errorAusente}
        alConfirmar={confirmarAusente}
        alCerrar={() => setAusentePendiente(null)}
        testID="hoja-confirmar-ausente"
      />
      {esHoy ? (
        <HojaPausaRapida
          visible={pausaAbierta}
          alCerrar={() => setPausaCerrada(parametros.pausa)}
          barberiaId={barberiaId}
          barberoId={barberoId}
          fecha={fecha}
          zona={zona}
          ahora={ahora}
          jornada={dia?.jornada ?? null}
          citas={dia?.citas ?? []}
          bloqueos={dia?.bloqueos ?? []}
        />
      ) : null}
      <HojaTramoLibre tramo={tramoLibre} fecha={fecha} alCerrar={() => setTramoLibre(null)} />
    </GestureHandlerRootView>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  diaCompleto: { gap: espacios.espacio3 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  saludo: { flex: 1, gap: espacios.espacio1 },
  titulo: tipografia.tituloCita,
  filaTitulo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  tituloDia: { flex: 1 },
  volverHoy: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: espacios.espacio1,
    minHeight: ALTO_VOLVER,
    paddingHorizontal: espacios.espacio3,
  },
  esqueletos: { gap: espacios.espacio3, paddingLeft: espacios.espacio7 + espacios.espacio2 },
  ilustracion: {
    alignItems: 'center',
    borderRadius: TAMANO_ILUSTRACION / 2,
    height: TAMANO_ILUSTRACION,
    justifyContent: 'center',
    width: TAMANO_ILUSTRACION,
  },
});
