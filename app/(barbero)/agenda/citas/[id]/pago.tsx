// Registrar pago al completar una cita (App 2.0: 78:1113 y con ajuste 78:1152; T4.7; AGE-13,
// PAG-01, RN-19, RN-32, RN-33, D-46, D-26). GET /citas/:id (montoSugerido = precio menos el
// anticipo aprobado) y PATCH /citas/:id/estado con COMPLETADA, método (EFECTIVO, TRANSFERENCIA o
// DEUNA) y monto prellenado con el sugerido; si el monto difiere, motivoAjuste es obligatorio. Con
// montoSugerido "0.00" el anticipo cubrió el precio: se completa sin método ni monto (D-46). La API
// decide siempre: aquí solo se evita mandar lo que sabemos que rechazará. «¿Hiciste otro servicio?»
// (RN-CS-C, D-105) cambia el servicio realizado: recalcula el sugerido y manda `servicioId` solo si cambió.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { EncabezadoAgenda } from '@/agenda/encabezado';
import { useAhora } from '@/agenda/agenda';
import {
  anticipoPagado,
  centavos,
  textoDeCentavos,
  useCambiarEstadoCita,
  useCitaPersonal,
} from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import {
  type CitaPersonal,
  type EntradaCambiarEstadoCita,
  type ServicioBarberia,
  MAXIMO_MOTIVO_AJUSTE,
  METODOS_PAGO_FINAL,
} from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { ALTO_BARRA_INFERIOR, BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaDato } from '@/componentes/fila-dato';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaServicioRealizado } from '@/componentes/hoja-servicio-realizado';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.registrarPago;
const tCita = textos.citaBarbero;
// D-135: el cobro es una suma de pago, siempre con dos decimales.
const precio = textos.detalleBarberia.precioExacto;

const MONTO = /^\d{1,8}(\.\d{1,2})?$/;
const CAMPOS = ['metodo', 'monto', 'motivoAjuste'] as const;

// "$9,00" o "9,5" → "9.00" y "9.5": el teclado decimal de Android usa coma.
function normalizarMonto(valor: string): string {
  return valor
    .trim()
    .replace(/^\$\s*/, '')
    .replace(',', '.');
}

function esMontoValido(valor: string): boolean {
  return MONTO.test(valor) && /[1-9]/.test(valor);
}

function difiere(monto: string, sugerido: string): boolean {
  const normal = normalizarMonto(monto);
  return esMontoValido(normal) && centavos(normal) !== centavos(sugerido);
}

function esquemaPago(sugerido: string) {
  return z
    .object({
      metodo: z.enum(METODOS_PAGO_FINAL, { error: t.errores.metodo }),
      monto: z.string().transform(normalizarMonto).refine(esMontoValido, t.errores.monto),
      motivoAjuste: z.string().trim().max(MAXIMO_MOTIVO_AJUSTE, t.errores.motivoLargo),
    })
    .superRefine((datos, contexto) => {
      if (centavos(datos.monto) !== centavos(sugerido) && !datos.motivoAjuste) {
        contexto.addIssue({ code: 'custom', path: ['motivoAjuste'], message: t.errores.motivo });
      }
    });
}

type EntradaPago = z.input<ReturnType<typeof esquemaPago>>;
type SalidaPago = z.output<ReturnType<typeof esquemaPago>>;

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

export default function RegistrarPago() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCitaPersonal(unico(parametros.id));

  if (consulta.data) return <Formulario cita={consulta.data} />;

  const marco = (contenido: ReactNode) => (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
      ]}
    >
      <EncabezadoAgenda titulo={t.titulo} />
      {contenido}
    </View>
  );

  if (consulta.isError) {
    return marco(
      <View style={estilos.estado} testID="error-pago">
        <Aviso mensaje={mensajeDeError(consulta.error, tCita.mensajes)} />
        {consulta.error instanceof ErrorApi && consulta.error.codigo === 'NO_ENCONTRADO' ? null : (
          <Boton
            etiqueta={tCita.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar"
          />
        )}
      </View>,
    );
  }

  return marco(
    <View
      accessibilityLabel={tCita.cargando}
      accessibilityRole="progressbar"
      style={estilos.estado}
      testID="esqueleto-pago"
    >
      <Esqueleto alto={130} radio={radios.radioCita} />
      <Esqueleto alto={66} radio={radios.radioTarjeta} />
    </View>,
  );
}

