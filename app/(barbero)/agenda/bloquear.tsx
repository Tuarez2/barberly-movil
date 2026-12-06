// Bloquear horario del barbero (App 2.0: 78:1200, día completo 78:1246 y conflicto 78:1277; T4.8;
// AGE-08, AGE-09, RN-26, HU-AGE-03, D-42). POST /barberias/:id/bloqueos con un rango del día
// elegido con chips cada 15 min dentro de `jornada` (horas con citas deshabilitadas) o el día
// completo. Debajo lista los próximos bloqueos con Quitar (confirmación en HojaInferior). Si hay
// citas en el rango (HORARIO_OCUPADO), se listan las de `detalles` y se pide resolverlas antes.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { duracionMinutos, esFechaValida, hoyLocal, useAgenda, useAhora } from '@/agenda/agenda';
import {
  type CitaConflicto,
  citasEnConflicto,
  cuerpoBloqueo,
  DIAS_PARA_BLOQUEAR,
  enBloque,
  esHoraValida,
  fechaCorta,
  type FormularioBloqueo,
  horaDesdeOcupadaPorCitas,
  horaHastaDeshabilitada,
  horasDesdeJornada,
  horasHastaJornada,
  type ModoBloqueo,
  useCrearBloqueo,
} from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { ListaBloqueos } from '@/agenda/lista-bloqueos';
import { useCancelarCitasPersonal } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { MAXIMO_MOTIVO_BLOQUEO } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { ALTO_CHIP_HORA, ChipHora } from '@/componentes/chip-hora';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaDato } from '@/componentes/fila-dato';
import { HojaCancelarCitas } from '@/componentes/hoja-cancelar-citas';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { Pestanas } from '@/componentes/pestanas';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.bloqueos;
const TAMANO_NOTA = 14;
const ANCHO_HORA = 64;
const COLUMNAS_HORAS = 4;
// Un hueco de Hoy puede abrir una fecha más lejana que la lista por defecto; tope de un mes.
const DIAS_MAXIMOS = 31;
// Rechazos de cancelar que dicen que la cita ya cambió (cancelada, empezada o inexistente): el
// reintento del bloqueo dirá si todavía choca.
const CODIGOS_CITA_CAMBIO = new Set(['NO_ENCONTRADO', 'TRANSICION_INVALIDA']);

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
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string; desde?: string; hasta?: string }>();
  const hoy = hoyLocal(useAhora(), zona);
  const fechaInicial =
    esFechaValida(parametros.fecha) && parametros.fecha >= hoy ? parametros.fecha : hoy;
  const crear = useCrearBloqueo(barberiaId);
  const [conflicto, setConflicto] = useState<Conflicto | null>(null);
  const cancelar = useCancelarCitasPersonal();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [errorHoja, setErrorHoja] = useState<{ motivo?: string; aviso?: string } | null>(null);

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
  const dia = agendaDia.data?.dias.find((elemento) => elemento.fecha === fechaSeleccionada);
  const citasDia = dia?.citas ?? [];
  const jornada = dia?.jornada ?? null;
  const horasDesde = jornada ? horasDesdeJornada(jornada) : [];
  const horasHasta = jornada ? horasHastaJornada(jornada) : [];

  const bloquear = (formulario: FormularioBloqueo) => {
    crear.mutate(cuerpoBloqueo(formulario, zona), {
      onSuccess: () => {
        haptica.exito();
        avisoBreve.mostrar(textos.agenda.avisosBreves.horarioBloqueado);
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
    setValue('fecha', fecha);
    setValue('desde', '');
    setValue('hasta', '');
  };

  const seleccionarDesde = (hora: string) => {
    setValue('desde', hora, { shouldValidate: true });
    if (hasta && horaHastaDeshabilitada(hasta, hora, citasDia, fechaSeleccionada, zona)) {
      setValue('hasta', '');
    }
  };

  const seleccionarHasta = (hora: string) => {
    setValue('hasta', hora, { shouldValidate: true });
  };

  const renderHorasRango = () => {
    if (agendaDia.isPending) {
      return (
        <View
          accessibilityLabel={t.cargandoHoras}
          accessibilityRole="progressbar"
          style={estilos.campo}
          testID="esqueleto-horas-bloqueo"
        >
          <Esqueleto alto={ALTO_CHIP_HORA} radio={radios.radioHora} />
          <Esqueleto alto={ALTO_CHIP_HORA} radio={radios.radioHora} />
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
    return (
      <View style={estilos.bloqueHoras}>
        <View style={estilos.campo}>
          <Text style={[tipografia.etiqueta, { color: colores.colorTinta }]}>{t.desde}</Text>
          <View style={estilos.grillaHoras} testID="chips-desde">
            {horasDesde.map((hora) => {
              const ocupada = horaDesdeOcupadaPorCitas(hora, citasDia, fechaSeleccionada, zona);
              const estado = ocupada ? 'ocupada' : desde === hora ? 'seleccionada' : 'libre';
              return (
                <View key={hora} style={estilos.celdaHora}>
                  <ChipHora
                    hora={hora}
                    estado={estado}
                    alPresionar={() => seleccionarDesde(hora)}
                    testID={`desde-${hora}`}
                  />
                </View>
              );
            })}
          </View>
          {errors.desde?.message ? (
            <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
              {errors.desde.message}
            </Text>
          ) : null}
        </View>

        <View style={estilos.campo}>
          <Text style={[tipografia.etiqueta, { color: colores.colorTinta }]}>{t.hasta}</Text>
          {!desde ? (
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.eligeDesdePrimero}
            </Text>
          ) : null}
          <View style={estilos.grillaHoras} testID="chips-hasta">
            {horasHasta.map((hora) => {
              const deshabilitada = horaHastaDeshabilitada(
                hora,
                desde,
                citasDia,
                fechaSeleccionada,
                zona,
              );
              const estado = deshabilitada ? 'ocupada' : hasta === hora ? 'seleccionada' : 'libre';
              return (
                <View key={hora} style={estilos.celdaHora}>
                  <ChipHora
                    hora={hora}
                    estado={estado}
                    alPresionar={() => seleccionarHasta(hora)}
                    testID={`hasta-${hora}`}
                  />
                </View>
              );
            })}
          </View>
          {errors.hasta?.message ? (
            <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
              {errors.hasta.message}
            </Text>
          ) : null}
        </View>
      </View>
    );
  };

  const totalConflicto = conflicto?.citas.length ?? 0;
  const sinJornadaEnRango = modo === 'rango' && dia !== undefined && jornada === null;
  const pie = conflicto ? (
    <>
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
          alPresionar={abrirHoja}
          testID="boton-cancelar-conflicto"
        />
      ) : null}
    </>
  ) : (
    <Boton
      etiqueta={t.guardar}
      cargando={crear.isPending}
      deshabilitado={sinJornadaEnRango}
      alPresionar={() => void enviar()}
      testID="boton-guardar-bloqueo"
    />
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        testID="pantalla-bloquear"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio5 },
        ]}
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
                  <Pestanas<ModoBloqueo>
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
              <View style={estilos.nota}>
                <Icono nombre="escudo" color={colores.colorTextoSecundario} tamano={TAMANO_NOTA} />
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.nota}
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
      </ScrollView>
      <View
        style={[
          estilos.pie,
          { paddingBottom: margenes.bottom + espacios.espacio4, gap: espacios.espacio3 },
        ]}
      >
        {pie}
      </View>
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
    </KeyboardAvoidingView>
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
  bloqueHoras: { gap: espacios.espacio4 },
  grillaHoras: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  celdaHora: { width: `${100 / COLUMNAS_HORAS - 2}%` },
  dias: { gap: espacios.espacio2 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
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
