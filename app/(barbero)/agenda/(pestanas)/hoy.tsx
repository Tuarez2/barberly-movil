// Hoy del barbero (App 2.0: Hoy 60:151 y sin citas 77:1047; T4.6; AGE-01, AGE-03, AGE-06, AGE-11,
// HU-AGE-01, D-26). GET /barberias/:id/agenda?fecha cada 30 s y al volver al primer plano: resumen
// del día, línea de tiempo con citas, bloqueos y huecos, y la próxima cita destacada (la calcula la
// app). Desde Semana se abre otro día con `?fecha=AAAA-MM-DD` y se vuelve a hoy con un toque. Tocar
// una cita abre su detalle (T4.7).
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  citasVisibles,
  claveAgenda,
  consultarAgenda,
  esFechaValida,
  horaDeMinutos,
  hoyLocal,
  huecosLibres,
  proximaCita,
  resumenDia,
  useAgenda,
  useAhora,
} from '@/agenda/agenda';
import { rutaBloquear } from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { HojaPausaRapida } from '@/agenda/hoja-pausa-rapida';
import { useCitasSinCerrar } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono } from '@/componentes/icono';
import { LineaTiempo } from '@/componentes/linea-tiempo';
import { MARGEN_NAV_BARBERO } from '@/componentes/marco-nav-barbero';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { ResumenCifras } from '@/componentes/resumen-cifras';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { primerNombre } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { mayuscula, partesFecha, sumarDias } from '@/utilidades/fechas';

const t = textos.agenda;

const TAMANO_ILUSTRACION = 120;
const TAMANO_TIJERA = 48;
const ALTOS_ESQUELETO = [42, 66, 66, 42];
// Margen superior al desplazar Hoy hasta la hora actual para dejar contexto arriba.
const MARGEN_SCROLL_AHORA = 96;

export default function Hoy() {
  const { perfil, activa } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!perfil || !activa) return <PantallaCarga />;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <AgendaDia nombre={primerNombre(perfil)} barberiaId={activa.barberia.id} zona={zona} />
      )}
    </ConZona>
  );
}

