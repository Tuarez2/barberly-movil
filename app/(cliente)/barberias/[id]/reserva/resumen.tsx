// Reserva 4 Resumen (App 2.0, nodo 70:410; RES-05, RES-06, RES-12, T3.8 y T3.10). La app arma el
// resumen con lo ya consultado (sin endpoint propio): barbería, servicio, barbero o Cualquiera
// disponible, fecha y hora en la zona de la barbería, duración y precio, en un ticket, más notas
// opcionales. Confirmar hace POST /citas con una claveIdempotencia creada al entrar y reutilizada en
// cada intento (D2): un doble toque o un reintento tras un corte de red no crean dos citas.
// HORARIO_OCUPADO vuelve al paso 3 con su aviso (variante 69:432); los demás rechazos ofrecen elegir
// otra hora. La foto de referencia opcional (T4.11, RES-14) se elige aquí y se sube con PUT
// /citas/:id/foto-referencia apenas se crea la cita; si esa subida falla, la cita sigue válida y Cita
// lista lo avisa para reintentar (CU-07 A6).
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { z } from 'zod';

import { reiniciarOfertaDeBarbero, useBarberia } from '@/api/barberias';
import { CODIGOS_RECHAZO, useCrearCita, useSubirFotoReferencia } from '@/api/citas';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import {
  esquemaCrearCita,
  MAXIMO_NOTAS_CITA,
  type BarberoBarberia,
  type DetalleBarberia,
  type EntradaCrearCita,
  type ServicioBarberia,
} from '@/api/contrato';
import {
  descartarFotoPruebateloReserva,
  fotoPruebateloReserva,
  prepararFotoPruebateloParaSubir,
  useFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { FilaDato } from '@/componentes/fila-dato';
import {
  descartarFoto,
  FotoReferenciaCita,
  useFotoPendiente,
} from '@/componentes/foto-referencia-cita';
import { Icono } from '@/componentes/icono';
import { Perforado } from '@/componentes/perforado';
import { progresoPaso, rutaPaso, useEstadoReserva } from '@/reserva/estado-reserva';
import { ContenidoConsultas, PantallaPaso, VolverAElegir } from '@/reserva/pantalla-paso';
import { mensajesReglasBarberia } from '@/reserva/reglas-reserva';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import {
  fechaLocal,
  horaLocal,
  limiteCancelacion,
  mayuscula,
  partesFecha,
  sumarDias,
} from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { generarUuid } from '@/utilidades/uuid';

const t = textos.reserva.resumen;
const tBarbero = textos.reserva.barbero;
const tDetalle = textos.detalleBarberia;
const TITULO = [t.titulo[0], { texto: t.titulo[1] }] as const;
const TAMANO_PORTADA = 48;
const TAMANO_RELOJ = 14;
const MS_POR_MINUTO = 60_000;

const esquemaNotas = esquemaCrearCita.pick({ notas: true });
type EntradaNotas = z.input<typeof esquemaNotas>;
type SalidaNotas = z.output<typeof esquemaNotas>;

// El mismo criterio que la API (D6): ISO 8601 con zona y en un bloque de 15 minutos. Un enlace con
// otra cosa no llega a POST /citas: se pide elegir la hora de nuevo.
function esInicioValido(valor: string | null | undefined): valor is string {
  return esquemaCrearCita.shape.iniciaEn.safeParse(valor).success;
}

// Qué ofrecer tras un rechazo de POST /citas. null: se puede reintentar Confirmar (red, INTERNO).
type Salida = 'otra-hora' | 'servicio' | 'barbero' | 'explorar' | null;

const CODIGOS_SELECCION = new Set(['NO_ENCONTRADO', 'RECURSO_INACTIVO', 'SERVICIO_NO_OFRECIDO']);
// Los mismos que ContenidoConsultas muestra como barbería no disponible.
const CODIGOS_NO_DISPONIBLE = new Set(['NO_ENCONTRADO', 'DATOS_INVALIDOS']);

function salidaDe(error: unknown, conBarbero: boolean): Salida {
  if (!(error instanceof ErrorApi)) return null;
  const { codigo } = error;
  // HORARIO_OCUPADO ya volvió al paso 3.
  if (codigo === 'HORARIO_OCUPADO') return null;
  // Con el máximo de citas activas, otra hora no sirve.
  if (codigo === 'LIMITE_DE_CITAS') return 'explorar';
  if (CODIGOS_SELECCION.has(codigo)) return conBarbero ? 'barbero' : 'servicio';
  if (codigo === 'DATOS_INVALIDOS') return erroresPorCampo(error).notas ? null : 'otra-hora';
  return CODIGOS_RECHAZO.has(codigo) ? 'otra-hora' : null;
}

// Sin respuesta clara (sin conexión o falla del servidor) la cita pudo crearse: el reintento debe
// mandar lo mismo con la misma clave, así que las notas ya no se editan.
function esIncierto(error: unknown): boolean {
  return !(error instanceof ErrorApi) || error.codigo === 'SIN_CONEXION' || error.http >= 500;
}

export default function ReservaResumen() {
  const { estado, servicios, barberos, servicio, barbero, problema } = useSeleccionReserva();
  const barberia = useBarberia(estado.barberiaId);

  // Con las tres consultas cargadas y todo válido, el resumen lleva su propia barra con Confirmar.
  // Sin los barberos cargados, un barberoId de la ruta no se puede validar: sin esta espera,
  // Confirmar mandaría la cita sin barbero (Cualquiera disponible) por error.
  const consultas = [barberia, servicios, barberos];
  const noDisponible = consultas.some(
    (c) => c.error instanceof ErrorApi && CODIGOS_NO_DISPONIBLE.has(c.error.codigo),
  );
  const cargadas = consultas.every((c) => c.data !== undefined);
  if (
    cargadas &&
    !noDisponible &&
    barberia.data &&
    servicio &&
    problema === null &&
    esInicioValido(estado.iniciaEn)
  ) {
    return (
      <Confirmar
        barberia={barberia.data}
        servicio={servicio}
        barbero={barbero}
        iniciaEn={estado.iniciaEn}
      />
    );
  }

  const progreso = progresoPaso(4, estado.sinPasoServicio, estado.barberoFijo);

  return (
    <PantallaPaso
      paso={progreso.paso}
      totalPasos={progreso.totalPasos}
      titulo={TITULO}
      testID="reserva-resumen"
    >
      <ContenidoConsultas consultas={consultas} cargando={tBarbero.cargando}>
        {() => {
          if (problema === 'servicio' || !servicio) {
            return (
              <VolverAElegir
                paso="servicio"
                texto={tBarbero.servicioNoDisponible}
                testID="servicio-no-disponible"
              />
            );
          }
          if (problema === 'barbero') {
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
          return <VolverAElegir paso="fecha-hora" texto={t.sinHora} testID="sin-hora" />;
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesConfirmar {
  barberia: DetalleBarberia;
  servicio: ServicioBarberia;
  // undefined = Cualquiera disponible: POST /citas sin barberoId (CU-07 A3).
  barbero: BarberoBarberia | undefined;
  iniciaEn: string;
}

function Confirmar({ barberia, servicio, barbero, iniciaEn }: PropiedadesConfirmar) {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const estado = useEstadoReserva();
  // Una clave por visita al resumen (D2): elegir otra hora abre otro resumen con otra clave.
  const [claveIdempotencia] = useState(generarUuid);
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [notasBloqueadas, setNotasBloqueadas] = useState(false);
  const [preparandoFoto, setPreparandoFoto] = useState(false);
  const mutacion = useCrearCita();
  const subirFoto = useSubirFotoReferencia();
  const foto = useFotoPendiente();
  const fotoPruebatelo = useFotoPruebateloReserva(estado.consultaEstiloId);
  const { control, handleSubmit, setError } = useForm<EntradaNotas, unknown, SalidaNotas>({
    resolver: zodResolver(esquemaNotas),
    defaultValues: { notas: '' },
  });
  const notas = useWatch({ control, name: 'notas' }) ?? '';

  const uriFoto = foto.foto?.uri ?? fotoPruebatelo?.dataUri ?? null;

  const elegirFoto = async () => {
    const eligioNueva = await foto.elegir();
    if (eligioNueva) descartarFotoPruebateloReserva();
  };

  const quitarFoto = () => {
    foto.quitar();
    descartarFotoPruebateloReserva();
  };

  const rutaFechaHora = rutaPaso('fecha-hora', { ...estado, iniciaEn: null });
  const elegirOtraHora = () => router.dismissTo(rutaFechaHora);

  const enviar = (datos: SalidaNotas) => {
    if (enviando.current) return;
    enviando.current = true;
    const entrada: EntradaCrearCita = {
      barberiaId: estado.barberiaId,
      servicioId: servicio.id,
      ...(barbero ? { barberoId: barbero.id } : {}),
      iniciaEn,
      ...(datos.notas ? { notas: datos.notas } : {}),
      // IA-05, RES-13, D-37: la consulta del asesor que llevó a esta reserva (solo con su servicio).
      ...(estado.consultaEstiloId ? { consultaEstiloId: estado.consultaEstiloId } : {}),
      claveIdempotencia,
    };
    mutacion.mutate(entrada, {
      onSuccess: async (cita) => {
        // La cita ya existe: la foto (elegida o preseleccionada de Pruébatelo, D-72) se sube ahora
        // y, si falla, Cita lista lo avisa (CU-07 A6). Los temporales siempre se borran en finally.
        const elegida = foto.soltar();
        const simulacion = elegida ? null : fotoPruebateloReserva(estado.consultaEstiloId);
        descartarFotoPruebateloReserva();
        let fotoParaSubir = elegida;
        let falloFoto = false;
        if (!fotoParaSubir && simulacion) {
          setPreparandoFoto(true);
          try {
            fotoParaSubir = await prepararFotoPruebateloParaSubir(simulacion);
          } catch {
            falloFoto = true;
          } finally {
            setPreparandoFoto(false);
          }
        }
        if (fotoParaSubir) {
          try {
            await subirFoto.mutateAsync({ id: cita.id, uri: fotoParaSubir.uri });
          } catch {
            falloFoto = true;
          } finally {
            descartarFoto(fotoParaSubir);
          }
        }
        if (cita.estado === 'PENDIENTE') {
          router.replace(`/citas/${encodeURIComponent(cita.id)}/anticipo`);
          return;
        }
        router.replace({
          pathname: '/(cliente)/barberias/[id]/reserva/exito',
          params: {
            id: estado.barberiaId,
            citaId: cita.id,
            ...(falloFoto ? { foto: 'fallo' } : {}),
          },
        });
      },
      onError: (error) => {
        enviando.current = false;
        haptica.error();
        if (esIncierto(error)) setNotasBloqueadas(true);
        if (error instanceof ErrorApi && error.codigo === 'HORARIO_OCUPADO') {
          // Variante 69:432: el paso 3 muestra el aviso y recarga la disponibilidad.
          router.dismissTo({
            ...rutaFechaHora,
            params: { ...rutaFechaHora.params, ocupado: '1' },
          });
          return;
        }
        const mensajeNotas = erroresPorCampo(error).notas;
        if (mensajeNotas) setError('notas', { message: mensajeNotas });
      },
    });
  };

  const error = mutacion.error;
  const codigo = error instanceof ErrorApi ? error.codigo : null;
  // Rechazos de negocio: repetir no sirve; se ofrece la salida que corresponde.
  const salidaNormal = mutacion.isError ? salidaDe(error, !!barbero) : null;
  const salida = estado.barberoFijo && salidaNormal === 'barbero' ? 'servicio' : salidaNormal;
  const enNotas = !!erroresPorCampo(error).notas;
  const mostrarAviso = mutacion.isError && codigo !== 'HORARIO_OCUPADO' && !enNotas;
  // IA-05, D-37: NO_ENCONTRADO puede venir de un consultaEstiloId que ya no vale; la salida la
  // descarta para que el siguiente intento vaya sin ella y el error no se repita.
  const estadoSalida = codigo === 'NO_ENCONTRADO' ? { ...estado, consultaEstiloId: null } : estado;
  const salidas = {
    'otra-hora': { etiqueta: t.otraHora, alPresionar: elegirOtraHora },
    servicio: {
      etiqueta: tBarbero.otroServicio,
      alPresionar: () => {
        if (estado.barberoFijo && estado.barberoId) {
          void reiniciarOfertaDeBarbero(clienteConsultas, estado.barberiaId, estado.barberoId);
        }
        router.dismissTo(
          rutaPaso('servicio', {
            barberiaId: estado.barberiaId,
            servicioId: null,
            barberoId: estado.barberoFijo ? estado.barberoId : null,
            barberoFijo: estado.barberoFijo,
          }),
        );
      },
    },
    barbero: {
      etiqueta: tBarbero.otroBarbero,
      alPresionar: () =>
        router.dismissTo(rutaPaso('barbero', { ...estadoSalida, barberoId: null, iniciaEn: null })),
    },
    explorar: {
      etiqueta: textos.reserva.exito.volverExplorar,
      alPresionar: () => router.dismissTo('/explorar'),
    },
  } as const;

  const zona = barberia.zonaHoraria;
  const mensajesReglas = mensajesReglasBarberia(barberia);
  const limite = limiteCancelacion(iniciaEn, barberia.reglas.minutosMinCancelacion, zona);
  const hoyLocal = fechaLocal(new Date(), zona);
  const mananaLocal = sumarDias(hoyLocal, 1);
  const textoCancelacion =
    limite.fecha === hoyLocal
      ? t.puedesCancelarHoy(limite.hora)
      : limite.fecha === mananaLocal
        ? t.puedesCancelarManana(limite.hora)
        : t.puedesCancelarDiaHora(limite.dia, limite.hora);

  const textoPago = barberia.anticipoPosible ? t.pagoPorConfirmar : t.pagoEnBarberia;

  const termina = new Date(
    Date.parse(iniciaEn) + servicio.duracionMinutos * MS_POR_MINUTO,
  ).toISOString();
  const fecha = partesFecha(fechaLocal(new Date(iniciaEn), zona)).completa;
  const progreso = progresoPaso(4, estado.sinPasoServicio, estado.barberoFijo);

  return (
    <PantallaPaso
      paso={progreso.paso}
      totalPasos={progreso.totalPasos}
      titulo={TITULO}
      testID="reserva-resumen"
      ocupado={mutacion.isPending || preparandoFoto || subirFoto.isPending}
      pie={
        <BarraInferior
          nota={
            !enLinea ? (
              <NotaSinConexion />
            ) : (
              <View style={estilos.politica} testID="nota-cancelacion">
                <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
                <Text
                  style={[
                    tipografia.ayuda,
                    estilos.textoPolitica,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {textoCancelacion}
                </Text>
              </View>
            )
          }
        >
          <Boton
            etiqueta={t.confirmar}
            cargando={mutacion.isPending || preparandoFoto || subirFoto.isPending}
            deshabilitado={!enLinea || salida !== null}
            alPresionar={() => void handleSubmit(enviar)()}
            testID="boton-confirmar"
          />
        </BarraInferior>
      }
    >
      <View
        style={[
          estilos.ticket,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="ticket-resumen"
      >
        <CabeceraTicket
          barberia={barberia}
          detalle={t.servicioCon(servicio.nombre, barbero?.nombreVisible ?? tBarbero.cualquiera)}
        />
        <Perforado />
        <View style={estilos.seccionTicket}>
          <FilaDato etiqueta={t.fecha} valor={mayuscula(fecha)} />
          <FilaDato
            etiqueta={t.hora}
            valor={t.rangoHora(horaLocal(iniciaEn, zona), horaLocal(termina, zona))}
          />
          <FilaDato etiqueta={t.duracion} valor={tDetalle.duracion(servicio.duracionMinutos)} />
        </View>
        <Perforado />
        <View style={estilos.seccionTicket}>
          <FilaDato etiqueta={t.precio} valor={tDetalle.precio(servicio.precio)} destacado />
          <Text
            style={[tipografia.ayuda, estilos.lineaPago, { color: colores.colorTextoSecundario }]}
            testID="linea-pago-reserva"
          >
            {textoPago}
          </Text>
        </View>
      </View>

      <View style={estilos.notas}>
        <Controller
          control={control}
          name="notas"
          render={({ field, fieldState }) => (
            <CampoTexto
              etiqueta={t.notas}
              placeholder={t.pistaNotas}
              maxLength={MAXIMO_NOTAS_CITA}
              editable={!notasBloqueadas}
              returnKeyType="done"
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              testID="campo-notas"
            />
          )}
        />
        <Text
          accessibilityLabel={t.etiquetaContador(notas.length, MAXIMO_NOTAS_CITA)}
          style={[tipografia.ayuda, estilos.contador, { color: colores.colorTextoSecundario }]}
        >
          {t.contador(notas.length, MAXIMO_NOTAS_CITA)}
        </Text>
      </View>

      <FotoReferenciaCita
        uri={uriFoto}
        alElegir={() => void elegirFoto()}
        alQuitar={quitarFoto}
        ocupada={preparandoFoto || subirFoto.isPending ? 'subiendo' : null}
        deshabilitada={mutacion.isPending || mutacion.isSuccess}
        error={foto.error}
      />

      {mostrarAviso ? (
        <Aviso mensaje={mensajeDeError(error, mensajesReglas)} testID="aviso-resumen" />
      ) : null}
      {salida ? (
        <Boton
          etiqueta={salidas[salida].etiqueta}
          tipo="secundario"
          alPresionar={salidas[salida].alPresionar}
          testID={`boton-salida-${salida}`}
        />
      ) : null}
    </PantallaPaso>
  );
}

// Portada chica, nombre de la barbería y el servicio con el barbero (Figma 70:445).
function CabeceraTicket({ barberia, detalle }: { barberia: DetalleBarberia; detalle: string }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  return (
    <View
      accessible
      accessibilityLabel={`${barberia.nombre}, ${detalle}`}
      style={estilos.cabeceraTicket}
    >
      {barberia.urlPortada ? (
        <Image
          accessible={false}
          source={{ uri: urlArchivo(barberia.urlPortada) }}
          cachePolicy="disk"
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          style={[estilos.portada, { backgroundColor: colores.colorFondo }]}
        />
      ) : null}
      <View style={estilos.textosCabecera}>
        <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>{barberia.nombre}</Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>{detalle}</Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  ticket: { borderRadius: radios.radioTicket, borderWidth: 1, overflow: 'hidden' },
  cabeceraTicket: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  portada: { borderRadius: radios.radioBoton, height: TAMANO_PORTADA, width: TAMANO_PORTADA },
  textosCabecera: { flex: 1 },
  seccionTicket: {
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  notas: { gap: espacios.espacioIcono },
  contador: { fontVariant: ['tabular-nums'] },
  politica: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoPolitica: { flexShrink: 1 },
  lineaPago: { paddingBottom: espacios.espacio1 },
});
