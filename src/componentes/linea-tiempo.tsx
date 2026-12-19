// Línea de tiempo del día del barbero (App 2.0, 60:167; AGE-01, AGE-06, HU-AGE-01): una fila por
// hora, las citas y los bloqueos a su altura, los huecos libres compactos para bloquearlos y la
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
  depurarHuecosLibres,
  duracionMinutos,
  horaDeMinutos,
  minutosDeHora,
  minutosEnDia,
  nombreCorto,
  type Tramo,
  tramoBloqueo,
} from '@/agenda/agenda';
import { puedeCerrarCita, type AccionCita } from '@/agenda/acciones-cita';
import { DeslizarCita } from '@/agenda/deslizar-cita';
import type { Bloqueo, CitaAgenda, EstadoCita, HuecoAgenda, JornadaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import type { ColoresTema } from '@/tema/colores';
import { haptica } from '@/utilidades/haptica';

import { Entrada } from './entrada';
import { Icono } from './icono';
import { MarcaClienteChip } from './marca-cliente';

const t = textos.agenda;
const tEstados = textos.reserva.exito.estados;

// 96 px por hora (60:167); los bloques dejan 2 px arriba y abajo y nunca bajan de 44 px (tocables).
const ALTO_HORA = 96;
const PX_MINUTO = ALTO_HORA / 60;
const ANCHO_HORAS = 56;
const MARGEN_VERTICAL = 12;
const SEPARACION = 2;
const ALTO_MINIMO = 44;
// Mínimo visible para pintar un hueco compacto (< 30 min) sin pisar tarjetas vecinas.
const ALTO_MINIMO_COMPACTO = 16;
const ALTO_HUECO_LARGO = ALTO_MINIMO + SEPARACION * 2;
const MINUTOS_HUECO_LARGO = 120;
// Las horas que el rango suma fuera de la jornada se contraen desde 1 h.
const MINUTOS_FUERA_JORNADA = 60;
// Con menos alto (p. ej. citas de 30 min = 50 px), el bloque usa distribución compacta para mostrar
// nombre + servicio y duración en dos líneas legibles sin cortarse.
const ALTO_CON_SERVICIO = 60;
const TAMANO_PUNTO_ESTADO = 8;
const ALTO_TEXTO_HORA = 16;
// Una hora a menos de 20 min de "ahora" se oculta para no chocar con su etiqueta.
const DISTANCIA_AHORA = 20;
const PUNTO_AHORA = 12;
const GROSOR_AHORA = 2;
const ALFA_ESTADO = 0.14;
const ALFA_PASADO = 0.05;
const OPACIDAD_LINEA_PASADA = 0.45;
const OPACIDAD_BLOQUE_PASADO = 0.6;
const HORA_INICIAL = 8;

interface PropiedadesLineaTiempo {
  fecha: string;
  citas: CitaAgenda[];
  bloqueos: Bloqueo[];
  libres: Tramo[];
  huecosDia?: readonly HuecoAgenda[];
  minutoAncla?: number | null;
  alUbicarAncla?: (posicion: number) => void;
  destacada: CitaDestacada | null;
  // Solo en el día de hoy.
  ahora: Date | null;
  // Jornada efectiva del barbero para arrancar en su apertura y llegar hasta el cierre.
  jornada?: JornadaAgenda | null;
  zona: string;
  alPresionarLibre: (tramo: Tramo) => void;
  // Abre el detalle de la cita (T4.7).
  alPresionarCita?: (cita: CitaAgenda) => void;
  alAccionarCita?: (cita: CitaAgenda, accion: AccionCita) => void;
}

interface Rango {
  inicio: number;
  fin: number;
}

// Mismos tokens de color por estado que el panel web (web/src/pantallas/agenda-estado.tsx).
export function colorPuntoEstadoCita(estado: EstadoCita, colores: ColoresTema): string {
  switch (estado) {
    case 'PENDIENTE':
      return colores.colorAviso;
    case 'CONFIRMADA':
      return colores.colorExito;
    case 'COMPLETADA':
      return colores.colorTinta;
    case 'CANCELADA':
      return colores.colorError;
    case 'AUSENTE':
      return colores.colorAcento;
  }
}

// De la apertura (o primera actividad) al cierre (o última actividad), en horas completas.
function rangoHoras(tramos: Tramo[], ahora: number | null, jornada: Tramo | null): Rango {
  const minutos = tramos.flatMap((tramo) => [tramo.inicio, tramo.fin]);
  if (jornada) minutos.push(jornada.inicio, jornada.fin);
  // Hoy la línea de «ahora» siempre cabe, también antes de abrir o después del cierre.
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
  huecosDia,
  minutoAncla = null,
  alUbicarAncla,
  destacada,
  ahora,
  jornada = null,
  zona,
  alPresionarLibre,
  alPresionarCita,
  alAccionarCita,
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
  const tramosOcupados: Tramo[] = [...tramosCitas, ...tramosBloqueos];
  const libresTocables = depurarHuecosLibres(libres, tramosOcupados);
  const libresDelDia = huecosDia
    ? depurarHuecosLibres(
        huecosDia.map((hueco) => ({
          inicio: minutosEnDia(hueco.iniciaEn, fecha, zona),
          fin: minutosEnDia(hueco.terminaEn, fecha, zona),
        })),
        tramosOcupados,
      )
    : libresTocables;
  const largos = libresDelDia.filter((tramo) => tramo.fin - tramo.inicio >= MINUTOS_HUECO_LARGO);
  const libresVisibles = [
    ...largos.map((tramo) => ({
      ...tramo,
      largo: true,
      accion: libresTocables.find(
        (libre) => libre.inicio >= tramo.inicio && libre.fin <= tramo.fin,
      ),
    })),
    ...libresTocables
      .filter(
        (libre) => !largos.some((tramo) => libre.inicio >= tramo.inicio && libre.fin <= tramo.fin),
      )
      .map((tramo) => ({ ...tramo, largo: false, accion: tramo })),
  ].sort((a, b) => a.inicio - b.inicio);
  const tramoJornada = jornada
    ? { inicio: minutosDeHora(jornada.inicio), fin: minutosDeHora(jornada.fin) }
    : null;
  const minutoAhora = ahora ? minutosEnDia(ahora.toISOString(), fecha, zona) : null;
  const rango = rangoHoras([...tramosOcupados, ...libresVisibles], minutoAhora, tramoJornada);
  // Las horas que suma «ahora» antes de abrir o después de cerrar no son cuadrícula: una sola fila
  // neutra, sin acción, que llega hasta la hora actual. Solo si nada más ocupa ese espacio.
  const tramosVisibles = [...tramosOcupados, ...libresVisibles];
  const fueraJornada: (Tramo & { texto: string })[] = [];
  if (tramoJornada && minutoAhora !== null) {
    const antes = { inicio: rango.inicio * 60, fin: tramoJornada.inicio };
    if (
      antes.fin - antes.inicio >= MINUTOS_FUERA_JORNADA &&
      tramosVisibles.every((tramo) => tramo.inicio >= tramoJornada.inicio)
    ) {
      fueraJornada.push({
        ...antes,
        texto: t.antesDeAbrir(horaDeMinutos(antes.inicio), horaDeMinutos(antes.fin)),
      });
    }
    const despues = { inicio: tramoJornada.fin, fin: minutoAhora };
    if (
      despues.fin - despues.inicio >= MINUTOS_FUERA_JORNADA &&
      tramosVisibles.every((tramo) => tramo.fin <= tramoJornada.fin)
    ) {
      fueraJornada.push({
        ...despues,
        texto: t.despuesDelCierre(horaDeMinutos(despues.inicio), horaDeMinutos(despues.fin)),
      });
    }
  }
  const comprimidos = [...largos, ...fueraJornada].map((tramo) => ({
    ...tramo,
    reduccion: (tramo.fin - tramo.inicio) * PX_MINUTO - ALTO_HUECO_LARGO,
  }));
  // En los huecos largos se comprime la escala, manteniendo el orden de las citas y del marcador.
  const y = (minutos: number) => {
    const reduccion = comprimidos.reduce((total, tramo) => {
      const transcurrido = Math.min(Math.max(minutos - tramo.inicio, 0), tramo.fin - tramo.inicio);
      return total + (transcurrido / (tramo.fin - tramo.inicio)) * tramo.reduccion;
    }, 0);
    return (minutos - rango.inicio * 60) * PX_MINUTO + MARGEN_VERTICAL - reduccion;
  };
  const posicionAncla =
    minutoAncla === null
      ? null
      : y(Math.min(Math.max(minutoAncla, rango.inicio * 60), rango.fin * 60));
  useEffect(() => {
    if (posicionAncla !== null) alUbicarAncla?.(posicionAncla);
  }, [alUbicarAncla, posicionAncla]);
  const topePasado =
    minutoAhora !== null
      ? Math.min(Math.max(minutoAhora, rango.inicio * 60), rango.fin * 60)
      : null;
  const bloque = (tramo: Tramo) => ({
    top: y(tramo.inicio) + SEPARACION,
    height: Math.max((tramo.fin - tramo.inicio) * PX_MINUTO - SEPARACION * 2, ALTO_MINIMO),
  });
  const medidasOcupados = tramosOcupados.map((tramo) => ({ ...tramo, ...bloque(tramo) }));
  // Calcula la caja pintada de un hueco libre acotada al espacio real entre citas/bloqueos vecinos
  // para que nunca se dibuje encima de otra tarjeta.
  const medidaLibre = (tramo: Tramo): { top: number; height: number; compacto: boolean } | null => {
    const topBase = y(tramo.inicio) + SEPARACION;
    const altoNatural = y(tramo.fin) - y(tramo.inicio) - SEPARACION * 2;
    const techoVisual = medidasOcupados
      .filter((otro) => otro.fin <= tramo.inicio)
      .reduce((maximo, otro) => Math.max(maximo, otro.top + otro.height + SEPARACION * 2), topBase);
    const pisoVisual = medidasOcupados
      .filter((otro) => otro.inicio >= tramo.fin)
      .reduce((minimo, otro) => Math.min(minimo, otro.top - SEPARACION * 2), Infinity);
    const disponible = pisoVisual - techoVisual;
    const height = Math.min(altoNatural, disponible);
    if (height < ALTO_MINIMO_COMPACTO) return null;
    return { top: techoVisual, height, compacto: height < ALTO_MINIMO };
  };
  const horas = Array.from({ length: rango.fin - rango.inicio + 1 }, (_, i) => rango.inicio + i);
  let indice = 0;

  return (
    <View style={{ height: y(rango.fin * 60) + MARGEN_VERTICAL }} testID="linea-tiempo">
      {topePasado !== null && topePasado > rango.inicio * 60 ? (
        <View
          pointerEvents="none"
          testID="velo-horas-pasadas"
          style={[
            estilos.pasado,
            {
              backgroundColor: conAlfa(colores.colorTinta, ALFA_PASADO),
              height: y(topePasado) - y(rango.inicio * 60),
              top: y(rango.inicio * 60),
            },
          ]}
        />
      ) : null}

      {horas.map((hora) => {
        if (comprimidos.some((tramo) => hora * 60 > tramo.inicio && hora * 60 < tramo.fin))
          return null;
        const oculta = minutoAhora !== null && Math.abs(minutoAhora - hora * 60) < DISTANCIA_AHORA;
        const pasada = minutoAhora !== null && hora * 60 < minutoAhora;
        const etiquetaHora = horaDeMinutos(hora * 60);
        return (
          <View key={hora} pointerEvents="none">
            {oculta ? null : (
              <Text
                testID={`hora-${etiquetaHora}`}
                style={[
                  estilos.hora,
                  { color: colores.colorTextoSecundario, top: y(hora * 60) - ALTO_TEXTO_HORA / 2 },
                ]}
              >
                {etiquetaHora}
              </Text>
            )}
            <View
              style={[
                estilos.linea,
                { backgroundColor: colores.colorBorde, top: y(hora * 60) },
                pasada && estilos.lineaPasada,
              ]}
            />
          </View>
        );
      })}

      {tramosBloqueos.map((tramo) => {
        const texto = t.bloqueado(tramo.bloqueo.motivo);
        const pasado = minutoAhora !== null && tramo.fin <= minutoAhora;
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
              style={[
                estilos.relleno,
                estilos.contenido,
                { backgroundColor: colores.colorBorde },
                pasado && estilos.bloquePasado,
              ]}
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

      {fueraJornada.map((tramo) => (
        <Entrada
          key={`fuera-${tramo.inicio}`}
          indice={indice++}
          estilo={[
            estilos.bloque,
            { top: y(tramo.inicio) + SEPARACION, height: ALTO_HUECO_LARGO - SEPARACION * 2 },
          ]}
        >
          <View
            accessible
            accessibilityLabel={tramo.texto}
            style={[estilos.relleno, estilos.libre]}
            testID={`fuera-jornada-${horaDeMinutos(tramo.inicio)}`}
          >
            <Text
              numberOfLines={1}
              style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}
            >
              {tramo.texto}
            </Text>
          </View>
        </Entrada>
      ))}

      {libresVisibles.map((tramo) => {
        const medidas = medidaLibre(tramo);
        if (!medidas) return null;
        const desde = horaDeMinutos(tramo.inicio);
        const hasta = horaDeMinutos(tramo.fin);
        const extraTactil = medidas.compacto ? Math.ceil((ALTO_MINIMO - medidas.height) / 2) : 0;
        // Un tramo que ya terminó es solo referencia: sin «Libre» y sin acción. Uno que ya empezó
        // solo se puede bloquear de ahora en adelante y el rótulo lo dice.
        const terminado = minutoAhora !== null && tramo.fin <= minutoAhora;
        const enCurso =
          !terminado && tramo.largo && minutoAhora !== null && tramo.inicio < minutoAhora;
        const accion = terminado ? undefined : tramo.accion;
        return (
          <Entrada
            key={`libre-${tramo.inicio}`}
            indice={indice++}
            estilo={[estilos.bloque, { top: medidas.top, height: medidas.height }]}
          >
            <Pressable
              accessibilityRole={accion ? 'button' : undefined}
              accessibilityLabel={
                terminado
                  ? t.etiquetaLibreTerminado(desde, hasta)
                  : enCurso
                    ? t.libreHasta(hasta)
                    : t.etiquetaLibre(desde, hasta)
              }
              accessibilityHint={accion ? t.pistaLibre : undefined}
              disabled={!accion}
              hitSlop={extraTactil > 0 ? { top: extraTactil, bottom: extraTactil } : undefined}
              onPress={() => {
                if (!accion) return;
                haptica.toque();
                alPresionarLibre(accion);
              }}
              style={({ pressed }) => [
                estilos.relleno,
                estilos.libre,
                medidas.compacto && estilos.libreCompacto,
                {
                  backgroundColor: pressed ? conAlfa(colores.colorAcento, 0.12) : undefined,
                },
              ]}
              testID={`libre-${desde}`}
            >
              <Text
                numberOfLines={1}
                style={[
                  medidas.compacto ? tipografia.bloqueFecha : tipografia.ayudaFuerte,
                  { color: terminado ? colores.colorTextoSecundario : colores.colorAcentoTexto },
                ]}
              >
                {terminado
                  ? t.libreTerminado(desde, hasta)
                  : enCurso
                    ? t.libreHasta(hasta)
                    : tramo.largo
                      ? t.libreLargo(desde, hasta)
                      : medidas.compacto
                        ? t.libreCorto(desde, hasta)
                        : t.libre(desde, hasta)}
              </Text>
            </Pressable>
          </Entrada>
        );
      })}

      {tramosCitas.map((tramo) => {
        const medidas = bloque(tramo);
        const esDestacada = destacada?.id === tramo.cita.id;
        const accionar =
          ahora && alAccionarCita && puedeCerrarCita(tramo.cita, ahora)
            ? (accion: AccionCita) => alAccionarCita(tramo.cita, accion)
            : undefined;
        const tarjeta = (
          <BloqueCita
            cita={tramo.cita}
            desde={horaDeMinutos(tramo.inicio)}
            hasta={horaDeMinutos(tramo.fin)}
            compacta={medidas.height < ALTO_CON_SERVICIO}
            destacada={esDestacada ? destacada : null}
            alPresionar={alPresionarCita ? () => alPresionarCita(tramo.cita) : undefined}
            alAccionar={accionar}
          />
        );
        return (
          <Entrada key={tramo.cita.id} indice={indice++} estilo={[estilos.bloque, medidas]}>
            {accionar ? <DeslizarCita alAccionar={accionar}>{tarjeta}</DeslizarCita> : tarjeta}
          </Entrada>
        );
      })}

      {minutoAhora !== null && minutoAhora >= rango.inicio * 60 && minutoAhora <= rango.fin * 60 ? (
        <LineaAhora top={y(minutoAhora)} minutos={minutoAhora} />
      ) : null}
    </View>
  );
}

interface PropiedadesBloqueCita {
  cita: CitaAgenda;
  desde: string;
  hasta: string;
  compacta: boolean;
  destacada: CitaDestacada | null;
  alPresionar?: () => void;
  alAccionar?: (accion: AccionCita) => void;
}

// Una cita (60:180 a 60:202). Muestra siempre servicio + duración y un punto de color por estado
// (mismos colores que el panel); en citas bajas (30 min = 44 px) usa una línea truncada sin
// desbordar. Completada: tachada con el check; ausente: tachada con su estado; destacada (AGE-06):
// en rojo con "En curso" o "Próxima". Tocarla abre su detalle (T4.7).
function BloqueCita({
  cita,
  desde,
  hasta,
  compacta,
  destacada,
  alPresionar,
  alAccionar,
}: PropiedadesBloqueCita) {
  const { colores } = useTema();
  const cerrada = cita.estado === 'COMPLETADA' || cita.estado === 'AUSENTE';
  const nombre = nombreCorto(cita.cliente.nombre, t.cliente);
  const servicio = t.servicio(cita.servicio.nombre, duracionMinutos(cita));
  // El contacto del cliente vive solo en el detalle de la cita.
  const colorPunto = colorPuntoEstadoCita(cita.estado, colores);
  const etiquetaEstado = destacada
    ? destacada.enCurso
      ? t.enCurso
      : t.proxima
    : cita.estado === 'PENDIENTE' || cita.estado === 'AUSENTE'
      ? t.estados[cita.estado]
      : null;
  const colorNombre = cerrada ? colores.colorTextoSecundario : colores.colorTinta;
  const colorServicio = colores.colorTextoSecundario;

  const marcaTexto = cita.marcaCliente ? t.marcasCliente[cita.marcaCliente] : null;
  const etiquetaAccesibleBase = t.etiquetaCita(
    desde,
    hasta,
    nombre,
    servicio,
    etiquetaEstado ?? tEstados[cita.estado],
  );
  const etiquetaAccesible = marcaTexto
    ? `${etiquetaAccesibleBase}. ${marcaTexto}`
    : etiquetaAccesibleBase;

  return (
    <Pressable
      accessible
      accessibilityRole={alPresionar ? 'button' : undefined}
      accessibilityLabel={etiquetaAccesible}
      accessibilityHint={alPresionar ? t.pistaCita : undefined}
      accessibilityActions={
        alAccionar
          ? [
              { name: 'completar', label: t.premium.completar },
              { name: 'ausente', label: t.premium.ausente },
            ]
          : undefined
      }
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'completar' || nativeEvent.actionName === 'ausente') {
          haptica.toque();
          alAccionar?.(nativeEvent.actionName);
        }
      }}
      disabled={!alPresionar}
      onPress={() => {
        haptica.toque();
        alPresionar?.();
      }}
      style={({ pressed }) => [
        estilos.relleno,
        estilos.contenido,
        compacta && estilos.contenidoCompacto,
        destacada
          ? {
              backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
              borderColor: colores.colorBorde,
              borderLeftColor: colores.colorPrimario,
              borderLeftWidth: 4,
            }
          : {
              backgroundColor: pressed ? colores.colorBorde : colores.colorSuperficie,
              borderColor: colores.colorBorde,
            },
      ]}
      testID={destacada ? `cita-destacada-${cita.id}` : `cita-${cita.id}`}
    >
      <View style={estilos.datos}>
        <View style={estilos.filaNombre}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[estilos.puntoEstado, { backgroundColor: colorPunto }]}
            testID={`punto-estado-${cita.id}`}
          />
          <Text
            numberOfLines={1}
            style={[
              estilos.nombre,
              compacta && estilos.nombreCompacto,
              { color: colorNombre },
              cerrada && estilos.tachado,
            ]}
          >
            {nombre}
          </Text>
          {cita.marcaCliente ? (
            <MarcaClienteChip marca={cita.marcaCliente} testID={`marca-cita-${cita.id}`} />
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={[tipografia.ayuda, compacta && estilos.servicioCompacto, { color: colorServicio }]}
          testID={`servicio-cita-${cita.id}`}
        >
          {servicio}
        </Text>
      </View>
      {cita.estado === 'COMPLETADA' ? (
        <Icono nombre="check" color={colores.colorExito} tamano={16} />
      ) : null}
      {etiquetaEstado ? (
        <View
          style={[
            estilos.estado,
            destacada && { backgroundColor: conAlfa(colores.colorPrimario, ALFA_ESTADO) },
          ]}
        >
          <Text
            style={[
              tipografia.bloqueFecha,
              { color: destacada ? colores.colorTextoPrimario : colores.colorTextoSecundario },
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
  lineaPasada: { opacity: OPACIDAD_LINEA_PASADA },
  pasado: { borderRadius: radios.radioChico, left: ANCHO_HORAS, position: 'absolute', right: 0 },
  bloquePasado: { opacity: OPACIDAD_BLOQUE_PASADO },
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
  // Citas de 30 min (44 px): padding de 4 px + línea 1 (16 px) + gap (1 px) + línea 2 (15 px) = 42 px <= 44 px.
  contenidoCompacto: {
    paddingVertical: espacios.espacio1,
  },
  libre: {
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio3,
  },
  libreCompacto: { borderRadius: radios.radioChico, paddingVertical: 0 },
  datos: { flex: 1, gap: 1 },
  filaNombre: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  puntoEstado: {
    borderRadius: TAMANO_PUNTO_ESTADO / 2,
    flexShrink: 0,
    height: TAMANO_PUNTO_ESTADO,
    width: TAMANO_PUNTO_ESTADO,
  },
  nombre: { ...tipografia.textoChicoFuerte, flexShrink: 1, lineHeight: 18 },
  nombreCompacto: { lineHeight: 16 },
  servicioCompacto: { lineHeight: 15 },
  tachado: { textDecorationLine: 'line-through' },
  estado: {
    borderRadius: radios.radioChico,
    flexShrink: 0,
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
