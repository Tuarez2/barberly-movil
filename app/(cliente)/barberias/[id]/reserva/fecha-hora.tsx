// Reserva 3 Fecha y hora Premium (App 2.0, nodos 57:109 y 69:432; E4D.AB, D-110, D-26, D-52).
// Calendario de los próximos días con GET /disponibilidad/dias (libres, cerrado, primerInicio),
// tarjeta «tu reserva», sugerencia «Lo más pronto», tira horizontal con «N libres» si quedan pocas,
// «Lleno» seleccionable para lista de espera (NOT-04) y «Cerrado» o «No está» (D-145) deshabilitado. Al elegir un día
// se cargan sus horarios libres con GET /disponibilidad (RES-04) en la zona horaria de la barbería,
// agrupados en Mañana, Tarde y Noche en rejilla de 4 columnas (3 si «09:30» no cabe con la fuente
// del sistema). Conserva el encabezado y barra de progreso actuales, la preselección por `fecha`
// (HORARIO_LIBERADO), HORARIO_OCUPADO, el modo sin conexión y el modo reprogramar (D-71).
import type { UseQueryResult } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useFreno } from '@/utilidades/freno';
import { useBarberia } from '@/api/barberias';
import { useCita } from '@/api/citas';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type {
  BarberoBarberia,
  DetalleBarberia,
  DiaDisponible,
  HorarioDisponible,
  ServicioBarberia,
} from '@/api/contrato';
import { useDiasDisponibles, useDisponibilidad } from '@/api/disponibilidad';
import { coincideInscripcion, useCrearListaEspera, useMiListaEspera } from '@/api/lista-espera';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { ALTO_CHIP_HORA, ChipHora, type EstadoChipHora } from '@/componentes/chip-hora';
import { ALTO_DIA_PREMIUM, ANCHO_DIA_PREMIUM, DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { ListaOpcionesBarbero } from '@/componentes/lista-opciones-barbero';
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
  barberiaAtiende,
  mensajesReglasBarberia,
  rangoTramoCalendario,
  tramoDeFecha,
} from '@/reserva/reglas-reserva';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { useSesion } from '@/sesion/proveedor-sesion';
import {
  coloresDeSeleccion,
  conAlfa,
  espacios,
  movimiento,
  radios,
  tipografia,
  useTema,
} from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import {
  difiereDelTelefono,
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
const DIAS_ESQUELETO = 5;
const TAMANO_AVATAR = 44;
const TAMANO_BOTON_TRAMO = 48;
const ALTO_BOTON_PRONTO = 38;
const HIT_SLOP_PRONTO = { top: 6, bottom: 6, left: 6, right: 6 };
const PASO_DIA = ANCHO_DIA_PREMIUM + espacios.espacio2;
const OPACIDAD_BORDE_PRONTO = 0.45;
const OPACIDAD_FONDO_PRONTO = 0.08;
const ANCHO_BASE_TEXTO_HORA = 52;
const COLUMNAS_IDEALES = 4;
const COLUMNAS_RESPALDO = 3;

// D-124: cómo termina la comprobación de la hora que llega de «Reservar ese turno». `abandonada`: la
// persona eligió otro día, otro tramo u otra hora antes de que hubiera veredicto; no deja hora ni aviso.
type VeredictoTurno = 'libre' | 'no-libre' | 'cruce';
type ResultadoTurno = VeredictoTurno | 'abandonada';

// Hora elegida: su inicio (ISO UTC), texto visible de la barra y etiqueta accesible de Continuar.
interface HoraElegida {
  iniciaEn: string;
  texto: string;
  etiquetaAccesible: string;
}

// 4 columnas si «09:30» entra completo con el ancho útil y la escala de fuente; si no, 3 columnas.
function calcularColumnasHoras(anchoVentana: number, escalaFuente: number): number {
  const anchoUtil = Math.max(0, anchoVentana - espacios.espacio5 * 2);
  const anchoMinChip =
    Math.ceil(ANCHO_BASE_TEXTO_HORA * Math.max(1, escalaFuente)) + espacios.espacio4 + 2;
  const anchoNecesario4 =
    COLUMNAS_IDEALES * anchoMinChip + (COLUMNAS_IDEALES - 1) * espacios.espacio2;
  return anchoUtil >= anchoNecesario4 ? COLUMNAS_IDEALES : COLUMNAS_RESPALDO;
}

export default function ReservaFechaHora() {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const { estado, servicios, barberos, servicio, ofrecen, barbero, problema } =
    useSeleccionReserva();
  const aviso = useAvisoReserva();
  const barberia = useBarberia(estado.barberiaId);
  const {
    ocupado: ocupadoParam,
    cruce: cruceParam,
    avisoHora: avisoHoraParam,
  } = useLocalSearchParams<{
    ocupado?: string;
    cruce?: string;
    avisoHora?: string;
  }>();
  const zonaBarberia = barberia.data?.zonaHoraria;
  const claveHoraInicial = `${estado.barberoId ?? ''}:${estado.iniciaEn ?? ''}`;
  // D-124: la hora que llega de «Reservar ese turno» no queda elegida hasta comprobarla con la
  // disponibilidad real. Solo esa entrada la comprueba: el Resumen, reprogramar y los avisos traen la
  // hora ya validada y siguen igual.
  const comprobarTurno =
    estado.desdeTurno === true && !estado.reprogramarCitaId && Boolean(estado.iniciaEn);
  const [turnoResuelto, setTurnoResuelto] = useState<string | null>(null);
  const pendienteTurno = comprobarTurno && turnoResuelto !== claveHoraInicial;
  const horaInicial = useMemo<HoraElegida | null>(() => {
    if (
      ocupadoParam ||
      cruceParam ||
      avisoHoraParam ||
      pendienteTurno ||
      !estado.iniciaEn ||
      !zonaBarberia
    ) {
      return null;
    }
    const fechaInicio = fechaLocal(new Date(estado.iniciaEn), zonaBarberia);
    if (!esFechaLocalValida(fechaInicio)) return null;
    const partesInicio = partesFecha(fechaInicio);
    const textoHora = horaLocal(estado.iniciaEn, zonaBarberia);
    return {
      iniciaEn: estado.iniciaEn,
      texto: t.tuCitaValor(
        partesInicio.diaSemana,
        partesInicio.dia,
        partesInicio.mesCorto,
        textoHora,
      ),
      etiquetaAccesible: t.etiquetaContinuarCon(partesInicio.diaLargoNumero, textoHora),
    };
  }, [avisoHoraParam, cruceParam, estado.iniciaEn, ocupadoParam, pendienteTurno, zonaBarberia]);
  const [seleccionHora, setSeleccionHora] = useState<{
    clave: string;
    valor: HoraElegida | null;
  } | null>(null);
  const hora = seleccionHora?.clave === claveHoraInicial ? seleccionHora.valor : horaInicial;
  const setHora = useCallback(
    (valor: HoraElegida | null) => setSeleccionHora({ clave: claveHoraInicial, valor }),
    [claveHoraInicial],
  );
  // Resultado de la comprobación (D-124): libre deja la hora elegida; si ya no está libre o choca con
  // una cita del cliente (D-112) la hora queda en null en ese mismo paso (sin esperar al parámetro) y
  // se abre ese día con el aviso que ya existe; abandonada: sin hora y sin aviso. Una vez resuelta no
  // se repite (volver al día original no preelige la hora) ni borra lo que la persona elija después.
  const resolverTurno = useCallback(
    (clave: string, resultado: ResultadoTurno) => {
      setTurnoResuelto(clave);
      if (resultado === 'libre') return;
      setSeleccionHora((previa) =>
        resultado === 'abandonada' && previa?.clave === clave ? previa : { clave, valor: null },
      );
      if (resultado === 'cruce') router.setParams({ cruce: '1' });
      else if (resultado === 'no-libre') router.setParams({ avisoHora: 'barbero' });
    },
    [router],
  );
  const [hojaBarbero, setHojaBarbero] = useState(false);
  const esReprogramar = Boolean(estado.reprogramarCitaId);
  const consultaCitaReprogramada = useCita(estado.reprogramarCitaId ?? '');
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
  const citaReprogramada = consultaCitaReprogramada.data;
  // D-146: con otro servicio, la hora que ya tiene la cita vuelve a ser una opción.
  const servicioReservado = citaReprogramada?.servicio?.id;
  const cambiaServicioCita = Boolean(
    servicioId && servicioReservado && servicioReservado !== servicioId,
  );
  const horaActualCita = cambiaServicioCita ? null : (citaReprogramada?.iniciaEn ?? null);
  const horaActualMismoBarbero =
    esReprogramar && barberoActivo?.id === citaReprogramada?.barbero.id ? horaActualCita : null;
  const horaEfectiva =
    hora &&
    horaActualMismoBarbero &&
    Date.parse(hora.iniciaEn) === Date.parse(horaActualMismoBarbero)
      ? null
      : hora;
  const problemaEfectivo =
    esReprogramar && problema === 'barbero' && ofrecen.length > 0 ? null : problema;
  const listo =
    barberia.data !== undefined &&
    servicio !== undefined &&
    problemaEfectivo === null &&
    (!(esReprogramar || estado.barberoFijo) || barberoActivo !== undefined);

  const elegirBarberoReprogramar = (nuevo: BarberoBarberia) => {
    setHojaBarbero(false);
    if (nuevo.id === barberoActivo?.id) return;
    setHora(null);
    router.setParams({
      barberoId: nuevo.id,
      ocupado: undefined,
      cruce: undefined,
      avisoHora: undefined,
    });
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
      hayEleccion={
        esReprogramar ? horaEfectiva !== null : Boolean(estado.servicioId || horaEfectiva !== null)
      }
      testID="reserva-fecha-hora"
      pie={
        listo ? (
          <BarraInferior
            etiqueta={t.tuCita}
            estiloEtiqueta="bloque"
            valor={horaEfectiva ? horaEfectiva.texto : t.eligeHora}
            varianteValor="marca"
            valorAtenuado={!horaEfectiva}
          >
            <Boton
              etiqueta={t.continuar}
              etiquetaAccesible={
                horaEfectiva ? horaEfectiva.etiquetaAccesible : t.etiquetaContinuarSinHora
              }
              iconoDerecho={
                <Icono
                  nombre="flechaDerecha"
                  color={horaEfectiva ? colores.colorSobrePrimario : colores.colorTextoSecundario}
                  tamano={18}
                />
              }
              deshabilitado={!horaEfectiva}
              alPresionar={() => {
                if (!horaEfectiva) return;
                if (esReprogramar && estado.reprogramarCitaId) {
                  const id = estado.reprogramarCitaId;
                  frenar(() =>
                    router.push({
                      pathname: '/(cliente)/citas/[id]/reprogramar',
                      params: {
                        id,
                        barberoId: barberoActivo?.id ?? estado.barberoId ?? '',
                        iniciaEn: horaEfectiva.iniciaEn,
                        // D-146: «Confirma el cambio» lo compara con el de la cita.
                        servicioId: servicio?.id ?? '',
                      },
                    }),
                  );
                  return;
                }
                frenar(() =>
                  router.push(
                    rutaPaso('resumen', {
                      ...estado,
                      fecha: null,
                      cambiar: null,
                      iniciaEn: horaEfectiva.iniciaEn,
                    }),
                  ),
                );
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
              <TarjetaTuReserva
                barberia={barberia.data}
                servicio={servicio}
                barbero={barberoActivo ?? null}
              />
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
                  duracionMinutos={servicio.duracionMinutos}
                  barberoId={barberoActivo?.id ?? null}
                  barberoNombre={barberoActivo?.nombreVisible ?? null}
                  reprogramarCitaId={estado.reprogramarCitaId ?? null}
                  horaActualCita={horaActualCita}
                  horaActualMismoBarbero={horaActualMismoBarbero}
                  hora={horaEfectiva}
                  alElegirHora={setHora}
                  turno={
                    pendienteTurno && estado.iniciaEn
                      ? { iniciaEn: estado.iniciaEn, clave: claveHoraInicial }
                      : null
                  }
                  alResolverTurno={resolverTurno}
                  alCambiarBarbero={
                    esReprogramar && ofrecen.length > 1 ? () => setHojaBarbero(true) : undefined
                  }
                  alElegirOtroBarbero={
                    estado.barberoFijo || ofrecen.length < 2
                      ? undefined
                      : esReprogramar
                        ? () => setHojaBarbero(true)
                        : () =>
                            frenar(() =>
                              router.dismissTo(
                                rutaPaso('barbero', { ...estado, iniciaEn: null, fecha: null }),
                              ),
                            )
                  }
                />
              )}
              <HojaInferior
                visible={hojaBarbero}
                alCerrar={() => setHojaBarbero(false)}
                etiquetaCerrar={tReprogramar.elegirBarberoCerrar}
                desplazable
                testID="hoja-cambiar-barbero"
              >
                <TituloDestacado
                  tramos={[
                    tReprogramar.elegirBarberoTitulo[0],
                    { texto: tReprogramar.elegirBarberoTitulo[1] },
                  ]}
                  estilo={tipografia.tituloHoja}
                />
                <ListaOpcionesBarbero
                  barberos={ofrecen}
                  seleccionadoId={barberoActivo?.id ?? null}
                  alElegir={elegirBarberoReprogramar}
                />
              </HojaInferior>
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesTarjetaTuReserva {
  barberia: DetalleBarberia;
  servicio: ServicioBarberia;
  barbero: BarberoBarberia | null;
}

function TarjetaTuReserva({ barberia, servicio, barbero }: PropiedadesTarjetaTuReserva) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const duracion = textos.detalleBarberia.duracion(servicio.duracionMinutos);
  const precio = textos.detalleBarberia.precio(servicio.precio);

  return (
    <View
      style={[
        estilos.tarjetaReserva,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID="tarjeta-tu-reserva"
    >
      {barbero?.urlFoto ? (
        <Image
          accessible={false}
          source={{ uri: urlArchivo(barbero.urlFoto) }}
          cachePolicy="disk"
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          style={[estilos.avatar, { backgroundColor: colores.colorFondo }]}
          testID="avatar-tu-reserva-foto"
        />
      ) : (
        <View
          style={[
            estilos.avatar,
            estilos.avatarInicial,
            {
              backgroundColor: colores.colorFondo,
              borderColor: colores.colorBorde,
            },
          ]}
          testID="avatar-tu-reserva-inicial"
        >
          {barbero ? (
            <Text style={[tipografia.inicial, { color: colores.colorTinta }]}>
              {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
            </Text>
          ) : (
            <Icono nombre="usuarios" color={colores.colorTextoSecundario} tamano={20} />
          )}
        </View>
      )}
      <View style={estilos.reservaDatos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {servicio.nombre}
        </Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {barbero
            ? t.duracionConBarbero(duracion, barbero.nombreVisible)
            : t.duracionConQuienDisponible(duracion)}
        </Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {barberia.nombre}
        </Text>
      </View>
      <Text style={[tipografia.precioTarjeta, { color: colores.colorTinta }]}>{precio}</Text>
    </View>
  );
}

interface PropiedadesLoMasPronto {
  dia: DiaDisponible & { primerInicio: string };
  hoy: string;
  zona: string;
  elegida: boolean;
  alElegir: () => void;
}

function textoDiaPronto(fecha: string, hoy: string): { visible: string; accesible: string } {
  if (fecha === hoy) return { visible: t.hoy, accesible: t.hoy.toLowerCase() };
  if (fecha === sumarDias(hoy, 1)) return { visible: t.manana, accesible: t.manana.toLowerCase() };
  const partes = partesFecha(fecha);
  return { visible: `${partes.diaSemana} ${partes.dia}`, accesible: partes.diaLargoNumero };
}

function TarjetaLoMasPronto({ dia, hoy, zona, elegida, alElegir }: PropiedadesLoMasPronto) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(colores);
  const horaPronto = horaLocal(dia.primerInicio, zona);
  const diaTexto = textoDiaPronto(dia.fecha, hoy);
  const colorBorde = conAlfa(
    modo === 'claro' ? colores.colorAcentoTexto : colores.colorAcento,
    OPACIDAD_BORDE_PRONTO,
  );

  return (
    <View
      style={[
        estilos.tarjetaPronto,
        {
          backgroundColor: conAlfa(colores.colorAcento, OPACIDAD_FONDO_PRONTO),
          borderColor: colorBorde,
        },
      ]}
      testID="lo-mas-pronto"
    >
      <Icono nombre="flash" color={colores.colorAcentoTexto} tamano={20} />
      <View style={estilos.prontoTexto}>
        <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
          {t.loMasPronto}
        </Text>
        <Text style={[tipografia.valorCita, { color: colores.colorTinta }]}>
          {t.cuandoRapido(diaTexto.visible, horaPronto)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.etiquetaElegirPronto(diaTexto.accesible, horaPronto)}
        accessibilityState={{ selected: elegida }}
        hitSlop={HIT_SLOP_PRONTO}
        onPress={() => {
          haptica.toque();
          alElegir();
        }}
        style={[
          estilos.botonPronto,
          elegida
            ? { backgroundColor: seleccion.fondo, borderColor: seleccion.borde }
            : { borderColor: colores.colorTinta },
        ]}
        testID="boton-elegir-pronto"
      >
        <Text
          style={[
            tipografia.textoChicoFuerte,
            { color: elegida ? seleccion.texto : colores.colorTinta },
          ]}
        >
          {elegida ? t.elegida : t.elegir}
        </Text>
      </Pressable>
    </View>
  );
}

interface PropiedadesElegir {
  barberia: DetalleBarberia;
  servicioId: string;
  duracionMinutos: number;
  // null = Cualquiera disponible: la consulta va sin barberoId.
  barberoId: string | null;
  barberoNombre: string | null;
  reprogramarCitaId: string | null;
  horaActualCita: string | null;
  horaActualMismoBarbero: string | null;
  hora: HoraElegida | null;
  alElegirHora: (hora: HoraElegida | null) => void;
  // Hora de «Reservar ese turno» todavía sin comprobar (D-124); null si no hay nada que comprobar.
  turno: { iniciaEn: string; clave: string } | null;
  alResolverTurno: (clave: string, resultado: ResultadoTurno) => void;
  alCambiarBarbero?: () => void;
  // Enlace bajo el calendario cuando el barbero elegido falta algún día (D-145).
  alElegirOtroBarbero?: () => void;
}

// `ausente`: el barbero que no atiende un día en que la barbería sí; null en los demás casos.
function etiquetaDeDia(dia: DiaDisponible, fechaConMes: string, ausente: string | null): string {
  if (ausente) return t.etiquetaDiaBarberoAusente(fechaConMes, ausente);
  if (dia.cerrado) return t.etiquetaDiaCerrado(fechaConMes);
  if (dia.libres === 0) {
    return dia.soloCruzaConTusCitas
      ? t.etiquetaDiaTuCita(fechaConMes)
      : t.etiquetaDiaLleno(fechaConMes);
  }
  return t.etiquetaDiaLibres(fechaConMes, dia.libres);
}

function ElegirFechaHora({
  barberia,
  servicioId,
  duracionMinutos,
  barberoId,
  barberoNombre,
  reprogramarCitaId,
  horaActualCita,
  horaActualMismoBarbero,
  hora,
  alElegirHora,
  turno,
  alResolverTurno,
  alCambiarBarbero,
  alElegirOtroBarbero,
}: PropiedadesElegir) {
  const { colores } = useTema();
  const { width, fontScale } = useWindowDimensions();
  const columnasHoras = calcularColumnasHoras(width, fontScale);
  const reducir = useReducedMotion();
  const router = useRouter();
  const estado = useEstadoReserva();
  const zona = barberia.zonaHoraria;
  const mensajesReglas = mensajesReglasBarberia(barberia);
  const carruselRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Variante "horario ocupado" (69:432) y cruce propio (D-112): el resumen o reprogramar vuelve
  // con ocupado=1 o cruce=1 y la disponibilidad ya se invalidó, así que se recarga sola. Elegir
  // otra cosa los quita. El parámetro opcional `fecha` (desde el aviso HORARIO_LIBERADO, NOT-04)
  // preselecciona ese día solo si es AAAA-MM-DD válido y cae dentro de [hoy, hoy + diasMaxAnticipacion].
  const {
    ocupado,
    cruce,
    avisoHora,
    fecha: fechaParametro,
  } = useLocalSearchParams<{
    ocupado?: string;
    cruce?: string;
    avisoHora?: string;
    fecha?: string | string[];
  }>();
  const limpiarAvisosHora = () => {
    if (!ocupado && !cruce && !avisoHora) return;
    router.setParams({
      ...(ocupado ? { ocupado: undefined } : {}),
      ...(cruce ? { cruce: undefined } : {}),
      ...(avisoHora ? { avisoHora: undefined } : {}),
    });
  };
  const aviso = cruce ? (
    <Aviso mensaje={t.cruceCliente} testID="aviso-cruce-cliente" />
  ) : ocupado ? (
    <Aviso mensaje={t.ocupado} testID="aviso-ocupado" />
  ) : avisoHora === 'servicio' ? (
    <Aviso mensaje={t.horaNoLibreServicio} testID="aviso-hora-no-disponible" />
  ) : avisoHora === 'barbero' ? (
    <Aviso
      mensaje={barberoNombre ? t.horaNoLibreBarbero(barberoNombre) : t.horaNoLibreCualquiera}
      testID="aviso-hora-no-disponible"
    />
  ) : null;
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
    considerarMisCitas: true,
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
  const [mesDesplazado, setMesDesplazado] = useState<string | null>(null);
  const candidata = seleccion?.inicial === fechaInicial ? seleccion.fecha : fechaInicial;
  const elegidaValida =
    candidata &&
    candidata >= tramo.desde &&
    candidata <= tramo.hasta &&
    !(dias.data?.find((d) => d.fecha === candidata)?.cerrado ?? false)
      ? candidata
      : null;
  // Mientras no elija, se muestra el primer día con horario libre del tramo actual; si todos los
  // días abiertos solo se cruzan con citas del cliente, se abre el primero para mostrar «Tu cita».
  // Con varios tramos se mantiene visible el calendario aunque un tramo esté lleno para poder avanzar.
  const fecha =
    elegidaValida ??
    dias.data?.find((dia) => !dia.cerrado && dia.libres > 0)?.fecha ??
    dias.data?.find((dia) => !dia.cerrado && dia.soloCruzaConTusCitas)?.fecha ??
    (tramo.totalTramos > 1
      ? (dias.data?.find((dia) => !dia.cerrado)?.fecha ?? dias.data?.[0]?.fecha ?? null)
      : null);
  const horarios = useDisponibilidad(estado.barberiaId, fecha ? { ...base, fecha } : null);

  // Elegir otro día, tramo u hora antes del veredicto abandona la comprobación (D-124).
  const abandonarTurno = () => {
    if (turno) alResolverTurno(turno.clave, 'abandonada');
  };

  const irATramo = (nuevoIndice: number) => {
    abandonarTurno();
    limpiarAvisosHora();
    alElegirHora(null);
    setSeleccion(null);
    setMesDesplazado(null);
    setTramoElegido({ inicial: fechaInicial, indice: nuevoIndice });
  };

  // Una hora elegida que ya no vale se suelta: volvió del resumen ocupada/cruzada (69:432,
  // D-112), se perdió al cambiar servicio/barbero (T10.132), o la disponibilidad recargada de ESA
  // misma fecha ya no la trae libre.
  useEffect(() => {
    if (ocupado || cruce || avisoHora) alElegirHora(null);
  }, [avisoHora, cruce, ocupado, alElegirHora]);
  const fechaHorarios = horarios.data?.fecha;
  const libres = horarios.data?.horarios;
  // D-124: veredicto sobre la disponibilidad real (las mismas consultas que muestran los días y las
  // horas, con las citas del cliente). Solo cuenta lo que se recargó al abrir la pantalla y terminó
  // bien: ni la caché ni datos viejos de una recarga fallida deciden. Si una consulta falla no hay
  // veredicto: la hora no queda elegida y la pantalla ofrece reintentar. Un día que la persona cambió
  // no llega aquí: elegirlo abandona la comprobación.
  const fechaTurno = turno && zona ? fechaLocal(new Date(turno.iniciaEn), zona) : null;
  const diasActualizados =
    dias.status === 'success' && dias.isFetchedAfterMount && !dias.isFetching;
  const horariosActualizados =
    horarios.status === 'success' && horarios.isFetchedAfterMount && !horarios.isFetching;
  let veredicto: VeredictoTurno | null = null;
  if (turno && fechaTurno && diasActualizados) {
    if (fecha !== fechaTurno) {
      // El día del turno no se puede elegir (cerrado o fuera del plazo) y nadie lo cambió.
      veredicto = 'no-libre';
    } else if (horariosActualizados && horarios.data?.fecha === fechaTurno) {
      const coincide = horarios.data.horarios.find((h) => h.iniciaEn === turno.iniciaEn);
      veredicto = !coincide ? 'no-libre' : coincide.cruzaConTuCita ? 'cruce' : 'libre';
    }
  }
  const claveTurno = turno?.clave ?? null;
  useEffect(() => {
    if (claveTurno && veredicto) alResolverTurno(claveTurno, veredicto);
  }, [alResolverTurno, claveTurno, veredicto]);
  useEffect(() => {
    if (
      hora &&
      fechaHorarios === fecha &&
      libres &&
      !libres.some((h) => h.iniciaEn === hora.iniciaEn && !h.cruzaConTuCita)
    ) {
      alElegirHora(null);
    }
  }, [fecha, fechaHorarios, hora, libres, alElegirHora]);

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
        <EsqueletoDias columnas={columnasHoras} />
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

  // «Lo más pronto»: primer día del rango con libres > 0 y su primerInicio. En modo reprogramar se
  // oculta si coincide con la hora actual de la cita que se está reprogramando.
  const candidatoPronto = dias.data.find(
    (dia): dia is DiaDisponible & { primerInicio: string } =>
      !dia.cerrado && dia.libres > 0 && dia.primerInicio !== null,
  );
  const coincideConCitaActual =
    Boolean(reprogramarCitaId) &&
    horaActualCita !== null &&
    candidatoPronto !== undefined &&
    Date.parse(candidatoPronto.primerInicio) === Date.parse(horaActualCita);
  const masPronto = coincideConCitaActual ? null : (candidatoPronto ?? null);
  const esMasProntoElegida =
    masPronto !== null && fecha === masPronto.fecha && hora?.iniciaEn === masPronto.primerInicio;

  const elegirLoMasPronto = () => {
    if (!masPronto) return;
    abandonarTurno();
    limpiarAvisosHora();
    const partesPronto = partesFecha(masPronto.fecha);
    const textoHora = horaLocal(masPronto.primerInicio, zona);
    setSeleccion({ inicial: fechaInicial, fecha: masPronto.fecha });
    setMesDesplazado(partesPronto.mes);
    alElegirHora({
      iniciaEn: masPronto.primerInicio,
      texto: t.tuCitaValor(
        partesPronto.diaSemana,
        partesPronto.dia,
        partesPronto.mesCorto,
        textoHora,
      ),
      etiquetaAccesible: t.etiquetaContinuarCon(partesPronto.diaLargoNumero, textoHora),
    });
    const indicePronto = dias.data.findIndex((d) => d.fecha === masPronto.fecha);
    if (indicePronto >= 0) {
      carruselRef.current?.scrollTo({ x: indicePronto * PASO_DIA, animated: !reducir });
    }
  };

  const alDesplazarCalendario = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    const indiceVisible = Math.max(
      0,
      Math.min(dias.data.length - 1, Math.floor(evento.nativeEvent.contentOffset.x / PASO_DIA)),
    );
    const diaVisible = dias.data[indiceVisible];
    if (diaVisible) setMesDesplazado(partesFecha(diaVisible.fecha).mes);
  };

  const partes = partesFecha(fecha);
  const mesCabecera = mesDesplazado ?? partes.mes;
  // D-145: con un barbero elegido, un día cerrado para él en que la barbería sí atiende. «Ahora» es
  // el de la respuesta que dijo qué días están cerrados.
  const primerInicioPosible = new Date(
    dias.dataUpdatedAt + barberia.reglas.minutosMinAnticipacion * 60_000,
  );
  const diasSinBarbero = new Set(
    barberoNombre
      ? dias.data
          .filter(
            (dia) =>
              dia.cerrado &&
              barberiaAtiende(barberia, dia.fecha, duracionMinutos, primerInicioPosible),
          )
          .map((dia) => dia.fecha)
      : [],
  );

  return (
    <View style={estilos.seccion}>
      {aviso}
      {masPronto ? (
        <Entrada indice={0}>
          <TarjetaLoMasPronto
            dia={masPronto}
            hoy={hoy}
            zona={zona}
            elegida={esMasProntoElegida}
            alElegir={elegirLoMasPronto}
          />
        </Entrada>
      ) : null}

      <View style={estilos.seccionChica}>
        <View style={estilos.cabeceraCalendario}>
          <Text
            accessibilityRole="header"
            style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
          >
            {mesCabecera}
          </Text>
          <View style={estilos.cabeceraDerecha}>
            {difiereDelTelefono(fecha, zona) ? (
              <View style={estilos.notaZona}>
                <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={14} />
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.horasBarberia}
                </Text>
              </View>
            ) : null}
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
        </View>

        <ScrollView
          ref={carruselRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={alDesplazarCalendario}
          scrollEventThrottle={100}
          accessibilityLabel={t.calendario}
          testID="calendario"
          contentContainerStyle={estilos.calendario}
        >
          {dias.data.map((dia, indice) => {
            const partesDia = partesFecha(dia.fecha);
            const diaCorto = dia.fecha === hoy ? t.diaHoyCorto : partesDia.diaSemana;
            const fechaConMes = partesDia.completa.replace(/,/g, '');
            const ausente = diasSinBarbero.has(dia.fecha) ? barberoNombre : null;
            return (
              <Entrada key={dia.fecha} indice={Math.min(indice, MAXIMO_ESCALONADO)}>
                <DiaCalendario
                  variante="premium"
                  diaSemana={diaCorto}
                  dia={partesDia.dia}
                  libres={dia.libres}
                  cerrado={dia.cerrado}
                  textoCerrado={ausente ? t.noEsta : t.cerrado}
                  soloCruzaConTusCitas={dia.soloCruzaConTusCitas}
                  etiqueta={etiquetaDeDia(dia, fechaConMes, ausente)}
                  pista={
                    dia.cerrado
                      ? undefined
                      : dia.libres > 0
                        ? t.pistaDia
                        : dia.soloCruzaConTusCitas
                          ? t.pistaDiaTuCita
                          : t.pistaDiaSinHorarios
                  }
                  disponible={dia.disponible}
                  seleccionado={dia.fecha === fecha}
                  alPresionar={() => {
                    abandonarTurno();
                    limpiarAvisosHora();
                    alElegirHora(null);
                    setSeleccion({ inicial: fechaInicial, fecha: dia.fecha });
                    setMesDesplazado(partesDia.mes);
                  }}
                  testID={`dia-${dia.fecha}`}
                />
              </Entrada>
            );
          })}
        </ScrollView>

        {barberoNombre && diasSinBarbero.size > 0 ? (
          <View testID="nota-barbero-ausente">
            <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
              {t.barberoNoAtiendeDias(barberoNombre.trim().split(/\s+/)[0] ?? barberoNombre)}
            </Text>
            {alElegirOtroBarbero ? (
              <Pressable
                accessibilityRole="link"
                onPress={alElegirOtroBarbero}
                style={estilos.enlaceBarbero}
                testID="enlace-elegir-otro-barbero"
              >
                <Text
                  style={[
                    tipografia.textoChicoFuerte,
                    estilos.textoEnlace,
                    { color: colores.colorTinta },
                  ]}
                >
                  {t.elegirOtroBarbero}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* La clave por fecha hace que los horarios de otro día entren de nuevo (D-26). */}
      <Horarios
        key={fecha}
        barberiaId={estado.barberiaId}
        servicioId={servicioId}
        fecha={fecha}
        fechaTexto={partes.completa}
        diaLargoNumero={partes.diaLargoNumero}
        barberoNombre={barberoNombre}
        columnas={columnasHoras}
        consulta={horarios}
        zona={zona}
        barberoId={barberoId}
        ocultarListaEspera={Boolean(reprogramarCitaId) || barberia.listaEsperaDisponible === false}
        mensajesReglas={mensajesReglas}
        elegida={hora?.iniciaEn ?? null}
        horaActualBloqueada={horaActualMismoBarbero}
        alElegir={(iniciaEn, textoHora) => {
          abandonarTurno();
          limpiarAvisosHora();
          alElegirHora({
            iniciaEn,
            texto: t.tuCitaValor(partes.diaSemana, partes.dia, partes.mesCorto, textoHora),
            etiquetaAccesible: t.etiquetaContinuarCon(partes.diaLargoNumero, textoHora),
          });
        }}
      />
    </View>
  );
}

type Bloque = keyof typeof t.bloques;

const ICONO_BLOQUE: Record<Bloque, NombreIcono> = {
  manana: 'amanecer',
  tarde: 'sol',
  noche: 'luna',
};

// Bloques por la hora local de la barbería.
function bloqueDe(hora: string): Bloque {
  const horas = Number(hora.slice(0, 2));
  if (horas < 12) return 'manana';
  if (horas < 18) return 'tarde';
  return 'noche';
}

function agrupar(horarios: HorarioDisponible[], zona: string) {
  const grupos: Record<Bloque, { iniciaEn: string; hora: string; cruzaConTuCita: boolean }[]> = {
    manana: [],
    tarde: [],
    noche: [],
  };
  for (const { iniciaEn, cruzaConTuCita } of horarios) {
    const hora = horaLocal(iniciaEn, zona);
    grupos[bloqueDe(hora)].push({ iniciaEn, hora, cruzaConTuCita: Boolean(cruzaConTuCita) });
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
  diaLargoNumero: string;
  barberoNombre: string | null;
  columnas: number;
  consulta: ReturnType<typeof useDisponibilidad>;
  zona: string;
  barberoId: string | null;
  ocultarListaEspera?: boolean;
  mensajesReglas: Record<string, string>;
  elegida: string | null;
  horaActualBloqueada: string | null;
  alElegir: (iniciaEn: string, hora: string) => void;
}

// Filas de N horas (4 por defecto, 3 si «09:30» no cabe completo); la última completa huecos.
function enFilas<T>(elementos: T[], columnas: number): (T | null)[][] {
  const filas: (T | null)[][] = [];
  for (let i = 0; i < elementos.length; i += columnas) {
    const fila: (T | null)[] = elementos.slice(i, i + columnas);
    while (fila.length < columnas) fila.push(null);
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

// Botón "Avísame si se libera un horario" de un día lleno (NOT-04, D-52, D-110). Ya inscrito si
// GET /lista-espera/mias (solo con sesión) trae la misma clave que enviaría el POST: barbero exacto,
// o ninguno con "Cualquiera disponible". Repetir el POST responde 200 con la misma inscripción.
function ListaEsperaDia({
  barberiaId,
  servicioId,
  barberoId,
  fecha,
  mensajesReglas,
}: PropiedadesListaEsperaDia) {
  const { colores } = useTema();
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
    <View style={estilos.bloqueListaEspera}>
      {enListaEspera ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.yaEnListaEspera}
            accessibilityState={{ disabled: true }}
            disabled
            style={[
              estilos.estadoEnLista,
              {
                borderColor: colores.colorExito,
                backgroundColor: conAlfa(colores.colorExito, OPACIDAD_FONDO_PRONTO),
              },
            ]}
            testID="boton-lista-espera"
          >
            <Icono nombre="check" color={colores.colorExito} tamano={18} />
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorExito }]}>
              {t.yaEnListaEspera}
            </Text>
          </Pressable>
          <Aviso
            tipo="informacion"
            mensaje={t.confirmacionListaEspera}
            testID="aviso-lista-espera"
          />
        </>
      ) : (
        <>
          {crearEspera.isError ? (
            <Aviso
              mensaje={mensajeDeError(crearEspera.error, erroresEspera)}
              testID="error-lista-espera"
            />
          ) : null}
          <Boton
            etiqueta={t.avisameSiSeLibera}
            tipo="secundario"
            deshabilitado={!enLinea}
            cargando={crearEspera.isPending}
            etiquetaEnCurso={textos.enCurso.apuntandote}
            alPresionar={apuntarse}
            testID="boton-lista-espera"
          />
          <NotaSinConexion />
        </>
      )}
    </View>
  );
}

function Horarios({
  barberiaId,
  servicioId,
  fecha,
  fechaTexto,
  diaLargoNumero,
  barberoNombre,
  columnas,
  consulta,
  zona,
  barberoId,
  ocultarListaEspera = false,
  mensajesReglas,
  elegida,
  horaActualBloqueada,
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
      <EsqueletoHorarios columnas={columnas} />
    );
  } else if (consulta.data.horarios.length === 0) {
    contenido = (
      <View
        style={[
          estilos.tarjetaDiaLleno,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="sin-horarios"
      >
        <Text
          style={[tipografia.tituloEstado, estilos.textoCentrado, { color: colores.colorTinta }]}
        >
          {t.diaLlenoTitulo}
        </Text>
        <Text
          style={[
            tipografia.cuerpoMedio,
            estilos.textoCentrado,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {barberoNombre
            ? t.diaLlenoDetalle(barberoNombre, diaLargoNumero)
            : t.diaLlenoDetalleCualquiera(diaLargoNumero)}
        </Text>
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
        {agrupar(consulta.data.horarios, zona).map(({ bloque, horas }) => {
          const libresBloque = horas.filter((celda) => !celda.cruzaConTuCita).length;
          return (
            <View key={bloque} style={estilos.bloque} testID={`bloque-${bloque}`}>
              <View style={estilos.cabeceraBloque}>
                <View style={estilos.tituloBloque}>
                  <Icono
                    nombre={ICONO_BLOQUE[bloque]}
                    color={colores.colorTextoSecundario}
                    tamano={15}
                  />
                  <Text style={[tipografia.bloque, { color: colores.colorTinta }]}>
                    {t.bloques[bloque]}
                  </Text>
                </View>
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {t.libresBloque(libresBloque)}
                </Text>
              </View>
              {enFilas(horas, columnas).map((fila) => (
                <View key={fila[0]?.iniciaEn} style={estilos.filaHoras}>
                  {fila.map((celda, columna) => {
                    if (!celda) return <View key={`hueco-${columna}`} style={estilos.celda} />;
                    // Prioridad de estados (D-112): «Actual» gana a «Tu cita» si alguna vez coinciden.
                    const esActual =
                      horaActualBloqueada !== null &&
                      Date.parse(celda.iniciaEn) === Date.parse(horaActualBloqueada);
                    const estadoChip: EstadoChipHora = esActual
                      ? 'actual'
                      : celda.cruzaConTuCita
                        ? 'tu-cita'
                        : celda.iniciaEn === elegida
                          ? 'seleccionada'
                          : 'libre';
                    return (
                      <Entrada
                        key={celda.iniciaEn}
                        indice={Math.min(indice++, MAXIMO_ESCALONADO)}
                        estilo={estilos.celda}
                      >
                        <ChipHora
                          hora={celda.hora}
                          estado={estadoChip}
                          alPresionar={() => alElegir(celda.iniciaEn, celda.hora)}
                          testID={`hora-${celda.iniciaEn}`}
                        />
                      </Entrada>
                    );
                  })}
                </View>
              ))}
            </View>
          );
        })}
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

function EsqueletoDias({ columnas }: { columnas: number }) {
  return (
    <View
      accessible
      accessibilityLabel={t.cargandoDias}
      accessibilityRole="progressbar"
      testID="esqueleto-dias"
      style={estilos.seccion}
    >
      <Esqueleto alto={72} radio={radios.radioOpcion} />
      <Esqueleto ancho="40%" alto={tipografia.bloque.lineHeight} />
      <View style={estilos.calendario}>
        {Array.from({ length: DIAS_ESQUELETO }, (_, indice) => (
          <Esqueleto
            key={indice}
            ancho={ANCHO_DIA_PREMIUM}
            alto={ALTO_DIA_PREMIUM}
            radio={radios.radioTarjeta}
          />
        ))}
      </View>
      <EsqueletoHorarios columnas={columnas} />
    </View>
  );
}

function EsqueletoHorarios({ columnas }: { columnas: number }) {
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
          {Array.from({ length: columnas }, (_, columna) => (
            <View key={columna} style={estilos.celda}>
              <Esqueleto alto={ALTO_CHIP_HORA} radio={radios.radioHora} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espacios.espacio4 },
  seccionChica: { gap: espacios.espacio3 },
  tarjetaReserva: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  avatar: {
    borderRadius: radios.radioTotal,
    height: TAMANO_AVATAR,
    width: TAMANO_AVATAR,
  },
  avatarInicial: {
    alignItems: 'center',
    borderWidth: 1,
    justifyContent: 'center',
  },
  reservaDatos: { flex: 1, gap: espacios.espacio1 },
  tarjetaPronto: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  prontoTexto: { flex: 1, gap: espacios.espacio1 },
  botonPronto: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: ALTO_BOTON_PRONTO,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  cabeceraCalendario: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  cabeceraDerecha: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  notaZona: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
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
  calendario: { flexDirection: 'row', gap: espacios.espacio2 },
  enlaceBarbero: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 48 },
  textoEnlace: { textDecorationLine: 'underline' },
  bloque: { gap: espacios.espacioCompacto },
  cabeceraBloque: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacios.espacio2,
  },
  tituloBloque: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  filaHoras: { alignItems: 'stretch', flexDirection: 'row', gap: espacios.espacio2 },
  celda: { flex: 1 },
  tarjetaDiaLleno: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderStyle: 'dashed',
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio5,
  },
  textoCentrado: { textAlign: 'center' },
  bloqueListaEspera: { alignSelf: 'stretch', gap: espacios.espacio3 },
  estadoEnLista: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
    minHeight: espacios.espacio7,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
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
});
