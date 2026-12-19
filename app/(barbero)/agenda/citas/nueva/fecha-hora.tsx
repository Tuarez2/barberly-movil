import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  RUTAS_REGISTRAR_CITA,
  useCancelarRegistroCita,
  useRegistrarCitaEnPasos,
} from '@/agenda/registrar-cita/estado-registrar-cita';
import { useBarberia, useServiciosBarberia } from '@/api/barberias';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { MAXIMO_DIAS_DISPONIBILIDAD } from '@/api/contrato';
import { useDiasDisponibles, useDisponibilidad } from '@/api/disponibilidad';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { ALTO_CHIP_HORA, ChipHora } from '@/componentes/chip-hora';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { Icono } from '@/componentes/icono';
import { MarcoPantallaPaso, MensajeVacio } from '@/reserva/pantalla-paso';
import { rangoTramoCalendario, tramoDeFecha } from '@/reserva/reglas-reserva';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import {
  esFechaLocalValida,
  fechaLocal,
  horaLocal,
  partesFecha,
  sumarDias,
} from '@/utilidades/fechas';

const t = textos.registrarCita;
const tCalendario = textos.reserva.fechaHora;
const FORMATO_HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export default function RegistrarCitaFechaHora() {
  const router = useRouter();
  const cancelarRegistro = useCancelarRegistroCita();
  const { barberiaId, borrador } = useRegistrarCitaEnPasos();
  const barberia = useBarberia(barberiaId);
  const catalogo = useServiciosBarberia(barberiaId);
  if (!borrador.servicioId) return <Redirect href={RUTAS_REGISTRAR_CITA.servicio} />;

  const zona = barberia.data?.zonaHoraria;
  const servicio = catalogo.data?.find((item) => item.id === borrador.servicioId);
  if (zona) {
    return (
      <ElegirHorario
        key={zona}
        zona={zona}
        servicioId={borrador.servicioId}
        nombreServicio={servicio?.nombre}
        diasMaxAnticipacion={
          barberia.data?.reglas?.diasMaxAnticipacion ?? MAXIMO_DIAS_DISPONIBILIDAD - 1
        }
      />
    );
  }

  return (
    <MarcoPantallaPaso
      paso={2}
      titulo={[t.pasos.fechaHora[0], { texto: t.pasos.fechaHora[1] }]}
      alVolver={() => router.dismissTo(RUTAS_REGISTRAR_CITA.servicio)}
      alCerrar={cancelarRegistro}
      etiquetaCerrar={t.pasos.cancelarRegistro}
      testID="registrar-cita-fecha-hora"
    >
      {barberia.isError ? (
        <EstadoError
          testID="error-zona"
          testIDReintentar="boton-reintentar-zona"
          mensaje={mensajeDeError(barberia.error)}
          cargando={barberia.isFetching}
          alReintentar={() => void reintentarConRed(() => barberia.refetch())}
        />
      ) : (
        <CargandoHorario />
      )}
    </MarcoPantallaPaso>
  );
}

