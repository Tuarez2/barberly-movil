// Cita lista (App 2.0, nodo 70:556; RES-06, T3.8 y T3.10, D-26): pantalla oscura con el sello, los
// cortes de 9° como confirmación (identidad visual §6) y el ticket de la cita creada con el barbero
// asignado (también con Cualquiera disponible), la fecha y la hora en la zona de la barbería y su
// estado. El ticket usa solo la cita que dejó POST /citas en la caché (sin ella, un aviso propio):
// el detalle completo lo pide GET /citas/:id en /citas/<id>, que abre "Ver mi cita" (T3.9). Ambos
// botones (y el atrás de Android) cierran toda la pila de la reserva; desde el detalle, atrás vuelve
// a Explorar. Bajo el ticket, la foto de referencia (T4.11, RES-14, RN-31): la que subió el Resumen o
// una nueva; si la subida del Resumen falló (`foto=fallo`), la cita sigue válida y se avisa aquí
// (CU-07 A6). Los recordatorios llegan con su tarea.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarberia } from '@/api/barberias';
import { type CitaEnCache, useCitaEnCache } from '@/api/citas';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { FotoReferenciaGuardada } from '@/componentes/foto-referencia-cita';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { ContenidoConsultas } from '@/reserva/pantalla-paso';
import { textos } from '@/textos';
import { espacios, ForzarModo, movimiento, radios, tipografia, useTema } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

const t = textos.reserva.exito;
const EXPLORAR = '/explorar';

// Escena del sello (Figma 70:557 a 70:562), en coordenadas del marco de 360 de ancho.
const ALTO_ESCENA = 284;
const TAMANO_SELLO = 112;
const TAMANO_ANILLO = 132;
const ARRIBA_SELLO = 150;
const ALTO_CORTE = 3;
// Cortes decorativos: dos rojos a la izquierda y dos dorados a la derecha, a 9°.
const CORTES = [
  { tono: 'primario', ancho: 200, arriba: 104, izquierda: -41 },
  { tono: 'acento', ancho: 220, arriba: 73, derecha: -59 },
  { tono: 'primario', ancho: 140, arriba: 227, izquierda: -31 },
  { tono: 'acento', ancho: 160, arriba: 215, derecha: -49 },
] as const;

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

export default function ReservaExito() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <Contenido />
    </ForzarModo>
  );
}

function Contenido() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ id: string; citaId: string; foto?: string }>();
  const barberiaId = unico(parametros.id);
  const cita = useCitaEnCache(unico(parametros.citaId));
  const falloFoto = unico(parametros.foto) === 'fallo';

  const citaId = unico(parametros.citaId);
  const volverExplorar = () => router.dismissTo(EXPLORAR);
  const verMiCita = () => {
    router.dismissTo(EXPLORAR);
    router.push(`/citas/${citaId}`);
  };

  // Atrás no regresa al resumen: la cita ya existe. Solo mientras esta pantalla tiene el foco.
  useFocusEffect(
    useCallback(() => {
      const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
        router.dismissTo(EXPLORAR);
        return true;
      });
      return () => suscripcion.remove();
    }, [router]),
  );

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <ScrollView
        testID="reserva-exito"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top, paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      >
        <Escena />
        <Entrada indice={1}>
          <View style={estilos.titulo}>
            <TituloDestacado
              tramos={[t.titulo[0], { texto: t.titulo[1] }, t.titulo[2]]}
              estilo={estilos.textoTitulo}
            />
            {cita ? (
              <Text
                style={[
                  tipografia.cuerpoMedio,
                  estilos.centro,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {t.subtitulo(cita.barberia.nombre)}
              </Text>
            ) : null}
          </View>
        </Entrada>
        <View style={estilos.margen}>
          {cita ? (
            <DetalleCitaConfirmada cita={cita} barberiaId={barberiaId} falloFoto={falloFoto} />
          ) : (
            <Aviso tipo="informacion" mensaje={t.sinDetalle} testID="aviso-sin-detalle" />
          )}
        </View>
        <View style={estilos.acciones}>
          {citaId ? (
            <Boton etiqueta={t.verMiCita} alPresionar={verMiCita} testID="boton-ver-mi-cita" />
          ) : null}
          <Boton
            etiqueta={t.volverExplorar}
            tipo={citaId ? 'secundario' : 'primario'}
            alPresionar={volverExplorar}
            testID="boton-volver-explorar"
          />
        </View>
      </ScrollView>
    </View>
  );
}

