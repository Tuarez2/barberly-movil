// Bloquear horario del barbero (App 2.0: 78:1200, día completo 78:1246 y conflicto 78:1277; T4.8;
// AGE-08, AGE-09, RN-26, HU-AGE-03, D-42). POST /barberias/:id/bloqueos con un rango del día o el
// día completo. La sesión no trae `puedeEditarHorario`: la pestaña se muestra siempre y un 403
// ACCESO_DENEGADO (CU-14 A2) avisa que falta el permiso sin perder el formulario. Si hay citas en el
// rango (HORARIO_OCUPADO), se listan las de `detalles` y se pide resolverlas antes: elegir otro rango
// o cancelarlas con un motivo (hoja 78:1316, PATCH /citas/:id/cancelar; RN-14, RN-17) y reintentar
// el bloqueo. Desde un hueco de Hoy llega con fecha, desde y hasta.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import {
  duracionMinutos,
  esFechaValida,
  hoyLocal,
  useAgenda,
  useAhora,
  ZONA_AGENDA,
} from '@/agenda/agenda';
import {
  type CitaConflicto,
  citasEnConflicto,
  cuerpoBloqueo,
  DIAS_PARA_BLOQUEAR,
  enBloque,
  esHoraValida,
  fechaCorta,
  type FormularioBloqueo,
  type ModoBloqueo,
  useCrearBloqueo,
} from '@/agenda/bloqueos';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { useCancelarCitasPersonal } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { MAXIMO_MOTIVO_BLOQUEO } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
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
  return <FormularioBloquear barberiaId={activa.barberia.id} />;
}

function FormularioBloquear({ barberiaId }: { barberiaId: string }) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string; desde?: string; hasta?: string }>();
  const hoy = hoyLocal(useAhora());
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

  const { control, handleSubmit, watch, setValue } = useForm<FormularioBloqueo>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: {
      modo: 'rango',
      fecha: fechaInicial,
      desde: parametros.desde ?? '',
      hasta: parametros.hasta ?? '',
      motivo: '',
    },
  });
  const modo = watch('modo');

  const bloquear = (formulario: FormularioBloqueo) => {
    crear.mutate(cuerpoBloqueo(formulario), {
      onSuccess: () => {
        haptica.exito();
        setConflicto(null);
        if (router.canGoBack()) router.back();
        else router.replace('/(barbero)/agenda/hoy');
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

  const totalConflicto = conflicto?.citas.length ?? 0;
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
          <VistaConflicto barberiaId={barberiaId} conflicto={conflicto} />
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
                            alPresionar={() => setValue('fecha', fecha)}
                            testID={`dia-${fecha}`}
                          />
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              />
              {modo === 'rango' ? (
                <View style={estilos.horas}>
                  {(['desde', 'hasta'] as const).map((campo) => (
                    <View key={campo} style={estilos.hora}>
                      <Controller
                        control={control}
                        name={campo}
                        render={({ field, fieldState }) => (
                          <CampoTexto
                            etiqueta={t[campo]}
                            placeholder={t.placeholderHora}
                            keyboardType="numbers-and-punctuation"
                            maxLength={5}
                            value={field.value}
                            onChangeText={field.onChange}
                            onBlur={field.onBlur}
                            error={fieldState.error?.message}
                            testID={`campo-${campo}`}
                          />
                        )}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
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
              <View style={estilos.enlace}>
                <Boton
                  etiqueta={t.verBloqueos}
                  tipo="texto"
                  alPresionar={() => router.push('/(barbero)/agenda/disponibilidad')}
                  testID="boton-ver-bloqueos"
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
function VistaConflicto({ barberiaId, conflicto }: { barberiaId: string; conflicto: Conflicto }) {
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
                  {horaLocal(cita.iniciaEn, ZONA_AGENDA)}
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
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  formulario: { gap: espacios.espacio4 },
  campo: { gap: espacios.espacioIcono },
  dias: { gap: espacios.espacio2 },
  horas: { flexDirection: 'row', gap: espacios.espacio3 },
  hora: { flex: 1 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  enlace: { alignSelf: 'flex-start' },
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
