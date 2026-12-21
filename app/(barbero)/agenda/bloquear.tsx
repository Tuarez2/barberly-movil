// Bloquear horario del barbero (App 2.0: 78:1200, día completo 78:1246 y conflicto 78:1277; T4.8;
// AGE-08, AGE-09, RN-26, HU-AGE-03, D-42). POST /barberias/:id/bloqueos con un rango del día
// elegido mediante tarjeta Desde -> Hasta + HojaInferior de horas/minutos, chips de duración rápida
// y barra visual del día, o el día completo. Debajo lista los próximos bloqueos con Quitar. Si hay
// citas en el rango (HORARIO_OCUPADO), se listan las de `detalles` y se pide resolverlas antes.
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { duracionMinutos, esFechaValida, hoyLocal, useAgenda, useAhora } from '@/agenda/agenda';
import { BarraDiaBloqueo } from '@/agenda/barra-dia-bloqueo';
import {
  agruparHorasValidas,
  type CitaConflicto,
  citasEnConflicto,
  cuerpoBloqueo,
  DIAS_PARA_BLOQUEAR,
  enBloque,
  esHoraValida,
  fechaCorta,
  type FormularioBloqueo,
  hastaParaDuracion,
  horaDesdeOcupadaPorCitas,
  horaHastaDeshabilitada,
  horaHastaSugerida,
  horasDesdeJornada,
  horasHastaJornada,
  type ModoBloqueo,
  rangoInicialBloqueo,
  useCrearBloqueo,
} from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { HojaSelectorHora } from '@/agenda/hoja-selector-hora';
import { ListaBloqueos } from '@/agenda/lista-bloqueos';
import { claveBarberia, obtenerBarberia } from '@/api/barberias';
import { useCancelarCitasPersonal } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { MAXIMO_MOTIVO_BLOQUEO } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaDato } from '@/componentes/fila-dato';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaCancelarCitas } from '@/componentes/hoja-cancelar-citas';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { Segmentado } from '@/componentes/segmentado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.bloqueos;
const TAMANO_NOTA = 14;
const ANCHO_HORA = 64;
const ALTO_ESQUELETO_TARJETA = 84;
const ALTO_CHIP_DURACION = 44;
// Un hueco de Hoy puede abrir una fecha más lejana que la lista por defecto; tope de un mes.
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
  citas: CitaConflicto[];
}

export default function Bloquear() {
  const { activa } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa) return <PantallaCarga />;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <FormularioBloquear
          barberiaId={activa.barberia.id}
          barberoId={activa.barberoId}
          zona={zona}
        />
      )}
    </ConZona>
  );
}