function DetalleCitaConfirmada({
  cita,
  barberiaId,
  falloFoto,
}: {
  cita: CitaEnCache;
  barberiaId: string;
  falloFoto: boolean;
}) {
  const { colores } = useTema();
  const barberia = useBarberia(barberiaId);
  // La cita en caché queda congelada: la foto que se suba o quite aquí se sigue en este estado.
  const [urlFoto, setUrlFoto] = useState(cita.urlFotoReferencia ?? null);
  const [sinCalendario, setSinCalendario] = useState(false);
  const calendarioAbierto = useRef(false);
  const activa = cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA';
  const zona = barberia.data?.zonaHoraria ?? 'America/Guayaquil';

  const agregarCalendario = async () => {
    if (calendarioAbierto.current) return;
    calendarioAbierto.current = true;
    setSinCalendario(false);
    try {
      const resultado = await agregarAlCalendario({
        titulo: textos.detalleCita.tituloEvento(cita.barberia.nombre),
        inicia: cita.iniciaEn,
        termina: cita.terminaEn,
        zonaHoraria: zona,
        ubicacion: barberia.data?.direccion ?? '',
        notas: textos.detalleCita.notasEvento(cita.servicio.nombre, cita.barbero.nombreVisible),
      });
      if (resultado === 'no-disponible') setSinCalendario(true);
    } finally {
      calendarioAbierto.current = false;
    }
  };

  const compartirCita = async () => {
    const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
    const cuando = t.cuando(
      t.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
      horaLocal(cita.iniciaEn, zona),
    );
    const direccion = barberia.data?.direccion ?? '';
    // Solo barbería, fecha, hora y dirección: nunca datos del cliente (E4B.P, T8.59).
    await Share.share({
      message: t.mensajeCompartir(cita.barberia.nombre, cuando, direccion).trim(),
    }).catch(() => undefined);
  };

  return (
    <View style={estilos.cita}>
      <TicketCita cita={cita} barberiaId={barberiaId} />
      <Entrada indice={2}>
        <View style={estilos.accionesTicket}>
          <View style={estilos.accionTicket}>
            <Boton
              etiqueta={t.anadirCalendario}
              tipo="secundario"
              unaLinea
              iconoIzquierdo={<Icono nombre="calendario" color={colores.colorTinta} tamano={18} />}
              alPresionar={() => void agregarCalendario()}
              testID="boton-calendario-exito"
            />
          </View>
          <View style={estilos.accionTicket}>
            <Boton
              etiqueta={t.compartir}
              tipo="secundario"
              unaLinea
              iconoIzquierdo={<Icono nombre="compartir" color={colores.colorTinta} tamano={18} />}
              alPresionar={() => void compartirCita()}
              testID="boton-compartir-exito"
            />
          </View>
        </View>
      </Entrada>
      {sinCalendario ? (
        <Aviso
          tipo="informacion"
          mensaje={textos.detalleCita.sinCalendario}
          testID="aviso-sin-calendario-exito"
        />
      ) : null}
      {activa ? (
        urlFoto && !falloFoto ? (
          <Text
            style={[tipografia.ayuda, estilos.centro, { color: colores.colorTextoSecundario }]}
            testID="foto-referencia-lista"
          >
            {t.fotoLista}
          </Text>
        ) : (
          <Entrada indice={3}>
            <FotoReferenciaGuardada
              citaId={cita.id}
              url={urlFoto}
              alCambiar={setUrlFoto}
              errorInicial={falloFoto ? textos.fotoReferencia.falloAlReservar : null}
            />
          </Entrada>
        )
      ) : null}
    </View>
  );
}

