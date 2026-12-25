// Bloquear horario del barbero (D-42, D-80, D-100, D-113, T10.137, T10.138; AGE-08, AGE-09,
// RN-26, HU-AGE-03). POST /barberias/:id/bloqueos por horas (ParHoras + HojaSelectorHora + chips de
// duración + FranjaDia + vecinos), día completo («Lo que queda de hoy» para hoy) o varios días
// (CalendarioRango mensual sin librerías, máx. 31 días). Debajo lista los próximos bloqueos. Con
// citas en conflicto muestra VistaConflicto (agrupada por día en varios días) con progreso al cancelar.
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import {
  claveAgenda,
  consultarAgenda,
  duracionMinutos,
  esFechaValida,
  horaDeMinutos,
  hoyLocal,
  minutosDeHora,
  nombreCorto,
  useAgenda,
  useAhora,
} from '@/agenda/agenda';
import {
  agruparHorasValidas,
  calcularEjeDiaBloqueo,
  type CitaConflicto,
  citasActivasFuturasDia,
  citasEnConflicto,
  citasQueCruzanRango,
  citasVecinasRango,
  claveMesCalendario,
  contarDiasInclusivos,
  cuerpoBloqueo,
  DIAS_PARA_BLOQUEAR,
  diferenciaMeses,
  enBloque,
  esHoraValida,
  estadoDiaTiraBloqueo,
  fechaCorta,
  type FormularioBloqueo,
  hastaParaDuracion,
  horaDesdeOcupada,
  horaHastaDeshabilitada,
  horaHastaSugerida,
  horasDesdeDisponibles,
  horasHastaJornada,
  inicioVariosDiasHoy,
  marcasHoraBloqueo,
  MAXIMO_DIAS_BLOQUEO_RANGO,
  MAXIMO_MESES_ADELANTE_CALENDARIO,
  type MesCalendario,
  mesDeFecha,
  mesesEnRango,
  mesSiguienteVisibleEnGrilla,
  type ModoBloqueo,
  ordenarTramosBloqueo,
  rangoBloqueoAEnviar,
  rangoCortoFechas,
  rangoCruzaBloqueo,
  rangoCubiertoPorBloqueos,
  rangoInicialBloqueo,
  rangoMesCalendario,
  semanasCalendarioMes,
  sumarMeses,
  tramoLoQueQuedaDeHoy,
  useCrearBloqueo,
} from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { ContenidoFilaCita, estilosFilaCita } from '@/agenda/fila-cita-visual';
import { calcularTramosDiaAgenda, type TramoFranja } from '@/agenda/franja-dia';
import { HojaSelectorHora } from '@/agenda/hoja-selector-hora';
import { ListaBloqueos } from '@/agenda/lista-bloqueos';
import { claveBarberia, obtenerBarberia } from '@/api/barberias';
import { useCancelarCitasPersonal } from '@/api/citas';
import { useEnLinea } from '@/api/conexion';
import {
  type Bloqueo,
  type CitaAgenda,
  type DiaAgenda,
  MAXIMO_MOTIVO_BLOQUEO,
} from '@/api/contrato';
import { useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CalendarioRango } from '@/componentes/calendario-rango';
import { CampoTexto } from '@/componentes/campo-texto';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { FranjaDia } from '@/componentes/franja-dia';
import { HojaCancelarCitas } from '@/componentes/hoja-cancelar-citas';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { ParHoras } from '@/componentes/par-horas';
import { Segmentado } from '@/componentes/segmentado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { coloresDeSeleccion, conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.bloqueos;
const tv = textos.bloqueos.variosDias;
const TAMANO_NOTA = 14;
const TAMANO_PUNTO_LEYENDA = 8;
const ALTO_ESQUELETO_TARJETA = 180;
const ALTO_CHIP_DURACION = 44;
const ANCHO_MARCA_HORA = 44;
// Un hueco de Hoy puede abrir una fecha más lejana que la lista por defecto; tope de un mes (API: 31 días).
const DIAS_MAXIMOS = 31;
// Caché en memoria de los meses consultados en Varios días (no se persisten en disco).
const GC_TIME_MES_MS = 5 * 60 * 1000;
const STALE_TIME_MES_MS = 60 * 1000;

const DURACIONES_RAPIDAS = [
  { clave: '30', valor: 30 as const, etiqueta: t.duraciones.min30 },
  { clave: '60', valor: 60 as const, etiqueta: t.duraciones.h1 },
  { clave: '120', valor: 120 as const, etiqueta: t.duraciones.h2 },
  { clave: 'cierre', valor: 'cierre' as const, etiqueta: t.duraciones.cierre },
] as const;

const esquemaFormulario = z
  .object({
    modo: z.enum(['rango', 'dia', 'varios']),
    fecha: z.string(),
    desde: z.string().trim(),
    hasta: z.string().trim(),
    fechaInicio: z.string().nullable().optional(),
    fechaFin: z.string().nullable().optional(),
    motivo: z.string().max(MAXIMO_MOTIVO_BLOQUEO, t.errores.motivo),
  })
  .superRefine((valores, contexto) => {
    if (valores.modo !== 'rango') return;
    const campos = ['desde', 'hasta'] as const;
    let validas = true;
    for (const campo of campos) {
      const hora = valores[campo];
      const problema = !esHoraValida(hora)
        ? t.errores.hora
        : !enBloque(hora)
          ? t.errores.bloque
          : null;
      if (problema) {
        validas = false;
        contexto.addIssue({ code: 'custom', path: [campo], message: problema });
      }
    }
    // "HH:MM" se ordena como texto.
    if (validas && valores.hasta <= valores.desde) {
      contexto.addIssue({ code: 'custom', path: ['hasta'], message: t.errores.orden });
    }
  });

interface Conflicto {
  formulario: FormularioBloqueo;
  fechaEtiqueta: string;
  rangoEtiqueta: string;
  agruparPorDia: boolean;
  citas: CitaConflicto[];
}

export default function Bloquear() {
  const { activa, puedeEditarHorario } = useSesion();
  // El layout ya exige una membresía de barbero con barberoId (AUT-09, D-150).
  if (!activa || !activa.barberoId) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  const barberoId = activa.barberoId;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <FormularioBloquear
          barberiaId={activa.barberia.id}
          barberoId={barberoId}
          esPropietario={activa.rol === 'PROPIETARIO'}
          puedeEditarHorario={puedeEditarHorario}
          zona={zona}
        />
      )}
    </ConZona>
  );
}