function ElegirHorario({
  zona,
  servicioId,
  nombreServicio,
  diasMaxAnticipacion,
}: {
  zona: string;
  servicioId: string;
  nombreServicio?: string;
  diasMaxAnticipacion: number;
}) {
  const router = useRouter();
  const cancelarRegistro = useCancelarRegistroCita();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const { barberiaId, barberoId, borrador, setBorrador, enviando, envioDudoso } =
    useRegistrarCitaEnPasos();
  const [tramoElegido, setTramoElegido] = useState<number | null>(null);
  const hoy = fechaLocal(new Date(), zona);
  const fechaMaxima = sumarDias(hoy, diasMaxAnticipacion);
  const entrada = borrador.horarioDeEntrada;
  const fechaPedida = entrada?.fecha ?? (entrada?.hora ? hoy : null);
  const fechaDeEntrada =
    esFechaLocalValida(fechaPedida) && fechaPedida >= hoy && fechaPedida <= fechaMaxima
      ? fechaPedida
      : null;
  const fechaPreferida = borrador.fecha ?? fechaDeEntrada;
  const tramo = rangoTramoCalendario(
    hoy,
    diasMaxAnticipacion,
    tramoElegido ?? (fechaPreferida ? tramoDeFecha(hoy, fechaPreferida) : 0),
  );
  const base = { servicioId, barberoId };
  const dias = useDiasDisponibles(barberiaId, { ...base, desde: tramo.desde, hasta: tramo.hasta });
  // Una fecha sin hora orienta el calendario. Si está cerrada, se ofrece el primer día libre.
  const fechaElegible =
    borrador.fecha ??
    (fechaDeEntrada &&
    (entrada?.hora || dias.data?.some((dia) => dia.fecha === fechaDeEntrada && dia.disponible))
      ? fechaDeEntrada
      : null);
  const fecha =
    fechaElegible && fechaElegible >= tramo.desde && fechaElegible <= tramo.hasta
      ? fechaElegible
      : (dias.data?.find((dia) => dia.disponible)?.fecha ?? null);
  const horarios = useDisponibilidad(barberiaId, fecha ? { ...base, fecha } : null);
  const horariosHoy = useDisponibilidad(barberiaId, { ...base, fecha: hoy });
  const libres = horarios.data?.horarios;
  const primeraHoraDeHoy =
    enLinea && horariosHoy.isSuccess && !horariosHoy.isFetching
      ? horariosHoy.data.horarios[0]?.iniciaEn
      : undefined;
  const horaPedida = entrada?.hora;
  const horaDeEntrada =
    horaPedida && fechaDeEntrada === fecha && FORMATO_HORA.test(horaPedida)
      ? libres?.find(({ iniciaEn }) => horaLocal(iniciaEn, zona) === horaPedida)?.iniciaEn
      : undefined;
  const inicio =
    libres?.find(({ iniciaEn }) => iniciaEn === borrador.iniciaEn)?.iniciaEn ?? horaDeEntrada;
  const entradaOcupada = Boolean(
    horaPedida &&
    (!fechaDeEntrada ||
      (fechaDeEntrada === fecha && horarios.isSuccess && !horarios.isFetching && !horaDeEntrada)),
  );

  // Revalida lo guardado cuando responde el horario del servicio actual. Una respuesta de otra
  // selección no debe borrar una hora que el barbero acaba de elegir.
  // Con un envío en curso o dudoso la hora enviada no se toca: la cita pudo crearse y su horario
  // ya no figurar libre.
  useEffect(() => {
    const inicioAnterior = borrador.iniciaEn;
    if (enviando || envioDudoso) return;
    if (!inicioAnterior || !horarios.isSuccess || horarios.isFetching || inicioAnterior === inicio)
      return;
    setBorrador((actual) =>
      actual.servicioId === servicioId &&
      actual.fecha === fecha &&
      actual.iniciaEn === inicioAnterior
        ? { ...actual, iniciaEn: null }
        : actual,
    );
  }, [
    borrador.iniciaEn,
    enviando,
    envioDudoso,
    fecha,
    horarios.isFetching,
    horarios.isSuccess,
    inicio,
    servicioId,
    setBorrador,
  ]);

  const elegir = (fechaNueva: string | null, iniciaEn: string | null) => {
    setBorrador((actual) => ({
      ...actual,
      fecha: fechaNueva,
      iniciaEn,
      horarioDeEntrada: null,
      horarioOcupado: false,
    }));
  };

  const moverTramo = (destino: number) => {
    setTramoElegido(destino);
    elegir(null, null);
  };

  const continuar = () => {
    if (!enLinea || !fecha || !inicio || !horarios.isSuccess || horarios.isFetching) return;
    elegir(fecha, inicio);
    router.push(RUTAS_REGISTRAR_CITA.cliente);
  };

  return (
    <MarcoPantallaPaso
      paso={2}
      titulo={[t.pasos.fechaHora[0], { texto: t.pasos.fechaHora[1] }]}
      subtitulo={nombreServicio ? { icono: 'tijera', texto: nombreServicio } : undefined}
      alVolver={() => router.dismissTo(RUTAS_REGISTRAR_CITA.servicio)}
      alCerrar={cancelarRegistro}
      etiquetaCerrar={t.pasos.cancelarRegistro}
      testID="registrar-cita-fecha-hora"
      pie={
        <BarraInferior
          etiqueta={fecha && inicio ? partesFecha(fecha).completa : undefined}
          valor={inicio ? horaLocal(inicio, zona) : undefined}
          nota={!enLinea ? <NotaSinConexion /> : undefined}
        >
          <Boton
            etiqueta={textos.reserva.continuar}
            deshabilitado={!enLinea || !inicio || !horarios.isSuccess || horarios.isFetching}
            alPresionar={continuar}
            testID="boton-continuar"
          />
        </BarraInferior>
      }
    >
      {borrador.horarioOcupado ? (
        <Aviso mensaje={tCalendario.ocupado} testID="aviso-ocupado" />
      ) : entradaOcupada ? (
        <Aviso
          tipo="informacion"
          mensaje={t.pasos.horaDeEntradaNoDisponible}
          testID="aviso-hora-no-disponible"
        />
      ) : null}
      {primeraHoraDeHoy ? (
        <View style={estilos.atajo}>
          <Chip
            etiqueta={t.pasos.pronto}
            seleccionado={fecha === hoy && inicio === primeraHoraDeHoy}
            alPresionar={() => {
              setTramoElegido(0);
              elegir(hoy, primeraHoraDeHoy);
            }}
            testID="chip-lo-antes-posible"
          />
        </View>
      ) : null}
      {dias.data ? (
        <>
          <View style={estilos.cabeceraCalendario}>
            <Text
              accessibilityRole="header"
              style={[tipografia.enlace, estilos.mes, { color: colores.colorTinta }]}
            >
              {partesFecha(fecha ?? tramo.desde).mesAnio}
            </Text>
            {tramo.totalTramos > 1 ? (
              <View style={estilos.navegacionTramo}>
                <ControlTramo
                  anterior
                  habilitado={tramo.hayAnterior}
                  alPresionar={() => moverTramo(tramo.tramo - 1)}
                />
                <ControlTramo
                  habilitado={tramo.haySiguiente}
                  alPresionar={() => moverTramo(tramo.tramo + 1)}
                />
              </View>
            ) : null}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.dias}
            testID="calendario"
          >
            {dias.data.map((dia) => {
              const partes = partesFecha(dia.fecha);
              return (
                <DiaCalendario
                  key={dia.fecha}
                  diaSemana={partes.diaSemana}
                  dia={partes.dia}
                  etiqueta={
                    dia.disponible ? partes.completa : `${partes.completa}, ${t.sinHorarios}`
                  }
                  disponible={dia.disponible}
                  seleccionado={dia.fecha === fecha}
                  alPresionar={() => {
                    if (dia.fecha !== fecha) elegir(dia.fecha, null);
                  }}
                  testID={`dia-${dia.fecha}`}
                />
              );
            })}
          </ScrollView>
        </>
      ) : dias.isError ? (
        <EstadoError
          testID="error-dias"
          mensaje={mensajeDeError(dias.error, t.mensajes)}
          cargando={dias.isFetching}
          alReintentar={() => void reintentarConRed(() => dias.refetch())}
        />
      ) : (
        <CargandoHorario />
      )}

      {fecha ? (
        horarios.isError ? (
          <EstadoError
            testID="error-horarios"
            mensaje={mensajeDeError(horarios.error, t.mensajes)}
            cargando={horarios.isFetching}
            alReintentar={() => void reintentarConRed(() => horarios.refetch())}
          />
        ) : !libres ? (
          <CargandoHorario />
        ) : libres.length ? (
          <View style={estilos.horas} testID="horarios">
            {libres.map(({ iniciaEn }) => (
              <View key={iniciaEn} style={estilos.celdaHora}>
                <ChipHora
                  hora={horaLocal(iniciaEn, zona)}
                  estado={iniciaEn === inicio ? 'seleccionada' : 'libre'}
                  alPresionar={() => elegir(fecha, iniciaEn)}
                  testID={`hora-${iniciaEn}`}
                />
              </View>
            ))}
          </View>
        ) : (
          <MensajeVacio texto={t.sinHorarios} testID="sin-horarios" />
        )
      ) : dias.data ? (
        <MensajeVacio texto={t.sinDiasDisponibles} testID="sin-dias-disponibles" />
      ) : null}
      <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
        {t.zona(zona)}
      </Text>
    </MarcoPantallaPaso>
  );
}