// El sello entra con resorte; los cortes aparecen detrás (D-26). Con "reducir movimiento" todo
// queda quieto.
function Escena() {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(reducir ? 1 : 0.6);

  useEffect(() => {
    if (!reducir) {
      escala.set(withDelay(movimiento.duracionRapida, withSpring(1, movimiento.resorteSuave)));
    }
  }, [escala, reducir]);

  const estiloSello = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const entrada = reducir ? undefined : FadeIn.duration(movimiento.duracionLenta);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.escena}
      testID="sello-cita"
    >
      {CORTES.map((corte, indice) => (
        <Animated.View
          key={indice}
          entering={entrada}
          style={[
            estilos.corte,
            {
              backgroundColor:
                corte.tono === 'primario' ? colores.colorPrimario : colores.colorAcento,
              top: corte.arriba,
              width: corte.ancho,
            },
            'izquierda' in corte ? { left: corte.izquierda } : { right: corte.derecha },
          ]}
        />
      ))}
      <View style={[estilos.anillo, { borderColor: colores.colorPrimario }]} />
      <Animated.View
        style={[estilos.sello, { backgroundColor: colores.colorPrimario }, estiloSello]}
      >
        <Icono nombre="check" color={colores.colorSobrePrimario} tamano={48} />
      </Animated.View>
    </View>
  );
}

// La zona horaria sale del detalle de la barbería (ya en caché desde el paso 3).
function TicketCita({ cita, barberiaId }: { cita: CitaEnCache; barberiaId: string }) {
  const { colores } = useTema();
  const barberia = useBarberia(barberiaId);
  return (
    <ContenidoConsultas consultas={[barberia]} cargando={t.cargando}>
      {() => {
        const zona = barberia.data?.zonaHoraria ?? '';
        const estado = t.estados[cita.estado];
        const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
        const cuando = t.cuando(
          t.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
          horaLocal(cita.iniciaEn, zona),
        );
        const detalle = t.detalle(
          cita.servicio.nombre,
          cita.barbero.nombreVisible,
          textos.detalleBarberia.duracion(cita.duracionReserva),
        );
        return (
          <Entrada indice={2}>
            <View
              accessible
              accessibilityLabel={t.etiquetaTicket(estado, cuando, detalle)}
              style={[
                estilos.ticket,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="ticket-cita"
            >
              <EtiquetaEstado
                texto={estado}
                tono={cita.estado === 'CONFIRMADA' ? 'exito' : 'neutro'}
              />
              <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>{cuando}</Text>
              <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                {detalle}
              </Text>
            </View>
          </Entrada>
        );
      }}
    </ContenidoConsultas>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5 },
  margen: { paddingHorizontal: espacios.espacio5 },
  cita: { gap: espacios.espacioOpcion },
  escena: { height: ALTO_ESCENA, overflow: 'hidden' },
  corte: {
    height: ALTO_CORTE,
    position: 'absolute',
    transform: [{ rotate: '-9deg' }],
  },
  anillo: {
    alignSelf: 'center',
    borderRadius: TAMANO_ANILLO / 2,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    height: TAMANO_ANILLO,
    position: 'absolute',
    top: ARRIBA_SELLO - (TAMANO_ANILLO - TAMANO_SELLO) / 2,
    width: TAMANO_ANILLO,
  },
  sello: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: TAMANO_SELLO / 2,
    height: TAMANO_SELLO,
    justifyContent: 'center',
    position: 'absolute',
    top: ARRIBA_SELLO,
    width: TAMANO_SELLO,
  },
  titulo: { alignItems: 'center', gap: espacios.espacio2, paddingHorizontal: espacios.espacio5 },
  textoTitulo: { ...tipografia.tituloCelebracion, textAlign: 'center' },
  centro: { textAlign: 'center' },
  ticket: {
    borderRadius: radios.radioTicket,
    borderWidth: 1,
    gap: espacios.espacioCompacto,
    padding: espacios.espacio4,
  },
  accionesTicket: {
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  accionTicket: { flex: 1 },
  // Figma 70:580: "Ver mi cita" sobre "Volver a Explorar", 12 px entre ambos.
  acciones: {
    flex: 1,
    gap: espacios.espacio3,
    justifyContent: 'flex-end',
    paddingHorizontal: espacios.espacio4,
  },
});
