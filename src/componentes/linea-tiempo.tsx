// Línea de tiempo del día del barbero (App 2.0, 60:167; AGE-01, AGE-06, HU-AGE-01): una fila por
// hora, las citas y los bloqueos a su altura, los huecos libres punteados para bloquearlos y la
// línea de "ahora". La cita en curso, o la siguiente, va en rojo barbero (la calcula la app).
// D-26: los bloques entran en cascada y la línea de "ahora" se desliza al avanzar la hora.
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  type CitaDestacada,
  duracionMinutos,
  horaDeMinutos,
  minutosEnDia,
  nombreCorto,
  type Tramo,
  tramoBloqueo,
  ZONA_AGENDA,
} from '@/agenda/agenda';
import type { Bloqueo, CitaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Entrada } from './entrada';
import { Icono } from './icono';

const t = textos.agenda;
const tEstados = textos.reserva.exito.estados;

// 96 px por hora (60:167); los bloques dejan 2 px arriba y abajo y nunca bajan de 44 px (tocables).
const ALTO_HORA = 96;
const PX_MINUTO = ALTO_HORA / 60;
const ANCHO_HORAS = 56;
const MARGEN_VERTICAL = 12;
const SEPARACION = 2;
const ALTO_MINIMO = 44;
// Con menos alto, el bloque muestra solo el nombre.
const ALTO_CON_SERVICIO = 60;
const ALTO_TEXTO_HORA = 16;
// Una hora a menos de 20 min de "ahora" se oculta para no chocar con su etiqueta.
const DISTANCIA_AHORA = 20;
const PUNTO_AHORA = 12;
const GROSOR_AHORA = 2;
const ALFA_ESTADO = 0.22;
const BORDE_LIBRE = 1.5;
const HORA_INICIAL = 8;

interface PropiedadesLineaTiempo {
  fecha: string;
  citas: CitaAgenda[];
  bloqueos: Bloqueo[];
  libres: Tramo[];
  destacada: CitaDestacada | null;
  // Solo en el día de hoy.
  ahora: Date | null;
  zona?: string;
  alPresionarLibre: (tramo: Tramo) => void;
  // Abre el detalle de la cita (T4.7).
  alPresionarCita?: (cita: CitaAgenda) => void;
}

interface Rango {
  inicio: number;
  fin: number;
}

// De la primera a la última hora con algo, en horas completas.
function rangoHoras(tramos: Tramo[], ahora: number | null): Rango {
  const minutos = tramos.flatMap((tramo) => [tramo.inicio, tramo.fin]);
  if (ahora !== null) minutos.push(ahora);
  if (minutos.length === 0) return { inicio: HORA_INICIAL, fin: HORA_INICIAL + 1 };
  const inicio = Math.floor(Math.min(...minutos) / 60);
  const fin = Math.max(Math.ceil(Math.max(...minutos) / 60), inicio + 1);
  return { inicio, fin: Math.min(fin, 24) };
}

