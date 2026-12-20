// Reserva 3 Fecha y hora (App 2.0, nodos 57:109 y 69:432; T3.8, T3.10 y T4.13, D-26, D-52).
// Calendario de los próximos días con GET /disponibilidad/dias (los días sin horario se ven
// apagados pero se pueden tocar para unirse a la lista de espera, NOT-04) y, al elegir uno, sus
// horarios libres con GET /disponibilidad (RES-04), en la zona horaria de la barbería y en bloques
// de mañana, tarde y noche. Sin barberoId = Cualquiera disponible (RES-02). Acepta `fecha`
// opcional (AAAA-MM-DD, desde el aviso HORARIO_LIBERADO) para preseleccionar ese día si es válido
// y no ha pasado. Se elige una hora y "Continuar" abre el resumen con `iniciaEn` (ISO UTC).
// Servicio y barbero se validan con useSeleccionReserva. Si el resumen vuelve por HORARIO_OCUPADO,
// muestra el aviso de la variante 69:432.
// Lista de espera (T8.27, D-52, D-73): "Ya estás en la lista de espera" sale de GET /lista-espera/mias
// con la misma clave que el POST; sin conexión el botón queda deshabilitado.
import type { UseQueryResult } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { BarberoBarberia, DetalleBarberia, HorarioDisponible } from '@/api/contrato';
import { useDiasDisponibles, useDisponibilidad } from '@/api/disponibilidad';
import { coincideInscripcion, useCrearListaEspera, useMiListaEspera } from '@/api/lista-espera';
import { resumenCalificacion } from '@/api/resenas';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { ALTO_CHIP_HORA, ChipHora } from '@/componentes/chip-hora';
import { ALTO_DIA, ANCHO_DIA, DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import {
  progresoPaso,
  rutaPaso,
  useAvisoReserva,
  useEstadoReserva,
} from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  MensajeVacio,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import {
  mensajesReglasBarberia,
  rangoTramoCalendario,
  tramoDeFecha,
} from '@/reserva/reglas-reserva';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import {
  esFechaLocalValida,
  fechaLocal,
  horaLocal,
  partesFecha,
  sumarDias,
} from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.reserva.fechaHora;
const tBarbero = textos.reserva.barbero;
const tReprogramar = textos.detalleCita.reprogramar;

// Errores de la disponibilidad que reintentar no arregla: el servicio o el barbero ya no valen
// (otra barbería, inactivo, sin ese servicio) o la consulta está mal formada (reservas.md, Contrato).
const CODIGOS_SELECCION = new Set([
  'NO_ENCONTRADO',
  'RECURSO_INACTIVO',
  'SERVICIO_NO_OFRECIDO',
  'DATOS_INVALIDOS',
]);
// Cascada de entrada solo para los primeros días: los demás quedan fuera de la pantalla.
const MAXIMO_ESCALONADO = 7;
const DIAS_ESQUELETO = 6;

// Hora elegida: su inicio (ISO UTC) y cómo se muestra en el botón.
interface HoraElegida {
  iniciaEn: string;
  texto: string;
}

export default function ReservaFechaHora() {
  const router = useRouter();
  const { colores } = useTema();
  const { estado, servicios, barberos, servicio, ofrecen, barbero, problema } =
    useSeleccionReserva();
  const aviso = useAvisoReserva();
  const barberia = useBarberia(estado.barberiaId);
  const [hora, setHora] = useState<HoraElegida | null>(null);
  const [hojaBarbero, setHojaBarbero] = useState(false);
  const esReprogramar = Boolean(estado.reprogramarCitaId);
  const { barberiaId, servicioId } = estado;
  const volverConCualquiera =
    !esReprogramar && !estado.barberoFijo && estado.desdeResena && problema === 'barbero';
  useEffect(() => {
    if (!volverConCualquiera) return;
    router.replace(
      rutaPaso(
        'fecha-hora',
        { barberiaId, servicioId, barberoId: null, sinPasoServicio: true },
        'barbero-no-disponible',
      ),
    );
  }, [barberiaId, router, servicioId, volverConCualquiera]);
  const barberoReprogramar =
    esReprogramar && !barbero && ofrecen.length === 1 ? ofrecen[0] : barbero;
  const barberoActivo = esReprogramar ? barberoReprogramar : barbero;
  const problemaEfectivo =
    esReprogramar && problema === 'barbero' && ofrecen.length > 0 ? null : problema;
  const subtitulo =
    servicio && problemaEfectivo === null
      ? t.subtitulo(
          servicio.nombre,
          barberoActivo?.nombreVisible ?? tBarbero.cualquiera,
          textos.detalleBarberia.duracion(servicio.duracionMinutos),
        )
      : undefined;
  const listo =
    barberia.data !== undefined &&
    servicio !== undefined &&
    problemaEfectivo === null &&
    (!(esReprogramar || estado.barberoFijo) || barberoActivo !== undefined);

  const elegirBarberoReprogramar = (nuevo: BarberoBarberia) => {
    setHojaBarbero(false);
    if (nuevo.id === barberoActivo?.id) return;
    setHora(null);
    router.setParams({ barberoId: nuevo.id, ocupado: undefined });
  };

  const progreso = progresoPaso(3, estado.sinPasoServicio, estado.barberoFijo);

  return (
    <PantallaPaso
      paso={esReprogramar ? 1 : progreso.paso}
      totalPasos={esReprogramar ? 2 : progreso.totalPasos}
      titulo={
        esReprogramar
          ? [tReprogramar.tituloFechaHora[0], { texto: tReprogramar.tituloFechaHora[1] }]
          : [t.titulo[0], { texto: t.titulo[1] }]
      }
      subtitulo={subtitulo ? { icono: 'tijera', texto: subtitulo } : undefined}
      hayEleccion={esReprogramar ? hora !== null : Boolean(estado.servicioId || hora !== null)}
      testID="reserva-fecha-hora"
      pie={
        listo ? (
          <BarraInferior>
            <Boton
              etiqueta={hora ? t.continuarCon(hora.texto) : t.eligeHora}
              deshabilitado={!hora}
              alPresionar={() => {
                if (!hora) return;
                if (esReprogramar && estado.reprogramarCitaId) {
                  router.push({
                    pathname: '/(cliente)/citas/[id]/reprogramar',
                    params: {
                      id: estado.reprogramarCitaId,
                      barberoId: barberoActivo?.id ?? estado.barberoId ?? '',
                      iniciaEn: hora.iniciaEn,
                    },
                  });
                  return;
                }
                router.push(rutaPaso('resumen', { ...estado, iniciaEn: hora.iniciaEn }));
              }}
              testID="boton-continuar"
            />
          </BarraInferior>
        ) : undefined
      }
    >
      <ContenidoConsultas consultas={[barberia, servicios, barberos]} cargando={t.cargando}>
        {() => {
          if (problemaEfectivo === 'servicio' || !servicio) {
            return (
              <VolverAElegir
                paso="servicio"
                texto={tBarbero.servicioNoDisponible}
                testID="servicio-no-disponible"
              />
            );
          }
          if (problemaEfectivo === 'barbero') {
            if (volverConCualquiera) return null;
            return (
              <VolverAElegir
                paso="barbero"
                texto={
                  estado.barberoFijo
                    ? textos.perfilBarberoReserva.servicioNoOfrecido
                    : tBarbero.barberoNoDisponible
                }
                testID="barbero-no-disponible"
              />
            );
          }
          if (!barberia.data) return null;
          return (
            <>
              {aviso === 'barbero-no-disponible' ? (
                <Aviso
                  tipo="informacion"
                  mensaje={textos.reserva.deNuevo.barberoNoDisponible}
                  testID="aviso-barbero-no-disponible"
                />
              ) : null}
              {esReprogramar && ofrecen.length > 1 ? (
                <View
                  style={[
                    estilos.selectorBarbero,
                    {
                      backgroundColor: colores.colorSuperficie,
                      borderColor: colores.colorBorde,
                    },
                  ]}
                  testID="selector-barbero-reprogramar"
                >
                  <View style={estilos.selectorBarberoTexto}>
                    <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                      {tReprogramar.barberoActual}
                    </Text>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {barberoActivo?.nombreVisible ?? tBarbero.cualquiera}
                    </Text>
                  </View>
                  <Boton
                    etiqueta={tReprogramar.cambiarBarbero}
                    tipo="secundario"
                    alPresionar={() => setHojaBarbero(true)}
                    testID="boton-cambiar-barbero"
                  />
                </View>
              ) : null}
              {esReprogramar && !barberoActivo ? (
                <View style={estilos.seccionChica} testID="barbero-inactivo-reprogramar">
                  <Aviso tipo="informacion" mensaje={tReprogramar.barberoInactivo} />
                  <Boton
                    etiqueta={tReprogramar.cambiarBarbero}
                    tipo="secundario"
                    alPresionar={() => setHojaBarbero(true)}
                    testID="boton-elegir-barbero-reprogramar"
                  />
                </View>
              ) : (
                <ElegirFechaHora
                  barberia={barberia.data}
                  servicioId={servicio.id}
                  barberoId={barberoActivo?.id ?? null}
                  reprogramarCitaId={estado.reprogramarCitaId ?? null}
                  hora={hora}
                  alElegirHora={setHora}
                  alCambiarBarbero={
                    esReprogramar && ofrecen.length > 1 ? () => setHojaBarbero(true) : undefined
                  }
                />
              )}
              <HojaInferior
                visible={hojaBarbero}
                alCerrar={() => setHojaBarbero(false)}
                etiquetaCerrar={tReprogramar.elegirBarberoCerrar}
                testID="hoja-cambiar-barbero"
              >
                <TituloDestacado
                  tramos={[
                    tReprogramar.elegirBarberoTitulo[0],
                    { texto: tReprogramar.elegirBarberoTitulo[1] },
                  ]}
                  estilo={tipografia.tituloHoja}
                />
                <View style={estilos.listaBarberos}>
                  {ofrecen.map((opcion) => (
                    <OpcionTarjeta
                      key={opcion.id}
                      titulo={opcion.nombreVisible}
                      detalle={
                        resumenCalificacion(opcion.calificacionPromedio, opcion.totalResenas).texto
                      }
                      seleccionada={opcion.id === barberoActivo?.id}
                      alPresionar={() => elegirBarberoReprogramar(opcion)}
                      testID={`opcion-barbero-${opcion.id}`}
                    />
                  ))}
                </View>
              </HojaInferior>
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesElegir {
  barberia: DetalleBarberia;
  servicioId: string;
  // null = Cualquiera disponible: la consulta va sin barberoId.
  barberoId: string | null;
  reprogramarCitaId: string | null;
  hora: HoraElegida | null;
  alElegirHora: (hora: HoraElegida | null) => void;
  alCambiarBarbero?: () => void;
}

function ElegirFechaHora({
  barberia,
  servicioId,
  barberoId,
  reprogramarCitaId,
  hora,
  alElegirHora,
  alCambiarBarbero,
}: PropiedadesElegir) {
  const { colores } = useTema();
  const router = useRouter();
  const estado = useEstadoReserva();
  const zona = barberia.zonaHoraria;
  const mensajesReglas = mensajesReglasBarberia(barberia);
  // Variante "horario ocupado" (69:432): el resumen vuelve con ocupado=1 tras HORARIO_OCUPADO y la
  // disponibilidad ya se invalidó (useCrearCita), así que se recarga sola. Elegir otra cosa lo quita.
  // El parámetro opcional `fecha` (desde el aviso HORARIO_LIBERADO, NOT-04) preselecciona ese día
  // solo si es AAAA-MM-DD válido y cae dentro de [hoy, hoy + diasMaxAnticipacion] en la zona local.
  const { ocupado, fecha: fechaParametro } = useLocalSearchParams<{
    ocupado?: string;
    fecha?: string | string[];
  }>();
  const limpiarOcupado = () => {
    if (ocupado) router.setParams({ ocupado: undefined });
  };
  const aviso = ocupado ? <Aviso mensaje={t.ocupado} testID="aviso-ocupado" /> : null;
  // "Hoy" en la zona de la barbería, fijado al abrir el paso; los días se piden por tramos de hasta
  // 31 días (MAXIMO_DIAS_DISPONIBILIDAD) solo cuando el usuario avanza, sin pasar de diasMaxAnticipacion.
  const [hoy] = useState(() => fechaLocal(new Date(), zona));
  const maxFecha = sumarDias(hoy, barberia.reglas.diasMaxAnticipacion);
  const textoFechaParametro = Array.isArray(fechaParametro) ? fechaParametro[0] : fechaParametro;
  const fechaInicial =
    esFechaLocalValida(textoFechaParametro) &&
    textoFechaParametro >= hoy &&
    textoFechaParametro <= maxFecha
      ? textoFechaParametro
      : null;
  const tramoInicial = fechaInicial ? tramoDeFecha(hoy, fechaInicial) : 0;
  const [tramoElegido, setTramoElegido] = useState<{
    inicial: string | null;
    indice: number;
  } | null>(null);
  const indiceTramo = tramoElegido?.inicial === fechaInicial ? tramoElegido.indice : tramoInicial;
  const tramo = rangoTramoCalendario(hoy, barberia.reglas.diasMaxAnticipacion, indiceTramo);
  const base = {
    servicioId,
    ...(barberoId ? { barberoId } : {}),
    ...(reprogramarCitaId ? { excluirCitaId: reprogramarCitaId } : {}),
  };
  const dias = useDiasDisponibles(estado.barberiaId, {
    ...base,
    desde: tramo.desde,
    hasta: tramo.hasta,
  });
  // Guarda qué fecha eligió la persona para el `fechaInicial` actual; si llega otra por push, cede.
  const [seleccion, setSeleccion] = useState<{ inicial: string | null; fecha: string } | null>(
    null,
  );
  const candidata = seleccion?.inicial === fechaInicial ? seleccion.fecha : fechaInicial;
  const elegida =
    candidata && candidata >= tramo.desde && candidata <= tramo.hasta ? candidata : null;
  // Mientras no elija, se muestra el primer día con horario libre del tramo actual. Con varios tramos
  // se mantiene visible el calendario aunque un tramo esté lleno para permitir avanzar o retroceder.
  const fecha =
    elegida ??
    dias.data?.find((dia) => dia.disponible)?.fecha ??
    (tramo.totalTramos > 1 ? (dias.data?.[0]?.fecha ?? null) : null);
  const horarios = useDisponibilidad(estado.barberiaId, fecha ? { ...base, fecha } : null);

  const irATramo = (nuevoIndice: number) => {
    limpiarOcupado();
    alElegirHora(null);
    setSeleccion(null);
    setTramoElegido({ inicial: fechaInicial, indice: nuevoIndice });
  };

  // Una hora elegida que ya no vale se suelta: volvió del resumen ocupada (69:432) o la
  // disponibilidad recargada ya no la trae.
  useEffect(() => {
    if (ocupado) alElegirHora(null);
  }, [ocupado, alElegirHora]);
  const libres = horarios.data?.horarios;
  useEffect(() => {
    if (hora && libres && !libres.some((h) => h.iniciaEn === hora.iniciaEn)) alElegirHora(null);
  }, [hora, libres, alElegirHora]);

  if (dias.data === undefined) {
    if (dias.isError) {
      return (
        <ErrorDisponibilidad
          consulta={dias}
          barberoId={barberoId}
          mensajesPropios={mensajesReglas}
          testID="error-dias"
        />
      );
    }
    return (
      <>
        {aviso}
        <EsqueletoDias />
      </>
    );
  }

  if (fecha === null) {
    return (
      <>
        {aviso}
        {reprogramarCitaId ? (
          <View style={estilos.seccionChica} testID="sin-dias">
            <MensajeVacio texto={t.sinDias} />
            {alCambiarBarbero ? (
              <Boton
                etiqueta={tReprogramar.cambiarBarbero}
                tipo="secundario"
                alPresionar={alCambiarBarbero}
              />
            ) : null}
          </View>
        ) : (
          <VolverAElegir
            paso="barbero"
            texto={estado.barberoFijo ? textos.perfilBarberoReserva.sinDias : t.sinDias}
            testID="sin-dias"
          />
        )}
      </>
    );
  }

  const partes = partesFecha(fecha);
  return (
    <View style={estilos.seccion}>
      {aviso}
      <View style={estilos.seccionChica}>
        <View style={estilos.cabeceraCalendario}>
          <Text
            accessibilityRole="header"
            style={[tipografia.enlace, { color: colores.colorTinta }]}
          >
            {partes.mesAnio}
          </Text>
          {tramo.totalTramos > 1 ? (
            <View style={estilos.navegacionTramo}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.diasAnteriores}
                accessibilityState={{ disabled: !tramo.hayAnterior }}
                disabled={!tramo.hayAnterior}
                onPress={() => irATramo(tramo.tramo - 1)}
                testID="boton-dias-anteriores"
                style={[
                  estilos.botonTramo,
                  {
                    borderColor: colores.colorBorde,
                    backgroundColor: colores.colorSuperficie,
                    opacity: tramo.hayAnterior ? 1 : 0.4,
                  },
                ]}
              >
                <Icono nombre="atras" color={colores.colorTinta} tamano={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.masDias}
                accessibilityState={{ disabled: !tramo.haySiguiente }}
                disabled={!tramo.haySiguiente}
                onPress={() => irATramo(tramo.tramo + 1)}
                testID="boton-mas-dias"
                style={[
                  estilos.botonTramo,
                  {
                    borderColor: colores.colorBorde,
                    backgroundColor: colores.colorSuperficie,
                    opacity: tramo.haySiguiente ? 1 : 0.4,
                  },
                ]}
              >
                <Icono nombre="siguiente" color={colores.colorTinta} tamano={18} />
              </Pressable>
            </View>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={t.calendario}
          testID="calendario"
          contentContainerStyle={estilos.calendario}
        >
          {dias.data.map((dia, indice) => {
            const partesDia = partesFecha(dia.fecha);
            return (
              <Entrada key={dia.fecha} indice={Math.min(indice, MAXIMO_ESCALONADO)}>
                <DiaCalendario
                  diaSemana={partesDia.diaSemana}
                  dia={partesDia.dia}
                  etiqueta={t.etiquetaDia(partesDia.completa, dia.disponible)}
                  pista={dia.disponible ? t.pistaDia : t.pistaDiaSinHorarios}
                  disponible={dia.disponible}
                  seleccionado={dia.fecha === fecha}
                  alPresionar={() => {
                    limpiarOcupado();
                    alElegirHora(null);
                    setSeleccion({ inicial: fechaInicial, fecha: dia.fecha });
                  }}
                  testID={`dia-${dia.fecha}`}
                />
              </Entrada>
            );
          })}
        </ScrollView>
      </View>
      {/* La clave por fecha hace que los horarios de otro día entren de nuevo (D-26). */}
      <Horarios
        key={fecha}
        barberiaId={estado.barberiaId}
        servicioId={servicioId}
        fecha={fecha}
        fechaTexto={partes.completa}
        consulta={horarios}
        zona={zona}
        barberoId={barberoId}
        ocultarListaEspera={Boolean(reprogramarCitaId) || barberia.listaEsperaDisponible === false}
        mensajesReglas={mensajesReglas}
        elegida={hora?.iniciaEn ?? null}
        alElegir={(iniciaEn, textoHora) => {
          limpiarOcupado();
          alElegirHora({ iniciaEn, texto: t.diaHora(partes.diaSemana, partes.dia, textoHora) });
        }}
      />
    </View>
  );
}

type Bloque = keyof typeof t.bloques;

// Bloques por la hora local de la barbería.
function bloqueDe(hora: string): Bloque {
  const horas = Number(hora.slice(0, 2));
  if (horas < 12) return 'manana';
  if (horas < 18) return 'tarde';
  return 'noche';
}

function agrupar(horarios: HorarioDisponible[], zona: string) {
  const grupos: Record<Bloque, { iniciaEn: string; hora: string }[]> = {
    manana: [],
    tarde: [],
    noche: [],
  };
  for (const { iniciaEn } of horarios) {
    const hora = horaLocal(iniciaEn, zona);
    grupos[bloqueDe(hora)].push({ iniciaEn, hora });
  }
  return (Object.keys(grupos) as Bloque[])
    .filter((bloque) => grupos[bloque].length > 0)
    .map((bloque) => ({ bloque, horas: grupos[bloque] }));
}

interface PropiedadesHorarios {
  barberiaId: string;
  servicioId: string;
  fecha: string;
  fechaTexto: string;
  consulta: ReturnType<typeof useDisponibilidad>;
  zona: string;
  barberoId: string | null;
  ocultarListaEspera?: boolean;
  mensajesReglas: Record<string, string>;
  elegida: string | null;
  alElegir: (iniciaEn: string, hora: string) => void;
}

const COLUMNAS_HORAS = 3;

// Filas de tres horas (Figma 57:173); la última se completa con huecos para no estirar sus chips.
function enFilas<T>(elementos: T[]): (T | null)[][] {
  const filas: (T | null)[][] = [];
  for (let i = 0; i < elementos.length; i += COLUMNAS_HORAS) {
    const fila: (T | null)[] = elementos.slice(i, i + COLUMNAS_HORAS);
    while (fila.length < COLUMNAS_HORAS) fila.push(null);
    filas.push(fila);
  }
  return filas;
}

interface PropiedadesListaEsperaDia {
  barberiaId: string;
  servicioId: string;
  barberoId: string | null;
  fecha: string;
  mensajesReglas: Record<string, string>;
}

// Botón "Avísame si se libera un horario" de un día sin horarios (NOT-04, D-52). Ya inscrito si
// GET /lista-espera/mias (solo con sesión) trae la misma clave que enviaría el POST: barbero exacto,
// o ninguno con "Cualquiera disponible". Repetir el POST responde 200 con la misma inscripción.
function ListaEsperaDia({
  barberiaId,
  servicioId,
  barberoId,
  fecha,
  mensajesReglas,
}: PropiedadesListaEsperaDia) {
  const { estado } = useSesion();
  const enLinea = useEnLinea();
  const misInscripciones = useMiListaEspera({ habilitada: estado === 'con-sesion' });
  const crearEspera = useCrearListaEspera();
  const enviandoRef = useRef(false);
  const clave = { barberiaId, servicioId, fecha, ...(barberoId ? { barberoId } : {}) };
  const enListaEspera = Boolean(
    misInscripciones.data?.some((inscripcion) => coincideInscripcion(inscripcion, clave)),
  );

  const apuntarse = () => {
    if (enListaEspera || !enLinea || enviandoRef.current || crearEspera.isPending) return;
    enviandoRef.current = true;
    const entrada = barberoId ? { servicioId, barberoId, fecha } : { servicioId, fecha };
    crearEspera.mutate(
      { barberiaId, entrada },
      {
        onSuccess: () => haptica.exito(),
        onError: () => haptica.error(),
        onSettled: () => {
          enviandoRef.current = false;
        },
      },
    );
  };

  const erroresEspera = {
    ...t.erroresEspera,
    ...(mensajesReglas.FECHA_DEMASIADO_LEJANA
      ? { FECHA_DEMASIADO_LEJANA: mensajesReglas.FECHA_DEMASIADO_LEJANA }
      : {}),
  };
  return (
    <>
      {enListaEspera ? (
        <Aviso tipo="informacion" mensaje={t.confirmacionListaEspera} testID="aviso-lista-espera" />
      ) : null}
      {crearEspera.isError && !enListaEspera ? (
        <Aviso
          mensaje={mensajeDeError(crearEspera.error, erroresEspera)}
          testID="error-lista-espera"
        />
      ) : null}
      <Boton
        etiqueta={enListaEspera ? t.yaEnListaEspera : t.avisameSiSeLibera}
        tipo="secundario"
        deshabilitado={enListaEspera || !enLinea}
        cargando={crearEspera.isPending}
        alPresionar={apuntarse}
        testID="boton-lista-espera"
      />
      <NotaSinConexion />
    </>
  );
}

function Horarios({
  barberiaId,
  servicioId,
  fecha,
  fechaTexto,
  consulta,
  zona,
  barberoId,
  ocultarListaEspera = false,
  mensajesReglas,
  elegida,
  alElegir,
}: PropiedadesHorarios) {
  const { colores } = useTema();

  let contenido;
  if (consulta.data === undefined) {
    contenido = consulta.isError ? (
      <ErrorDisponibilidad
        consulta={consulta}
        barberoId={barberoId}
        mensajesPropios={mensajesReglas}
        testID="error-horarios"
      />
    ) : (
      <EsqueletoHorarios />
    );
  } else if (consulta.data.horarios.length === 0) {
    contenido = (
      <View style={estilos.seccionChica}>
        <EstadoVacio icono="calendario" mensaje={t.sinHorarios} testID="sin-horarios" />
        {ocultarListaEspera ? null : (
          <ListaEsperaDia
            barberiaId={barberiaId}
            servicioId={servicioId}
            barberoId={barberoId}
            fecha={fecha}
            mensajesReglas={mensajesReglas}
          />
        )}
      </View>
    );
  } else {
    let indice = 0;
    contenido = (
      <>
        {agrupar(consulta.data.horarios, zona).map(({ bloque, horas }) => (
          <View key={bloque} style={estilos.bloque} testID={`bloque-${bloque}`}>
            <View style={estilos.cabeceraBloque}>
              <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                {t.bloques[bloque]}
              </Text>
              <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
            </View>
            {enFilas(horas).map((fila) => (
              <View key={fila[0]?.iniciaEn} style={estilos.filaHoras}>
                {fila.map((celda, columna) =>
                  celda ? (
                    <Entrada
                      key={celda.iniciaEn}
                      indice={Math.min(indice++, MAXIMO_ESCALONADO)}
                      estilo={estilos.celda}
                    >
                      <ChipHora
                        hora={celda.hora}
                        estado={celda.iniciaEn === elegida ? 'seleccionada' : 'libre'}
                        alPresionar={() => alElegir(celda.iniciaEn, celda.hora)}
                        testID={`hora-${celda.iniciaEn}`}
                      />
                    </Entrada>
                  ) : (
                    <View key={`hueco-${columna}`} style={estilos.celda} />
                  ),
                )}
              </View>
            ))}
          </View>
        ))}
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{t.zona}</Text>
      </>
    );
  }

  return (
    <View accessibilityLabel={t.horariosDe(fechaTexto)} style={estilos.seccion} testID="horarios">
      {contenido}
    </View>
  );
}

interface PropiedadesError {
  consulta: UseQueryResult<unknown>;
  barberoId: string | null;
  mensajesPropios?: Record<string, string>;
  testID: string;
}

function ErrorDisponibilidad({ consulta, barberoId, mensajesPropios, testID }: PropiedadesError) {
  const error = consulta.error;
  const { barberoFijo } = useEstadoReserva();
  if (error instanceof ErrorApi && CODIGOS_SELECCION.has(error.codigo)) {
    return barberoId ? (
      <VolverAElegir
        paso="barbero"
        texto={
          barberoFijo
            ? textos.perfilBarberoReserva.servicioNoOfrecido
            : tBarbero.barberoNoDisponible
        }
        testID="barbero-no-disponible"
      />
    ) : (
      <VolverAElegir
        paso="servicio"
        texto={tBarbero.servicioNoDisponible}
        testID="servicio-no-disponible"
      />
    );
  }
  return (
    <EstadoError
      mensaje={mensajeDeError(error, mensajesPropios)}
      etiquetaReintentar={textos.reserva.reintentar}
      cargando={consulta.isFetching}
      alReintentar={() => void reintentarConRed(() => consulta.refetch())}
      testID={testID}
      testIDReintentar={`${testID}-reintentar`}
    />
  );
}

function EsqueletoDias() {
  return (
    <View
      accessible
      accessibilityLabel={t.cargandoDias}
      accessibilityRole="progressbar"
      testID="esqueleto-dias"
      style={estilos.seccion}
    >
      <Esqueleto ancho="40%" alto={tipografia.enlace.lineHeight} />
      <View style={estilos.calendario}>
        {Array.from({ length: DIAS_ESQUELETO }, (_, indice) => (
          <Esqueleto key={indice} ancho={ANCHO_DIA} alto={ALTO_DIA} />
        ))}
      </View>
      <EsqueletoHorarios />
    </View>
  );
}

function EsqueletoHorarios() {
  return (
    <View
      accessible
      accessibilityLabel={t.cargandoHorarios}
      accessibilityRole="progressbar"
      testID="esqueleto-horarios"
      style={estilos.bloque}
    >
      {[0, 1].map((fila) => (
        <View key={fila} style={estilos.filaHoras}>
          {Array.from({ length: COLUMNAS_HORAS }, (_, columna) => (
            <View key={columna} style={estilos.celda}>
              <Esqueleto alto={ALTO_CHIP_HORA} radio={radios.radioHora} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const TAMANO_PUNTO = 6;
const TAMANO_BOTON_TRAMO = 44;

const estilos = StyleSheet.create({
  seccion: { gap: espacios.espacio4 },
  seccionChica: { gap: espacios.espacio3 },
  cabeceraCalendario: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacios.espacio2,
  },
  navegacionTramo: { flexDirection: 'row', gap: espacios.espacioIcono },
  botonTramo: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    height: TAMANO_BOTON_TRAMO,
    justifyContent: 'center',
    width: TAMANO_BOTON_TRAMO,
  },
  calendario: { flexDirection: 'row', gap: espacios.espacioIcono },
  bloque: { gap: espacios.espacioCompacto },
  cabeceraBloque: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  linea: { flex: 1, height: 1 },
  filaHoras: { flexDirection: 'row', gap: espacios.espacio2 },
  celda: { flex: 1 },
  leyenda: { flexDirection: 'row', gap: espacios.espacio4 },
  punto: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  circulo: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  selectorBarbero: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  selectorBarberoTexto: { flex: 1, gap: espacios.espacio1 },
  listaBarberos: { gap: espacios.espacio2 },
});
