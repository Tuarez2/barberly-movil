// Reserva 3 Fecha y hora (nodo 9:160, T3.8, D-26). Calendario de los próximos días con
// GET /disponibilidad/dias (los días sin horario libre quedan bloqueados, RES-03) y, al elegir uno,
// sus horarios libres con GET /disponibilidad (RES-04), en la zona horaria de la barbería y en
// bloques de mañana, tarde y noche. Sin barberoId = Cualquiera disponible (RES-02). Elegir una hora
// abre el resumen con `iniciaEn` (ISO UTC). Servicio y barbero se validan con useSeleccionReserva.
// Si el resumen vuelve por HORARIO_OCUPADO, muestra el aviso de la variante 22:1589.
import type { UseQueryResult } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { MAXIMO_DIAS_DISPONIBILIDAD, type HorarioDisponible } from '@/api/contrato';
import { useDiasDisponibles, useDisponibilidad } from '@/api/disponibilidad';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { ALTURA_CHIP, Chip } from '@/componentes/chip';
import { ALTO_DIA, ANCHO_DIA, DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { rutaPaso, useEstadoReserva } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  MensajeVacio,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';

const t = textos.reserva.fechaHora;
const tBarbero = textos.reserva.barbero;

// Errores de la disponibilidad que reintentar no arregla: el servicio o el barbero ya no valen
// (otra barbería, inactivo, sin ese servicio) o la consulta está mal formada (reservas.md, Contrato).
const CODIGOS_SELECCION = new Set([
  'NO_ENCONTRADO',
  'RECURSO_INACTIVO',
  'SERVICIO_NO_OFRECIDO',
  'DATOS_INVALIDOS',
]);
// Cascada de entrada solo para los primeros días: los demás quedan fuera de la pantalla.
const MAXIMO_ESCALONADO = 7;
const DIAS_ESQUELETO = 6;
const HORAS_ESQUELETO = 8;
// Ancho aproximado de un chip con "HH:mm".
const ANCHO_HORA_ESQUELETO = 64;

export default function ReservaFechaHora() {
  const { estado, servicios, barberos, servicio, barbero, problema } = useSeleccionReserva();
  const barberia = useBarberia(estado.barberiaId);
  const subtitulo =
    servicio && problema === null
      ? t.subtitulo(servicio.nombre, barbero?.nombreVisible ?? tBarbero.cualquiera)
      : undefined;

  return (
    <PantallaPaso paso={3} titulo={t.titulo} subtitulo={subtitulo} testID="reserva-fecha-hora">
      <ContenidoConsultas consultas={[barberia, servicios, barberos]} cargando={t.cargando}>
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
          return (
            <ElegirFechaHora
              zona={barberia.data?.zonaHoraria ?? ''}
              servicioId={servicio.id}
              barberoId={barbero?.id ?? null}
            />
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesElegir {
  zona: string;
  servicioId: string;
  // null = Cualquiera disponible: la consulta va sin barberoId.
  barberoId: string | null;
}

function ElegirFechaHora({ zona, servicioId, barberoId }: PropiedadesElegir) {
  const { colores } = useTema();
  const router = useRouter();
  const estado = useEstadoReserva();
  // Variante "horario ocupado" (22:1589): el resumen vuelve con ocupado=1 tras HORARIO_OCUPADO y la
  // disponibilidad ya se invalidó (useCrearCita), así que se recarga sola. Elegir otra cosa lo quita.
  const { ocupado } = useLocalSearchParams<{ ocupado?: string }>();
  const limpiarOcupado = () => {
    if (ocupado) router.setParams({ ocupado: undefined });
  };
  const aviso = ocupado ? <Aviso mensaje={t.ocupado} testID="aviso-ocupado" /> : null;
  // "Hoy" en la zona de la barbería, fijado al abrir el paso; el rango es el máximo de la API.
  const [desde] = useState(() => fechaLocal(new Date(), zona));
  const hasta = sumarDias(desde, MAXIMO_DIAS_DISPONIBILIDAD - 1);
  const base = barberoId ? { servicioId, barberoId } : { servicioId };
  const dias = useDiasDisponibles(estado.barberiaId, { ...base, desde, hasta });
  const [elegida, setElegida] = useState<string | null>(null);
  // Mientras no elija, se muestra el primer día con horario libre.
  const fecha = elegida ?? dias.data?.find((dia) => dia.disponible)?.fecha ?? null;
  const horarios = useDisponibilidad(estado.barberiaId, fecha ? { ...base, fecha } : null);

  if (dias.data === undefined) {
    if (dias.isError) {
      return <ErrorDisponibilidad consulta={dias} barberoId={barberoId} testID="error-dias" />;
    }
    return (
      <>
        {aviso}
        <EsqueletoDias />
      </>
    );
  }

  if (fecha === null) {
    return (
      <>
        {aviso}
        <VolverAElegir paso="barbero" texto={t.sinDias} testID="sin-dias" />
      </>
    );
  }

  const partes = partesFecha(fecha);
  return (
    <View style={estilos.seccion}>
      {aviso}
      <View style={estilos.seccionChica}>
        <Text
          accessibilityRole="header"
          style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
        >
          {partes.mesAnio}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={t.calendario}
          testID="calendario"
          contentContainerStyle={estilos.calendario}
        >
          {dias.data.map((dia, indice) => {
            const partesDia = partesFecha(dia.fecha);
            return (
              <Entrada key={dia.fecha} indice={Math.min(indice, MAXIMO_ESCALONADO)}>
                <DiaCalendario
                  diaSemana={partesDia.diaSemana}
                  dia={partesDia.dia}
                  etiqueta={t.etiquetaDia(partesDia.completa, dia.disponible)}
                  pista={t.pistaDia}
                  disponible={dia.disponible}
                  seleccionado={dia.fecha === fecha}
                  alPresionar={() => {
                    limpiarOcupado();
                    setElegida(dia.fecha);
                  }}
                  testID={`dia-${dia.fecha}`}
                />
              </Entrada>
            );
          })}
        </ScrollView>
      </View>
      {/* La clave por fecha hace que los horarios de otro día entren de nuevo (D-26). */}
      <Horarios
        key={fecha}
        fechaTexto={partes.completa}
        consulta={horarios}
        zona={zona}
        barberoId={barberoId}
        alElegir={(iniciaEn) => {
          limpiarOcupado();
          router.push(rutaPaso('resumen', { ...estado, iniciaEn }));
        }}
      />
    </View>
  );
}

type Bloque = keyof typeof t.bloques;

// Bloques por la hora local de la barbería.
function bloqueDe(hora: string): Bloque {
  const horas = Number(hora.slice(0, 2));
  if (horas < 12) return 'manana';
  if (horas < 18) return 'tarde';
  return 'noche';
}

function agrupar(horarios: HorarioDisponible[], zona: string) {
  const grupos: Record<Bloque, { iniciaEn: string; hora: string }[]> = {
    manana: [],
    tarde: [],
    noche: [],
  };
  for (const { iniciaEn } of horarios) {
    const hora = horaLocal(iniciaEn, zona);
    grupos[bloqueDe(hora)].push({ iniciaEn, hora });
  }
  return (Object.keys(grupos) as Bloque[])
    .filter((bloque) => grupos[bloque].length > 0)
    .map((bloque) => ({ bloque, horas: grupos[bloque] }));
}

interface PropiedadesHorarios {
  fechaTexto: string;
  consulta: ReturnType<typeof useDisponibilidad>;
  zona: string;
  barberoId: string | null;
  alElegir: (iniciaEn: string) => void;
}

function Horarios({ fechaTexto, consulta, zona, barberoId, alElegir }: PropiedadesHorarios) {
  const { colores } = useTema();

  let contenido;
  if (consulta.data === undefined) {
    contenido = consulta.isError ? (
      <ErrorDisponibilidad consulta={consulta} barberoId={barberoId} testID="error-horarios" />
    ) : (
      <EsqueletoHorarios />
    );
  } else if (consulta.data.horarios.length === 0) {
    contenido = <MensajeVacio texto={t.sinHorarios} testID="sin-horarios" />;
  } else {
    let indice = 0;
    contenido = (
      <>
        {agrupar(consulta.data.horarios, zona).map(({ bloque, horas }) => (
          <View key={bloque} style={estilos.seccionChica} testID={`bloque-${bloque}`}>
            <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
              {t.bloques[bloque]}
            </Text>
            <View style={estilos.horas}>
              {horas.map(({ iniciaEn, hora }) => (
                <Entrada key={iniciaEn} indice={Math.min(indice++, MAXIMO_ESCALONADO)}>
                  <Chip
                    etiqueta={hora}
                    seleccionado={false}
                    alPresionar={() => alElegir(iniciaEn)}
                    testID={`hora-${iniciaEn}`}
                  />
                </Entrada>
              ))}
            </View>
          </View>
        ))}
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.zona}
        </Text>
      </>
    );
  }

  return (
    <View style={estilos.seccion} testID="horarios">
      <Text
        accessibilityRole="header"
        style={[tipografia.subtitulo, { color: colores.colorTinta }]}
      >
        {t.horariosDe(fechaTexto)}
      </Text>
      {contenido}
    </View>
  );
}

interface PropiedadesError {
  consulta: UseQueryResult<unknown>;
  barberoId: string | null;
  testID: string;
}

function ErrorDisponibilidad({ consulta, barberoId, testID }: PropiedadesError) {
  const error = consulta.error;
  if (error instanceof ErrorApi && CODIGOS_SELECCION.has(error.codigo)) {
    return barberoId ? (
      <VolverAElegir
        paso="barbero"
        texto={tBarbero.barberoNoDisponible}
        testID="barbero-no-disponible"
      />
    ) : (
      <VolverAElegir
        paso="servicio"
        texto={tBarbero.servicioNoDisponible}
        testID="servicio-no-disponible"
      />
    );
  }
  return (
    <View style={estilos.seccionChica} testID={testID}>
      <Aviso mensaje={mensajeDeError(error)} />
      <Boton
        etiqueta={textos.reserva.reintentar}
        tipo="secundario"
        cargando={consulta.isFetching}
        alPresionar={() => void consulta.refetch()}
        testID={`${testID}-reintentar`}
      />
    </View>
  );
}

function EsqueletoDias() {
  return (
    <View
      accessible
      accessibilityLabel={t.cargandoDias}
      accessibilityRole="progressbar"
      testID="esqueleto-dias"
      style={estilos.seccion}
    >
      <Esqueleto ancho="40%" alto={tipografia.etiqueta.lineHeight} />
      <View style={estilos.calendario}>
        {Array.from({ length: DIAS_ESQUELETO }, (_, indice) => (
          <Esqueleto key={indice} ancho={ANCHO_DIA} alto={ALTO_DIA} />
        ))}
      </View>
      <EsqueletoHorarios />
    </View>
  );
}

function EsqueletoHorarios() {
  return (
    <View
      accessible
      accessibilityLabel={t.cargandoHorarios}
      accessibilityRole="progressbar"
      testID="esqueleto-horarios"
      style={estilos.horas}
    >
      {Array.from({ length: HORAS_ESQUELETO }, (_, indice) => (
        <Esqueleto key={indice} ancho={ANCHO_HORA_ESQUELETO} alto={ALTURA_CHIP} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espacios.espacio4 },
  seccionChica: { gap: espacios.espacio2 },
  calendario: { flexDirection: 'row', gap: espacios.espacio2 },
  horas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
});