export function LineaTiempo({
  fecha,
  citas,
  bloqueos,
  libres,
  destacada,
  ahora,
  zona = ZONA_AGENDA,
  alPresionarLibre,
  alPresionarCita,
}: PropiedadesLineaTiempo) {
  const { colores } = useTema();
  const tramosCitas = citas.map((cita) => ({
    cita,
    inicio: minutosEnDia(cita.iniciaEn, fecha, zona),
    fin: minutosEnDia(cita.terminaEn, fecha, zona),
  }));
  const tramosBloqueos = bloqueos.map((bloqueo) => ({
    bloqueo,
    ...tramoBloqueo(bloqueo, fecha, zona),
  }));
  const minutoAhora = ahora ? minutosEnDia(ahora.toISOString(), fecha, zona) : null;
  const rango = rangoHoras([...tramosCitas, ...tramosBloqueos, ...libres], minutoAhora);
  const y = (minutos: number) => (minutos - rango.inicio * 60) * PX_MINUTO + MARGEN_VERTICAL;
  const bloque = (tramo: Tramo) => ({
    top: y(tramo.inicio) + SEPARACION,
    height: Math.max((tramo.fin - tramo.inicio) * PX_MINUTO - SEPARACION * 2, ALTO_MINIMO),
  });
  const horas = Array.from({ length: rango.fin - rango.inicio + 1 }, (_, i) => rango.inicio + i);
  let indice = 0;

  return (
    <View style={{ height: y(rango.fin * 60) + MARGEN_VERTICAL }} testID="linea-tiempo">
      {horas.map((hora) => {
        const oculta = minutoAhora !== null && Math.abs(minutoAhora - hora * 60) < DISTANCIA_AHORA;
        return (
          <View key={hora} pointerEvents="none">
            {oculta ? null : (
              <Text
                style={[
                  estilos.hora,
                  { color: colores.colorTextoSecundario, top: y(hora * 60) - ALTO_TEXTO_HORA / 2 },
                ]}
              >
                {horaDeMinutos(hora * 60)}
              </Text>
            )}
            <View
              style={[estilos.linea, { backgroundColor: colores.colorBorde, top: y(hora * 60) }]}
            />
          </View>
        );
      })}

      {tramosBloqueos.map((tramo) => {
        const texto = t.bloqueado(tramo.bloqueo.motivo);
        return (
          <Entrada
            key={tramo.bloqueo.id}
            indice={indice++}
            estilo={[estilos.bloque, bloque(tramo)]}
          >
            <View
              accessible
              accessibilityLabel={t.etiquetaBloqueo(
                horaDeMinutos(tramo.inicio),
                horaDeMinutos(tramo.fin),
                texto,
              )}
              style={[estilos.relleno, estilos.contenido, { backgroundColor: colores.colorBorde }]}
              testID={`bloqueo-${tramo.bloqueo.id}`}
            >
              <Text
                numberOfLines={1}
                style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}
              >
                {texto}
              </Text>
            </View>
          </Entrada>
        );
      })}

      {libres.map((tramo) => {
        const desde = horaDeMinutos(tramo.inicio);
        const hasta = horaDeMinutos(tramo.fin);
        return (
          <Entrada
            key={`libre-${tramo.inicio}`}
            indice={indice++}
            estilo={[estilos.bloque, bloque(tramo)]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.etiquetaLibre(desde, hasta)}
              accessibilityHint={t.pistaLibre}
              onPress={() => {
                haptica.toque();
                alPresionarLibre(tramo);
              }}
              style={({ pressed }) => [
                estilos.relleno,
                estilos.libre,
                {
                  borderColor: colores.colorAcento,
                  backgroundColor: pressed ? conAlfa(colores.colorAcento, 0.12) : undefined,
                },
              ]}
              testID={`libre-${desde}`}
            >
              <Text
                numberOfLines={1}
                style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}
              >
                {t.libre(desde, hasta)}
              </Text>
            </Pressable>
          </Entrada>
        );
      })}

      {tramosCitas.map((tramo) => {
        const medidas = bloque(tramo);
        return (
          <Entrada key={tramo.cita.id} indice={indice++} estilo={[estilos.bloque, medidas]}>
            <BloqueCita
              cita={tramo.cita}
              desde={horaDeMinutos(tramo.inicio)}
              hasta={horaDeMinutos(tramo.fin)}
              conServicio={medidas.height >= ALTO_CON_SERVICIO}
              destacada={destacada?.id === tramo.cita.id ? destacada : null}
              alPresionar={alPresionarCita ? () => alPresionarCita(tramo.cita) : undefined}
            />
          </Entrada>
        );
      })}

      {minutoAhora !== null ? <LineaAhora top={y(minutoAhora)} minutos={minutoAhora} /> : null}
    </View>
  );
}

interface PropiedadesBloqueCita {
  cita: CitaAgenda;
  desde: string;
  hasta: string;
  conServicio: boolean;
  destacada: CitaDestacada | null;
  alPresionar?: () => void;
}