function FormularioBloquear({
  barberiaId,
  barberoId,
  esPropietario,
  puedeEditarHorario,
  zona,
}: {
  barberiaId: string;
  barberoId: string;
  esPropietario: boolean;
  puedeEditarHorario: boolean;
  zona: string;
}) {
  const router = useRouter();
  const { modo: modoTema, colores } = useTema();
  const seleccionTema = coloresDeSeleccion(colores);
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string; desde?: string; hasta?: string }>();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const mesHoy = useMemo(() => mesDeFecha(hoy), [hoy]);
  const rutaTraeFecha = esFechaValida(parametros.fecha) && parametros.fecha >= hoy;
  const fechaInicial = rutaTraeFecha ? parametros.fecha! : hoy;
  const crear = useCrearBloqueo(barberiaId);
  const [conflicto, setConflicto] = useState<Conflicto | null>(null);
  const [avisoEnvio, setAvisoEnvio] = useState<string | null>(null);
  const [avisoLimiteDias, setAvisoLimiteDias] = useState<string | null>(null);
  const [progresoCancelar, setProgresoCancelar] = useState<string | null>(null);
  const [mesVisibleEstado, setMesVisible] = useState<MesCalendario>(() => mesDeFecha(fechaInicial));
  const mesVisible = diferenciaMeses(mesHoy, mesVisibleEstado) < 0 ? mesHoy : mesVisibleEstado;
  const cancelar = useCancelarCitasPersonal();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [errorHoja, setErrorHoja] = useState<{ motivo?: string; aviso?: string } | null>(null);
  const [selectorAbierto, setSelectorAbierto] = useState<'desde' | 'hasta' | null>(null);
  // Evita pisar los valores pasados por ruta (ej. desde un hueco de Hoy) o editados por el barbero.
  const fechaPreseleccionadaRef = useRef<string | null>(
    parametros.desde || parametros.hasta ? fechaInicial : null,
  );
  // Si la ruta no trajo fecha y hoy está Cerrado o Bloqueado, se salta una sola vez al primer día disponible.
  const diaInicialAjustadoRef = useRef(rutaTraeFecha);

  const dias = useMemo(() => {
    const lista: string[] = [];
    for (let indice = 0; indice < DIAS_MAXIMOS; indice += 1) {
      const fecha = sumarDias(hoy, indice);
      if (indice >= DIAS_PARA_BLOQUEAR && fecha > fechaInicial) break;
      lista.push(fecha);
    }
    return lista;
  }, [hoy, fechaInicial]);

  const desdeRango = dias[0] ?? hoy;
  const hastaRango = dias.at(-1) ?? hoy;

  const {
    control,
    getValues,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormularioBloqueo>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: {
      modo: 'rango',
      fecha: fechaInicial,
      desde: parametros.desde ?? '',
      hasta: parametros.hasta ?? '',
      fechaInicio: null,
      fechaFin: null,
      motivo: '',
    },
  });

  const modo = useWatch({ control, name: 'modo' });
  const fechaSeleccionada = useWatch({ control, name: 'fecha' });
  const desde = useWatch({ control, name: 'desde' });
  const hasta = useWatch({ control, name: 'hasta' });
  const fechaInicioVarios = useWatch({ control, name: 'fechaInicio' }) ?? null;
  const fechaFinVarios = useWatch({ control, name: 'fechaFin' }) ?? null;
  const fechaFinEfectivaVarios = fechaFinVarios ?? fechaInicioVarios;

  // Una sola consulta para toda la tira (máx. 31 días), sin persistir en caché de disco.
  const agendaRango = useAgenda(
    barberiaId,
    { desde: desdeRango, hasta: hastaRango, barberoId },
    { otraSemana: true },
  );
  const horarios = useHorariosBarbero(barberiaId);
  const barberia = useQuery({
    queryKey: claveBarberia(barberiaId),
    queryFn: () => obtenerBarberia(barberiaId),
    retry: false,
  });
  // D-150: los bloqueos del propietario nacen aprobados, nunca piden aprobación.
  const requiereAprobacion = Boolean(
    !esPropietario &&
    barberia.data?.reglas &&
    'modoBloqueos' in barberia.data.reglas &&
    barberia.data.reglas.modoBloqueos === 'APROBAR',
  );

  // En «Varios días», consulta por mes calendario (≤ 31 días), sin persistir en disco y sin repetir
  // meses ya cargados en memoria.
  const semanasVisible = useMemo(
    () => semanasCalendarioMes(mesVisible.anio, mesVisible.mes, hoy),
    [mesVisible.anio, mesVisible.mes, hoy],
  );
  const mesesAConsultar = useMemo(() => {
    if (modo !== 'varios') return [] as MesCalendario[];
    const vistos = new Set<string>();
    const lista: MesCalendario[] = [];
    const agregar = (mes: MesCalendario | null) => {
      if (!mes) return;
      const clave = claveMesCalendario(mes.anio, mes.mes);
      if (vistos.has(clave)) return;
      vistos.add(clave);
      lista.push(mes);
    };
    agregar(mesVisible);
    agregar(mesSiguienteVisibleEnGrilla(semanasVisible, mesVisible.anio, mesVisible.mes));
    if (fechaInicioVarios && fechaFinEfectivaVarios) {
      for (const mes of mesesEnRango(fechaInicioVarios, fechaFinEfectivaVarios)) {
        agregar(mes);
      }
    }
    return lista;
  }, [modo, mesVisible, semanasVisible, fechaInicioVarios, fechaFinEfectivaVarios]);

  const consultasMeses = useQueries({
    queries: mesesAConsultar.map((mes) => {
      const rango = { ...rangoMesCalendario(mes.anio, mes.mes), barberoId };
      return {
        queryKey: claveAgenda(barberiaId, rango, { otraSemana: true }),
        queryFn: () => consultarAgenda(barberiaId, rango),
        gcTime: GC_TIME_MES_MS,
        staleTime: STALE_TIME_MES_MS,
      };
    }),
  });

  const mapaConsultasMes = useMemo(() => {
    const mapa = new Map<string, (typeof consultasMeses)[number]>();
    mesesAConsultar.forEach((mes, indice) => {
      const consulta = consultasMeses[indice];
      if (consulta) mapa.set(claveMesCalendario(mes.anio, mes.mes), consulta);
    });
    return mapa;
  }, [mesesAConsultar, consultasMeses]);

  const diasCargados = useMemo(() => agendaRango.data?.dias ?? [], [agendaRango.data?.dias]);
  const mapaDias = useMemo(
    () => new Map(diasCargados.map((elemento) => [elemento.fecha, elemento])),
    [diasCargados],
  );
  const mapaDiasVarios = useMemo(() => {
    const mapa = new Map<string, DiaAgenda>();
    for (const consulta of consultasMeses) {
      for (const elemento of consulta.data?.dias ?? []) {
        mapa.set(elemento.fecha, elemento);
      }
    }
    return mapa;
  }, [consultasMeses]);

  const resumenDias = useMemo(
    () =>
      new Map(
        dias.map((fecha) => [
          fecha,
          estadoDiaTiraBloqueo({
            dia: mapaDias.get(fecha),
            ahora,
            zona,
            horarios: horarios.data,
            barberoId,
          }),
        ]),
      ),
    [dias, mapaDias, ahora, zona, horarios.data, barberoId],
  );

  const dia = mapaDias.get(fechaSeleccionada);
  const citasDia = useMemo(() => dia?.citas ?? [], [dia?.citas]);
  const bloqueosDia = useMemo(() => dia?.bloqueos ?? [], [dia?.bloqueos]);
  const jornada = dia?.jornada ?? null;
  const esHoy = fechaSeleccionada === hoy;
  const ahoraMinutos = minutosDeHora(horaLocal(ahora.toISOString(), zona));

  const sinConexionSinDatos =
    (agendaRango.isPending && agendaRango.fetchStatus === 'paused') ||
    (!enLinea && !agendaRango.data);
  const cargandoRango = agendaRango.isPending && agendaRango.fetchStatus !== 'paused';

  // Ajuste 5: si cambia la fecha a medianoche con la pantalla abierta, ajusta o limpia el rango elegido.
  useEffect(() => {
    if (!fechaInicioVarios) return;
    const finActual = fechaFinVarios ?? fechaInicioVarios;
    if (finActual < hoy) {
      setValue('fechaInicio', null);
      setValue('fechaFin', null);
      return;
    }
    if (fechaInicioVarios < hoy) {
      setValue('fechaInicio', hoy);
    }
  }, [hoy, fechaInicioVarios, fechaFinVarios, setValue]);

  // Día inicial: si la ruta no trajo fecha y hoy está Cerrado o Bloqueado, elige el primer día
  // disponible de la tira una sola vez, sin pisar una elección manual ni cambiar si solo terminó hoy.
  useEffect(() => {
    if (diaInicialAjustadoRef.current || !agendaRango.data) return;
    diaInicialAjustadoRef.current = true;
    const resumenHoy = resumenDias.get(hoy);
    if (!resumenHoy?.cerrado) return;
    const primeroDisponible = dias.find((fecha) => {
      const estado = resumenDias.get(fecha);
      return estado && estado.estado === 'disponible';
    });
    if (primeroDisponible && primeroDisponible !== fechaSeleccionada) {
      fechaPreseleccionadaRef.current = null;
      setValue('fecha', primeroDisponible);
      setValue('desde', '');
      setValue('hasta', '');
    }
  }, [agendaRango.data, dias, fechaSeleccionada, hoy, resumenDias, setValue]);

  const sugerenciaInicial = useMemo(
    () =>
      rangoInicialBloqueo({
        fecha: fechaSeleccionada,
        hoy,
        ahora,
        jornada,
        citas: citasDia,
        bloqueos: bloqueosDia,
        zona,
      }),
    [fechaSeleccionada, hoy, ahora, jornada, citasDia, bloqueosDia, zona],
  );

  // Al cargar la agenda de una fecha (inicial o tras cambiar de día), preselecciona Desde y Hasta.
  useEffect(() => {
    if (!dia) return;
    if (fechaPreseleccionadaRef.current === fechaSeleccionada) return;
    fechaPreseleccionadaRef.current = fechaSeleccionada;
    setValue('desde', sugerenciaInicial.desde);
    setValue('hasta', sugerenciaInicial.hasta);
  }, [dia, fechaSeleccionada, setValue, sugerenciaInicial]);

  const gruposDesde = useMemo(() => {
    if (!jornada) return [];
    const validas = horasDesdeDisponibles(jornada, fechaSeleccionada, hoy, ahora, zona).filter(
      (hora) => !horaDesdeOcupada(hora, citasDia, bloqueosDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, fechaSeleccionada, hoy, ahora, zona, citasDia, bloqueosDia]);

  const gruposHasta = useMemo(() => {
    if (!jornada || !desde) return [];
    const validas = horasHastaJornada(jornada).filter(
      (hora) =>
        !horaHastaDeshabilitada(hora, desde, citasDia, bloqueosDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, desde, citasDia, bloqueosDia, fechaSeleccionada, zona]);

  // «Lo que queda de hoy» (solo relevante cuando modo === 'dia' y esHoy).
  const tramoRestanteHoy = useMemo(
    () => (esHoy ? tramoLoQueQuedaDeHoy({ jornada, citas: citasDia, hoy, ahora, zona }) : null),
    [esHoy, jornada, citasDia, hoy, ahora, zona],
  );

  const rangoDiaCompletoActual = useMemo(() => {
    if (modo !== 'dia' || !dia || !jornada) return null;
    return rangoBloqueoAEnviar(
      { modo: 'dia', fecha: fechaSeleccionada, desde: '', hasta: '', motivo: '' },
      zona,
      { hoy, ahora, jornada, citas: citasDia },
    );
  }, [modo, dia, jornada, fechaSeleccionada, zona, hoy, ahora, citasDia]);

  // Citas activas que se cruzan con el rango exacto del bloqueo de día completo / lo que queda de hoy.
  const citasConflictoDia = useMemo(() => {
    if (!rangoDiaCompletoActual) return [];
    return citasQueCruzanRango(
      citasDia,
      rangoDiaCompletoActual.iniciaEn,
      rangoDiaCompletoActual.terminaEn,
    );
  }, [citasDia, rangoDiaCompletoActual]);

  // RN-AGE-C (T10.142): true si la unión de bloqueos del día ya cubre por completo el rango exacto.
  const bloqueoDiaYaCubierto = useMemo(
    () =>
      rangoDiaCompletoActual !== null &&
      rangoCubiertoPorBloqueos(
        rangoDiaCompletoActual.iniciaEn,
        rangoDiaCompletoActual.terminaEn,
        bloqueosDia,
      ),
    [rangoDiaCompletoActual, bloqueosDia],
  );

  // Datos derivados de «Varios días».
  const citasHoyParaVarios = useMemo(
    () => mapaDiasVarios.get(hoy)?.citas ?? mapaDias.get(hoy)?.citas ?? [],
    [mapaDiasVarios, mapaDias, hoy],
  );
  const inicioHoyVarios = useMemo(
    () => inicioVariosDiasHoy({ citas: citasHoyParaVarios, hoy, ahora, zona }),
    [citasHoyParaVarios, hoy, ahora, zona],
  );
  const hoyDeshabilitadoCalendario = inicioHoyVarios === null;

  const citasPorFechaCalendario = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const [fecha, diaMes] of mapaDiasVarios) {
      const total = citasActivasFuturasDia(diaMes.citas, ahora).length;
      if (total > 0) mapa.set(fecha, total);
    }
    return mapa;
  }, [mapaDiasVarios, ahora]);

  const fechasConDatosCalendario = useMemo(() => new Set(mapaDiasVarios.keys()), [mapaDiasVarios]);

  const fechasSinJornadaCalendario = useMemo(() => {
    const conjunto = new Set<string>();
    for (const [fecha, diaMes] of mapaDiasVarios) {
      if (diaMes.jornada === null) conjunto.add(fecha);
    }
    return conjunto;
  }, [mapaDiasVarios]);

  const mesesDelRangoVarios = useMemo(
    () =>
      fechaInicioVarios && fechaFinEfectivaVarios
        ? mesesEnRango(fechaInicioVarios, fechaFinEfectivaVarios)
        : [],
    [fechaInicioVarios, fechaFinEfectivaVarios],
  );

  const faltanMesesRangoVarios = useMemo(() => {
    if (modo !== 'varios' || mesesDelRangoVarios.length === 0) return false;
    return mesesDelRangoVarios.some(
      (mes) => !mapaConsultasMes.get(claveMesCalendario(mes.anio, mes.mes))?.data,
    );
  }, [modo, mesesDelRangoVarios, mapaConsultasMes]);

  const consultasMesesFallidas = useMemo(
    () => consultasMeses.filter((consulta) => consulta.isError && !consulta.data),
    [consultasMeses],
  );
  const sinConexionVarios = useMemo(
    () =>
      modo === 'varios' &&
      consultasMeses.some(
        (consulta) =>
          (consulta.isPending && consulta.fetchStatus === 'paused') || (!enLinea && !consulta.data),
      ),
    [modo, consultasMeses, enLinea],
  );

  const rangoVariosActual = useMemo(() => {
    if (
      modo !== 'varios' ||
      !fechaInicioVarios ||
      !fechaFinEfectivaVarios ||
      faltanMesesRangoVarios
    )
      return null;
    return rangoBloqueoAEnviar(
      {
        modo: 'varios',
        fecha: fechaSeleccionada,
        desde: '',
        hasta: '',
        fechaInicio: fechaInicioVarios,
        fechaFin: fechaFinEfectivaVarios,
        motivo: '',
      },
      zona,
      { hoy, ahora, jornada: null, citas: citasHoyParaVarios },
    );
  }, [
    modo,
    fechaInicioVarios,
    fechaFinEfectivaVarios,
    faltanMesesRangoVarios,
    fechaSeleccionada,
    zona,
    hoy,
    ahora,
    citasHoyParaVarios,
  ]);

  const citasConflictoVarios = useMemo(() => {
    if (!rangoVariosActual || !fechaInicioVarios || !fechaFinEfectivaVarios) return [];
    const vistas = new Set<string>();
    const candidatas: CitaAgenda[] = [];
    for (const [fecha, diaMes] of mapaDiasVarios) {
      if (fecha < fechaInicioVarios || fecha > fechaFinEfectivaVarios) continue;
      for (const cita of diaMes.citas) {
        if (vistas.has(cita.id)) continue;
        vistas.add(cita.id);
        candidatas.push(cita);
      }
    }
    return citasQueCruzanRango(
      candidatas,
      rangoVariosActual.iniciaEn,
      rangoVariosActual.terminaEn,
    ).sort((a, b) => Date.parse(a.iniciaEn) - Date.parse(b.iniciaEn));
  }, [rangoVariosActual, fechaInicioVarios, fechaFinEfectivaVarios, mapaDiasVarios]);

  // RN-AGE-C (T10.142, ajuste 4): comprueba cobertura con los bloqueos de todos los meses del rango
  // (sin repetir por id) y solo cuando todos esos meses hayan cargado.
  const bloqueoVariosYaCubierto = useMemo(() => {
    if (
      modo !== 'varios' ||
      faltanMesesRangoVarios ||
      !rangoVariosActual ||
      !fechaInicioVarios ||
      !fechaFinEfectivaVarios
    ) {
      return false;
    }
    const vistos = new Set<string>();
    const bloqueosRango: Bloqueo[] = [];
    for (const [fecha, diaMes] of mapaDiasVarios) {
      if (fecha < fechaInicioVarios || fecha > fechaFinEfectivaVarios) continue;
      for (const bloqueo of diaMes.bloqueos) {
        if (vistos.has(bloqueo.id)) continue;
        vistos.add(bloqueo.id);
        bloqueosRango.push(bloqueo);
      }
    }
    return rangoCubiertoPorBloqueos(
      rangoVariosActual.iniciaEn,
      rangoVariosActual.terminaEn,
      bloqueosRango,
    );
  }, [
    modo,
    faltanMesesRangoVarios,
    rangoVariosActual,
    fechaInicioVarios,
    fechaFinEfectivaVarios,
    mapaDiasVarios,
  ]);

  const totalDiasVarios =
    fechaInicioVarios && fechaFinEfectivaVarios
      ? contarDiasInclusivos(fechaInicioVarios, fechaFinEfectivaVarios)
      : 0;

  const bloquear = (formulario: FormularioBloqueo, citasRecienCanceladas: string[] = []) => {
    const instanteActual = new Date();
    const hoyActual = hoyLocal(instanteActual, zona);
    const diaObjetivo =
      formulario.modo === 'varios'
        ? (mapaDiasVarios.get(hoyActual) ?? mapaDias.get(hoyActual))
        : mapaDias.get(formulario.fecha);
    // Solo se excluyen las canceladas de verdad; las `omitidas` (p. ej. cita iniciada que dio
    // TRANSICION_INVALIDA) siguen activas y deben respetarse al recalcular el inicio.
    const citasRestantes = (diaObjetivo?.citas ?? []).filter(
      (cita) => !citasRecienCanceladas.includes(cita.id),
    );

    const rango =
      formulario.modo === 'rango'
        ? rangoBloqueoAEnviar(formulario, zona)
        : rangoBloqueoAEnviar(formulario, zona, {
            hoy: hoyActual,
            ahora: instanteActual,
            jornada: formulario.modo === 'dia' ? (diaObjetivo?.jornada ?? null) : null,
            citas: citasRestantes,
          });

    if (formulario.modo === 'rango') {
      if (!rango) return;
      if (Date.parse(rango.iniciaEn) < instanteActual.getTime()) {
        haptica.error();
        crear.reset();
        setConflicto(null);
        setAvisoEnvio(t.mensajes.HORARIO_PASADO);
        return;
      }
      if (rangoCruzaBloqueo(rango.iniciaEn, rango.terminaEn, diaObjetivo?.bloqueos ?? [])) {
        haptica.error();
        crear.reset();
        setConflicto(null);
        setAvisoEnvio(t.yaBloqueado);
        return;
      }
    } else if (!rango) {
      haptica.error();
      crear.reset();
      setConflicto(null);
      setAvisoEnvio(formulario.modo === 'varios' ? t.mensajes.HORARIO_PASADO : t.jornadaTerminada);
      return;
    }

    const inicioV = formulario.fechaInicio ?? formulario.fecha;
    const finV = formulario.fechaFin ?? inicioV;
    const fechaEtiqueta =
      formulario.modo === 'varios' ? rangoCortoFechas(inicioV, finV) : fechaCorta(formulario.fecha);
    const rangoEtiqueta =
      formulario.modo === 'rango'
        ? t.rangoValor(formulario.desde, formulario.hasta)
        : formulario.modo === 'varios'
          ? tv.dias(contarDiasInclusivos(inicioV, finV))
          : formulario.fecha === hoyActual && rango.desde && rango.hasta
            ? t.rangoBarra(rango.desde, rango.hasta)
            : t.diaCompleto;

    setAvisoEnvio(null);
    crear.mutate(cuerpoBloqueo(formulario, zona, barberoId, rango), {
      onSuccess: (bloqueo) => {
        haptica.exito();
        avisoBreve.mostrar(
          bloqueo.estado === 'PENDIENTE'
            ? textos.agenda.avisosBreves.bloqueoPorAprobar
            : textos.agenda.avisosBreves.horarioBloqueado,
        );
        setConflicto(null);
        if (router.canGoBack()) router.back();
        else router.replace('/agenda/hoy');
      },
      onError: (error) => {
        haptica.error();
        const citas = citasEnConflicto(error);
        setConflicto(
          citas
            ? {
                formulario,
                fechaEtiqueta,
                rangoEtiqueta,
                agruparPorDia: formulario.modo === 'varios',
                citas,
              }
            : null,
        );
      },
    });
  };

  const enviar = handleSubmit((formulario) => bloquear(formulario));

  const abrirConflictoDiaCargado = () => {
    if (citasConflictoDia.length === 0) return;
    haptica.toque();
    const valores = getValues();
    setAvisoEnvio(null);
    setConflicto({
      formulario: { ...valores, modo: 'dia', fecha: fechaSeleccionada },
      fechaEtiqueta: fechaCorta(fechaSeleccionada),
      rangoEtiqueta:
        esHoy && tramoRestanteHoy
          ? t.rangoBarra(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.diaCompleto,
      agruparPorDia: false,
      citas: citasConflictoDia.map((cita) => ({
        id: cita.id,
        iniciaEn: cita.iniciaEn,
        terminaEn: cita.terminaEn,
      })),
    });
  };

  const abrirConflictoVariosCargado = () => {
    if (citasConflictoVarios.length === 0 || !fechaInicioVarios || !fechaFinEfectivaVarios) return;
    haptica.toque();
    const valores = getValues();
    setAvisoEnvio(null);
    setConflicto({
      formulario: {
        ...valores,
        modo: 'varios',
        fechaInicio: fechaInicioVarios,
        fechaFin: fechaFinEfectivaVarios,
      },
      fechaEtiqueta: rangoCortoFechas(fechaInicioVarios, fechaFinEfectivaVarios),
      rangoEtiqueta: tv.dias(totalDiasVarios),
      agruparPorDia: true,
      citas: citasConflictoVarios.map((cita) => ({
        id: cita.id,
        iniciaEn: cita.iniciaEn,
        terminaEn: cita.terminaEn,
      })),
    });
  };

  const abrirHoja = () => {
    cancelar.reset();
    setErrorHoja(null);
    setProgresoCancelar(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!cancelar.isPending) setHojaAbierta(false);
  };

  // Cancela todas las citas en conflicto con el mismo motivo, reportando progreso y anunciando
  // al lector de pantalla solo al empezar y al terminar. Las `omitidas` (TRANSICION_INVALIDA /
  // NO_ENCONTRADO) no se excluyen al recalcular el inicio, para respetar una cita recién iniciada.
  const cancelarYBloquear = (motivo: string) => {
    if (!conflicto || enviando.current) return;
    enviando.current = true;
    setErrorHoja(null);
    const totalCitas = conflicto.citas.length;
    setProgresoCancelar(t.hojaConflicto.progreso(0, totalCitas));
    AccessibilityInfo.announceForAccessibility(t.hojaConflicto.anuncioInicio(totalCitas));
    cancelar.mutate(
      {
        ids: conflicto.citas.map((cita) => cita.id),
        barberiaId,
        motivo,
        alProgresar: (procesadas, total) => {
          setProgresoCancelar(t.hojaConflicto.progreso(procesadas, total));
        },
      },
      {
        onSettled: () => {
          enviando.current = false;
          setProgresoCancelar(null);
        },
        onSuccess: ({ canceladas, omitidas, fallo }) => {
          const resueltas = new Set([...canceladas, ...omitidas]);
          const restantes = conflicto.citas.filter((cita) => !resueltas.has(cita.id));
          if (fallo) {
            haptica.error();
            AccessibilityInfo.announceForAccessibility(t.hojaConflicto.anuncioFinError);
            setConflicto({ ...conflicto, citas: restantes });
            const mensajeMotivo = erroresPorCampo(fallo.error).motivo;
            setErrorHoja(
              mensajeMotivo
                ? { motivo: mensajeMotivo }
                : { aviso: mensajeDeError(fallo.error, textos.citaBarbero.mensajes) },
            );
            return;
          }
          setHojaAbierta(false);
          bloquear(conflicto.formulario, canceladas);
        },
      },
    );
  };

  const seleccionarFecha = (fecha: string) => {
    if (fecha === fechaSeleccionada) return;
    diaInicialAjustadoRef.current = true;
    fechaPreseleccionadaRef.current = null;
    setSelectorAbierto(null);
    setAvisoEnvio(null);
    crear.reset();
    setValue('fecha', fecha);
    setValue('desde', '');
    setValue('hasta', '');
  };

  const seleccionarDesde = (hora: string) => {
    setAvisoEnvio(null);
    crear.reset();
    setValue('desde', hora, { shouldValidate: true });
    if (
      !hasta ||
      horaHastaDeshabilitada(hasta, hora, citasDia, bloqueosDia, fechaSeleccionada, zona)
    ) {
      const nuevaHasta = jornada
        ? horaHastaSugerida(hora, jornada, citasDia, bloqueosDia, fechaSeleccionada, zona)
        : '';
      setValue('hasta', nuevaHasta, { shouldValidate: false });
    }
  };

  const seleccionarHasta = (hora: string) => {
    setAvisoEnvio(null);
    crear.reset();
    setValue('hasta', hora, { shouldValidate: true });
  };

  const tocarDiaCalendario = (fecha: string) => {
    setAvisoEnvio(null);
    setAvisoLimiteDias(null);
    crear.reset();
    if (!fechaInicioVarios || fechaFinVarios !== null || fecha < fechaInicioVarios) {
      setValue('fechaInicio', fecha);
      setValue('fechaFin', null);
      return;
    }
    if (fecha === fechaInicioVarios) {
      setValue('fechaFin', fecha);
      return;
    }
    if (contarDiasInclusivos(fechaInicioVarios, fecha) > MAXIMO_DIAS_BLOQUEO_RANGO) {
      setValue('fechaInicio', fecha);
      setValue('fechaFin', null);
      setAvisoLimiteDias(tv.limiteDias);
      return;
    }
    setValue('fechaFin', fecha);
  };

  const rangoCompleto =
    esHoraValida(desde) &&
    esHoraValida(hasta) &&
    enBloque(desde) &&
    enBloque(hasta) &&
    hasta > desde;

  const jornadaTerminadaRango =
    dia !== undefined && jornada !== null && sugerenciaInicial.jornadaTerminada && !desde && !hasta;
  const jornadaTerminadaDia =
    dia !== undefined && jornada !== null && esHoy && tramoRestanteHoy === null;

  const duracionTextoRango = rangoCompleto
    ? textos.agenda.lista.duracionCorta(minutosDeHora(hasta) - minutosDeHora(desde))
    : null;

  const colorNoDisponible = conAlfa(
    colores.colorTextoSecundario,
    modoTema === 'oscuro' ? 0.4 : 0.33,
  );

  const renderFranjaConMarcas = (
    tramos: TramoFranja[],
    eje: { inicio: number; fin: number },
    resumenAccesible: string,
    mostrarLeyenda: boolean,
    testIDFranja: string,
  ) => {
    const marcas = marcasHoraBloqueo(eje);
    const total = eje.fin - eje.inicio;
    return (
      <View
        accessible
        accessibilityLabel={resumenAccesible}
        style={estilos.bloqueFranja}
        testID="barra-dia-bloqueo"
      >
        <FranjaDia
          tramos={tramos}
          inicio={eje.inicio}
          fin={eje.fin}
          alto={16}
          ahora={esHoy ? ahoraMinutos : null}
          testID={testIDFranja}
        />
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={estilos.marcasHora}
          testID={`${testIDFranja}-marcas`}
        >
          {marcas.map((minuto, indice) => {
            const esPrimera = indice === 0;
            const esUltima = indice === marcas.length - 1 && marcas.length > 1;
            const pct = total > 0 ? ((minuto - eje.inicio) / total) * 100 : 0;
            const estiloPosicion = esPrimera
              ? estilos.marcaInicio
              : esUltima
                ? estilos.marcaFin
                : [
                    estilos.marcaMedia,
                    {
                      left: `${pct}%` as `${number}%`,
                      transform: [{ translateX: -ANCHO_MARCA_HORA / 2 }],
                    },
                  ];
            return (
              <Text
                key={minuto}
                maxFontSizeMultiplier={1.1}
                style={[
                  tipografia.ayuda,
                  estilos.marcaHora,
                  estiloPosicion,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {horaDeMinutos(minuto)}
              </Text>
            );
          })}
        </View>
        {mostrarLeyenda ? (
          <View
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={estilos.leyenda}
          >
            <View style={estilos.itemLeyenda}>
              <View style={[estilos.puntoLeyenda, { backgroundColor: colores.colorAcentoTexto }]} />
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.barraDia.leyendaCitas}
              </Text>
            </View>
            <View style={estilos.itemLeyenda}>
              <View style={[estilos.puntoLeyenda, { backgroundColor: colorNoDisponible }]} />
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.barraDia.leyendaNoDisponible}
              </Text>
            </View>
            <View style={estilos.itemLeyenda}>
              <View style={[estilos.puntoLeyenda, { backgroundColor: colores.colorPrimario }]} />
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.barraDia.leyendaBloqueo}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const renderEstadoCargaOError = () => {
    if (sinConexionSinDatos) {
      return (
        <EstadoVacio
          icono="sinConexion"
          titulo={textos.sinConexion.titulo}
          mensaje={textos.sinConexion.mensaje}
          etiquetaAccion={textos.sinConexion.reintentar}
          alAccionar={() => void agendaRango.refetch()}
          testID="sin-conexion-bloquear"
        />
      );
    }
    if (cargandoRango) {
      return (
        <View
          accessibilityLabel={t.cargandoHoras}
          accessibilityRole="progressbar"
          style={estilos.bloqueHoras}
          testID="esqueleto-horas-bloqueo"
        >
          <Esqueleto alto={ALTO_ESQUELETO_TARJETA} radio={radios.radioTarjeta} />
        </View>
      );
    }
    if (agendaRango.isError && !dia) {
      return (
        <View style={estilos.campo} testID="error-horas-bloqueo">
          <Aviso mensaje={mensajeDeError(agendaRango.error)} />
          <Boton
            etiqueta={textos.agenda.reintentar}
            tipo="secundario"
            cargando={agendaRango.isFetching}
            alPresionar={() => void agendaRango.refetch()}
            testID="boton-reintentar-horas"
          />
        </View>
      );
    }
    return null;
  };

  const renderHorasRango = () => {
    const estadoCarga = renderEstadoCargaOError();
    if (estadoCarga) return estadoCarga;
    if (!dia || !jornada) {
      return (
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="sin-jornada-bloquear"
        >
          {t.sinJornada}
        </Text>
      );
    }
    if (jornadaTerminadaRango) {
      return (
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="jornada-terminada-bloquear"
        >
          {t.jornadaTerminada}
        </Text>
      );
    }

    const sinHorasLibres = gruposDesde.length === 0 && !rangoCompleto;
    const cierreDestino = hastaParaDuracion(
      desde,
      'cierre',
      jornada,
      citasDia,
      bloqueosDia,
      fechaSeleccionada,
      zona,
    );
    const cierreDeshabilitadoOcupado =
      Boolean(desde) &&
      cierreDestino === null &&
      desde < jornada.fin &&
      (citasDia.some((cita) => cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA') ||
        bloqueosDia.length > 0);

    const eje = calcularEjeDiaBloqueo(jornada, citasDia, fechaSeleccionada, zona);
    const tramosBase = calcularTramosDiaAgenda({ dia, hoy, ahoraMinutos, zona });
    const tramos = ordenarTramosBloqueo(
      tramosBase,
      rangoCompleto
        ? { inicio: minutosDeHora(desde), fin: minutosDeHora(hasta), tipo: 'bloqueoNuevo' }
        : null,
    );
    const citasActivasCuenta = citasDia.filter(
      (cita) => cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA',
    ).length;
    const resumenAccesible = t.barraDia.resumen(
      jornada.inicio,
      jornada.fin,
      t.barraDia.citas(citasActivasCuenta),
      rangoCompleto ? t.barraDia.rangoBloqueo(desde, hasta) : null,
    );
    const vecinos = citasVecinasRango({
      citas: citasDia,
      fecha: fechaSeleccionada,
      desde,
      hasta,
      zona,
    });

    return (
      <View
        style={[
          estilos.tarjetaPrincipal,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="selector-rango"
      >
        {sinHorasLibres ? (
          <Aviso tipo="espera" mensaje={t.sinHorasLibres} testID="sin-horas-libres-bloquear" />
        ) : (
          <>
            <ParHoras
              etiquetaInicio={t.desde}
              valorInicio={desde || t.sinHora}
              esPlaceholderInicio={!desde}
              etiquetaAccesibleInicio={t.etiquetaDesde(desde || t.sinElegir)}
              alPresionarInicio={() => setSelectorAbierto('desde')}
              etiquetaFin={t.hasta}
              valorFin={hasta || t.sinHora}
              esPlaceholderFin={!hasta}
              etiquetaAccesibleFin={t.etiquetaHasta(hasta || t.sinElegir)}
              alPresionarFin={() => setSelectorAbierto('hasta')}
              duracionTexto={duracionTextoRango}
              deshabilitadoFin={!desde}
              testID="par-horas-bloqueo"
              testIDInicio="campo-desde"
              testIDValorInicio="valor-desde"
              testIDFin="campo-hasta"
              testIDValorFin="valor-hasta"
              testIDDuracion="duracion-rango"
            />

            {errors.desde?.message ? (
              <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                {errors.desde.message}
              </Text>
            ) : null}
            {errors.hasta?.message ? (
              <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                {errors.hasta.message}
              </Text>
            ) : null}

            <View style={estilos.chipsDuracion} testID="chips-duracion">
              {DURACIONES_RAPIDAS.map((opcion) => {
                const destino = hastaParaDuracion(
                  desde,
                  opcion.valor,
                  jornada,
                  citasDia,
                  bloqueosDia,
                  fechaSeleccionada,
                  zona,
                );
                const deshabilitado = destino === null;
                const seleccionado = !deshabilitado && hasta === destino;
                return (
                  <Pressable
                    key={opcion.clave}
                    accessibilityRole="button"
                    accessibilityLabel={opcion.etiqueta}
                    accessibilityState={{ selected: seleccionado, disabled: deshabilitado }}
                    disabled={deshabilitado}
                    onPress={() => {
                      if (!destino) return;
                      haptica.toque();
                      seleccionarHasta(destino);
                    }}
                    style={[
                      estilos.chipDuracion,
                      {
                        backgroundColor: seleccionado ? seleccionTema.fondo : colores.colorFondo,
                        borderColor: seleccionado ? seleccionTema.borde : colores.colorBorde,
                      },
                      deshabilitado && estilos.deshabilitado,
                    ]}
                    testID={`duracion-${opcion.clave}`}
                  >
                    <Text
                      style={[
                        tipografia.textoChicoFuerte,
                        {
                          color: seleccionado
                            ? seleccionTema.texto
                            : deshabilitado
                              ? colores.colorTextoSecundario
                              : colores.colorTinta,
                        },
                      ]}
                    >
                      {opcion.etiqueta}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {cierreDeshabilitadoOcupado ? (
              <Text
                style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                testID="motivo-cierre-deshabilitado"
              >
                {t.cierreOcupado}
              </Text>
            ) : null}
          </>
        )}

        {renderFranjaConMarcas(tramos, eje, resumenAccesible, true, 'franja-dia-bloqueo')}

        <View style={estilos.vecinos} testID="vecinos-bloqueo">
          <View style={estilos.vecino}>
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.antes}
            </Text>
            <Text
              numberOfLines={2}
              style={[
                tipografia.textoChicoMedio,
                { color: vecinos.antes ? colores.colorTinta : colores.colorTextoSecundario },
              ]}
              testID="vecino-antes"
            >
              {vecinos.antes
                ? t.citaHasta(
                    nombreCorto(vecinos.antes.cita.cliente.nombre, textos.agenda.cliente),
                    vecinos.antes.hora,
                  )
                : t.sinCitasAntes}
            </Text>
          </View>
          <View style={estilos.vecino}>
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.despues}
            </Text>
            <Text
              numberOfLines={2}
              style={[
                tipografia.textoChicoMedio,
                { color: vecinos.despues ? colores.colorTinta : colores.colorTextoSecundario },
              ]}
              testID="vecino-despues"
            >
              {vecinos.despues
                ? t.citaA(
                    nombreCorto(vecinos.despues.cita.cliente.nombre, textos.agenda.cliente),
                    vecinos.despues.hora,
                  )
                : t.sinCitasDespues}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderDiaCompleto = () => {
    const estadoCarga = renderEstadoCargaOError();
    if (estadoCarga) return estadoCarga;
    if (!dia || !jornada) {
      return (
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="sin-jornada-bloquear"
        >
          {t.sinJornada}
        </Text>
      );
    }
    if (jornadaTerminadaDia) {
      return (
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="jornada-terminada-bloquear"
        >
          {t.jornadaTerminada}
        </Text>
      );
    }

    const eje = calcularEjeDiaBloqueo(jornada, citasDia, fechaSeleccionada, zona);
    const tramosBase = calcularTramosDiaAgenda({ dia, hoy, ahoraMinutos, zona });
    const inicioNuevo = esHoy && tramoRestanteHoy ? tramoRestanteHoy.desde : jornada.inicio;
    const finNuevo = esHoy && tramoRestanteHoy ? tramoRestanteHoy.hasta : jornada.fin;
    const tramos = ordenarTramosBloqueo(tramosBase, {
      inicio: minutosDeHora(inicioNuevo),
      fin: minutosDeHora(finNuevo),
      tipo: 'bloqueoNuevo',
    });
    const jornadaHoyEmpezo = ahoraMinutos >= minutosDeHora(jornada.inicio);
    const subtituloDia =
      esHoy && tramoRestanteHoy
        ? jornadaHoyEmpezo
          ? t.subtituloLoQueQueda(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.subtituloHoyAntesDeAbrir(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
        : t.subtituloDiaCompleto(jornada.inicio, jornada.fin);
    const resumenAccesible = t.barraDia.resumen(
      jornada.inicio,
      jornada.fin,
      t.barraDia.citas(citasConflictoDia.length),
      t.barraDia.rangoBloqueo(inicioNuevo, finNuevo),
    );

    return (
      <View
        style={[
          estilos.tarjetaPrincipal,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="tarjeta-dia-completo"
      >
        <View style={estilos.encabezadoDiaCompleto}>
          <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
            {esHoy ? t.loQueQuedaDeHoy : t.diaCompleto}
          </Text>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {subtituloDia}
          </Text>
        </View>

        {renderFranjaConMarcas(tramos, eje, resumenAccesible, false, 'franja-dia-completo')}

        {citasConflictoDia.length > 0 ? (
          <Aviso
            tipo="espera"
            mensaje={
              esHoy
                ? t.citasPendientesHoy(citasConflictoDia.length)
                : t.citasPendientesDia(citasConflictoDia.length)
            }
            testID="aviso-citas-dia"
          />
        ) : bloqueoDiaYaCubierto ? (
          <Aviso tipo="espera" mensaje={t.yaBloqueado} testID="aviso-ya-bloqueado-dia" />
        ) : null}
      </View>
    );
  };

  const renderVariosDias = () => {
    const desplazamientoMes = diferenciaMeses(mesHoy, mesVisible);
    const puedeMesAnterior = desplazamientoMes > 0;
    const puedeMesSiguiente = desplazamientoMes < MAXIMO_MESES_ADELANTE_CALENDARIO;

    return (
      <View style={estilos.bloqueVarios} testID="seccion-varios-dias">
        <CalendarioRango
          anio={mesVisible.anio}
          mes={mesVisible.mes}
          hoy={hoy}
          hoyDeshabilitado={hoyDeshabilitadoCalendario}
          inicio={fechaInicioVarios}
          fin={fechaFinVarios}
          citasPorFecha={citasPorFechaCalendario}
          fechasConDatos={fechasConDatosCalendario}
          fechasSinJornada={fechasSinJornadaCalendario}
          puedeMesAnterior={puedeMesAnterior}
          puedeMesSiguiente={puedeMesSiguiente}
          alCambiarMes={(delta) => setMesVisible(sumarMeses(mesVisible, delta))}
          alTocarDia={tocarDiaCalendario}
        />

        {avisoLimiteDias ? (
          <Aviso mensaje={avisoLimiteDias} tipo="espera" testID="aviso-limite-dias" />
        ) : null}

        {sinConexionVarios ? (
          <EstadoVacio
            icono="sinConexion"
            titulo={textos.sinConexion.titulo}
            mensaje={textos.sinConexion.mensaje}
            etiquetaAccion={textos.sinConexion.reintentar}
            alAccionar={() => {
              for (const consulta of consultasMeses) {
                if (!consulta.data) void consulta.refetch();
              }
            }}
            testID="sin-conexion-varios"
          />
        ) : consultasMesesFallidas.length > 0 ? (
          <View style={estilos.campo} testID="error-meses-varios">
            <Aviso mensaje={mensajeDeError(consultasMesesFallidas[0]!.error)} />
            <Boton
              etiqueta={textos.agenda.reintentar}
              tipo="secundario"
              cargando={consultasMesesFallidas.some((c) => c.isFetching)}
              alPresionar={() => {
                for (const consulta of consultasMesesFallidas) {
                  void consulta.refetch();
                }
              }}
              testID="boton-reintentar-meses"
            />
          </View>
        ) : null}

        <View
          style={[
            estilos.tarjetaPrincipal,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
          testID="tarjeta-varios-dias"
        >
          {!fechaInicioVarios || !fechaFinEfectivaVarios ? (
            <Text
              style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
              testID="texto-sin-rango-varios"
            >
              {tv.sinSeleccion}
            </Text>
          ) : (
            <>
              <View style={estilos.filaResumenVarios}>
                <View style={estilos.ladoResumenVarios}>
                  <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                    {t.desde}
                  </Text>
                  <Text
                    style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}
                    testID="varios-desde"
                  >
                    {fechaCorta(fechaInicioVarios)}
                  </Text>
                </View>
                <View style={estilos.centroResumenVarios}>
                  <Icono nombre="flechaDerecha" color={colores.colorAcentoTexto} tamano={14} />
                  <Text
                    style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}
                    testID="varios-total-dias"
                  >
                    {tv.dias(totalDiasVarios)}
                  </Text>
                </View>
                <View style={[estilos.ladoResumenVarios, estilos.ladoDerechoVarios]}>
                  <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                    {t.hasta}
                  </Text>
                  <Text
                    style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}
                    testID="varios-hasta"
                  >
                    {fechaCorta(fechaFinEfectivaVarios)}
                  </Text>
                </View>
              </View>

              {fechaInicioVarios === hoy && inicioHoyVarios ? (
                <Text
                  style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  testID="aviso-hoy-desde-varios"
                >
                  {tv.hoyDesde(inicioHoyVarios.hora)}
                </Text>
              ) : null}

              {faltanMesesRangoVarios ? (
                <Text
                  style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  testID="revisando-citas-varios"
                >
                  {tv.revisandoCitas}
                </Text>
              ) : citasConflictoVarios.length > 0 ? (
                <Aviso
                  tipo="espera"
                  mensaje={tv.citasEnRango(citasConflictoVarios.length)}
                  testID="aviso-citas-varios"
                />
              ) : bloqueoVariosYaCubierto ? (
                <Aviso tipo="espera" mensaje={t.yaBloqueado} testID="aviso-ya-bloqueado-varios" />
              ) : null}
            </>
          )}
        </View>
      </View>
    );
  };

  const totalConflicto = conflicto?.citas.length ?? 0;
  const sinDatosDia = !dia || cargandoRango || sinConexionSinDatos;
  const sinJornada = dia !== undefined && jornada === null;
  const hayConflictoDiaCargado =
    modo === 'dia' &&
    !sinDatosDia &&
    !sinJornada &&
    !jornadaTerminadaDia &&
    citasConflictoDia.length > 0;
  const hayConflictoVariosCargado =
    modo === 'varios' &&
    Boolean(fechaInicioVarios && fechaFinEfectivaVarios) &&
    !faltanMesesRangoVarios &&
    citasConflictoVarios.length > 0;
  const hayConflictoCargado = hayConflictoDiaCargado || hayConflictoVariosCargado;

  const etiquetaBarra =
    modo === 'varios'
      ? totalDiasVarios > 0
        ? tv.dias(totalDiasVarios)
        : t.modos.varios
      : fechaCorta(fechaSeleccionada);

  const valorBarra =
    modo === 'varios'
      ? fechaInicioVarios && fechaFinEfectivaVarios
        ? rangoCortoFechas(fechaInicioVarios, fechaFinEfectivaVarios)
        : t.sinHora
      : modo === 'dia'
        ? esHoy
          ? tramoRestanteHoy
            ? t.rangoBarra(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
            : t.sinHora
          : t.diaCompleto
        : rangoCompleto
          ? t.rangoBarra(desde, hasta)
          : t.sinHora;

  const valorBarraAtenuado = valorBarra === t.sinHora;

  const etiquetaBoton = hayConflictoCargado
    ? t.verCitas
    : requiereAprobacion
      ? t.solicitarCorto
      : t.bloquearCorto;

  const etiquetaAccesibleBoton = hayConflictoCargado
    ? t.verCitas
    : modo === 'rango' && rangoCompleto
      ? requiereAprobacion
        ? t.solicitarRango(desde, hasta)
        : t.guardarRango(desde, hasta)
      : modo === 'dia' && esHoy && tramoRestanteHoy
        ? requiereAprobacion
          ? t.solicitarRango(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.guardarRango(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
        : modo === 'varios' && fechaInicioVarios && fechaFinEfectivaVarios
          ? `${requiereAprobacion ? t.solicitarCorto : t.bloquearCorto} ${rangoCortoFechas(fechaInicioVarios, fechaFinEfectivaVarios)}`
          : requiereAprobacion
            ? t.solicitar
            : t.guardar;

  const guardarDeshabilitado = hayConflictoCargado
    ? false
    : !enLinea ||
      (modo === 'varios'
        ? !puedeEditarHorario ||
          !fechaInicioVarios ||
          !fechaFinEfectivaVarios ||
          faltanMesesRangoVarios ||
          rangoVariosActual === null ||
          bloqueoVariosYaCubierto
        : sinDatosDia ||
          sinJornada ||
          (modo === 'rango' && (jornadaTerminadaRango || !rangoCompleto)) ||
          (modo === 'dia' && (!puedeEditarHorario || jornadaTerminadaDia || bloqueoDiaYaCubierto)));

  const mesTira = partesFecha(fechaSeleccionada).mes;

  const mensajeErrorFormulario =
    avisoEnvio ?? (crear.isError ? mensajeDeError(crear.error, t.mensajes) : null);

  const todasCitasCargadas = useMemo(() => {
    const mapa = new Map<string, CitaAgenda>();
    for (const elemento of diasCargados) {
      for (const cita of elemento.citas) mapa.set(cita.id, cita);
    }
    for (const elemento of mapaDiasVarios.values()) {
      for (const cita of elemento.citas) mapa.set(cita.id, cita);
    }
    return Array.from(mapa.values());
  }, [diasCargados, mapaDiasVarios]);

  const notaModoTexto = requiereAprobacion
    ? t.notaPendiente
    : modo === 'varios'
      ? tv.notaVarios
      : modo === 'dia'
        ? t.notaDia
        : t.nota;

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        bottomOffset={espacios.espacio6}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        testID="pantalla-bloquear"
        contentContainerStyle={[estilos.contenido, { paddingTop: espacios.espacio5 }]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        {conflicto ? (
          <VistaConflicto citasAgenda={todasCitasCargadas} conflicto={conflicto} zona={zona} />
        ) : (
          <Entrada indice={1}>
            <View style={estilos.formulario}>
              <View style={estilos.bloqueModo}>
                <Controller
                  control={control}
                  name="modo"
                  render={({ field }) => (
                    <Segmentado<ModoBloqueo>
                      compacta
                      opciones={[
                        { clave: 'rango', etiqueta: t.modos.rango },
                        {
                          clave: 'dia',
                          etiqueta: t.modos.dia,
                          deshabilitada: !puedeEditarHorario,
                        },
                        {
                          clave: 'varios',
                          etiqueta: t.modos.varios,
                          deshabilitada: !puedeEditarHorario,
                        },
                      ]}
                      activa={field.value}
                      alElegir={(nuevoModo) => {
                        setAvisoEnvio(null);
                        setAvisoLimiteDias(null);
                        setSelectorAbierto(null);
                        crear.reset();
                        if (nuevoModo === 'varios') {
                          const mesObjetivo = mesDeFecha(fechaSeleccionada);
                          const diff = diferenciaMeses(mesHoy, mesObjetivo);
                          setMesVisible(
                            diff < 0
                              ? mesHoy
                              : diff > MAXIMO_MESES_ADELANTE_CALENDARIO
                                ? sumarMeses(mesHoy, MAXIMO_MESES_ADELANTE_CALENDARIO)
                                : mesObjetivo,
                          );
                        }
                        field.onChange(nuevoModo);
                      }}
                      testID="pestanas-modo"
                    />
                  )}
                />
                {!puedeEditarHorario ? (
                  <Text
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="nota-permiso-dia-completo"
                  >
                    {t.permisoDiaCompleto}
                  </Text>
                ) : null}
              </View>

              {modo !== 'varios' ? (
                <Controller
                  control={control}
                  name="fecha"
                  render={({ field }) => (
                    <View style={estilos.campo}>
                      <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                        {mesTira}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={estilos.dias}
                        testID="lista-dias"
                      >
                        {dias.map((fecha) => {
                          const partes = partesFecha(fecha);
                          const resumen = resumenDias.get(fecha);
                          const notaDia =
                            !resumen || resumen.estado === 'cargando'
                              ? ''
                              : resumen.estado === 'bloqueado'
                                ? t.diaTira.bloqueado
                                : resumen.estado === 'cerrado'
                                  ? t.diaTira.cerrado
                                  : resumen.citasFuturas === 0
                                    ? t.diaTira.libre
                                    : t.diaTira.citas(resumen.citasFuturas);
                          const etiquetaDia = notaDia
                            ? t.diaTira.etiqueta(fechaCorta(fecha), notaDia)
                            : t.etiquetaFecha(fechaCorta(fecha));
                          return (
                            <DiaCalendario
                              key={fecha}
                              variante="premium"
                              diaSemana={partes.diaSemana}
                              dia={partes.dia}
                              etiqueta={etiquetaDia}
                              seleccionado={field.value === fecha}
                              disponible={!resumen?.cerrado}
                              cerrado={Boolean(resumen?.cerrado)}
                              nota={notaDia}
                              alPresionar={() => seleccionarFecha(fecha)}
                              testID={`dia-${fecha}`}
                            />
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}
                />
              ) : null}

              {modo === 'rango'
                ? renderHorasRango()
                : modo === 'dia'
                  ? renderDiaCompleto()
                  : renderVariosDias()}

              <Controller
                control={control}
                name="motivo"
                render={({ field, fieldState }) => (
                  <CampoTexto
                    etiqueta={t.motivo}
                    placeholder={modo === 'rango' ? t.placeholderMotivo : t.placeholderMotivoDia}
                    maxLength={MAXIMO_MOTIVO_BLOQUEO}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    error={fieldState.error?.message}
                    testID="campo-motivo"
                  />
                )}
              />
              <View style={estilos.nota} testID="nota-modo-bloqueo">
                <Icono
                  nombre={requiereAprobacion ? 'reloj' : 'escudo'}
                  color={colores.colorTextoSecundario}
                  tamano={TAMANO_NOTA}
                />
                <Text
                  style={[
                    tipografia.ayuda,
                    estilos.textoNota,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {notaModoTexto}
                </Text>
              </View>
              <View style={estilos.seccionBloqueos}>
                <Text
                  accessibilityRole="header"
                  style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
                >
                  {t.proximosBloqueos}
                </Text>
                <ListaBloqueos
                  barberiaId={barberiaId}
                  barberoId={barberoId}
                  desde={hoy}
                  zona={zona}
                />
              </View>
            </View>
          </Entrada>
        )}
      </KeyboardAwareScrollView>

      {conflicto ? (
        <View
          style={[
            estilos.pieConflicto,
            {
              backgroundColor: colores.colorSuperficie,
              borderTopColor: colores.colorBorde,
              paddingBottom: margenes.bottom + espacios.espacio4,
            },
          ]}
        >
          <NotaSinConexion />
          <Boton
            etiqueta={t.elegirOtro}
            deshabilitado={crear.isPending || cancelar.isPending}
            alPresionar={() => {
              crear.reset();
              setConflicto(null);
            }}
            testID="boton-elegir-otro"
          />
          {totalConflicto > 0 ? (
            <Boton
              etiqueta={t.cancelarConflicto(totalConflicto)}
              tipo="peligro"
              cargando={crear.isPending}
              deshabilitado={!enLinea}
              alPresionar={abrirHoja}
              testID="boton-cancelar-conflicto"
            />
          ) : null}
        </View>
      ) : (
        <BarraInferior
          etiqueta={etiquetaBarra}
          estiloEtiqueta="bloque"
          valor={valorBarra}
          varianteValor="marca"
          valorAtenuado={valorBarraAtenuado}
          nota={
            <>
              {mensajeErrorFormulario ? (
                <Aviso mensaje={mensajeErrorFormulario} testID="error-bloqueo" />
              ) : null}
              <NotaSinConexion />
            </>
          }
          testID="barra-inferior-bloquear"
        >
          <Boton
            etiqueta={etiquetaBoton}
            etiquetaAccesible={etiquetaAccesibleBoton}
            cargando={crear.isPending}
            deshabilitado={guardarDeshabilitado}
            alPresionar={() => {
              if (hayConflictoDiaCargado) abrirConflictoDiaCargado();
              else if (hayConflictoVariosCargado) abrirConflictoVariosCargado();
              else void enviar();
            }}
            testID="boton-guardar-bloqueo"
          />
        </BarraInferior>
      )}

      <HojaSelectorHora
        visible={selectorAbierto !== null}
        titulo={selectorAbierto === 'hasta' ? t.elegirHasta : t.elegirDesde}
        grupos={selectorAbierto === 'hasta' ? gruposHasta : gruposDesde}
        valorActual={selectorAbierto === 'hasta' ? hasta : desde}
        alElegir={(hora) => {
          if (selectorAbierto === 'hasta') seleccionarHasta(hora);
          else seleccionarDesde(hora);
        }}
        alCerrar={() => setSelectorAbierto(null)}
      />

      <HojaCancelarCitas
        visible={hojaAbierta}
        titulo={t.hojaConflicto.titulo(totalConflicto)}
        texto={t.hojaConflicto.texto(totalConflicto)}
        pistaMotivo={t.hojaConflicto.pistaMotivo(totalConflicto)}
        ayudaMotivo={t.hojaConflicto.ayudaMotivo(totalConflicto)}
        confirmar={t.hojaConflicto.confirmar(totalConflicto)}
        mantener={t.hojaConflicto.mantener(totalConflicto)}
        enviando={cancelar.isPending}
        progreso={progresoCancelar}
        errorMotivo={errorHoja?.motivo}
        error={errorHoja?.aviso}
        alConfirmar={cancelarYBloquear}
        alCerrar={cerrarHoja}
        testID="hoja-cancelar-conflicto"
      />
    </View>
  );
}

// Vista de conflicto (D-42, D-113, T10.137, T10.138): toma cliente, servicio y marca de los datos
// ya cargados (sin volver a pedir la agenda) y agrupa por fecha local en bloqueos de varios días.
function VistaConflicto({
  citasAgenda,
  conflicto,
  zona,
}: {
  citasAgenda: readonly CitaAgenda[];
  conflicto: Conflicto;
  zona: string;
}) {
  const { colores } = useTema();
  const { fechaEtiqueta, rangoEtiqueta, agruparPorDia, citas } = conflicto;

  const renderFila = (cita: CitaConflicto) => {
    const completa = citasAgenda.find((elemento) => elemento.id === cita.id);
    const minutos = duracionMinutos(cita);
    const nombre = completa
      ? nombreCorto(completa.cliente.nombre, textos.agenda.cliente)
      : t.citaSinDatos;
    const servicio = completa ? completa.servicio.nombre : t.duracion(minutos);
    return (
      <View
        key={cita.id}
        style={[
          estilosFilaCita.fila,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID={`cita-conflicto-${cita.id}`}
      >
        <ContenidoFilaCita
          hora={horaLocal(cita.iniciaEn, zona)}
          duracionTexto={textos.agenda.lista.duracionCorta(minutos)}
          nombre={nombre}
          servicio={servicio}
          marca={completa?.marcaCliente ?? null}
        />
      </View>
    );
  };

  const grupos = useMemo(() => {
    if (!agruparPorDia) return null;
    const ordenadas = [...citas].sort((a, b) => Date.parse(a.iniciaEn) - Date.parse(b.iniciaEn));
    const mapa = new Map<string, CitaConflicto[]>();
    for (const cita of ordenadas) {
      const fecha = fechaLocal(new Date(cita.iniciaEn), zona);
      const lista = mapa.get(fecha);
      if (lista) lista.push(cita);
      else mapa.set(fecha, [cita]);
    }
    return Array.from(mapa, ([fecha, citasFecha]) => ({ fecha, citas: citasFecha }));
  }, [agruparPorDia, citas, zona]);

  return (
    <Entrada indice={1}>
      <View style={estilos.formulario} testID="conflicto-bloqueo">
        <View
          style={[
            estilos.resumenConflicto,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
        >
          <View style={estilos.datoConflicto}>
            <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
              {agruparPorDia ? t.fechas : t.fecha}
            </Text>
            <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
              {fechaEtiqueta}
            </Text>
          </View>
          <View style={estilos.datoConflicto}>
            <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
              {t.rango}
            </Text>
            <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
              {rangoEtiqueta}
            </Text>
          </View>
        </View>

        <Aviso mensaje={t.conflicto(citas.length)} tipo="espera" testID="aviso-conflicto" />

        {grupos ? (
          <View style={estilos.gruposConflicto}>
            {grupos.map((grupo) => (
              <View
                key={grupo.fecha}
                style={estilos.grupoConflicto}
                testID={`grupo-conflicto-${grupo.fecha}`}
              >
                <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                  {fechaCorta(grupo.fecha)}
                </Text>
                <View style={estilos.listaConflicto}>{grupo.citas.map(renderFila)}</View>
              </View>
            ))}
          </View>
        ) : (
          <View style={estilos.listaConflicto}>{citas.map(renderFila)}</View>
        )}
      </View>
    </Entrada>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: {
    flexGrow: 1,
    gap: espacios.espacio5,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
  },
  formulario: { gap: espacios.espacio4 },
  bloqueModo: { gap: espacios.espacio2 },
  bloqueVarios: { gap: espacios.espacio3 },
  campo: { gap: espacios.espacioIcono },
  bloqueHoras: { gap: espacios.espacio3 },
  tarjetaPrincipal: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  encabezadoDiaCompleto: { gap: 2 },
  filaResumenVarios: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  ladoResumenVarios: { flex: 1, gap: 2 },
  ladoDerechoVarios: { alignItems: 'flex-end' },
  centroResumenVarios: { alignItems: 'center', gap: 2, minWidth: 52 },
  chipsDuracion: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
  chipDuracion: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: ALTO_CHIP_DURACION,
    paddingHorizontal: espacios.espacio3,
  },
  deshabilitado: { opacity: 0.45 },
  bloqueFranja: { gap: espacios.espacio2 },
  marcasHora: {
    height: tipografia.ayuda.lineHeight,
    position: 'relative',
    width: '100%',
  },
  marcaHora: {
    fontVariant: ['tabular-nums'],
    position: 'absolute',
    top: 0,
  },
  marcaInicio: { left: 0 },
  marcaFin: { right: 0 },
  marcaMedia: { textAlign: 'center', width: ANCHO_MARCA_HORA },
  leyenda: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio3,
  },
  itemLeyenda: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  puntoLeyenda: {
    borderRadius: radios.radioTotal,
    height: TAMANO_PUNTO_LEYENDA,
    width: TAMANO_PUNTO_LEYENDA,
  },
  vecinos: {
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingTop: espacios.espacio1,
  },
  vecino: { flex: 1, gap: 2 },
  dias: { gap: espacios.espacio2 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoNota: { flex: 1 },
  seccionBloqueos: { gap: espacios.espacio3, paddingTop: espacios.espacio2 },
  resumenConflicto: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  datoConflicto: { flex: 1, gap: 2 },
  gruposConflicto: { gap: espacios.espacio4 },
  grupoConflicto: { gap: espacios.espacio2 },
  listaConflicto: { gap: espacios.espacio2 },
  pieConflicto: {
    borderTopWidth: 1,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
});
