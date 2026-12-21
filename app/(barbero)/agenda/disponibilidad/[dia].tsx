// Editar mi día del barbero (D-113, T10.139; ADM-06, RN-05, RN-10, RN-24, D-31, D-44, D-105).
// Tarjeta superior con referencia del horario de la barbería y FranjaDia en vivo (16 px), tarjetas
// «Trabajo este día» y «Pausa o almuerzo» con ParHoras + HojaSelectorHora filtrada a horas válidas,
// confirmación con HojaConfirmar si otros días quedaron fuera del horario general y BarraInferior.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { horaDeMinutos, minutosDeHora } from '@/agenda/agenda';
import { agruparHorasValidas, marcasHoraBloqueo } from '@/agenda/bloqueos';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { HojaSelectorHora } from '@/agenda/hoja-selector-hora';
import {
  type AjusteOtroDia,
  ajustarPausaTrasCambioJornada,
  aplicarAjustesOtrosDias,
  detectarAjustesOtrosDias,
  type Dia,
  diaDe,
  diaPorSlug,
  ejeEdicionDia,
  esDiaFueraDelGeneral,
  esHoraDiaValida,
  esquemaFormularioDia,
  formatearHorasNetas,
  horarioConDia,
  horarioDeBarbero,
  horarioGeneral,
  horasEntradaValidas,
  horasFinPausaValidas,
  horasInicioPausaValidas,
  horasSalidaValidas,
  marcarErroresDia,
  mensajeFueraDeHorario,
  minutosNetosFormulario,
  sugerirPausaEnJornada,
  tramosEdicionDia,
  type ValoresDia,
  valoresDia,
} from '@/agenda/horarios';
import { useEnLinea } from '@/api/conexion';
import type { DiaHorario } from '@/api/contrato';
import { useGuardarHorarioBarbero, useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { FranjaDia } from '@/componentes/franja-dia';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { ParHoras } from '@/componentes/par-horas';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.editarMiDia;
const TAMANO_ICONO_REFERENCIA = 15;
const TAMANO_PUNTO_LEYENDA = 8;
const ALTO_ESQUELETO = 104;
const ALTO_FRANJA_EDICION = 16;
const ANCHO_MARCA_HORA = 44;

type CampoHora = 'horaApertura' | 'horaCierre' | 'inicioPausa' | 'finPausa';

interface ConfirmacionAjustes {
  valores: ValoresDia;
  ajustes: AjusteOtroDia[];
}

function describirAjuste(ajuste: AjusteOtroDia): string {
  const th = t.hojaAjustarOtros;
  if (!ajuste.ajustado) return th.noTrabajas(ajuste.dia.nombre);
  if (ajuste.motivo === 'recortadoSinPausa') {
    return th.recortadoSinPausa(
      ajuste.dia.nombre,
      ajuste.ajustado.horaApertura,
      ajuste.ajustado.horaCierre,
    );
  }
  return th.recortado(ajuste.dia.nombre, ajuste.ajustado.horaApertura, ajuste.ajustado.horaCierre);
}

export default function EditarMiDia() {
  const { activa, puedeEditarHorario } = useSesion();
  const { dia: slug } = useLocalSearchParams<{ dia?: string }>();
  const dia = diaPorSlug(typeof slug === 'string' ? slug : undefined);

  if (!activa || !activa.barberoId) return <PantallaCarga />;
  return (
    <ContenidoEditarDia
      barberiaId={activa.barberia.id}
      barberoId={activa.barberoId}
      puedeEditarHorario={puedeEditarHorario}
      dia={dia}
    />
  );
}

function ContenidoEditarDia({
  barberiaId,
  barberoId,
  puedeEditarHorario,
  dia,
}: {
  barberiaId: string;
  barberoId: string;
  puedeEditarHorario: boolean;
  dia: Dia | undefined;
}) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const consulta = useHorariosBarbero(barberiaId, Boolean(dia && puedeEditarHorario));
  const titulo = dia ? t.titulo(dia.nombre) : t.tituloGenerico;

  const envolverEstado = (contenido: React.ReactNode, testID?: string) => (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]} testID={testID}>
      <FondoBarraEstado />
      <ScrollView
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={titulo} />
        {contenido}
      </ScrollView>
    </View>
  );

  if (!dia) {
    return envolverEstado(<Aviso mensaje={t.diaInvalido} testID="dia-invalido" />);
  }

  if (!puedeEditarHorario) {
    return envolverEstado(<Aviso mensaje={t.sinPermiso} testID="aviso-sin-permiso" />);
  }

  const sinConexionSinDatos =
    (consulta.isPending && consulta.fetchStatus === 'paused') || (!enLinea && !consulta.data);
  const cargando = consulta.isPending && consulta.fetchStatus !== 'paused';

  if (sinConexionSinDatos) {
    return envolverEstado(
      <EstadoVacio
        icono="sinConexion"
        titulo={textos.sinConexion.titulo}
        mensaje={textos.sinConexion.mensaje}
        etiquetaAccion={textos.sinConexion.reintentar}
        alAccionar={() => void consulta.refetch()}
        testID="sin-conexion-editar-dia"
      />,
    );
  }

  if (cargando) {
    return envolverEstado(
      <View
        accessibilityLabel={t.cargando}
        accessibilityRole="progressbar"
        style={estilos.lista}
        testID="esqueleto-editar-dia"
      >
        <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
        <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
      </View>,
    );
  }

  if (consulta.isError && !consulta.data) {
    return envolverEstado(
      <View style={estilos.lista}>
        <Aviso mensaje={mensajeDeError(consulta.error)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          cargando={consulta.isFetching}
          alPresionar={() => void consulta.refetch()}
          testID="boton-reintentar"
        />
      </View>,
      'error-editar-dia',
    );
  }

  const datos = consulta.data ?? [];
  const actuales = horarioDeBarbero(datos, barberoId);
  const generales = horarioGeneral(datos);
  const filaGeneral = generales.find((fila) => fila.diaSemana === dia.numero);

  return (
    <FormularioDiaBarbero
      key={`${barberiaId}-${barberoId}-${dia.slug}`}
      barberiaId={barberiaId}
      barberoId={barberoId}
      dia={dia}
      actuales={actuales}
      generales={generales}
      filaGeneral={filaGeneral}
    />
  );
}

