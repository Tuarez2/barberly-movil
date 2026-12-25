// Reserva 4 Resumen Premium (App 2.0, nodo 70:410; RES-05, RES-06, RES-12, RES-14, D-110).
// Arma el ticket con los datos consultados (sin endpoint propio): barbería, fecha larga, hora
// grande con «hasta HH:mm», Perforado con muescas laterales, filas Servicio y Te atiende con
// enlaces «Cambiar» (sin duplicar pantallas vía dismissTo; sin «Cambiar» barbero con barberoFijo
// de D-109) y Total. Debajo, avisos sin tarjeta sobre el fondo (cancelación y pago) y bloque
// «Para tu barbero» con notas (96 dp, contador 0/200) y foto de referencia discontinua (D-72,
// CU-07 A6). Notas, foto pendiente y clave de idempotencia (D2) viven en borrador-reserva.ts para
// sobrevivir a «Cambiar» y renovarse solo cuando cambian servicio, barbero u hora.
// D-116: si el cliente aún no tiene teléfono, un bloque «Tu teléfono» (decidido al montar o al
// responder la API TELEFONO_REQUERIDO) se valida al confirmar: primero PATCH /usuarios/yo y luego
// POST /citas con la misma clave de idempotencia; si la cita falla, el reintento no vuelve a guardarlo.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useNavigation, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { z } from 'zod';

import { useFreno } from '@/utilidades/freno';
import { reiniciarOfertaDeBarbero, useBarberia } from '@/api/barberias';
import { CODIGOS_RECHAZO, useCrearCita, useSubirFotoReferencia } from '@/api/citas';
import { CLAVE_PERFIL } from '@/api/claves-sesion';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import {
  esquemaCrearCita,
  limpiarCelular,
  MAXIMO_NOTAS_CITA,
  type BarberoBarberia,
  type DetalleBarberia,
  type EntradaCrearCita,
  type PerfilUsuario,
  type ServicioBarberia,
} from '@/api/contrato';
import { resumenCalificacionBarbero } from '@/api/resenas';
import { editarPerfil } from '@/api/usuarios';
import { LEJOS_KM } from '@/asesor/cercania';
import {
  descartarFotoPruebateloReserva,
  fotoPruebateloReserva,
  prepararFotoPruebateloParaSubir,
  useFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import { marcarNotaTocada, notaParaElResumen, useNotaSugerida } from '@/asesor/notas-asesor';
import { noPreguntarPorSimulaciones } from '@/asesor/simulaciones-asesor';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import {
  descartarFoto,
  elegirFotoReferencia,
  FotoReferenciaCita,
} from '@/componentes/foto-referencia-cita';
import { Icono } from '@/componentes/icono';
import { Perforado } from '@/componentes/perforado';
import {
  firmaReserva,
  guardarFotoBorrador,
  guardarNotasBorrador,
  limpiarBorradorReserva,
  obtenerClaveIdempotenciaBorrador,
  obtenerNotasBorrador,
  soltarFotoBorrador,
  useFotoBorrador,
} from '@/reserva/borrador-reserva';
import {
  type PasoReserva,
  progresoPaso,
  rutaPaso,
  useEstadoReserva,
} from '@/reserva/estado-reserva';
import { type NavegadorConReset, resetearPilaAtomica } from '@/reserva/navegacion-reserva';
import { ContenidoConsultas, PantallaPaso, VolverAElegir } from '@/reserva/pantalla-paso';
import { usePagoPrevisto } from '@/reserva/pago-previsto';
import { mensajesReglasBarberia } from '@/reserva/reglas-reserva';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import {
  fechaLocal,
  horaLocal,
  limiteCancelacion,
  partesFecha,
  sumarDias,
} from '@/utilidades/fechas';
import { metrosEntre, ubicacionConocida } from '@/utilidades/ubicacion';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';
import { esquemaTelefonoEcuador } from '@/utilidades/campos-acceso';
import { haptica } from '@/utilidades/haptica';

const t = textos.reserva.resumen;
const tFechaHora = textos.reserva.fechaHora;
const tBarbero = textos.reserva.barbero;
const tDetalle = textos.detalleBarberia;
const TITULO = [t.titulo[0], { texto: t.titulo[1] }] as const;
const TAMANO_LOGO_BARBERIA = 40;
const TAMANO_AVATAR_BARBERO = 36;
const TAMANO_ICONO_AVISO = 16;
const TAMANO_ESTRELLA = 13;
const HIT_SLOP_CAMBIAR = { top: 10, bottom: 10, left: 10, right: 10 };
const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 60 * MS_POR_MINUTO;
// D-145: cada cuánto se revisa el plazo de cancelación con la pantalla abierta.
const INTERVALO_PLAZO_MS = 15_000;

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
  // D-116: se corrige en el bloque «Tu teléfono» y se reintenta con la misma clave.
  if (codigo === 'TELEFONO_REQUERIDO') return null;
  return CODIGOS_RECHAZO.has(codigo) ? 'otra-hora' : null;
}

