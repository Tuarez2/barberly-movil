// Reserva 4 Resumen (nodo 9:298, RES-05, RES-06, RES-12, T3.8). La app arma el resumen con lo ya
// consultado (sin endpoint propio): barbería, servicio, barbero o Cualquiera disponible, fecha y
// hora en la zona de la barbería, duración y precio, más notas opcionales. Confirmar hace POST /citas
// con una claveIdempotencia creada al entrar y reutilizada en cada intento (D2): un doble toque o un
// reintento tras un corte de red no crean dos citas. HORARIO_OCUPADO vuelve al paso 3 con su aviso
// (variante 22:1589); los demás rechazos ofrecen elegir otra hora.
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { useBarberia } from '@/api/barberias';
import { CODIGOS_RECHAZO, useCrearCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import {
  esquemaCrearCita,
  MAXIMO_NOTAS_CITA,
  type BarberoBarberia,
  type EntradaCrearCita,
  type ServicioBarberia,
} from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { FilaDato } from '@/componentes/fila-dato';
import { rutaPaso, useEstadoReserva } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  ListaTarjeta,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { generarUuid } from '@/utilidades/uuid';

const t = textos.reserva.resumen;
const tBarbero = textos.reserva.barbero;
const tDetalle = textos.detalleBarberia;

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

  return (
    <PantallaPaso paso={4} titulo={t.titulo} subtitulo={t.subtitulo} testID="reserva-resumen">
      <ContenidoConsultas consultas={[barberia, servicios, barberos]} cargando={tBarbero.cargando}>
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
                texto={tBarbero.barberoNoDisponible}
                testID="barbero-no-disponible"
              />
            );
          }
          if (!esInicioValido(estado.iniciaEn)) {
            return <VolverAElegir paso="fecha-hora" texto={t.sinHora} testID="sin-hora" />;
          }
          return (
            <Confirmar
              nombreBarberia={barberia.data?.nombre ?? ''}
              zona={barberia.data?.zonaHoraria ?? ''}
              servicio={servicio}
              barbero={barbero}
              iniciaEn={estado.iniciaEn}
            />
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesConfirmar {
  nombreBarberia: string;
  zona: string;
  servicio: ServicioBarberia;
  // undefined = Cualquiera disponible: POST /citas sin barberoId (CU-07 A3).
  barbero: BarberoBarberia | undefined;
  iniciaEn: string;
}

function Confirmar({ nombreBarberia, zona, servicio, barbero, iniciaEn }: PropiedadesConfirmar) {
  const router = useRouter();
  const { colores } = useTema();
  const estado = useEstadoReserva();
  // Una clave por visita al resumen (D2): elegir otra hora abre otro resumen con otra clave.
  const [claveIdempotencia] = useState(generarUuid);
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [notasBloqueadas, setNotasBloqueadas] = useState(false);
  const mutacion = useCrearCita();
  const { control, handleSubmit, setError } = useForm<EntradaNotas, unknown, SalidaNotas>({
    resolver: zodResolver(esquemaNotas),
    defaultValues: { notas: '' },
  });
  const notas = useWatch({ control, name: 'notas' }) ?? '';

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
      claveIdempotencia,
    };
    mutacion.mutate(entrada, {
      onSuccess: (cita) => {
        haptica.exito();
        router.replace({
          pathname: '/(cliente)/barberias/[id]/reserva/exito',
          params: { id: estado.barberiaId, citaId: cita.id },
        });
      },
      onError: (error) => {
        enviando.current = false;
        haptica.error();
        if (esIncierto(error)) setNotasBloqueadas(true);
        if (error instanceof ErrorApi && error.codigo === 'HORARIO_OCUPADO') {
          // Variante 22:1589: el paso 3 muestra el aviso y recarga la disponibilidad.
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
  const salida = mutacion.isError ? salidaDe(error, !!barbero) : null;
  const enNotas = !!erroresPorCampo(error).notas;
  const mostrarAviso = mutacion.isError && codigo !== 'HORARIO_OCUPADO' && !enNotas;
  const salidas = {
    'otra-hora': { etiqueta: t.otraHora, alPresionar: elegirOtraHora },
    servicio: {
      etiqueta: tBarbero.otroServicio,
      alPresionar: () =>
        router.dismissTo(
          rutaPaso('servicio', {
            barberiaId: estado.barberiaId,
            servicioId: null,
            barberoId: null,
          }),
        ),
    },
    barbero: {
      etiqueta: tBarbero.otroBarbero,
      alPresionar: () =>
        router.dismissTo(rutaPaso('barbero', { ...estado, barberoId: null, iniciaEn: null })),
    },
    explorar: {
      etiqueta: textos.reserva.exito.volverExplorar,
      alPresionar: () => router.dismissTo('/(cliente)/explorar'),
    },
  } as const;

  return (
    <>
      <ListaTarjeta>
        <FilaDato key="barberia" etiqueta={t.barberia} valor={nombreBarberia} />
        <FilaDato key="servicio" etiqueta={t.servicio} valor={servicio.nombre} />
        <FilaDato
          key="barbero"
          etiqueta={t.barbero}
          valor={barbero?.nombreVisible ?? tBarbero.cualquiera}
        />
        <FilaDato
          key="fecha"
          etiqueta={t.fecha}
          valor={partesFecha(fechaLocal(new Date(iniciaEn), zona)).completa}
        />
        <FilaDato key="hora" etiqueta={t.hora} valor={horaLocal(iniciaEn, zona)} />
        <FilaDato
          key="duracion"
          etiqueta={t.duracion}
          valor={tDetalle.duracion(servicio.duracionMinutos)}
        />
        <FilaDato key="precio" etiqueta={t.precio} valor={tDetalle.precio(servicio.precio)} />
      </ListaTarjeta>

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
          style={[tipografia.textoChico, estilos.contador, { color: colores.colorTextoSecundario }]}
        >
          {t.contador(notas.length, MAXIMO_NOTAS_CITA)}
        </Text>
      </View>

      {mostrarAviso ? <Aviso mensaje={mensajeDeError(error)} testID="aviso-resumen" /> : null}

      <View style={estilos.acciones}>
        <Boton
          etiqueta={t.confirmar}
          cargando={mutacion.isPending}
          deshabilitado={salida !== null}
          alPresionar={() => void handleSubmit(enviar)()}
          testID="boton-confirmar"
        />
        {salida ? (
          <Boton
            etiqueta={salidas[salida].etiqueta}
            tipo="secundario"
            alPresionar={salidas[salida].alPresionar}
            testID={`boton-salida-${salida}`}
          />
        ) : null}
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  notas: { gap: espacios.espacio1 },
  contador: { alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  acciones: { gap: espacios.espacio3 },
});
