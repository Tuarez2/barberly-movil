// Bloquear horario del barbero (D-42, D-80, D-100, D-113, T10.137; AGE-08, AGE-09, RN-26,
// HU-AGE-03). POST /barberias/:id/bloqueos por horas (ParHoras + HojaSelectorHora + chips de
// duración + FranjaDia + vecinos) o día completo («Lo que queda de hoy» para hoy, respetando citas
// en curso). Debajo lista los próximos bloqueos (ListaBloqueos). Con citas en conflicto (ya cargadas
// o por HORARIO_OCUPADO 409) muestra VistaConflicto compartiendo la fila visual de AgendaLista.
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import {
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
  citasEnConflicto,
  citasQueCruzanRango,
  citasVecinasRango,
  cuerpoBloqueo,
  DIAS_PARA_BLOQUEAR,
  enBloque,
  esHoraValida,
  estadoDiaTiraBloqueo,
  fechaCorta,
  type FormularioBloqueo,
  hastaParaDuracion,
  horaDesdeOcupadaPorCitas,
  horaHastaDeshabilitada,
  horaHastaSugerida,
  horasDesdeDisponibles,
  horasHastaJornada,
  marcasHoraBloqueo,
  type ModoBloqueo,
  ordenarTramosBloqueo,
  rangoBloqueoAEnviar,
  rangoInicialBloqueo,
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
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { type CitaAgenda, MAXIMO_MOTIVO_BLOQUEO } from '@/api/contrato';
import { useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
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
import { horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.bloqueos;
const TAMANO_NOTA = 14;
const TAMANO_PUNTO_LEYENDA = 8;
const ALTO_ESQUELETO_TARJETA = 180;
const ALTO_CHIP_DURACION = 44;
const ANCHO_MARCA_HORA = 44;
// Un hueco de Hoy puede abrir una fecha más lejana que la lista por defecto; tope de un mes (API: 31 días).
const DIAS_MAXIMOS = 31;
// Rechazos de cancelar que dicen que la cita ya cambió (cancelada, empezada o inexistente): el
// reintento del bloqueo dirá si todavía choca.
const CODIGOS_CITA_CAMBIO = new Set(['NO_ENCONTRADO', 'TRANSICION_INVALIDA']);

const DURACIONES_RAPIDAS = [
  { clave: '30', valor: 30 as const, etiqueta: t.duraciones.min30 },
  { clave: '60', valor: 60 as const, etiqueta: t.duraciones.h1 },
  { clave: '120', valor: 120 as const, etiqueta: t.duraciones.h2 },
  { clave: 'cierre', valor: 'cierre' as const, etiqueta: t.duraciones.cierre },
] as const;

const esquemaFormulario = z
  .object({
    modo: z.enum(['rango', 'dia']),
    fecha: z.string(),
    desde: z.string().trim(),
    hasta: z.string().trim(),
    motivo: z.string().max(MAXIMO_MOTIVO_BLOQUEO, t.errores.motivo),
  })
  .superRefine((valores, contexto) => {
    if (valores.modo === 'dia') return;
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
  rangoEtiqueta: string;
  citas: CitaConflicto[];
}

export default function Bloquear() {
  const { activa, puedeEditarHorario } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa) return <PantallaCarga />;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <FormularioBloquear
          barberiaId={activa.barberia.id}
          barberoId={activa.barberoId}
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
  puedeEditarHorario,
  zona,
}: {
  barberiaId: string;
  barberoId: string | null;
  puedeEditarHorario: boolean;
  zona: string;
}) {
  const router = useRouter();
  const { modo: modoTema, colores } = useTema();
  const seleccionTema = coloresDeSeleccion(modoTema, colores);
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string; desde?: string; hasta?: string }>();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const rutaTraeFecha = esFechaValida(parametros.fecha) && parametros.fecha >= hoy;
  const fechaInicial = rutaTraeFecha ? parametros.fecha! : hoy;
  const crear = useCrearBloqueo(barberiaId);
  const [conflicto, setConflicto] = useState<Conflicto | null>(null);
  const [avisoEnvio, setAvisoEnvio] = useState<string | null>(null);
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
      motivo: '',
    },
  });

  const modo = useWatch({ control, name: 'modo' });
  const fechaSeleccionada = useWatch({ control, name: 'fecha' });
  const desde = useWatch({ control, name: 'desde' });
  const hasta = useWatch({ control, name: 'hasta' });

  // Una sola consulta para toda la tira (máx. 31 días), sin persistir en caché de disco.
  const agendaRango = useAgenda(
    barberiaId,
    { desde: desdeRango, hasta: hastaRango },
    { otraSemana: true },
  );
  const horarios = useHorariosBarbero(barberiaId);
  const barberia = useQuery({
    queryKey: claveBarberia(barberiaId),
    queryFn: () => obtenerBarberia(barberiaId),
    retry: false,
  });
  const requiereAprobacion = Boolean(
    barberia.data?.reglas &&
    'modoBloqueos' in barberia.data.reglas &&
    barberia.data.reglas.modoBloqueos === 'APROBAR',
  );

  const diasCargados = useMemo(() => agendaRango.data?.dias ?? [], [agendaRango.data?.dias]);
  const mapaDias = useMemo(
    () => new Map(diasCargados.map((elemento) => [elemento.fecha, elemento])),
    [diasCargados],
  );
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
  const jornada = dia?.jornada ?? null;
  const esHoy = fechaSeleccionada === hoy;
  const ahoraMinutos = minutosDeHora(horaLocal(ahora.toISOString(), zona));

  const sinConexionSinDatos =
    (agendaRango.isPending && agendaRango.fetchStatus === 'paused') ||
    (!enLinea && !agendaRango.data);
  const cargandoRango = agendaRango.isPending && agendaRango.fetchStatus !== 'paused';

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
        zona,
      }),
    [fechaSeleccionada, hoy, ahora, jornada, citasDia, zona],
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
      (hora) => !horaDesdeOcupadaPorCitas(hora, citasDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, fechaSeleccionada, hoy, ahora, zona, citasDia]);

  const gruposHasta = useMemo(() => {
    if (!jornada || !desde) return [];
    const validas = horasHastaJornada(jornada).filter(
      (hora) => !horaHastaDeshabilitada(hora, desde, citasDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, desde, citasDia, fechaSeleccionada, zona]);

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

  const bloquear = (formulario: FormularioBloqueo, citasRecienCanceladas: string[] = []) => {
    const instanteActual = new Date();
    const hoyActual = hoyLocal(instanteActual, zona);
    const diaObjetivo = mapaDias.get(formulario.fecha);
    const citasRestantes = (diaObjetivo?.citas ?? []).filter(
      (cita) => !citasRecienCanceladas.includes(cita.id),
    );

    const rango =
      formulario.modo === 'rango'
        ? rangoBloqueoAEnviar(formulario, zona)
        : rangoBloqueoAEnviar(formulario, zona, {
            hoy: hoyActual,
            ahora: instanteActual,
            jornada: diaObjetivo?.jornada ?? null,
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
    } else if (!rango) {
      haptica.error();
      crear.reset();
      setConflicto(null);
      setAvisoEnvio(t.jornadaTerminada);
      return;
    }

    const rangoEtiqueta =
      formulario.modo === 'rango'
        ? t.rangoValor(formulario.desde, formulario.hasta)
        : formulario.fecha === hoyActual && rango.desde && rango.hasta
          ? t.rangoBarra(rango.desde, rango.hasta)
          : t.diaCompleto;

    setAvisoEnvio(null);
    crear.mutate(cuerpoBloqueo(formulario, zona, rango), {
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
        setConflicto(citas ? { formulario, rangoEtiqueta, citas } : null);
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
      rangoEtiqueta:
        esHoy && tramoRestanteHoy
          ? t.rangoBarra(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.diaCompleto,
      citas: citasConflictoDia.map((cita) => ({
        id: cita.id,
        iniciaEn: cita.iniciaEn,
        terminaEn: cita.terminaEn,
      })),
    });
  };

  const abrirHoja = () => {
    cancelar.reset();
    setErrorHoja(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!cancelar.isPending) setHojaAbierta(false);
  };

  // Cancela todas las citas en conflicto con el mismo motivo y, si ya no queda ninguna pendiente,
  // vuelve a intentar el bloqueo recalculando el inicio de «Lo que queda de hoy» si aplica.
  const cancelarYBloquear = (motivo: string) => {
    if (!conflicto || enviando.current) return;
    enviando.current = true;
    setErrorHoja(null);
    cancelar.mutate(
      { ids: conflicto.citas.map((cita) => cita.id), barberiaId, motivo },
      {
        onSettled: () => {
          enviando.current = false;
        },
        onSuccess: ({ canceladas, fallo }) => {
          const restantes = conflicto.citas.filter((cita) => !canceladas.includes(cita.id));
          if (
            fallo &&
            !(fallo.error instanceof ErrorApi && CODIGOS_CITA_CAMBIO.has(fallo.error.codigo))
          ) {
            haptica.error();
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
    if (!hasta || horaHastaDeshabilitada(hasta, hora, citasDia, fechaSeleccionada, zona)) {
      const nuevaHasta = jornada
        ? horaHastaSugerida(hora, jornada, citasDia, fechaSeleccionada, zona)
        : '';
      setValue('hasta', nuevaHasta, { shouldValidate: false });
    }
  };

  const seleccionarHasta = (hora: string) => {
    setAvisoEnvio(null);
    crear.reset();
    setValue('hasta', hora, { shouldValidate: true });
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
                maxFontSizeMultiplier={1.15}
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

    const cierreDestino = hastaParaDuracion(
      desde,
      'cierre',
      jornada,
      citasDia,
      fechaSeleccionada,
      zona,
    );
    const cierreDeshabilitadoConCitas =
      Boolean(desde) &&
      cierreDestino === null &&
      desde < jornada.fin &&
      citasDia.some((cita) => cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA');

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
        {cierreDeshabilitadoConCitas ? (
          <Text
            style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            testID="motivo-cierre-deshabilitado"
          >
            {t.cierreConCitas}
          </Text>
        ) : null}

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
        ) : null}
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

  const valorBarra =
    modo === 'dia'
      ? esHoy
        ? tramoRestanteHoy
          ? t.rangoBarra(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.sinHora
        : t.diaCompleto
      : rangoCompleto
        ? t.rangoBarra(desde, hasta)
        : t.sinHora;

  const valorBarraAtenuado = valorBarra === t.sinHora;

  const etiquetaBoton = hayConflictoDiaCargado
    ? t.verCitas
    : requiereAprobacion
      ? t.solicitarCorto
      : t.bloquearCorto;

  const etiquetaAccesibleBoton = hayConflictoDiaCargado
    ? t.verCitas
    : modo === 'rango' && rangoCompleto
      ? requiereAprobacion
        ? t.solicitarRango(desde, hasta)
        : t.guardarRango(desde, hasta)
      : modo === 'dia' && esHoy && tramoRestanteHoy
        ? requiereAprobacion
          ? t.solicitarRango(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
          : t.guardarRango(tramoRestanteHoy.desde, tramoRestanteHoy.hasta)
        : requiereAprobacion
          ? t.solicitar
          : t.guardar;

  const guardarDeshabilitado = hayConflictoDiaCargado
    ? false
    : !enLinea ||
      sinDatosDia ||
      sinJornada ||
      (modo === 'rango' && (jornadaTerminadaRango || !rangoCompleto)) ||
      (modo === 'dia' && (!puedeEditarHorario || jornadaTerminadaDia));

  const mesTira = partesFecha(fechaSeleccionada).mes;

  const mensajeErrorFormulario =
    avisoEnvio ?? (crear.isError ? mensajeDeError(crear.error, t.mensajes) : null);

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
          <VistaConflicto
            citasAgenda={diasCargados.flatMap((elemento) => elemento.citas)}
            conflicto={conflicto}
            zona={zona}
          />
        ) : (
          <Entrada indice={1}>
            <View style={estilos.formulario}>
              <View style={estilos.bloqueModo}>
                <Controller
                  control={control}
                  name="modo"
                  render={({ field }) => (
                    <Segmentado<ModoBloqueo>
                      opciones={[
                        { clave: 'rango', etiqueta: t.modos.rango },
                        {
                          clave: 'dia',
                          etiqueta: t.modos.dia,
                          deshabilitada: !puedeEditarHorario,
                        },
                      ]}
                      activa={field.value}
                      alElegir={(nuevoModo) => {
                        setAvisoEnvio(null);
                        crear.reset();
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

              {modo === 'rango' ? renderHorasRango() : renderDiaCompleto()}

              <Controller
                control={control}
                name="motivo"
                render={({ field, fieldState }) => (
                  <CampoTexto
                    etiqueta={t.motivo}
                    placeholder={modo === 'dia' ? t.placeholderMotivoDia : t.placeholderMotivo}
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
                  {requiereAprobacion ? t.notaPendiente : modo === 'dia' ? t.notaDia : t.nota}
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
          etiqueta={fechaCorta(fechaSeleccionada)}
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
        errorMotivo={errorHoja?.motivo}
        error={errorHoja?.aviso}
        alConfirmar={cancelarYBloquear}
        alCerrar={cerrarHoja}
        testID="hoja-cancelar-conflicto"
      />
    </View>
  );
}

// Vista de conflicto (D-42, D-113, T10.137): toma cliente, servicio y marca del rango ya cargado
// (sin volver a pedir la agenda) y reutiliza la pieza visual de fila de AgendaLista.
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
  const { formulario, rangoEtiqueta, citas } = conflicto;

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
              {t.fecha}
            </Text>
            <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
              {fechaCorta(formulario.fecha)}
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

        <View style={estilos.listaConflicto}>
          {citas.map((cita) => {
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
          })}
        </View>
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
  campo: { gap: espacios.espacioIcono },
  bloqueHoras: { gap: espacios.espacio3 },
  tarjetaPrincipal: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  encabezadoDiaCompleto: { gap: 2 },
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
  listaConflicto: { gap: espacios.espacio2 },
  pieConflicto: {
    borderTopWidth: 1,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
});