// Sin respuesta clara (sin conexión o falla del servidor) la cita pudo crearse: el reintento debe
// mandar lo mismo con la misma clave, así que las notas y «Cambiar» ya no se editan.
function esIncierto(error: unknown): boolean {
  // http 0: sin conexión o sin respuesta a tiempo (D-140).
  return !(error instanceof ErrorApi) || error.http === 0 || error.http >= 500;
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
  const frenar = useFreno();
  const navegacion = useNavigation();
  const clienteConsultas = useQueryClient();
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const enLinea = useEnLinea();
  const estado = useEstadoReserva();
  const ahora = useAhoraVisible(INTERVALO_PLAZO_MS);

  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const eligiendoFoto = useRef(false);
  const [notasBloqueadas, setNotasBloqueadas] = useState(false);
  const [preparandoFoto, setPreparandoFoto] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const mutacion = useCrearCita();
  const subirFoto = useSubirFotoReferencia();
  // D-116: se decide al montar con el perfil que ya hay en caché (sin esperarlo: sin perfil o sin
  // conexión la pantalla queda como siempre y la API decide). Una vez visible no se oculta.
  const [pedirTelefono, setPedirTelefono] = useState(() => {
    const perfil = clienteConsultas.getQueryData<PerfilUsuario>(CLAVE_PERFIL);
    return perfil !== undefined && !perfil.telefono;
  });
  const [telefono, setTelefono] = useState('');
  const [telefonoGuardado, setTelefonoGuardado] = useState(false);
  const [errorTelefono, setErrorTelefono] = useState<string | undefined>();
  const campoTelefono = useRef<ComponentRef<typeof TextInput>>(null);
  // Cuenta las veces que hay que llevar el foco (y el desplazamiento) al campo del teléfono.
  const [enfoqueTelefono, setEnfoqueTelefono] = useState(0);
  useEffect(() => {
    if (enfoqueTelefono > 0) campoTelefono.current?.focus();
  }, [enfoqueTelefono]);
  const guardarTelefono = useMutation({ mutationFn: editarPerfil, gcTime: 0 });
  const fotoBorrador = useFotoBorrador(estado.barberiaId);
  const fotoPruebatelo = useFotoPruebateloReserva(estado.consultaEstiloId);

  const { control, handleSubmit, setError, setValue, getValues } = useForm<
    EntradaNotas,
    unknown,
    SalidaNotas
  >({
    resolver: zodResolver(esquemaNotas),
    defaultValues: { notas: obtenerNotasBorrador(estado.barberiaId) },
  });
  const notas = useWatch({ control, name: 'notas' }) ?? '';
  // D-128: «Dile a tu barbero» del asesor llega escrito; nunca pisa lo que el cliente escribió y
  // se quita si la reserva deja de ser la de esa consulta.
  const notaSugerida = useNotaSugerida();
  useEffect(() => {
    if (notasBloqueadas) return;
    const nueva = notaParaElResumen(estado.consultaEstiloId, getValues('notas') ?? '');
    if (nueva === null) return;
    setValue('notas', nueva);
    guardarNotasBorrador(estado.barberiaId, nueva);
  }, [estado.consultaEstiloId, estado.barberiaId, notasBloqueadas, getValues, setValue]);

  const pago = usePagoPrevisto(
    estado.barberiaId,
    servicio.id,
    iniciaEn,
    Boolean(barberia.anticipoPosible),
  );
  const anticipo = pago.tipo === 'anticipo' ? pago.datos : null;

  const uriFoto = fotoBorrador?.uri ?? fotoPruebatelo?.dataUri ?? null;
  const ocupado =
    mutacion.isPending || preparandoFoto || subirFoto.isPending || guardarTelefono.isPending;
  const edicionBloqueada = ocupado || notasBloqueadas || mutacion.isSuccess;

  const elegirFoto = async () => {
    if (eligiendoFoto.current || edicionBloqueada) return;
    eligiendoFoto.current = true;
    setErrorFoto(null);
    try {
      const nueva = await elegirFotoReferencia();
      if (nueva) {
        guardarFotoBorrador(estado.barberiaId, nueva);
        descartarFotoPruebateloReserva();
      }
    } catch {
      haptica.error();
      setErrorFoto(textos.fotoReferencia.noSePudoPreparar);
    } finally {
      eligiendoFoto.current = false;
    }
  };

  const quitarFoto = () => {
    setErrorFoto(null);
    guardarFotoBorrador(estado.barberiaId, null);
    descartarFotoPruebateloReserva();
  };

  const zona = barberia.zonaHoraria;
  const fechaActual = fechaLocal(new Date(iniciaEn), zona);
  const rutaFechaHoraSinHora = rutaPaso('fecha-hora', {
    ...estado,
    iniciaEn: null,
  });
  const elegirOtraHora = () => frenar(() => router.dismissTo(rutaFechaHoraSinHora));

  // D-110, T10.131: si el paso destino ya está en la pila de reserva, volvemos con dismissTo sin
  // duplicar; si se saltó al entrar (servicio desde detalle o «Quiero este corte»), reseteamos la
  // pila de la reserva en una sola acción atómica para que Atrás salga al detalle de la barbería
  // sin carreras entre dismissAll y replace.
  const volverAlPaso = (paso: PasoReserva, destino: ReturnType<typeof rutaPaso>) => {
    const rutas = navegacion.getState?.()?.routes;
    if (!rutas || rutas.some((ruta) => ruta.name === paso)) {
      frenar(() => router.dismissTo(destino));
      return;
    }
    const reseteado = resetearPilaAtomica(
      navegacion as unknown as NavegadorConReset,
      [{ name: paso, params: destino.params }],
      0,
    );
    if (!reseteado) frenar(() => router.replace(destino));
  };
  const cambiarHora = () => {
    if (edicionBloqueada) return;
    volverAlPaso(
      'fecha-hora',
      rutaPaso('fecha-hora', {
        ...estado,
        fecha: fechaActual,
        iniciaEn,
      }),
    );
  };
  const cambiarServicio = () => {
    if (edicionBloqueada) return;
    volverAlPaso(
      'servicio',
      rutaPaso('servicio', {
        ...estado,
        fecha: fechaActual,
        iniciaEn,
        cambiar: 'servicio',
      }),
    );
  };
  const cambiarBarbero = () => {
    if (edicionBloqueada || estado.barberoFijo) return;
    volverAlPaso(
      'barbero',
      rutaPaso('barbero', {
        ...estado,
        fecha: fechaActual,
        iniciaEn,
        cambiar: 'barbero',
      }),
    );
  };

  const enviar = async (datos: SalidaNotas) => {
    if (enviando.current) return;
    enviando.current = true;
    // D-116: valida y guarda el teléfono antes de crear la cita; sin él no se envía nada.
    if (pedirTelefono && !telefonoGuardado) {
      const analisis = esquemaTelefonoEcuador.safeParse(telefono);
      if (!analisis.success) {
        enviando.current = false;
        haptica.error();
        setErrorTelefono(analisis.error.issues[0]?.message ?? t.telefonoInvalido);
        setEnfoqueTelefono((veces) => veces + 1);
        return;
      }
      try {
        await guardarTelefono.mutateAsync({ telefono: analisis.data });
        setTelefonoGuardado(true);
        void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      } catch (fallo) {
        enviando.current = false;
        haptica.error();
        setErrorTelefono(erroresPorCampo(fallo).telefono ?? mensajeDeError(fallo));
        setEnfoqueTelefono((veces) => veces + 1);
        return;
      }
    }
    // D2 y D-110: misma clave mientras servicio, barbero y hora no cambien; clave nueva si
    // cualquiera cambió al volver de «Cambiar».
    const claveIdempotencia = obtenerClaveIdempotenciaBorrador(
      estado.barberiaId,
      firmaReserva({
        servicioId: servicio.id,
        barberoId: barbero?.id ?? null,
        iniciaEn,
      }),
    );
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
        const elegida = soltarFotoBorrador(estado.barberiaId);
        const simulacion = elegida ? null : fotoPruebateloReserva(estado.consultaEstiloId);
        limpiarBorradorReserva();
        descartarFotoPruebateloReserva();
        // D-128: con la cita hecha ya no se pregunta por las simulaciones sin guardar.
        noPreguntarPorSimulaciones();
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
          // D-146: decide el servidor; si el importe no es el que se mostró, el pago lo avisa.
          // 'nuevo': se había dicho que se pagaba en la barbería.
          const cambio =
            pago.tipo === 'en-barberia' && cita.politicaAnticipo
              ? 'nuevo'
              : anticipo !== null &&
                  cita.politicaAnticipo &&
                  cita.politicaAnticipo.monto !== anticipo.monto
                ? '1'
                : null;
          router.replace(
            `/citas/${encodeURIComponent(cita.id)}/anticipo${cambio ? `?cambio=${cambio}` : ''}`,
          );
          return;
        }
        router.replace({
          pathname: '/(cliente)/barberias/[id]/reserva/exito',
          params: {
            id: estado.barberiaId,
            citaId: cita.id,
            ...(falloFoto ? { foto: 'fallo' } : {}),
            ...(anticipo !== null ? { sinAnticipo: '1' } : {}),
          },
        });
      },
      onError: (error) => {
        enviando.current = false;
        haptica.error();
        if (error instanceof ErrorApi && error.codigo === 'TELEFONO_REQUERIDO') {
          // La API manda: el perfil en caché estaba desactualizado. Se muestra el bloque y se enfoca.
          setPedirTelefono(true);
          setTelefonoGuardado(false);
          setErrorTelefono(mensajeDeError(error));
          setEnfoqueTelefono((veces) => veces + 1);
          return;
        }
        if (esIncierto(error)) setNotasBloqueadas(true);
        if (error instanceof ErrorApi && error.codigo === 'HORARIO_OCUPADO') {
          // Variante 69:432: el paso 3 muestra el aviso y recarga la disponibilidad.
          router.dismissTo({
            ...rutaFechaHoraSinHora,
            params: { ...rutaFechaHoraSinHora.params, ocupado: '1' },
          });
          return;
        }
        if (error instanceof ErrorApi && error.codigo === 'CRUCE_DEL_CLIENTE') {
          // D-112: vuelve al paso 3 con el aviso y conserva notas y foto en el borrador.
          router.dismissTo({
            ...rutaFechaHoraSinHora,
            params: { ...rutaFechaHoraSinHora.params, cruce: '1' },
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
  const mostrarAviso =
    mutacion.isError &&
    codigo !== 'HORARIO_OCUPADO' &&
    codigo !== 'CRUCE_DEL_CLIENTE' &&
    codigo !== 'TELEFONO_REQUERIDO' &&
    !enNotas;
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
      alPresionar: () => {
        limpiarBorradorReserva();
        router.dismissTo('/explorar');
      },
    },
  } as const;

  const mensajesReglas = mensajesReglasBarberia(barberia);
  // Con anticipo manda el plazo que devuelve la consulta: es el que quedará congelado.
  const minutosCancelacion = anticipo
    ? (Date.parse(iniciaEn) - Date.parse(anticipo.devolucionHastaEn)) / MS_POR_MINUTO
    : barberia.reglas.minutosMinCancelacion;
  const limite = limiteCancelacion(iniciaEn, minutosCancelacion, zona);
  const hoyLocal = fechaLocal(ahora, zona);
  const mananaLocal = sumarDias(hoyLocal, 1);
  // RN-13: justo en el límite todavía se puede.
  const faltaParaElPlazo =
    Date.parse(iniciaEn) - minutosCancelacion * MS_POR_MINUTO - ahora.getTime();
  const plazoVencido = faltaParaElPlazo < 0;
  // D-146: con anticipo, cancelar y recuperarlo tienen el mismo límite y se dicen en una frase.
  const textosPlazo = anticipo
    ? {
        pronto: t.soloDevolucionHasta,
        hoy: t.devolucionHoy,
        manana: t.devolucionManana,
        diaHora: t.devolucionDiaHora,
      }
    : {
        pronto: t.soloPuedesCancelarHasta,
        hoy: t.puedesCancelarHoy,
        manana: t.puedesCancelarManana,
        diaHora: t.puedesCancelarDiaHora,
      };
  const textoCancelacion =
    faltaParaElPlazo < MS_POR_HORA
      ? textosPlazo.pronto(limite.hora)
      : limite.fecha === hoyLocal
        ? textosPlazo.hoy(limite.hora)
        : limite.fecha === mananaLocal
          ? textosPlazo.manana(limite.hora)
          : textosPlazo.diaHora(limite.dia, limite.hora);
  // D-145: solo con la posición que ya se conoce (RN-BUS-A).
  const posicion = ubicacionConocida();
  const kmHastaBarberia =
    posicion && barberia.latitud !== null && barberia.longitud !== null
      ? metrosEntre(posicion, { lat: barberia.latitud, lng: barberia.longitud }) / 1000
      : null;

  const textoPago = anticipo
    ? t.tendrasMinutos(anticipo.minutosParaPagar)
    : pago.tipo === 'en-barberia'
      ? t.pagoEnBarberia
      : t.pagoPorConfirmar;
  // El mismo mensaje que daría al confirmar; si ya se confirmó y falló, no se repite.
  const mensajeRechazo =
    pago.tipo === 'rechazo' && !mostrarAviso ? mensajeDeError(pago.error, mensajesReglas) : null;

  const termina = new Date(
    Date.parse(iniciaEn) + servicio.duracionMinutos * MS_POR_MINUTO,
  ).toISOString();
  const horaInicioTexto = horaLocal(iniciaEn, zona);
  const horaFinTexto = horaLocal(termina, zona);
  const partesCita = partesFecha(fechaActual);
  const fechaLarga = partesCita.completa.replace(/,/g, '');
  const diaDeLaBarra =
    fechaActual === hoyLocal
      ? tFechaHora.hoy
      : fechaActual === mananaLocal
        ? tFechaHora.manana
        : `${partesCita.diaSemana} ${partesCita.dia} ${partesCita.mesCorto}`;
  // D-135: si la barbería puede pedir anticipo, el total es parte de una suma de pago.
  const precioTexto = barberia.anticipoPosible
    ? tDetalle.precioExacto(servicio.precio)
    : tDetalle.precio(servicio.precio);
  const duracionTexto = tDetalle.duracion(servicio.duracionMinutos);
  const progreso = progresoPaso(4, estado.sinPasoServicio, estado.barberoFijo);
  const calificacionBarbero = barbero
    ? resumenCalificacionBarbero(
        barbero.calificacionPromedio,
        barbero.totalResenas,
        tDetalle.barberoNuevo,
      )
    : null;
  const fechaLargaAccesible = fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1);
  const etiquetaBarberia = t.etiquetaBarberia(barberia.nombre, barberia.direccion);
  const etiquetaFechaHora = t.etiquetaFechaHora(fechaLargaAccesible, horaInicioTexto, horaFinTexto);
  const etiquetaServicio = t.etiquetaServicio(servicio.nombre, servicio.duracionMinutos);
  const etiquetaTeAtiende = barbero
    ? t.etiquetaTeAtiende(
        barbero.nombreVisible,
        calificacionBarbero?.conPromedio ? calificacionBarbero.promedioCorto : null,
        barbero.totalResenas,
      )
    : t.etiquetaTeAtiendeCualquiera;
  const etiquetaTotal = t.etiquetaTotal(servicio.precio, Boolean(barberia.anticipoPosible));

  return (
    <PantallaPaso
      paso={progreso.paso}
      totalPasos={progreso.totalPasos}
      titulo={TITULO}
      testID="reserva-resumen"
      ocupado={ocupado}
      pie={
        <BarraInferior
          etiqueta={tFechaHora.tuCita}
          estiloEtiqueta="bloque"
          valor={tFechaHora.cuandoRapido(diaDeLaBarra, horaInicioTexto)}
          varianteValor="marca"
          nota={!enLinea ? <NotaSinConexion /> : undefined}
        >
          <Boton
            etiqueta={anticipo ? t.reservarYPagar : t.confirmar}
            {...(anticipo ? { etiquetaAccesible: t.etiquetaReservarYPagar(anticipo.monto) } : {})}
            cargando={ocupado}
            etiquetaEnCurso={textos.enCurso.reservando}
            deshabilitado={!enLinea || salida !== null}
            alPresionar={() => void handleSubmit(enviar)()}
            testID="boton-confirmar"
          />
        </BarraInferior>
      }
    >
      {kmHastaBarberia !== null && kmHastaBarberia > LEJOS_KM ? (
        <Aviso
          tipo="informacion"
          mensaje={t.barberiaLejos(Math.round(kmHastaBarberia))}
          testID="aviso-barberia-lejos"
        />
      ) : null}
      <View
        style={[
          estilos.ticket,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="ticket-resumen"
      >
        <View style={estilos.parteSuperior}>
          <View accessible accessibilityLabel={etiquetaBarberia} style={estilos.cabeceraBarberia}>
            {barberia.urlPortada ? (
              <Image
                accessible={false}
                source={{ uri: urlArchivo(barberia.urlPortada) }}
                cachePolicy="disk"
                contentFit="cover"
                transition={reducir ? 0 : movimiento.duracionBase}
                style={[estilos.logoBarberia, { backgroundColor: colores.colorFondo }]}
                testID="portada-ticket-resumen"
              />
            ) : (
              <View
                style={[
                  estilos.logoBarberia,
                  estilos.inicialCaja,
                  {
                    backgroundColor: colores.colorFondo,
                    borderColor: colores.colorBorde,
                  },
                ]}
                testID="inicial-barberia-resumen"
              >
                <Text style={[tipografia.inicial, { color: colores.colorTinta }]}>
                  {barberia.nombre.trim().charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={estilos.textosBarberia}>
              <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                {barberia.nombre}
              </Text>
              {barberia.direccion ? (
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {barberia.direccion}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={estilos.filaFechaHora}>
            <View accessible accessibilityLabel={etiquetaFechaHora} style={estilos.bloqueFechaHora}>
              <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                {fechaLarga}
              </Text>
              <View style={estilos.horaYFin}>
                <Text style={[tipografia.horaResumen, { color: colores.colorTinta }]}>
                  {horaInicioTexto}
                </Text>
                <Text
                  style={[
                    tipografia.cuerpoMedio,
                    estilos.hastaHora,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {t.hastaHora(horaFinTexto)}
                </Text>
              </View>
            </View>
            <EnlaceCambiar
              etiquetaAccesible={t.etiquetaCambiarHora}
              deshabilitado={edicionBloqueada}
              alPresionar={cambiarHora}
              testID="boton-cambiar-hora"
            />
          </View>
        </View>

        <Perforado conMuescas />

        <View style={estilos.filasTicket}>
          <View style={estilos.filaDetalle}>
            <View accessible accessibilityLabel={etiquetaServicio} style={estilos.filaTexto}>
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.servicio}
              </Text>
              <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                {tFechaHora.servicioDuracion(servicio.nombre, duracionTexto)}
              </Text>
            </View>
            <EnlaceCambiar
              etiquetaAccesible={t.etiquetaCambiarServicio}
              deshabilitado={edicionBloqueada}
              alPresionar={cambiarServicio}
              testID="boton-cambiar-servicio"
            />
          </View>

          <View style={[estilos.divisor, { backgroundColor: colores.colorBorde }]} />

          <View style={estilos.filaDetalle}>
            <View
              accessible
              accessibilityLabel={etiquetaTeAtiende}
              style={estilos.barberoConAvatar}
            >
              {barbero?.urlFoto ? (
                <Image
                  accessible={false}
                  source={{ uri: urlArchivo(barbero.urlFoto) }}
                  cachePolicy="disk"
                  contentFit="cover"
                  transition={reducir ? 0 : movimiento.duracionBase}
                  style={[estilos.avatarBarbero, { backgroundColor: colores.colorFondo }]}
                  testID="avatar-barbero-resumen-foto"
                />
              ) : (
                <View
                  style={[
                    estilos.avatarBarbero,
                    estilos.inicialCaja,
                    {
                      backgroundColor: colores.colorFondo,
                      borderColor: colores.colorBorde,
                    },
                  ]}
                  testID="avatar-barbero-resumen-inicial"
                >
                  {barbero ? (
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
                    </Text>
                  ) : (
                    <Icono nombre="usuarios" color={colores.colorTextoSecundario} tamano={18} />
                  )}
                </View>
              )}
              <View style={estilos.filaTexto}>
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.teAtiende}
                </Text>
                {barbero ? (
                  <View style={estilos.lineaBarbero}>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {barbero.nombreVisible}
                    </Text>
                    {calificacionBarbero ? (
                      <View style={estilos.calificacion}>
                        {calificacionBarbero.conPromedio ? (
                          <Icono
                            nombre="estrella"
                            color={colores.colorAcentoTexto}
                            relleno={colores.colorAcentoTexto}
                            tamano={TAMANO_ESTRELLA}
                          />
                        ) : null}
                        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                          {calificacionBarbero.textoSinEstrella}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                    {t.teAsignamosUno}
                  </Text>
                )}
              </View>
            </View>
            {estado.barberoFijo ? null : (
              <EnlaceCambiar
                etiquetaAccesible={t.etiquetaCambiarBarbero}
                deshabilitado={edicionBloqueada}
                alPresionar={cambiarBarbero}
                testID="boton-cambiar-barbero"
              />
            )}
          </View>

          <View style={[estilos.divisor, { backgroundColor: colores.colorBorde }]} />

          <View accessible accessibilityLabel={etiquetaTotal} style={estilos.filaTotal}>
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{t.total}</Text>
            <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>
              {precioTexto}
            </Text>
          </View>

          {anticipo ? (
            // D-146: entra debajo del total, sin mover lo que se está leyendo.
            <Entrada>
              <View style={estilos.importes} testID="importes-anticipo">
                <FilaImporte etiqueta={t.pagasAhora} monto={anticipo.monto} />
                <FilaImporte etiqueta={t.enBarberia} monto={anticipo.saldo} />
              </View>
            </Entrada>
          ) : null}
        </View>
      </View>

      <View style={estilos.avisos}>
        {plazoVencido ? (
          <Aviso
            tipo="espera"
            mensaje={anticipo ? t.yaNoHayDevolucion : t.yaNoPodrasCancelar}
            testID="aviso-plazo-vencido"
          />
        ) : (
          <View style={estilos.filaAviso} testID="nota-cancelacion">
            <Icono
              nombre="calendario"
              color={colores.colorTextoSecundario}
              tamano={TAMANO_ICONO_AVISO}
            />
            <Text
              style={[
                tipografia.detalle,
                estilos.textoAviso,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {textoCancelacion}
            </Text>
          </View>
        )}
        {pago.tipo === 'rechazo' ? (
          mensajeRechazo ? (
            <Aviso mensaje={mensajeRechazo} testID="aviso-pago-reserva" />
          ) : null
        ) : (
          <View style={estilos.filaAviso} testID="linea-pago-reserva">
            <Icono
              nombre="tarjeta"
              color={colores.colorTextoSecundario}
              tamano={TAMANO_ICONO_AVISO}
            />
            {pago.tipo === 'cargando' ? (
              <View
                accessibilityLabel={t.calculandoPago}
                accessibilityRole="progressbar"
                style={estilos.textoAviso}
                testID="esqueleto-pago-reserva"
              >
                <Esqueleto ancho="70%" alto={14} />
              </View>
            ) : (
              <Text
                style={[
                  tipografia.detalle,
                  estilos.textoAviso,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {textoPago}
              </Text>
            )}
          </View>
        )}
      </View>

      {pedirTelefono ? (
        <View style={estilos.bloqueTelefono} testID="bloque-telefono-reserva">
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.tuTelefono}
          </Text>
          <CampoTexto
            ref={campoTelefono}
            etiqueta={t.telefonoEtiqueta}
            icono="telefono"
            ayuda={t.telefonoAyuda}
            autoComplete="tel"
            keyboardType="number-pad"
            textContentType="telephoneNumber"
            placeholder={textos.registro.pistaTelefono}
            editable={!telefonoGuardado && !ocupado}
            value={telefono}
            onChangeText={(texto) => {
              setTelefono(limpiarCelular(texto));
              setErrorTelefono(undefined);
            }}
            error={errorTelefono}
            testID="campo-telefono-reserva"
          />
        </View>
      ) : null}

      <View style={estilos.paraTuBarbero}>
        <View style={estilos.cabeceraParaBarbero}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.paraTuBarbero}
          </Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {barbero ? t.paraTuBarberoAyuda(barbero.nombreVisible) : t.paraTuBarberoAyudaCualquiera}
          </Text>
        </View>

        <View style={estilos.notas}>
          <Controller
            control={control}
            name="notas"
            render={({ field, fieldState }) => (
              <CampoTexto
                etiqueta={t.notasEtiqueta}
                placeholder={t.pistaNotasEjemplo}
                areaTexto
                submitBehavior="blurAndSubmit"
                returnKeyType="done"
                maxLength={MAXIMO_NOTAS_CITA}
                editable={!notasBloqueadas}
                value={field.value ?? ''}
                onChangeText={(texto) => {
                  // La API rechaza saltos de línea en notas (RN / contrato): limpia texto pegado.
                  const limpio = texto.replace(/[\r\n]+/g, ' ');
                  field.onChange(limpio);
                  marcarNotaTocada();
                  guardarNotasBorrador(estado.barberiaId, limpio);
                }}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                testID="campo-notas"
              />
            )}
          />
          {notas !== '' && notas === notaSugerida ? (
            <Text
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
              testID="nota-sugerida"
            >
              {textos.asesor.notaSugerida}
            </Text>
          ) : null}
          <Text
            accessibilityLabel={t.etiquetaContador(notas.length, MAXIMO_NOTAS_CITA)}
            style={[tipografia.ayuda, estilos.contador, { color: colores.colorTextoSecundario }]}
          >
            {t.contador(notas.length, MAXIMO_NOTAS_CITA)}
          </Text>
        </View>

        <FotoReferenciaCita
          variante="resumen"
          uri={uriFoto}
          alElegir={() => void elegirFoto()}
          alQuitar={quitarFoto}
          ocupada={preparandoFoto || subirFoto.isPending ? 'subiendo' : null}
          deshabilitada={edicionBloqueada}
          error={errorFoto}
        />
      </View>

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

interface PropiedadesEnlaceCambiar {
  etiquetaAccesible: string;
  deshabilitado: boolean;
  alPresionar: () => void;
  testID: string;
}

// Regla de contraste §2: sobre tarjetas el enlace va en tinta subrayada, con área táctil ≥ 48 dp.
function FilaImporte({ etiqueta, monto }: { etiqueta: string; monto: string }) {
  const { colores } = useTema();
  const valor = tDetalle.precioExacto(monto);
  return (
    <View accessible accessibilityLabel={`${etiqueta} ${valor}`} style={estilos.filaImporte}>
      <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>{etiqueta}</Text>
      <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{valor}</Text>
    </View>
  );
}

function EnlaceCambiar({
  etiquetaAccesible,
  deshabilitado,
  alPresionar,
  testID,
}: PropiedadesEnlaceCambiar) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      hitSlop={HIT_SLOP_CAMBIAR}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[estilos.enlaceCambiar, deshabilitado && estilos.deshabilitado]}
      testID={testID}
    >
      <View
        style={[estilos.subrayado, { borderBottomColor: colores.colorTinta }]}
        testID={`${testID}-subrayado`}
      >
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
          {t.cambiar}
        </Text>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  bloqueTelefono: { gap: espacios.espacio3 },
  ticket: {
    borderRadius: radios.radioTicket,
    borderWidth: 1,
    overflow: 'hidden',
  },
  parteSuperior: {
    gap: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio4,
    paddingBottom: espacios.espacio3,
  },
  cabeceraBarberia: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  logoBarberia: {
    borderRadius: radios.radioBoton,
    height: TAMANO_LOGO_BARBERIA,
    width: TAMANO_LOGO_BARBERIA,
  },
  inicialCaja: {
    alignItems: 'center',
    borderWidth: 1,
    justifyContent: 'center',
  },
  textosBarberia: { flex: 1, gap: espacios.espacio1 },
  filaFechaHora: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  bloqueFechaHora: { flex: 1, gap: espacios.espacio1 },
  horaYFin: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
  hastaHora: { fontVariant: ['tabular-nums'] },
  filasTicket: {
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingBottom: espacios.espacio4,
    paddingTop: espacios.espacio2,
  },
  filaDetalle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  filaTexto: { flex: 1, gap: espacios.espacio1 },
  barberoConAvatar: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  avatarBarbero: {
    borderRadius: radios.radioTotal,
    height: TAMANO_AVATAR_BARBERO,
    width: TAMANO_AVATAR_BARBERO,
  },
  lineaBarbero: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
  calificacion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
  },
  divisor: { height: 1 },
  filaTotal: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: espacios.espacio1,
  },
  importes: { gap: espacios.espacio1 },
  filaImporte: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
  },
  enlaceCambiar: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: espacios.espacio6,
    paddingHorizontal: espacios.espacio1,
  },
  subrayado: { borderBottomWidth: 1, paddingBottom: 1 },
  deshabilitado: { opacity: 0.45 },
  avisos: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio1,
  },
  filaAviso: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  textoAviso: { flex: 1 },
  paraTuBarbero: { gap: espacios.espacio3 },
  cabeceraParaBarbero: { gap: espacios.espacio1 },
  notas: { gap: espacios.espacioIcono },
  contador: {
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
});