function FormularioBloquear({
  barberiaId,
  barberoId,
  zona,
}: {
  barberiaId: string;
  barberoId: string | null;
  zona: string;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string; desde?: string; hasta?: string }>();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const fechaInicial =
    esFechaValida(parametros.fecha) && parametros.fecha >= hoy ? parametros.fecha : hoy;
  const crear = useCrearBloqueo(barberiaId);
  const [conflicto, setConflicto] = useState<Conflicto | null>(null);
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

  const dias = useMemo(() => {
    const lista: string[] = [];
    for (let indice = 0; indice < DIAS_MAXIMOS; indice += 1) {
      const fecha = sumarDias(hoy, indice);
      if (indice >= DIAS_PARA_BLOQUEAR && fecha > fechaInicial) break;
      lista.push(fecha);
    }
    return lista;
  }, [hoy, fechaInicial]);

  const {
    control,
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

  const agendaDia = useAgenda(barberiaId, { fecha: fechaSeleccionada });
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
  const dia = agendaDia.data?.dias.find((elemento) => elemento.fecha === fechaSeleccionada);
  const citasDia = useMemo(() => dia?.citas ?? [], [dia?.citas]);
  const jornada = dia?.jornada ?? null;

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
    const validas = horasDesdeJornada(jornada).filter(
      (hora) => !horaDesdeOcupadaPorCitas(hora, citasDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, citasDia, fechaSeleccionada, zona]);

  const gruposHasta = useMemo(() => {
    if (!jornada || !desde) return [];
    const validas = horasHastaJornada(jornada).filter(
      (hora) => !horaHastaDeshabilitada(hora, desde, citasDia, fechaSeleccionada, zona),
    );
    return agruparHorasValidas(validas);
  }, [jornada, desde, citasDia, fechaSeleccionada, zona]);

  const bloquear = (formulario: FormularioBloqueo) => {
    crear.mutate(cuerpoBloqueo(formulario, zona), {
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
        // Tras cancelar, un nuevo HORARIO_OCUPADO actualiza la lista; otro error vuelve al formulario.
        setConflicto(citas ? { formulario, citas } : null);
      },
    });
  };

  const enviar = handleSubmit(bloquear);

  const abrirHoja = () => {
    cancelar.reset();
    setErrorHoja(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!cancelar.isPending) setHojaAbierta(false);
  };

  // Cancela todas las citas en conflicto con el mismo motivo y, si ya no queda ninguna pendiente,
  // vuelve a intentar el bloqueo.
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
          bloquear(conflicto.formulario);
        },
      },
    );
  };

  const seleccionarFecha = (fecha: string) => {
    if (fecha === fechaSeleccionada) return;
    fechaPreseleccionadaRef.current = null;
    setSelectorAbierto(null);
    setValue('fecha', fecha);
    setValue('desde', '');
    setValue('hasta', '');
  };

  const seleccionarDesde = (hora: string) => {
    setValue('desde', hora, { shouldValidate: true });
    if (!hasta || horaHastaDeshabilitada(hasta, hora, citasDia, fechaSeleccionada, zona)) {
      const nuevaHasta = jornada
        ? horaHastaSugerida(hora, jornada, citasDia, fechaSeleccionada, zona)
        : '';
      setValue('hasta', nuevaHasta, { shouldValidate: false });
    }
  };

  const seleccionarHasta = (hora: string) => {
    setValue('hasta', hora, { shouldValidate: true });
  };

  const jornadaTerminadaSinRango =
    dia !== undefined && jornada !== null && sugerenciaInicial.jornadaTerminada && !desde && !hasta;

  const renderHorasRango = () => {
    if (agendaDia.isPending) {
      return (
        <View
          accessibilityLabel={t.cargandoHoras}
          accessibilityRole="progressbar"
          style={estilos.bloqueHoras}
          testID="esqueleto-horas-bloqueo"
        >
          <Esqueleto alto={ALTO_ESQUELETO_TARJETA} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_CHIP_DURACION} radio={radios.radioHora} />
        </View>
      );
    }
    if (agendaDia.isError && !dia) {
      return (
        <View style={estilos.campo} testID="error-horas-bloqueo">
          <Aviso mensaje={mensajeDeError(agendaDia.error)} />
          <Boton
            etiqueta={textos.agenda.reintentar}
            tipo="secundario"
            cargando={agendaDia.isFetching}
            alPresionar={() => void agendaDia.refetch()}
            testID="boton-reintentar-horas"
          />
        </View>
      );
    }
    if (!jornada) {
      return (
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID="sin-jornada-bloquear"
        >
          {t.sinJornada}
        </Text>
      );
    }
    if (jornadaTerminadaSinRango) {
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

    return (
      <View style={estilos.bloqueHoras} testID="selector-rango">
        <View
          style={[
            estilos.tarjetaRango,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.etiquetaDesde(desde || t.sinElegir)}
            onPress={() => {
              haptica.toque();
              setSelectorAbierto('desde');
            }}
            style={({ pressed }) => [
              estilos.campoHora,
              {
                backgroundColor: pressed ? colores.colorSuperficie : colores.colorFondo,
                borderColor: colores.colorBorde,
              },
            ]}
            testID="campo-desde"
          >
            <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
              {t.desde}
            </Text>
            <View style={estilos.filaValorHora}>
              <Text
                style={[
                  tipografia.cifra,
                  { color: desde ? colores.colorTinta : colores.colorTextoSecundario },
                ]}
                testID="valor-desde"
              >
                {desde || t.sinHora}
              </Text>
              <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={16} />
            </View>
          </Pressable>

          <View style={estilos.flechaRango}>
            <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={20} />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.etiquetaHasta(hasta || t.sinElegir)}
            accessibilityState={{ disabled: !desde }}
            disabled={!desde}
            onPress={() => {
              haptica.toque();
              setSelectorAbierto('hasta');
            }}
            style={({ pressed }) => [
              estilos.campoHora,
              {
                backgroundColor: pressed ? colores.colorSuperficie : colores.colorFondo,
                borderColor: colores.colorBorde,
              },
              !desde && estilos.deshabilitado,
            ]}
            testID="campo-hasta"
          >
            <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
              {t.hasta}
            </Text>
            <View style={estilos.filaValorHora}>
              <Text
                style={[
                  tipografia.cifra,
                  { color: hasta ? colores.colorTinta : colores.colorTextoSecundario },
                ]}
                testID="valor-hasta"
              >
                {hasta || t.sinHora}
              </Text>
              <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={16} />
            </View>
          </Pressable>
        </View>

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
                    backgroundColor: seleccionado ? colores.colorPrimario : colores.colorSuperficie,
                    borderColor: seleccionado ? colores.colorPrimario : colores.colorBorde,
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
                        ? colores.colorSobrePrimario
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

        <BarraDiaBloqueo
          jornada={jornada}
          citas={citasDia}
          fecha={fechaSeleccionada}
          zona={zona}
          desde={desde}
          hasta={hasta}
        />
      </View>
    );
  };

  const totalConflicto = conflicto?.citas.length ?? 0;
  const sinJornadaEnRango = modo === 'rango' && dia !== undefined && jornada === null;
  const rangoCompleto =
    esHoraValida(desde) &&
    esHoraValida(hasta) &&
    enBloque(desde) &&
    enBloque(hasta) &&
    hasta > desde;
  const etiquetaGuardar =
    modo === 'rango' && rangoCompleto
      ? requiereAprobacion
        ? t.solicitarRango(desde, hasta)
        : t.guardarRango(desde, hasta)
      : requiereAprobacion
        ? t.solicitar
        : t.guardar;
  const guardarDeshabilitado =
    !enLinea ||
    (modo === 'rango' && (sinJornadaEnRango || jornadaTerminadaSinRango || !rangoCompleto));

  const pie = conflicto ? (
    <>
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
    </>
  ) : (
    <>
      <NotaSinConexion />
      <Boton
        etiqueta={etiquetaGuardar}
        cargando={crear.isPending}
        deshabilitado={guardarDeshabilitado}
        alPresionar={() => void enviar()}
        testID="boton-guardar-bloqueo"
      />
    </>
  );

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
          <VistaConflicto barberiaId={barberiaId} conflicto={conflicto} zona={zona} />
        ) : (
          <Entrada indice={1}>
            <View style={estilos.formulario}>
              <Controller
                control={control}
                name="modo"
                render={({ field }) => (
                  <Segmentado<ModoBloqueo>
                    opciones={[
                      { clave: 'rango', etiqueta: t.modos.rango },
                      { clave: 'dia', etiqueta: t.modos.dia },
                    ]}
                    activa={field.value}
                    alElegir={field.onChange}
                    testID="pestanas-modo"
                  />
                )}
              />
              <Controller
                control={control}
                name="fecha"
                render={({ field }) => (
                  <View style={estilos.campo}>
                    <Text style={[tipografia.etiqueta, { color: colores.colorTinta }]}>
                      {t.fecha}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={estilos.dias}
                      testID="lista-dias"
                    >
                      {dias.map((fecha) => {
                        const partes = partesFecha(fecha);
                        return (
                          <DiaCalendario
                            key={fecha}
                            diaSemana={partes.diaSemana}
                            dia={partes.dia}
                            etiqueta={t.etiquetaFecha(fechaCorta(fecha))}
                            seleccionado={field.value === fecha}
                            disponible
                            alPresionar={() => seleccionarFecha(fecha)}
                            testID={`dia-${fecha}`}
                          />
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              />
              {modo === 'rango' ? renderHorasRango() : null}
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
                  {requiereAprobacion ? t.notaPendiente : t.nota}
                </Text>
              </View>
              {crear.isError ? (
                <Aviso mensaje={mensajeDeError(crear.error, t.mensajes)} testID="error-bloqueo" />
              ) : null}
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
      <View
        style={[
          estilos.pie,
          { paddingBottom: margenes.bottom + espacios.espacio4, gap: espacios.espacio3 },
        ]}
      >
        {pie}
      </View>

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

// 78:1277: las citas de `detalles` (solo id y horas, D-42) con el cliente y el servicio de la agenda
// de ese día cuando están.
function VistaConflicto({
  barberiaId,
  conflicto,
  zona,
}: {
  barberiaId: string;
  conflicto: Conflicto;
  zona: string;
}) {
  const { colores } = useTema();
  const { formulario, citas } = conflicto;
  const agenda = useAgenda(barberiaId, { fecha: formulario.fecha });
  const citasAgenda = agenda.data?.dias.flatMap((dia) => dia.citas) ?? [];
  const rango =
    formulario.modo === 'dia' ? t.diaCompleto : t.rangoValor(formulario.desde, formulario.hasta);

  return (
    <Entrada indice={1}>
      <View style={estilos.formulario} testID="conflicto-bloqueo">
        <Aviso mensaje={t.conflicto(citas.length)} tipo="espera" testID="aviso-conflicto" />
        <View style={[estilos.resumen, { backgroundColor: colores.colorSuperficie }]}>
          <FilaDato etiqueta={t.fecha} valor={fechaCorta(formulario.fecha)} />
          <FilaDato etiqueta={t.rango} valor={rango} />
        </View>
        {citas.map((cita) => {
          const completa = citasAgenda.find((elemento) => elemento.id === cita.id);
          const minutos = duracionMinutos(cita);
          const detalle = completa
            ? textos.agenda.servicio(completa.servicio.nombre, minutos)
            : t.duracion(minutos);
          return (
            <View
              key={cita.id}
              style={[estilos.cita, { backgroundColor: colores.colorSuperficie }]}
              testID={`cita-conflicto-${cita.id}`}
            >
              <View style={[estilos.horaCita, { backgroundColor: colores.colorFondo }]}>
                <Text style={[tipografia.hora, { color: colores.colorAcentoTexto }]}>
                  {horaLocal(cita.iniciaEn, zona)}
                </Text>
              </View>
              <View style={estilos.textoCita}>
                <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                  {completa?.cliente.nombre ?? t.citaSinDatos}
                </Text>
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {detalle}
                </Text>
              </View>
            </View>
          );
        })}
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
  campo: { gap: espacios.espacioIcono },
  bloqueHoras: { gap: espacios.espacio3 },
  tarjetaRango: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio2,
  },
  campoHora: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    flex: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minHeight: 68,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  filaValorHora: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
  },
  flechaRango: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio1,
  },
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
    paddingHorizontal: espacios.espacio4,
  },
  deshabilitado: { opacity: 0.45 },
  dias: { gap: espacios.espacio2 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoNota: { flex: 1 },
  seccionBloqueos: { gap: espacios.espacio3, paddingTop: espacios.espacio2 },
  resumen: {
    borderRadius: radios.radioTarjeta,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  cita: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio1,
  },
  horaCita: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    justifyContent: 'center',
    paddingVertical: espacios.espacio3,
    width: ANCHO_HORA,
  },
  textoCita: { flex: 1, gap: 2 },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