function ControlTramo({
  anterior = false,
  habilitado,
  alPresionar,
}: {
  anterior?: boolean;
  habilitado: boolean;
  alPresionar: () => void;
}) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={anterior ? tCalendario.diasAnteriores : tCalendario.masDias}
      accessibilityState={{ disabled: !habilitado }}
      disabled={!habilitado}
      onPress={alPresionar}
      style={[
        estilos.controlTramo,
        { borderColor: colores.colorBorde, opacity: habilitado ? 1 : 0.4 },
      ]}
      testID={anterior ? 'boton-dias-anteriores' : 'boton-mas-dias'}
    >
      <Icono nombre={anterior ? 'atras' : 'siguiente'} tamano={18} color={colores.colorTinta} />
    </Pressable>
  );
}

function CargandoHorario() {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t.cargandoHorarios}
      testID="esqueleto-fecha-hora"
    >
      <Esqueleto alto={ALTO_CHIP_HORA} radio={radios.radioHora} />
    </View>
  );
}

const estilos = StyleSheet.create({
  atajo: { alignSelf: 'flex-start' },
  cabeceraCalendario: { flexDirection: 'row', alignItems: 'center', gap: espacios.espacio2 },
  mes: { flex: 1 },
  navegacionTramo: { flexDirection: 'row', gap: espacios.espacio2 },
  controlTramo: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: radios.radioChico,
  },
  dias: { gap: espacios.espacioIcono },
  horas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  celdaHora: { width: '31%' },
});