// Una cita (60:180 a 60:202). Completada: tachada con el check; ausente: tachada con su estado;
// destacada (AGE-06): en rojo con "En curso" o "Próxima". Tocarla abre su detalle (T4.7).
function BloqueCita({
  cita,
  desde,
  hasta,
  conServicio,
  destacada,
  alPresionar,
}: PropiedadesBloqueCita) {
  const { colores } = useTema();
  const cerrada = cita.estado === 'COMPLETADA' || cita.estado === 'AUSENTE';
  const nombre = nombreCorto(cita.cliente.nombre, t.cliente);
  const servicio = t.servicio(cita.servicio.nombre, duracionMinutos(cita));
  // Citas sin cuenta (D-67): nombreCliente y telefonoCliente llegan en `cliente`.
  const telefono = cita.cliente.telefono;
  const detalle = telefono ? `${servicio} · ${telefono}` : servicio;
  const etiquetaEstado = destacada
    ? destacada.enCurso
      ? t.enCurso
      : t.proxima
    : cita.estado === 'PENDIENTE' || cita.estado === 'AUSENTE'
      ? t.estados[cita.estado]
      : null;
  const colorNombre = destacada
    ? colores.colorSobrePrimario
    : cerrada
      ? colores.colorTextoSecundario
      : colores.colorTinta;
  const colorServicio = destacada ? colores.colorSobrePrimario : colores.colorTextoSecundario;

  return (
    <Pressable
      accessible
      accessibilityRole={alPresionar ? 'button' : undefined}
      accessibilityLabel={t.etiquetaCita(
        desde,
        hasta,
        nombre,
        detalle,
        etiquetaEstado ?? tEstados[cita.estado],
      )}
      accessibilityHint={alPresionar ? t.pistaCita : undefined}
      disabled={!alPresionar}
      onPress={() => {
        haptica.toque();
        alPresionar?.();
      }}
      style={({ pressed }) => [
        estilos.relleno,
        estilos.contenido,
        destacada
          ? {
              backgroundColor: pressed ? colores.colorPrimarioPresionado : colores.colorPrimario,
              borderColor: colores.colorPrimario,
            }
          : {
              backgroundColor: pressed ? colores.colorBorde : colores.colorSuperficie,
              borderColor: colores.colorBorde,
            },
      ]}
      testID={destacada ? `cita-destacada-${cita.id}` : `cita-${cita.id}`}
    >
      <View style={estilos.datos}>
        <Text
          numberOfLines={1}
          style={[estilos.nombre, { color: colorNombre }, cerrada && estilos.tachado]}
        >
          {nombre}
        </Text>
        {conServicio ? (
          <Text numberOfLines={1} style={[tipografia.ayuda, { color: colorServicio }]}>
            {detalle}
          </Text>
        ) : null}
      </View>
      {cita.estado === 'COMPLETADA' ? (
        <Icono nombre="check" color={colores.colorExito} tamano={16} />
      ) : null}
      {etiquetaEstado ? (
        <View
          style={[
            estilos.estado,
            destacada && { backgroundColor: conAlfa(colores.colorSobrePrimario, ALFA_ESTADO) },
          ]}
        >
          <Text
            style={[
              tipografia.bloqueFecha,
              { color: destacada ? colores.colorSobrePrimario : colores.colorTextoSecundario },
            ]}
          >
            {etiquetaEstado}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Línea de "ahora" (60:207 a 60:209): la hora en una píldora roja, un punto y la línea. Se desliza
// cuando avanza la hora; con "reducir movimiento" salta.
function LineaAhora({ top, minutos }: { top: number; minutos: number }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const posicion = useSharedValue(top);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ translateY: posicion.get() }] }));
  const hora = horaDeMinutos(minutos);

  useEffect(() => {
    posicion.set(
      reducir
        ? top
        : withTiming(top, { duration: movimiento.duracionLenta, easing: movimiento.curvaSalida }),
    );
  }, [posicion, reducir, top]);

  return (
    <Animated.View
      accessible
      accessibilityLabel={t.etiquetaAhora(hora)}
      pointerEvents="none"
      style={[estilos.ahora, estiloAnimado]}
      testID="linea-ahora"
    >
      <View style={[estilos.pildoraAhora, { backgroundColor: colores.colorPrimario }]}>
        <Text style={[estilos.textoAhora, { color: colores.colorSobrePrimario }]}>{hora}</Text>
      </View>
      <View style={[estilos.puntoAhora, { backgroundColor: colores.colorPrimario }]} />
      <View style={[estilos.trazoAhora, { backgroundColor: colores.colorPrimario }]} />
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  hora: {
    ...tipografia.ayuda,
    fontVariant: ['tabular-nums'],
    left: 0,
    lineHeight: ALTO_TEXTO_HORA,
    position: 'absolute',
  },
  linea: { height: 1, left: ANCHO_HORAS, position: 'absolute', right: 0 },
  bloque: { left: ANCHO_HORAS, position: 'absolute', right: 0 },
  relleno: { borderRadius: radios.radioHora, flex: 1 },
  contenido: {
    alignItems: 'flex-start',
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    overflow: 'hidden',
    paddingLeft: espacios.espacioOpcion,
    paddingRight: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  libre: {
    borderStyle: 'dashed',
    borderWidth: BORDE_LIBRE,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio3,
  },
  datos: { flex: 1, gap: 1 },
  nombre: { ...tipografia.textoChicoFuerte, lineHeight: 18 },
  tachado: { textDecorationLine: 'line-through' },
  estado: {
    borderRadius: radios.radioChico,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: 3,
  },
  ahora: {
    alignItems: 'center',
    flexDirection: 'row',
    height: PUNTO_AHORA,
    left: 0,
    marginTop: -PUNTO_AHORA / 2,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  pildoraAhora: {
    borderRadius: radios.radioChico - 2,
    paddingHorizontal: espacios.espacioIcono,
    paddingVertical: 1,
    width: ANCHO_HORAS - PUNTO_AHORA,
  },
  textoAhora: { ...tipografia.bloqueFecha, fontVariant: ['tabular-nums'], textAlign: 'center' },
  puntoAhora: {
    borderRadius: PUNTO_AHORA / 2,
    height: PUNTO_AHORA,
    marginLeft: -PUNTO_AHORA / 2 + espacios.espacio1,
    width: PUNTO_AHORA,
  },
  trazoAhora: { flex: 1, height: GROSOR_AHORA, marginLeft: -PUNTO_AHORA / 2 },
});
