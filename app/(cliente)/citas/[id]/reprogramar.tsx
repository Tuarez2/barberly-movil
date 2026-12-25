// Confirmación "antes → después" para reprogramar una cita (E4D.C, T10.10, RES-11, D-71).
// Muestra la fecha/hora y barbero anteriores frente a los nuevos, conserva servicio/duración/precio
// (y anticipo), advierte si la hora nueva ya cae dentro del plazo de cancelación, y al confirmar
// hace PATCH /citas/:id/reprogramar con vibración y aviso breve.
import { useQueryClient } from '@tanstack/react-query';
import {
  useLocalSearchParams,
  useNavigation,
  useRootNavigationState,
  useRouter,
} from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { useBarberia, useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';
import { CODIGOS_RECHAZO, releerCita, useCita, useReprogramarCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { esquemaReprogramarCita } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { ContactoBarberia, tieneContactoBarberia } from '@/componentes/contacto-barberia';
import { EncabezadoPaso } from '@/componentes/encabezado-paso';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { fechaCita, ZONA_CITAS } from '@/componentes/fila-cita';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { rutaPaso } from '@/reserva/estado-reserva';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { MENSAJES_CITA, mensajeDeError } from '@/textos/errores';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.detalleCita.reprogramar;
const tDetalle = textos.detalleCita;
const MS_POR_MINUTO = 60_000;
const TAMANO_ATRAS = 40;

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

function esInicioValido(valor: string): boolean {
  return esquemaReprogramarCita.shape.iniciaEn.safeParse(valor).success;
}

function formatearCuando(iso: string, zona: string): string {
  const fecha = fechaLocal(new Date(iso), zona);
  const partes = partesFecha(fecha);
  return `${partes.diaSemanaLargo} ${partes.dia} ${partes.mesCorto} · ${horaLocal(iso, zona)}`;
}

function telefonoDe(error: ErrorApi): string | null {
  const detalles = error.detalles as { telefono?: unknown } | undefined;
  return typeof detalles?.telefono === 'string' && detalles.telefono ? detalles.telefono : null;
}

function tieneFechaHoraEnEstado(
  estado: { routes?: readonly { name?: string; state?: unknown }[] } | undefined,
): boolean {
  if (!estado?.routes) return false;
  return estado.routes.some(
    (ruta) =>
      ruta.name === 'fecha-hora' ||
      tieneFechaHoraEnEstado(
        ruta.state as { routes?: readonly { name?: string; state?: unknown }[] } | undefined,
      ),
  );
}

export default function PantallaReprogramarCita() {
  const parametros = useLocalSearchParams<{
    id: string;
    barberoId?: string;
    iniciaEn?: string;
    servicioId?: string;
  }>();
  const citaId = unico(parametros.id);
  const barberoParam = unico(parametros.barberoId);
  const iniciaEn = unico(parametros.iniciaEn);
  const servicioParam = unico(parametros.servicioId);

  const router = useRouter();
  const frenar = useFreno();
  const navegacion = useNavigation();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const avisoBreve = useAvisoBreve();
  const consultaCita = useCita(citaId);
  const cita = consultaCita.data;
  const barberiaId = cita?.barberia.id ?? '';
  const consultaBarberia = useBarberia(barberiaId);
  const consultaBarberos = useBarberosBarberia(barberiaId);
  // D-146: llega otro servicio cuando se cambia junto con la hora.
  const cambiaServicio = Boolean(cita && servicioParam && servicioParam !== cita.servicio.id);
  const consultaServicios = useServiciosBarberia(barberiaId, cambiaServicio);
  const servicioNuevo = cambiaServicio
    ? consultaServicios.data?.find((s) => s.id === servicioParam)
    : undefined;
  const mutacion = useReprogramarCita();
  const clienteConsultas = useQueryClient();
  const enviando = useRef(false);
  const [comprobando, setComprobando] = useState(false);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);
  const [ahoraMs] = useState(() => Date.now());
  const [telefonoTardio, setTelefonoTardio] = useState<string | null>(null);

  // T10.123: vuelve al Detalle o a Fecha y hora que ya están en la pila con dismissTo (sin
  // duplicar pantallas ni dejar Fecha y hora debajo del Detalle); solo usa replace en enlace directo.
  const volverAlDetalle = () => {
    const rutas = navegacion.getState?.()?.routes;
    const hayDetalleEnPila = Boolean(
      rutas?.some(
        (ruta) =>
          ruta.name === 'citas/[id]/index' &&
          (ruta.params as { id?: string } | undefined)?.id === citaId,
      ),
    );
    const destino = {
      pathname: '/(cliente)/citas/[id]' as const,
      params: { id: citaId },
    };
    if (hayDetalleEnPila) {
      router.dismissTo(destino);
    } else {
      router.replace(destino);
    }
  };
  const volver = () => (router.canGoBack() ? router.back() : volverAlDetalle());

  const estadoRaiz = useRootNavigationState();
  const hayFechaHoraEnPila = tieneFechaHoraEnEstado(estadoRaiz);
  // T10.133: cuando se llega directo desde «Cambiar barbero» sin Fecha y hora en la pila, se
  // oculta el indicador de pasos («Paso 1 de 1») y queda solo el botón de atrás.
  const encabezado = hayFechaHoraEnPila ? (
    <EncabezadoPaso paso={2} total={2} alVolver={() => frenar(volver)} />
  ) : (
    <View style={estilos.atrasSolo}>
      <BotonCircular
        icono="atras"
        etiqueta={textos.volver}
        tamano={TAMANO_ATRAS}
        alPresionar={() => frenar(volver)}
        testID="boton-volver"
      />
    </View>
  );

  const irAElegirOtraHora = (motivo?: 'ocupado' | 'cruce') => {
    if (!cita) {
      volver();
      return;
    }
    const destino = rutaPaso('fecha-hora', {
      barberiaId: cita.barberia.id,
      servicioId: servicioParam || cita.servicio.id,
      barberoId: barberoParam || cita.barbero.id,
      reprogramarCitaId: cita.id,
    });
    const objetivo = {
      pathname: destino.pathname,
      params:
        motivo === 'ocupado'
          ? { ...destino.params, ocupado: '1' }
          : motivo === 'cruce'
            ? { ...destino.params, cruce: '1' }
            : destino.params,
    };
    if (tieneFechaHoraEnEstado(navegacion.getState?.())) {
      router.dismissTo(objetivo);
    } else {
      router.replace(objetivo);
    }
  };

  if (consultaCita.isPending || !cita) {
    return (
      <View
        style={[
          estilos.pantalla,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
        testID="pantalla-reprogramar"
      >
        <View style={estilos.contenido}>
          {encabezado}
          {consultaCita.isError ? (
            <View style={estilos.bloqueEstado} testID="error-cargar-reprogramar">
              <Aviso mensaje={mensajeDeError(consultaCita.error, MENSAJES_CITA)} />
              <Boton
                etiqueta={tDetalle.reintentar}
                tipo="secundario"
                cargando={consultaCita.isFetching}
                alPresionar={() => void consultaCita.refetch()}
              />
            </View>
          ) : (
            <View
              accessibilityLabel={t.cargando}
              accessibilityRole="progressbar"
              style={estilos.bloqueEstado}
              testID="esqueleto-reprogramar"
            >
              <Esqueleto ancho="65%" alto={34} />
              <Esqueleto alto={160} radio={radios.radioOpcion} />
            </View>
          )}
        </View>
      </View>
    );
  }

  if (cambiaServicio && !servicioNuevo) {
    return (
      <View
        style={[
          estilos.pantalla,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
        testID="pantalla-reprogramar"
      >
        <View style={estilos.contenido}>
          {encabezado}
          {consultaServicios.isPending ? (
            <View
              accessibilityLabel={t.cargando}
              accessibilityRole="progressbar"
              style={estilos.bloqueEstado}
              testID="esqueleto-reprogramar"
            >
              <Esqueleto ancho="65%" alto={34} />
              <Esqueleto alto={160} radio={radios.radioOpcion} />
            </View>
          ) : consultaServicios.isError ? (
            <View style={estilos.bloqueEstado}>
              <Aviso mensaje={mensajeDeError(consultaServicios.error)} />
              <Boton
                etiqueta={tDetalle.reintentar}
                tipo="secundario"
                cargando={consultaServicios.isFetching}
                alPresionar={() => void consultaServicios.refetch()}
              />
            </View>
          ) : (
            <View style={estilos.bloqueEstado}>
              <Aviso mensaje={t.servicioNoDisponible} />
              <Boton etiqueta={t.volverCita} tipo="secundario" alPresionar={volverAlDetalle} />
            </View>
          )}
        </View>
      </View>
    );
  }

  if (!esInicioValido(iniciaEn)) {
    return (
      <View
        style={[
          estilos.pantalla,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
        ]}
        testID="pantalla-reprogramar"
      >
        <View style={estilos.contenido}>
          {encabezado}
          <Aviso mensaje={t.sinHora} />
          <Boton etiqueta={t.otraHora} tipo="secundario" alPresionar={() => irAElegirOtraHora()} />
        </View>
      </View>
    );
  }

  const zona = cita.barberia.zonaHoraria ?? consultaBarberia.data?.zonaHoraria ?? ZONA_CITAS;
  const barberoDestinoId = barberoParam || cita.barbero.id;
  const cambioBarbero = barberoDestinoId !== cita.barbero.id;
  const cambioHora = Date.parse(iniciaEn) !== Date.parse(cita.iniciaEn);
  const barberoDestino = consultaBarberos.data?.find((b) => b.id === barberoDestinoId);
  const nombreBarberoNuevo = barberoDestino?.nombreVisible ?? cita.barbero.nombreVisible;

  const antesCuando = fechaCita(cita, zona).cuando;
  const despuesCuando = formatearCuando(iniciaEn, zona);
  const duracion = textos.detalleBarberia.duracion(cita.duracionReserva);
  const precio = textos.detalleBarberia.precio(cita.precioReserva);
  const servicioAntes = t.servicioConservado(cita.servicio.nombre, duracion, precio);
  const servicioDespues = servicioNuevo
    ? t.servicioConservado(
        servicioNuevo.nombre,
        textos.detalleBarberia.duracion(servicioNuevo.duracionMinutos),
        textos.detalleBarberia.precio(servicioNuevo.precio),
      )
    : null;

  // Agregado D-71: si la hora nueva ya cae dentro del plazo de cancelación (iniciaEn nuevo -
  // minutosMinCancelacion <= ahora), se permite reprogramar pero se advierte antes de confirmar.
  const minutosCancelacion =
    consultaBarberia.data?.reglas.minutosMinCancelacion ??
    (cita.cancelableHastaEn
      ? Math.round((Date.parse(cita.iniciaEn) - Date.parse(cita.cancelableHastaEn)) / MS_POR_MINUTO)
      : undefined);
  const nuevaHoraNoCancelable =
    minutosCancelacion !== undefined &&
    Date.parse(iniciaEn) - minutosCancelacion * MS_POR_MINUTO <= ahoraMs;

  const confirmar = () => {
    if (enviando.current || mutacion.isPending) return;
    enviando.current = true;
    const entrada = {
      iniciaEn,
      ...(cambioBarbero ? { barberoId: barberoDestinoId } : {}),
      ...(servicioNuevo ? { servicioId: servicioNuevo.id } : {}),
    };
    const avisoExito = servicioNuevo ? t.avisoExitoServicio : t.avisoExito;
    mutacion.mutate(
      { id: cita.id, barberiaId: cita.barberia.id, entrada },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          avisoBreve.mostrar(avisoExito);
          volverAlDetalle();
        },
        onError: async (error) => {
          // D-140: sin respuesta a tiempo se vuelve a leer la cita; si ya se movió, se dice.
          // Mientras se lee no se puede volver a enviar.
          if (error instanceof ErrorApi && error.codigo === 'SIN_CONFIRMACION') {
            setComprobando(true);
            const data = await releerCita(clienteConsultas, cita.id);
            if (!montada.current) return;
            setComprobando(false);
            const movida = data && Date.parse(data.iniciaEn) === Date.parse(iniciaEn);
            // D-146: con servicio nuevo, la cita solo cambió si también lo tiene.
            const conServicio = !servicioNuevo || data?.servicio.id === servicioNuevo.id;
            if (movida && data.barbero.id === barberoDestinoId && conServicio) {
              enviando.current = false;
              haptica.exito();
              avisoBreve.mostrar(avisoExito);
              volverAlDetalle();
              return;
            }
          }
          enviando.current = false;
          haptica.error();
          if (!(error instanceof ErrorApi)) return;
          if (error.codigo === 'HORARIO_OCUPADO') {
            irAElegirOtraHora('ocupado');
            return;
          }
          if (error.codigo === 'CRUCE_DEL_CLIENTE') {
            irAElegirOtraHora('cruce');
            return;
          }
          // D-146: el inactivo puede ser el barbero o el servicio; si es el servicio, al releer
          // la lista la pantalla lo dice.
          if (error.codigo === 'RECURSO_INACTIVO' && servicioNuevo)
            void consultaServicios.refetch();
          if (error.codigo === 'CANCELACION_TARDIA') {
            setTelefonoTardio(telefonoDe(error) ?? cita.barberia.telefono);
          }
        },
      },
    );
  };

  const errorActual = mutacion.isError ? mutacion.error : null;
  const esFueraDePlazo =
    telefonoTardio !== null ||
    (errorActual instanceof ErrorApi && errorActual.codigo === 'CANCELACION_TARDIA');
  const telefonoContacto = (telefonoTardio ?? cita.barberia.telefono).trim();
  const esTransicionONoEncontrada =
    errorActual instanceof ErrorApi &&
    (errorActual.codigo === 'TRANSICION_INVALIDA' || errorActual.codigo === 'NO_ENCONTRADO');
  // D-146: si el problema es el servicio nuevo, otra hora no lo arregla.
  const falloServicio =
    cambiaServicio &&
    errorActual instanceof ErrorApi &&
    ['ANTICIPO_SUPERA_PRECIO', 'SERVICIO_NO_OFRECIDO'].includes(errorActual.codigo);
  const requiereOtraHora =
    !falloServicio &&
    errorActual instanceof ErrorApi &&
    errorActual.codigo !== 'HORARIO_OCUPADO' &&
    errorActual.codigo !== 'CRUCE_DEL_CLIENTE' &&
    !esFueraDePlazo &&
    !esTransicionONoEncontrada &&
    (CODIGOS_RECHAZO.has(errorActual.codigo) || errorActual.codigo === 'DATOS_INVALIDOS');

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="pantalla-reprogramar"
    >
      <FondoBarraEstado />
      <ScrollView
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        {encabezado}
        <Entrada indice={0}>
          <TituloDestacado tramos={[t.tituloConfirmar[0], { texto: t.tituloConfirmar[1] }]} />
        </Entrada>

        <Entrada indice={1}>
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            <View style={estilos.bloqueCambio} testID="reprogramar-antes">
              <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
                {t.antes}
              </Text>
              <Text
                style={[
                  tipografia.cuerpo,
                  cambioHora && estilos.tachado,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {antesCuando}
              </Text>
              <Text
                style={[
                  tipografia.detalle,
                  cambioBarbero && estilos.tachado,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {cita.barbero.nombreVisible}
              </Text>
              {servicioDespues ? (
                <Text
                  style={[
                    tipografia.detalle,
                    estilos.tachado,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {servicioAntes}
                </Text>
              ) : null}
            </View>

            <View style={estilos.separador}>
              <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
              <View
                style={[
                  estilos.circuloFlecha,
                  { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
                ]}
              >
                <Icono nombre="abajo" color={colores.colorTextoPrimario} tamano={16} />
              </View>
              <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
            </View>

            <View style={estilos.bloqueCambio} testID="reprogramar-despues">
              <Text style={[tipografia.bloque, { color: colores.colorTinta }]}>{t.despues}</Text>
              <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                {despuesCuando}
              </Text>
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTinta }]}>
                {nombreBarberoNuevo}
              </Text>
              {servicioDespues ? (
                <Text style={[tipografia.cuerpoMedio, { color: colores.colorTinta }]}>
                  {servicioDespues}
                </Text>
              ) : null}
            </View>

            <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />

            <View style={estilos.resumenConservado}>
              {servicioDespues ? null : (
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {servicioAntes}
                </Text>
              )}
              <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                {cita.barberia.nombre}
              </Text>
              {cita.anticipoPagado ? (
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {t.anticipoConservado(cita.anticipoPagado)}
                </Text>
              ) : null}
            </View>
          </View>
        </Entrada>

        {nuevaHoraNoCancelable ? (
          <Aviso
            tipo="espera"
            mensaje={t.avisoSinCancelacion}
            testID="aviso-nueva-hora-no-cancelable"
          />
        ) : null}

        {esFueraDePlazo ? (
          <>
            <Aviso
              tipo="espera"
              mensaje={t.fueraDePlazo(tieneContactoBarberia(telefonoContacto))}
              testID="aviso-fuera-de-plazo"
            />
            <ContactoBarberia telefono={telefonoContacto} />
          </>
        ) : errorActual ? (
          <Aviso
            mensaje={mensajeDeError(
              errorActual,
              falloServicio ? textos.detalleCita.cambiarServicio.mensajes : MENSAJES_CITA,
            )}
            testID="error-reprogramar"
          />
        ) : null}
      </ScrollView>

      <BarraInferior>
        {esFueraDePlazo || esTransicionONoEncontrada || falloServicio ? (
          <Boton
            etiqueta={t.volverCita}
            tipo="secundario"
            alPresionar={volverAlDetalle}
            testID="boton-volver-cita"
          />
        ) : requiereOtraHora ? (
          <Boton
            etiqueta={t.otraHora}
            tipo="secundario"
            alPresionar={() => irAElegirOtraHora()}
            testID="boton-otra-hora"
          />
        ) : (
          <Boton
            etiqueta={t.confirmar}
            cargando={mutacion.isPending || comprobando}
            etiquetaEnCurso={textos.enCurso.reprogramando}
            alPresionar={confirmar}
            testID="boton-confirmar-reprogramar"
          />
        )}
      </BarraInferior>
    </View>
  );
}

const TAMANO_FLECHA = 28;

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  atrasSolo: { alignSelf: 'flex-start' },
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  bloqueEstado: { gap: espacios.espacio4, paddingTop: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  bloqueCambio: { gap: espacios.espacio1 },
  tachado: { textDecorationLine: 'line-through' },
  separador: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  linea: { flex: 1, height: 1 },
  circuloFlecha: {
    alignItems: 'center',
    borderRadius: TAMANO_FLECHA / 2,
    borderWidth: 1,
    height: TAMANO_FLECHA,
    justifyContent: 'center',
    width: TAMANO_FLECHA,
  },
  resumenConservado: { gap: espacios.espacio1 },
});
