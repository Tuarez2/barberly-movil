// Hoy del barbero (App 2.0: Hoy 60:151 y sin citas 77:1047; T4.6; AGE-01, AGE-03, AGE-06, AGE-11,
// HU-AGE-01, D-26). GET /barberias/:id/agenda?fecha cada 30 s y al volver al primer plano: resumen
// del día, línea de tiempo con citas, bloqueos y huecos, y la próxima cita destacada (la calcula la
// app). Desde Semana se abre otro día con `?fecha=AAAA-MM-DD` y se vuelve a hoy con un toque. Tocar
// una cita abre su detalle (T4.7).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  citasVisibles,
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
import { Aviso } from '@/componentes/aviso';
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
import { mayuscula, partesFecha } from '@/utilidades/fechas';

const t = textos.agenda;

const TAMANO_FOTO = 48;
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
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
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
    if (consulta.isPending) {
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
    if (consulta.isError && !dia) {
      return (
        <View style={estilos.estado} testID="error-agenda">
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
          alPresionarLibre={(tramo) =>
            router.push(
              rutaBloquear({
                fecha,
                desde: horaDeMinutos(tramo.inicio),
                hasta: horaDeMinutos(tramo.fin),
              }),
            )
          }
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
            <View style={estilos.accionesCabecera}>
              <CampanaNotificaciones destino="/(barbero)/agenda/notificaciones" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.miPerfil}
                hitSlop={espacios.espacio1}
                onPress={() => router.push('/agenda/perfil')}
                style={[
                  estilos.foto,
                  { backgroundColor: colores.colorSuperficie, borderColor: colores.colorAcento },
                ]}
                testID="boton-perfil"
              >
                <Text style={[tipografia.inicial, { color: colores.colorTinta }]}>
                  {nombre.charAt(0).toUpperCase()}
                </Text>
              </Pressable>
            </View>
          </View>
        </Entrada>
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
          <View style={estilos.accionesDia}>
            <View style={estilos.accionDia}>
              <Boton
                etiqueta={t.registrarCita}
                tipo="secundario"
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
                  alPresionar={() => setPausaAbierta(true)}
                  testID="boton-pausa-rapida"
                />
              </View>
            ) : null}
          </View>
        ) : null}
        {contenido()}
        {consulta.isRefetchError && dia ? (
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
  saludo: { flex: 1, gap: 2 },
  accionesCabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  titulo: tipografia.tituloCita,
  foto: {
    alignItems: 'center',
    borderRadius: TAMANO_FOTO / 2,
    borderWidth: 1.5,
    height: TAMANO_FOTO,
    justifyContent: 'center',
    width: TAMANO_FOTO,
  },
  volver: { alignSelf: 'flex-start', marginVertical: -espacios.espacio3 },
  resumenBloque: { gap: espacios.espacio2 },
  accionesDia: { flexDirection: 'row', gap: espacios.espacio3 },
  accionDia: { flex: 1 },
  accionPausa: { minWidth: 108 },
  ganancias: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  cifra: { fontVariant: ['tabular-nums'] },
  esqueletos: { gap: espacios.espacio3, paddingLeft: 56 },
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
  textoVacio: { ...tipografia.cuerpoMedio, lineHeight: 21, textAlign: 'center' },
  botonVacio: { alignSelf: 'stretch', paddingTop: espacios.espacioCompacto },
});