function Formulario({ cita }: { cita: CitaPersonal }) {
  const router = useRouter();
  const { colores } = useTema();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const ahora = useAhora().getTime();
  const mutacion = useCambiarEstadoCita();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // Servicio realizado distinto del reservado (RN-CS-C); nulo = el reservado.
  const [realizado, setRealizado] = useState<ServicioBarberia | null>(null);
  const [hojaServicioAbierta, setHojaServicioAbierta] = useState(false);
  const anticipo = anticipoPagado(cita);
  // Con otro servicio, el sugerido es su precio menos el anticipo, nunca negativo (RN-32, RN-36).
  const sugeridoPara = (servicio: ServicioBarberia | null): string | null => {
    if (cita.montoSugerido === null || servicio === null) return cita.montoSugerido;
    const resto = centavos(servicio.precio) - (anticipo ? centavos(anticipo) : 0);
    return textoDeCentavos(Math.max(resto, 0));
  };
  const sugerido = sugeridoPara(realizado);
  const esquema = useMemo(() => esquemaPago(sugerido ?? '0.00'), [sugerido]);
  const formulario = useForm<EntradaPago, unknown, SalidaPago>({
    resolver: zodResolver(esquema),
    defaultValues: { metodo: 'EFECTIVO', monto: sugerido ?? '', motivoAjuste: '' },
  });
  const monto = useWatch({ control: formulario.control, name: 'monto' });

  const disponible = cita.estado === 'CONFIRMADA' && sugerido !== null;
  const iniciada = Date.parse(cita.iniciaEn) <= ahora;
  const cubierto = sugerido !== null && centavos(sugerido) === 0;
  const conAjuste = sugerido !== null && !cubierto && difiere(monto, sugerido);
  const nombre = cita.cliente.nombre?.trim() || tCita.cliente;
  const precioServicio = realizado?.precio ?? cita.precioReserva;
  const servicioId = realizado?.id;

  const elegirServicio = (servicio: ServicioBarberia) => {
    const nuevo = servicio.id === cita.servicio.id ? null : servicio;
    setRealizado(nuevo);
    setAviso(null);
    // El monto vuelve al nuevo sugerido y el motivo anterior ya no aplica.
    formulario.reset({
      metodo: formulario.getValues('metodo'),
      monto: sugeridoPara(nuevo) ?? '',
      motivoAjuste: '',
    });
  };

  const volverAlDetalle = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/(barbero)/agenda/citas/[id]', params: { id: cita.id } });

  const enviar = (entrada: EntradaCambiarEstadoCita) => {
    if (enviando.current) return;
    enviando.current = true;
    setAviso(null);
    mutacion.mutate(
      { id: cita.id, barberiaId: cita.barberia.id, entrada },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          avisoBreve.mostrar(textos.agenda.avisosBreves.citaCompletada);
          volverAlDetalle();
        },
        onError: (error) => {
          enviando.current = false;
          haptica.error();
          const porCampo = erroresPorCampo(error);
          const campos = CAMPOS.filter((campo) => porCampo[campo]);
          for (const campo of campos) {
            formulario.setError(campo, { message: porCampo[campo] });
          }
          if (campos.length === 0) setAviso(mensajeDeError(error, tCita.mensajes));
        },
      },
    );
  };

  const completarConPago = (datos: SalidaPago) =>
    enviar({
      estado: 'COMPLETADA',
      metodo: datos.metodo,
      monto: datos.monto,
      ...(sugerido !== null && centavos(datos.monto) !== centavos(sugerido)
        ? { motivoAjuste: datos.motivoAjuste }
        : {}),
      ...(servicioId ? { servicioId } : {}),
    });

  const completar = () => {
    if (cubierto) enviar({ estado: 'COMPLETADA', ...(servicioId ? { servicioId } : {}) });
    else void formulario.handleSubmit(completarConPago)();
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="registrar-pago"
    >
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        bottomOffset={disponible ? ALTO_BARRA_INFERIOR + espacios.espacio4 : espacios.espacio6}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[estilos.contenido, { paddingTop: espacios.espacio5 }]}
      >
        <View style={estilos.cabecera}>
          <EncabezadoAgenda titulo={t.titulo} />
          <Text style={[tipografia.textoChicoMedio, { color: colores.colorTextoSecundario }]}>
            {t.subtitulo(nombre, cita.servicio.nombre)}
          </Text>
        </View>

        {aviso ? <Aviso mensaje={aviso} testID="aviso-pago" /> : null}

        {!disponible ? (
          <View style={estilos.estado}>
            <Aviso tipo="informacion" mensaje={t.noDisponible} testID="aviso-no-disponible" />
            <Boton
              etiqueta={t.volver}
              tipo="secundario"
              alPresionar={volverAlDetalle}
              testID="boton-volver-cita"
            />
          </View>
        ) : (
          <>
            {iniciada ? null : (
              <Aviso
                tipo="espera"
                mensaje={tCita.completarDesde(horaLocal(cita.iniciaEn, cita.barberia.zonaHoraria))}
                testID="aviso-no-iniciada"
              />
            )}
            <Entrada indice={1}>
              <View style={[estilos.tarjeta, { backgroundColor: colores.colorSuperficie }]}>
                <FilaDato etiqueta={t.servicio} valor={realizado?.nombre ?? cita.servicio.nombre} />
                {realizado ? (
                  <Text
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="servicio-reservado"
                  >
                    {t.servicioReservado(cita.servicio.nombre)}
                  </Text>
                ) : null}
                <FilaDato etiqueta={tCita.precio} valor={precio(precioServicio)} />
                {anticipo ? <FilaDato etiqueta={tCita.anticipo} valor={precio(anticipo)} /> : null}
                <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
                <FilaDato
                  etiqueta={t.montoSugerido}
                  valor={precio(sugerido)}
                  contenido={
                    <Text
                      style={[
                        tipografia.tituloSeccion,
                        estilos.sugerido,
                        { color: colores.colorAcentoTexto },
                      ]}
                      testID="monto-sugerido"
                    >
                      {precio(sugerido)}
                    </Text>
                  }
                />
              </View>
              <Boton
                etiqueta={t.otroServicio}
                tipo="texto"
                deshabilitado={mutacion.isPending}
                alPresionar={() => setHojaServicioAbierta(true)}
                testID="boton-otro-servicio"
              />
            </Entrada>

            {cubierto ? (
              <Aviso tipo="informacion" mensaje={t.cubierto} testID="aviso-cubierto" />
            ) : (
              <Entrada indice={2}>
                <View style={estilos.campos}>
                  <Controller
                    control={formulario.control}
                    name="metodo"
                    render={({ field, fieldState }) => (
                      <View style={estilos.metodo}>
                        <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                          {t.metodo}
                        </Text>
                        <View accessibilityRole="radiogroup" style={estilos.chips}>
                          {METODOS_PAGO_FINAL.map((metodo) => (
                            <Chip
                              key={metodo}
                              etiqueta={t.metodos[metodo]}
                              seleccionado={field.value === metodo}
                              alPresionar={() => field.onChange(metodo)}
                              testID={`metodo-${metodo}`}
                            />
                          ))}
                        </View>
                        {fieldState.error?.message ? (
                          <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                            {fieldState.error.message}
                          </Text>
                        ) : null}
                      </View>
                    )}
                  />
                  <Controller
                    control={formulario.control}
                    name="monto"
                    render={({ field, fieldState }) => (
                      <CampoTexto
                        etiqueta={t.monto}
                        keyboardType="decimal-pad"
                        editable={!mutacion.isPending}
                        value={field.value}
                        onChangeText={field.onChange}
                        onBlur={field.onBlur}
                        error={fieldState.error?.message}
                        testID="campo-monto"
                      />
                    )}
                  />
                  {conAjuste ? (
                    <Controller
                      control={formulario.control}
                      name="motivoAjuste"
                      render={({ field, fieldState }) => (
                        <CampoTexto
                          etiqueta={t.motivoAjuste}
                          placeholder={t.pistaMotivo}
                          ayuda={t.ayudaMotivo}
                          maxLength={MAXIMO_MOTIVO_AJUSTE}
                          editable={!mutacion.isPending}
                          returnKeyType="done"
                          value={field.value}
                          onChangeText={field.onChange}
                          onBlur={field.onBlur}
                          error={fieldState.error?.message}
                          testID="campo-motivo-ajuste"
                        />
                      )}
                    />
                  ) : null}
                </View>
              </Entrada>
            )}
          </>
        )}
      </KeyboardAwareScrollView>

      {disponible ? (
        <HojaServicioRealizado
          visible={hojaServicioAbierta}
          barberiaId={cita.barberia.id}
          barberoId={cita.barbero.id}
          servicioReservadoId={cita.servicio.id}
          servicioElegidoId={realizado?.id ?? cita.servicio.id}
          anticipoPagado={anticipo}
          alElegir={elegirServicio}
          alCerrar={() => setHojaServicioAbierta(false)}
        />
      ) : null}

      {disponible ? (
        <KeyboardStickyView offset={{ closed: 0, opened: margenes.bottom }}>
          <BarraInferior>
            <Boton
              etiqueta={t.completar}
              cargando={mutacion.isPending}
              deshabilitado={!iniciada}
              alPresionar={completar}
              testID="boton-completar-cita"
            />
          </BarraInferior>
        </KeyboardStickyView>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacioOpcion, paddingHorizontal: espacios.espacio5 },
  estado: { gap: espacios.espacio4 },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
  },
  cabecera: { gap: espacios.espacio1 },
  tarjeta: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  linea: { height: 1, marginVertical: espacios.espacio1 },
  sugerido: { fontVariant: ['tabular-nums'] },
  campos: { gap: espacios.espacioOpcion },
  metodo: { gap: espacios.espacio2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
});
