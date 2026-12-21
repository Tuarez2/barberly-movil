// Editar mi día del barbero (App 2.0: 79:1363; T2.18; ADM-06, RN-05, RN-10, RN-24, D-31, D-44).
// PUT /barberias/:id/horarios con barberoId reemplaza todo su horario semanal: se envían los demás
// días intactos y este día solo si queda activo. Sigue el patrón de campos de hora de bloquear.tsx.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EncabezadoAgenda } from '@/agenda/encabezado';
import {
  type Dia,
  diaDe,
  diaPorSlug,
  esquemaFormularioDia,
  horarioConDia,
  horarioDeBarbero,
  horarioGeneral,
  marcarErroresDia,
  resumenDia,
  type ValoresDia,
  valoresDia,
} from '@/agenda/horarios';
import type { DiaHorario } from '@/api/contrato';
import { useGuardarHorarioBarbero, useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.editarMiDia;
const TAMANO_NOTA = 14;
const ALTO_ESQUELETO = 64;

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
  const margenes = useSafeAreaInsets();
  const consulta = useHorariosBarbero(barberiaId);
  const titulo = dia ? t.titulo(dia.nombre) : t.tituloGenerico;

  if (!dia) {
    return (
      <View
        style={[
          estilos.raiz,
          estilos.contenido,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={titulo} />
        <Aviso mensaje={t.diaInvalido} testID="dia-invalido" />
      </View>
    );
  }

  if (!puedeEditarHorario) {
    return (
      <View
        style={[
          estilos.raiz,
          estilos.contenido,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={titulo} />
        <Aviso mensaje={t.sinPermiso} testID="aviso-sin-permiso" />
      </View>
    );
  }

  if (consulta.isPending) {
    return (
      <View
        style={[
          estilos.raiz,
          estilos.contenido,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={titulo} />
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-editar-dia"
        >
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
        </View>
      </View>
    );
  }

  if (consulta.isError) {
    return (
      <View
        style={[
          estilos.raiz,
          estilos.contenido,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
        testID="error-editar-dia"
      >
        <EncabezadoAgenda titulo={titulo} />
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

  const actuales = horarioDeBarbero(consulta.data, barberoId);
  const filaGeneral = horarioGeneral(consulta.data).find((fila) => fila.diaSemana === dia.numero);

  return (
    <FormularioDiaBarbero
      key={`${barberiaId}-${barberoId}-${dia.slug}`}
      barberiaId={barberiaId}
      barberoId={barberoId}
      dia={dia}
      actuales={actuales}
      filaGeneral={filaGeneral}
    />
  );
}

function FormularioDiaBarbero({
  barberiaId,
  barberoId,
  dia,
  actuales,
  filaGeneral,
}: {
  barberiaId: string;
  barberoId: string;
  dia: Dia;
  actuales: DiaHorario[];
  filaGeneral: DiaHorario | undefined;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const guardar = useGuardarHorarioBarbero(barberiaId, barberoId);
  const enviando = useRef(false);

  const filaActual = actuales.find((fila) => fila.diaSemana === dia.numero);
  const { control, handleSubmit, setError } = useForm<ValoresDia>({
    resolver: zodResolver(esquemaFormularioDia),
    defaultValues: valoresDia(filaActual, filaGeneral),
  });
  const [abierto, conPausa] = useWatch({ control, name: ['abierto', 'conPausa'] });

  const alEnviar = (valores: ValoresDia) => {
    if (enviando.current) return;
    enviando.current = true;
    const nuevo = valores.abierto ? diaDe(valores, dia.numero) : null;
    const horarios = horarioConDia(actuales, nuevo, dia.numero);
    const indice = nuevo ? horarios.indexOf(nuevo) : -1;
    guardar.mutate(
      { horarios, diaNombre: dia.nombre },
      {
        onSettled: () => {
          enviando.current = false;
        },
        onSuccess: () => {
          haptica.exito();
          if (router.canGoBack()) router.back();
          else router.replace('/(barbero)/agenda/disponibilidad');
        },
        onError: (error) => {
          haptica.error();
          marcarErroresDia(setError, error, indice);
        },
      },
    );
  };

  const campoHora = (
    nombre: 'horaApertura' | 'horaCierre' | 'inicioPausa' | 'finPausa',
    etiqueta: string,
  ) => (
    <View style={estilos.hora}>
      <Controller
        control={control}
        name={nombre}
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={etiqueta}
            placeholder={textos.bloqueos.placeholderHora}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            testID={`campo-${nombre}`}
          />
        )}
      />
    </View>
  );

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        bottomOffset={espacios.espacio6}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        testID="pantalla-editar-dia"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo(dia.nombre)} />
        <Entrada indice={1}>
          <View style={estilos.formulario}>
            <Aviso
              tipo={filaGeneral ? 'informacion' : 'espera'}
              mensaje={
                filaGeneral ? t.referenciaGeneral(resumenDia(filaGeneral)) : t.barberiaCerrada
              }
              testID="referencia-horario-general"
            />
            <Controller
              control={control}
              name="abierto"
              render={({ field }) => (
                <View
                  style={[
                    estilos.interruptorFila,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                  ]}
                >
                  <View style={estilos.interruptorTextos}>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {t.trabaja}
                    </Text>
                    <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                      {t.ayudaTrabaja}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={t.trabaja}
                    value={field.value}
                    onValueChange={(valor) => {
                      haptica.toque();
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
                <View style={estilos.horas}>
                  {campoHora('horaApertura', t.apertura)}
                  {campoHora('horaCierre', t.cierre)}
                </View>
                <Controller
                  control={control}
                  name="conPausa"
                  render={({ field }) => (
                    <View
                      style={[
                        estilos.interruptorFila,
                        {
                          backgroundColor: colores.colorSuperficie,
                          borderColor: colores.colorBorde,
                        },
                      ]}
                    >
                      <View style={estilos.interruptorTextos}>
                        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                          {t.conPausa}
                        </Text>
                        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                          {t.ayudaPausa}
                        </Text>
                      </View>
                      <Switch
                        accessibilityLabel={t.conPausa}
                        value={field.value}
                        onValueChange={(valor) => {
                          haptica.toque();
                          field.onChange(valor);
                        }}
                        trackColor={{ false: colores.colorBorde, true: colores.colorTinta }}
                        thumbColor={colores.colorFondo}
                        testID="interruptor-pausa"
                      />
                    </View>
                  )}
                />
                {conPausa ? (
                  <View style={estilos.horas}>
                    {campoHora('inicioPausa', t.inicioPausa)}
                    {campoHora('finPausa', t.finPausa)}
                  </View>
                ) : null}
                <View style={estilos.nota}>
                  <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_NOTA} />
                  <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                    {t.ayudaBloques}
                  </Text>
                </View>
              </>
            ) : null}
            {guardar.isError ? (
              <Aviso
                mensaje={mensajeDeError(guardar.error, t.mensajes)}
                testID="error-guardar-horario"
              />
            ) : null}
          </View>
        </Entrada>
      </KeyboardAwareScrollView>
      <View style={[estilos.pie, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
        <Boton
          etiqueta={t.guardar}
          cargando={guardar.isPending}
          alPresionar={() => void handleSubmit(alEnviar)()}
          testID="boton-guardar-horario"
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  lista: { gap: espacios.espacio3 },
  formulario: { gap: espacios.espacio4 },
  interruptorFila: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  interruptorTextos: { flex: 1, gap: 2 },
  horas: { flexDirection: 'row', gap: espacios.espacio3 },
  hora: { flex: 1 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