function FormularioDiaBarbero({
  barberiaId,
  barberoId,
  dia,
  actuales,
  generales,
  filaGeneral,
}: {
  barberiaId: string;
  barberoId: string;
  dia: Dia;
  actuales: DiaHorario[];
  generales: DiaHorario[];
  filaGeneral: DiaHorario | undefined;
}) {
  const router = useRouter();
  const { modo, colores } = useTema();
  const enLinea = useEnLinea();
  const guardar = useGuardarHorarioBarbero(barberiaId, barberoId);
  const enviando = useRef(false);

  const [selectorAbierto, setSelectorAbierto] = useState<CampoHora | null>(null);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [confirmacionPendiente, setConfirmacionPendiente] = useState<ConfirmacionAjustes | null>(
    null,
  );
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);

  const filaActual = actuales.find((fila) => fila.diaSemana === dia.numero);
  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ValoresDia>({
    resolver: zodResolver(esquemaFormularioDia),
    defaultValues: valoresDia(filaActual, filaGeneral),
  });

  const [abierto, horaApertura, horaCierre, conPausa, inicioPausa, finPausa] = useWatch({
    control,
    name: ['abierto', 'horaApertura', 'horaCierre', 'conPausa', 'inicioPausa', 'finPausa'],
  });

  const valoresActuales: ValoresDia = useMemo(
    () => ({ abierto, horaApertura, horaCierre, conPausa, inicioPausa, finPausa }),
    [abierto, horaApertura, horaCierre, conPausa, inicioPausa, finPausa],
  );

  // Ajuste 1: si las horas guardadas de este día salen del horario general, se conservan tal cual
  // con un aviso y «Guardar horario» deshabilitado hasta que el barbero las ajuste o apague el día.
  const diaFueraDelGeneral =
    filaGeneral !== undefined &&
    esDiaFueraDelGeneral(abierto, horaApertura, horaCierre, filaGeneral);
  const barberiaCerradaEncendido = !filaGeneral && abierto;
  const interruptorBloqueado = !filaGeneral && !abierto;

  const gruposEntrada = useMemo(
    () => agruparHorasValidas(horasEntradaValidas(filaGeneral)),
    [filaGeneral],
  );
  const gruposSalida = useMemo(
    () => agruparHorasValidas(horasSalidaValidas(filaGeneral, horaApertura)),
    [filaGeneral, horaApertura],
  );
  const gruposInicioPausa = useMemo(
    () => agruparHorasValidas(horasInicioPausaValidas(horaApertura, horaCierre)),
    [horaApertura, horaCierre],
  );
  const gruposFinPausa = useMemo(
    () => agruparHorasValidas(horasFinPausaValidas(horaApertura, horaCierre, inicioPausa)),
    [horaApertura, horaCierre, inicioPausa],
  );

  const aplicarHoraElegida = (campo: CampoHora, hora: string) => {
    setErrorGuardado(null);
    guardar.reset();
    if (campo === 'horaApertura') {
      setValue('horaApertura', hora, { shouldValidate: true });
      let salidaActual = horaCierre;
      if (filaGeneral && (!esHoraDiaValida(horaCierre) || horaCierre <= hora)) {
        const minObjetivo = Math.min(
          minutosDeHora(hora) + 60,
          minutosDeHora(filaGeneral.horaCierre),
        );
        const minSalida = Math.max(minutosDeHora(hora) + 15, minObjetivo);
        salidaActual = horaDeMinutos(minSalida);
        setValue('horaCierre', salidaActual, { shouldValidate: true });
      }
      if (esHoraDiaValida(salidaActual) && salidaActual > hora) {
        const pausaAjustada = ajustarPausaTrasCambioJornada(
          hora,
          salidaActual,
          conPausa,
          inicioPausa,
          finPausa,
        );
        setValue('conPausa', pausaAjustada.conPausa);
        setValue('inicioPausa', pausaAjustada.inicioPausa);
        setValue('finPausa', pausaAjustada.finPausa);
      }
      return;
    }

    if (campo === 'horaCierre') {
      setValue('horaCierre', hora, { shouldValidate: true });
      if (esHoraDiaValida(horaApertura) && hora > horaApertura) {
        const pausaAjustada = ajustarPausaTrasCambioJornada(
          horaApertura,
          hora,
          conPausa,
          inicioPausa,
          finPausa,
        );
        setValue('conPausa', pausaAjustada.conPausa);
        setValue('inicioPausa', pausaAjustada.inicioPausa);
        setValue('finPausa', pausaAjustada.finPausa);
      }
      return;
    }

    if (campo === 'inicioPausa') {
      setValue('inicioPausa', hora, { shouldValidate: true });
      if (
        esHoraDiaValida(horaCierre) &&
        (!esHoraDiaValida(finPausa) || finPausa <= hora || finPausa > horaCierre)
      ) {
        const minObjetivo = Math.min(minutosDeHora(hora) + 60, minutosDeHora(horaCierre));
        const minFin = Math.max(minutosDeHora(hora) + 15, minObjetivo);
        setValue('finPausa', horaDeMinutos(minFin), { shouldValidate: true });
      }
      return;
    }

    setValue('finPausa', hora, { shouldValidate: true });
  };

  const cambiarInterruptorPausa = (valor: boolean) => {
    setErrorGuardado(null);
    guardar.reset();
    if (valor) {
      const cabeActual =
        esHoraDiaValida(inicioPausa) &&
        esHoraDiaValida(finPausa) &&
        esHoraDiaValida(horaApertura) &&
        esHoraDiaValida(horaCierre) &&
        inicioPausa >= horaApertura &&
        finPausa <= horaCierre &&
        finPausa > inicioPausa;
      if (!cabeActual) {
        const sugerida = sugerirPausaEnJornada(horaApertura, horaCierre, filaGeneral);
        if (!sugerida) return;
        setValue('inicioPausa', sugerida.inicioPausa);
        setValue('finPausa', sugerida.finPausa);
      }
    }
    setValue('conPausa', valor);
  };

  const enviarHorarios = async (
    valores: ValoresDia,
    ajustes: AjusteOtroDia[],
    desdeHoja: boolean,
  ) => {
    if (!enLinea || enviando.current) {
      if (!enLinea && desdeHoja) {
        setErrorConfirmacion(textos.sinConexion.titulo);
      }
      return;
    }
    enviando.current = true;
    setErrorGuardado(null);
    if (desdeHoja) setErrorConfirmacion(null);

    const base = ajustes.length > 0 ? aplicarAjustesOtrosDias(actuales, ajustes) : actuales;
    const nuevo = valores.abierto ? diaDe(valores, dia.numero) : null;
    const horarios = horarioConDia(base, nuevo, dia.numero);
    const indice = nuevo ? horarios.indexOf(nuevo) : -1;

    try {
      await guardar.mutateAsync({ horarios, diaNombre: dia.nombre });
      haptica.exito();
      setConfirmacionPendiente(null);
      if (router.canGoBack()) router.back();
      else router.replace('/(barbero)/agenda/disponibilidad');
    } catch (error) {
      haptica.error();
      marcarErroresDia(setError, error, indice);
      const mensaje = mensajeFueraDeHorario(error, horarios) ?? mensajeDeError(error, t.mensajes);
      if (desdeHoja) setErrorConfirmacion(mensaje);
      else setErrorGuardado(mensaje);
    } finally {
      enviando.current = false;
    }
  };

  const alEnviar = (valores: ValoresDia) => {
    if (!enLinea || diaFueraDelGeneral || barberiaCerradaEncendido || enviando.current) return;
    const ajustes = detectarAjustesOtrosDias(actuales, generales, dia.numero);
    if (ajustes.length > 0) {
      setErrorConfirmacion(null);
      setConfirmacionPendiente({ valores, ajustes });
      return;
    }
    void enviarHorarios(valores, [], false);
  };

  const eje = ejeEdicionDia(filaGeneral, abierto, horaApertura, horaCierre);
  const tramos = tramosEdicionDia({ ...valoresActuales, general: filaGeneral });
  const marcas = marcasHoraBloqueo(eje);
  const totalEje = eje.fin - eje.inicio;

  const duracionJornadaTexto =
    abierto &&
    esHoraDiaValida(horaApertura) &&
    esHoraDiaValida(horaCierre) &&
    horaCierre > horaApertura
      ? textos.agenda.lista.duracionCorta(minutosDeHora(horaCierre) - minutosDeHora(horaApertura))
      : null;
  const duracionPausaTexto =
    conPausa && esHoraDiaValida(inicioPausa) && esHoraDiaValida(finPausa) && finPausa > inicioPausa
      ? textos.agenda.lista.duracionCorta(minutosDeHora(finPausa) - minutosDeHora(inicioPausa))
      : null;

  const minutosNetos = minutosNetosFormulario(valoresActuales, filaGeneral);
  const valorBarra =
    abierto && filaGeneral ? formatearHorasNetas(minutosNetos) : textos.disponibilidad.cerrado;
  const valorBarraAtenuado = !abierto || !filaGeneral;
  const guardarDeshabilitado = !enLinea || diaFueraDelGeneral || barberiaCerradaEncendido;

  const textoReferencia = filaGeneral
    ? filaGeneral.inicioPausa && filaGeneral.finPausa
      ? t.atiendeConPausa(
          filaGeneral.horaApertura,
          filaGeneral.horaCierre,
          filaGeneral.inicioPausa,
          filaGeneral.finPausa,
        )
      : t.atiendeDe(filaGeneral.horaApertura, filaGeneral.horaCierre)
    : t.barberiaCerrada;

  const colorNoDisponible = conAlfa(colores.colorTextoSecundario, modo === 'oscuro' ? 0.4 : 0.33);

  const resumenAccesibleFranja = abierto
    ? t.resumenFranja(
        dia.nombre.toLocaleLowerCase('es'),
        conPausa
          ? `${textos.disponibilidad.rango(horaApertura, horaCierre)}, ${textos.disponibilidad.pausa(inicioPausa, finPausa)}`
          : `${textos.disponibilidad.rango(horaApertura, horaCierre)}, ${textos.disponibilidad.sinPausa}`,
      )
    : t.resumenFranja(dia.nombre.toLocaleLowerCase('es'), textos.disponibilidad.cerrado);

  const tituloSelector =
    selectorAbierto === 'horaApertura'
      ? t.elegirEntrada
      : selectorAbierto === 'horaCierre'
        ? t.elegirSalida
        : selectorAbierto === 'inicioPausa'
          ? t.elegirInicioPausa
          : t.elegirFinPausa;
  const gruposSelector =
    selectorAbierto === 'horaApertura'
      ? gruposEntrada
      : selectorAbierto === 'horaCierre'
        ? gruposSalida
        : selectorAbierto === 'inicioPausa'
          ? gruposInicioPausa
          : gruposFinPausa;
  const valorSelector =
    selectorAbierto === 'horaApertura'
      ? horaApertura
      : selectorAbierto === 'horaCierre'
        ? horaCierre
        : selectorAbierto === 'inicioPausa'
          ? inicioPausa
          : finPausa;

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        testID="pantalla-editar-dia"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo(dia.nombre)} />
        <Entrada indice={1}>
          <View style={estilos.formulario}>
            <View
              style={[
                estilos.tarjeta,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="tarjeta-franja-editar-dia"
            >
              <View style={estilos.filaReferencia} testID="referencia-horario-general">
                <Icono
                  nombre="tienda"
                  color={colores.colorTextoSecundario}
                  tamano={TAMANO_ICONO_REFERENCIA}
                />
                <Text
                  style={[
                    tipografia.textoChico,
                    estilos.textoReferencia,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {textoReferencia}
                </Text>
              </View>

              <View
                accessible
                accessibilityLabel={resumenAccesibleFranja}
                style={estilos.bloqueFranja}
              >
                <FranjaDia
                  tramos={tramos}
                  inicio={eje.inicio}
                  fin={eje.fin}
                  alto={ALTO_FRANJA_EDICION}
                  testID="franja-editar-dia"
                />
                <View
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={estilos.marcasHora}
                  testID="franja-editar-dia-marcas"
                >
                  {marcas.map((minuto, indice) => {
                    const esPrimera = indice === 0;
                    const esUltima = indice === marcas.length - 1 && marcas.length > 1;
                    const pct = totalEje > 0 ? ((minuto - eje.inicio) / totalEje) * 100 : 0;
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
                <View
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={estilos.leyenda}
                >
                  <View style={estilos.itemLeyenda}>
                    <View style={[estilos.puntoLeyenda, { backgroundColor: colores.colorTinta }]} />
                    <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                      {t.leyendaHorario}
                    </Text>
                  </View>
                  <View style={estilos.itemLeyenda}>
                    <View style={[estilos.puntoLeyenda, { backgroundColor: colorNoDisponible }]} />
                    <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                      {t.leyendaPausa}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {diaFueraDelGeneral && filaGeneral ? (
              <Aviso
                tipo="espera"
                mensaje={t.fueraDelGeneral(filaGeneral.horaApertura, filaGeneral.horaCierre)}
                testID="aviso-dia-fuera-horario"
              />
            ) : null}

            {barberiaCerradaEncendido ? (
              <Aviso
                tipo="espera"
                mensaje={t.barberiaCerradaApagar}
                testID="aviso-barberia-cerrada-apagar"
              />
            ) : null}

            <View
              style={[
                estilos.tarjeta,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="tarjeta-trabajo-dia"
            >
              <Controller
                control={control}
                name="abierto"
                render={({ field }) => (
                  <View style={estilos.interruptorFila}>
                    <View style={estilos.interruptorTextos}>
                      <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                        {t.trabaja}
                      </Text>
                      <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                        {interruptorBloqueado ? t.barberiaCerradaNoActivar : t.ayudaTrabaja}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel={t.trabaja}
                      accessibilityState={{ disabled: interruptorBloqueado }}
                      disabled={interruptorBloqueado}
                      value={field.value}
                      onValueChange={(valor) => {
                        if (!filaGeneral && valor) return;
                        haptica.toque();
                        setErrorGuardado(null);
                        guardar.reset();
                        field.onChange(valor);
                      }}
                      trackColor={{ false: colores.colorBorde, true: colores.colorTinta }}
                      thumbColor={colores.colorFondo}
                      testID="interruptor-trabaja"
                    />
                  </View>
                )}
              />

              {abierto ? (
                <>
                  <ParHoras
                    etiquetaInicio={t.apertura}
                    valorInicio={horaApertura}
                    etiquetaAccesibleInicio={t.etiquetaEntrada(horaApertura)}
                    alPresionarInicio={() => setSelectorAbierto('horaApertura')}
                    etiquetaFin={t.cierre}
                    valorFin={horaCierre}
                    etiquetaAccesibleFin={t.etiquetaSalida(horaCierre)}
                    alPresionarFin={() => setSelectorAbierto('horaCierre')}
                    duracionTexto={duracionJornadaTexto}
                    deshabilitadoInicio={!filaGeneral}
                    deshabilitadoFin={!filaGeneral}
                    testID="par-horas-jornada"
                    testIDInicio="campo-horaApertura"
                    testIDValorInicio="valor-horaApertura"
                    testIDFin="campo-horaCierre"
                    testIDValorFin="valor-horaCierre"
                    testIDDuracion="duracion-jornada"
                  />
                  {errors.horaApertura?.message ? (
                    <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                      {errors.horaApertura.message}
                    </Text>
                  ) : null}
                  {errors.horaCierre?.message ? (
                    <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                      {errors.horaCierre.message}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </View>

            {abierto && filaGeneral ? (
              <View
                style={[
                  estilos.tarjeta,
                  { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                ]}
                testID="tarjeta-pausa-dia"
              >
                <View style={estilos.interruptorFila}>
                  <View style={estilos.interruptorTextos}>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {t.conPausa}
                    </Text>
                    <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                      {t.ayudaPausa}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={t.conPausa}
                    value={conPausa}
                    onValueChange={(valor) => {
                      haptica.toque();
                      cambiarInterruptorPausa(valor);
                    }}
                    trackColor={{ false: colores.colorBorde, true: colores.colorTinta }}
                    thumbColor={colores.colorFondo}
                    testID="interruptor-pausa"
                  />
                </View>

                {conPausa ? (
                  <>
                    <ParHoras
                      etiquetaInicio={t.inicioPausa}
                      valorInicio={inicioPausa}
                      etiquetaAccesibleInicio={t.etiquetaInicioPausa(inicioPausa)}
                      alPresionarInicio={() => setSelectorAbierto('inicioPausa')}
                      etiquetaFin={t.finPausa}
                      valorFin={finPausa}
                      etiquetaAccesibleFin={t.etiquetaFinPausa(finPausa)}
                      alPresionarFin={() => setSelectorAbierto('finPausa')}
                      duracionTexto={duracionPausaTexto}
                      testID="par-horas-pausa"
                      testIDInicio="campo-inicioPausa"
                      testIDValorInicio="valor-inicioPausa"
                      testIDFin="campo-finPausa"
                      testIDValorFin="valor-finPausa"
                      testIDDuracion="duracion-pausa"
                    />
                    {errors.inicioPausa?.message ? (
                      <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                        {errors.inicioPausa.message}
                      </Text>
                    ) : null}
                    {errors.finPausa?.message ? (
                      <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                        {errors.finPausa.message}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        </Entrada>
      </ScrollView>

      <BarraInferior
        etiqueta={dia.nombre}
        estiloEtiqueta="bloque"
        valor={valorBarra}
        varianteValor="marca"
        valorAtenuado={valorBarraAtenuado}
        nota={
          <>
            {errorGuardado ? (
              <Aviso mensaje={errorGuardado} testID="error-guardar-horario" />
            ) : null}
            <NotaSinConexion />
          </>
        }
        testID="barra-inferior-editar-dia"
      >
        <Boton
          etiqueta={t.guardar}
          cargando={guardar.isPending && !confirmacionPendiente}
          deshabilitado={guardarDeshabilitado}
          alPresionar={() => void handleSubmit(alEnviar)()}
          testID="boton-guardar-horario"
        />
      </BarraInferior>

      <HojaSelectorHora
        visible={selectorAbierto !== null}
        titulo={tituloSelector}
        grupos={gruposSelector}
        valorActual={valorSelector}
        alElegir={(hora) => {
          if (selectorAbierto) aplicarHoraElegida(selectorAbierto, hora);
        }}
        alCerrar={() => setSelectorAbierto(null)}
      />

      <HojaConfirmar
        visible={confirmacionPendiente !== null}
        titulo={t.hojaAjustarOtros.titulo}
        texto={t.hojaAjustarOtros.texto}
        elementos={confirmacionPendiente?.ajustes.map(describirAjuste)}
        etiquetaConfirmar={t.hojaAjustarOtros.confirmar}
        etiquetaCancelar={t.hojaAjustarOtros.cancelar}
        cargando={guardar.isPending}
        deshabilitado={!enLinea}
        desplazable
        error={errorConfirmacion}
        alConfirmar={() => {
          if (!confirmacionPendiente) return;
          return enviarHorarios(confirmacionPendiente.valores, confirmacionPendiente.ajustes, true);
        }}
        alCerrar={() => {
          setConfirmacionPendiente(null);
          setErrorConfirmacion(null);
        }}
        testID="hoja-ajustar-otros-dias"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  lista: { gap: espacios.espacio3 },
  formulario: { gap: espacios.espacio4 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  filaReferencia: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  textoReferencia: { flex: 1 },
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
  interruptorFila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  interruptorTextos: { flex: 1, gap: 2 },
});