function AgendaDia({
  nombre,
  barberiaId,
  zona,
}: {
  nombre: string;
  barberiaId: string;
  zona: string;
}) {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [lineaY, setLineaY] = useState<number | null>(null);
  const [posicionAhora, setPosicionAhora] = useState<number | null>(null);
  const [pausaAbierta, setPausaAbierta] = useState(false);
  // Se desplaza automáticamente a la hora actual una sola vez al entrar a Hoy (nunca en los refrescos).
  const desplazadaFecha = useRef<string | null>(null);
  const parametros = useLocalSearchParams<{ fecha?: string }>();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const fecha = esFechaValida(parametros.fecha) ? parametros.fecha : hoy;
  const esHoy = fecha === hoy;
  const consulta = useAgenda(barberiaId, { fecha });
  // AGE-11, RN-20: acceso a Citas sin cerrar solo si hay alguna.
  const sinCerrar = useCitasSinCerrar(barberiaId, hoy).citas.length;

  // D-73 (T10.17): cuando Hoy carga con conexión, precarga la agenda de mañana para que quede guardada.
  useEffect(() => {
    if (!esHoy || !enLinea || !consulta.isSuccess) return;
    const manana = sumarDias(hoy, 1);
    void clienteConsultas.prefetchQuery({
      queryKey: claveAgenda(barberiaId, { fecha: manana }),
      queryFn: () => consultarAgenda(barberiaId, { fecha: manana }),
    });
  }, [esHoy, enLinea, consulta.isSuccess, barberiaId, hoy, clienteConsultas]);

  useEffect(() => {
    if (!esHoy) {
      desplazadaFecha.current = null;
      return;
    }
    if (lineaY === null || posicionAhora === null) return;
    if (desplazadaFecha.current === fecha) return;
    desplazadaFecha.current = fecha;
    scrollRef.current?.scrollTo({
      y: Math.max(0, lineaY + posicionAhora - MARGEN_SCROLL_AHORA),
      animated: !reducir,
    });
  }, [esHoy, fecha, lineaY, posicionAhora, reducir]);

  const dia = consulta.data?.dias.find((elemento) => elemento.fecha === fecha);
  const citas = dia ? citasVisibles(dia) : [];
  const resumen = resumenDia(dia, ahora);
  const cortesHechos = dia?.completadas ?? resumen.hechas;
  const ingresosDia = dia?.ingresos ?? '0.00';
  const textoGanancias = esHoy
    ? t.gananciasHoy(cortesHechos, ingresosDia)
    : t.gananciasDia(cortesHechos, ingresosDia);
  const partes = partesFecha(fecha);
  const [diaSemana = ''] = partes.completa.split(',');
  const titulo = esHoy ? t.titulo(nombre) : t.tituloDia(mayuscula(diaSemana), partes.dia);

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
        <View style={estilos.estado} testID="error-agenda">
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
    if (!enLinea && !dia) {
      return (
        <View style={estilos.vacio} testID="hoy-sin-conexion">
          <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
            {textos.sinConexion.mensaje}
          </Text>
        </View>
      );
    }
    if (citas.length === 0) {
      return (
        <Entrada indice={2}>
          <View style={estilos.vacio} testID="sin-citas">
            <View style={[estilos.ilustracion, { backgroundColor: colores.colorSuperficie }]}>
              <Icono nombre="tijera" color={colores.colorAcento} tamano={TAMANO_TIJERA} />
            </View>
            <Text
              accessibilityRole="header"
              style={[estilos.tituloVacio, { color: colores.colorTinta }]}
            >
              {esHoy ? t.vacioTitulo : t.vacioDia}
            </Text>
            {fecha >= hoy ? (
              <>
                <Text style={[estilos.textoVacio, { color: colores.colorTextoSecundario }]}>
                  {t.vacioTexto}
                </Text>
                <View style={estilos.botonVacio}>
                  <Boton
                    etiqueta={t.bloquearHorario}
                    tipo="secundario"
                    deshabilitado={!enLinea}
                    alPresionar={() => router.push(rutaBloquear({ fecha }))}
                    testID="boton-bloquear"
                  />
                </View>
              </>
            ) : null}
          </View>
        </Entrada>
      );
    }
    return (
      <View
        onLayout={(evento) => setLineaY(evento.nativeEvent.layout.y)}
        testID="contenedor-linea-tiempo"
      >
        <LineaTiempo
          fecha={fecha}
          zona={zona}
          citas={citas}
          bloqueos={dia?.bloqueos ?? []}
          libres={huecosLibres(dia?.huecos ?? null, fecha, ahora, zona)}
          destacada={esHoy ? proximaCita(citas, ahora) : null}
          ahora={esHoy ? ahora : null}
          jornada={dia?.jornada ?? null}
          alPosicionAhora={esHoy ? setPosicionAhora : undefined}
          alPresionarCita={(cita) =>
            router.push({ pathname: '/(barbero)/agenda/citas/[id]', params: { id: cita.id } })
          }
          alPresionarLibre={(tramo) => {
            if (!enLinea) return;
            router.push(
              rutaBloquear({
                fecha,
                desde: horaDeMinutos(tramo.inicio),
                hasta: horaDeMinutos(tramo.fin),
              }),
            );
          }}
        />
      </View>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="agenda-hoy"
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
            paddingTop: margenes.top + espacios.espacio5,
            paddingBottom: margenes.bottom + MARGEN_NAV_BARBERO,
          },
        ]}
      >
        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <View style={estilos.saludo}>
              <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                {partes.completa.replace(',', '')}
              </Text>
              <TituloDestacado
                tramos={[titulo[0], { texto: titulo[1] }]}
                estilo={estilos.titulo}
                testID="titulo-agenda"
              />
            </View>
            <CampanaNotificaciones destino="/(barbero)/agenda/notificaciones" />
          </View>
        </Entrada>
        <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt} zona={zona} />
        {esHoy ? null : (
          <Entrada indice={1}>
            <View style={estilos.volver}>
              <Boton
                etiqueta={t.volverHoy}
                tipo="texto"
                alPresionar={() => router.replace('/agenda/hoy')}
                testID="boton-volver-hoy"
              />
            </View>
          </Entrada>
        )}
        <Entrada indice={1}>
          <View style={estilos.resumenBloque}>
            <ResumenCifras
              testID="resumen-dia"
              cifras={[
                {
                  clave: 'citas',
                  valor: String(resumen.citas),
                  texto: t.resumen.citas(resumen.citas),
                },
                {
                  clave: 'hechas',
                  valor: String(resumen.hechas),
                  texto: t.resumen.hechas,
                  tono: 'exito',
                },
                {
                  clave: 'por-atender',
                  valor: String(resumen.porAtender),
                  texto: t.resumen.porAtender,
                  tono: 'acento',
                },
              ]}
            />
            <View
              accessible
              accessibilityLabel={textoGanancias}
              style={[
                estilos.ganancias,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="ganancias-dia"
            >
              <Text style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTinta }]}>
                {textoGanancias}
              </Text>
            </View>
          </View>
        </Entrada>
        {sinCerrar > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.sinCerrar(sinCerrar)}
            accessibilityHint={t.pistaSinCerrar}
            onPress={() => router.push('/(barbero)/agenda/citas-sin-cerrar')}
            testID="acceso-sin-cerrar"
          >
            <Aviso tipo="espera" mensaje={t.sinCerrar(sinCerrar)} />
          </Pressable>
        ) : null}
        {fecha >= hoy ? (
          <View style={estilos.bloqueAccionesDia}>
            <View style={estilos.accionesDia}>
              <View style={estilos.accionDia}>
                <Boton
                  etiqueta={t.registrarCita}
                  tipo="secundario"
                  deshabilitado={!enLinea}
                  alPresionar={() =>
                    router.push({ pathname: '/(barbero)/agenda/citas/nueva', params: { fecha } })
                  }
                  testID="boton-registrar-cita"
                />
              </View>
              {esHoy ? (
                <View style={estilos.accionPausa}>
                  <Boton
                    etiqueta={t.pausa}
                    tipo="secundario"
                    deshabilitado={!enLinea}
                    alPresionar={() => setPausaAbierta(true)}
                    testID="boton-pausa-rapida"
                  />
                </View>
              ) : null}
            </View>
            <NotaSinConexion />
          </View>
        ) : null}
        {contenido()}
        {consulta.isRefetchError && dia && enLinea ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </ScrollView>
      {esHoy ? (
        <HojaPausaRapida
          visible={pausaAbierta}
          alCerrar={() => setPausaAbierta(false)}
          barberiaId={barberiaId}
          fecha={fecha}
          zona={zona}
          ahora={ahora}
          jornada={dia?.jornada ?? null}
          citas={dia?.citas ?? []}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  saludo: { flex: 1, gap: espacios.espacio1 },
  titulo: tipografia.tituloCita,
  volver: { alignSelf: 'flex-start', marginVertical: -espacios.espacio3 },
  resumenBloque: { gap: espacios.espacio2 },
  bloqueAccionesDia: { gap: espacios.espacio2 },
  accionesDia: { flexDirection: 'row', gap: espacios.espacio3 },
  accionDia: { flex: 1 },
  accionPausa: { minWidth: espacios.espacio7 * 2 + espacios.espacio3 },
  ganancias: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  cifra: { fontVariant: ['tabular-nums'] },
  esqueletos: { gap: espacios.espacio3, paddingLeft: espacios.espacio7 + espacios.espacio2 },
  estado: { gap: espacios.espacio4 },
  vacio: { alignItems: 'center', gap: espacios.espacioCompacto, paddingTop: espacios.espacio6 },
  ilustracion: {
    alignItems: 'center',
    borderRadius: TAMANO_ILUSTRACION / 2,
    height: TAMANO_ILUSTRACION,
    justifyContent: 'center',
    width: TAMANO_ILUSTRACION,
  },
  tituloVacio: { ...tipografia.titulo, textAlign: 'center' },
  textoVacio: { ...tipografia.cuerpoMedio, textAlign: 'center' },
  botonVacio: { alignSelf: 'stretch', paddingTop: espacios.espacioCompacto },
});
