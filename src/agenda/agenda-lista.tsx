// Agenda del día en lista (D-108, T10.109; AGE-01, AGE-06, HU-AGE-01): una fila por cita, hueco libre
// y bloqueo, en orden de hora y sin escala de píxeles. Reemplaza a la línea de tiempo de D-104. La
// cita en curso o la próxima lleva la barra roja; la línea de «ahora» es el único otro rojo.
// D-26: las filas entran en cascada y «reducir movimiento» las muestra de una vez.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type CitaDestacada,
  duracionMinutos,
  horaDeMinutos,
  minutosDeHora,
  nombreCorto,
  type Tramo,
} from '@/agenda/agenda';
import { puedeCerrarCita, type AccionCita } from '@/agenda/acciones-cita';
import { DeslizarCita } from '@/agenda/deslizar-cita';
import { type Fila, construirFilas } from '@/agenda/filas-agenda';
import type { Bloqueo, CitaAgenda, JornadaAgenda } from '@/api/contrato';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.agenda;
const tl = textos.agenda.lista;

// Alto mínimo igual para todas las citas, dure lo que dure (≥ 64 dp, tocable). Con la fuente grande
// la fila crece; nunca se fija una altura.
const ALTO_MINIMO_FILA = 64;
const ANCHO_HORA = 68;
const GROSOR_BARRA = 4;
const PUNTO_AHORA = 12;
const GROSOR_AHORA = 2;
const ANCHO_PILDORA_AHORA = 56;
// La columna de la hora tiene ancho fijo: su texto no crece más que esto con la fuente del sistema.
const ESCALA_MAXIMA_HORA = 1.2;
// Las primeras filas entran en cascada; el resto aparece junto con la última, sin demora larga.
const FILAS_EN_CASCADA = 8;

interface PropiedadesAgendaLista {
  fecha: string;
  citas: CitaAgenda[];
  bloqueos: Bloqueo[];
  // Huecos libres desde ahora: de aquí salen la fila y su acción, así no hay filas «Libre» mudas.
  libres: Tramo[];
  minutoAncla?: number | null;
  alUbicarAncla?: (posicion: number) => void;
  destacada: CitaDestacada | null;
  // Solo en el día de hoy.
  ahora: Date | null;
  jornada?: JornadaAgenda | null;
  zona: string;
  // Sin esta función (sin conexión) los huecos libres se ven distintos y no hacen nada.
  alPresionarLibre?: (tramo: Tramo) => void;
  // Abre el detalle de la cita (T4.7).
  alPresionarCita?: (cita: CitaAgenda) => void;
  alAccionarCita?: (cita: CitaAgenda, accion: AccionCita) => void;
  // Hoy: lo que ya terminó va en un grupo plegado, cerrado al entrar. `true` lo abre desde el inicio
  // (el cierre del día, «Ver el día completo»). Otras fechas no tienen grupo.
  pasadoAbiertoInicial?: boolean;
  // Hoy: las CONFIRMADAS ya terminadas se muestran sobre la línea de ahora con «Sin cerrar» y no entran en
  // «Antes». En el cierre del día se apaga: ya van en «Por cerrar».
  sinCerrarAparte?: boolean;
}

export function AgendaLista({
  fecha,
  citas,
  bloqueos,
  libres,
  minutoAncla = null,
  alUbicarAncla,
  destacada,
  ahora,
  jornada = null,
  zona,
  alPresionarLibre,
  alPresionarCita,
  alAccionarCita,
  pasadoAbiertoInicial = false,
  sinCerrarAparte = true,
}: PropiedadesAgendaLista) {
  const filas = construirFilas({
    fecha,
    zona,
    citas,
    bloqueos,
    libres,
    jornada,
    ahora,
    destacada,
    sinCerrarAparte,
  });
  const claveAncla = claveDeAncla(filas, minutoAncla, ahora !== null);
  const grupo = ahora ? grupoPasado(filas, jornada) : null;
  const [pasadoAbierto, setPasadoAbierto] = useState(pasadoAbiertoInicial);
  // Si la fila ancla (la cita pedida, por ejemplo) quedó dentro del grupo, el grupo se abre solo, una vez
  // por ancla: así se puede medir y el desplazamiento llega a ella.
  const anclaForzada = useRef<string | null>(null);
  const anclaEnGrupo = Boolean(claveAncla && grupo?.claves.has(claveAncla));
  useEffect(() => {
    if (anclaEnGrupo && anclaForzada.current !== claveAncla) {
      anclaForzada.current = claveAncla;
      setPasadoAbierto(true);
    }
  }, [anclaEnGrupo, claveAncla]);
  const visibles =
    grupo && !pasadoAbierto ? filas.filter((fila) => !grupo.claves.has(fila.clave)) : filas;
  // La posición de cada fila se guarda al medirla; así, si el ancla pasa a una fila ya pintada que no
  // se mueve, igual se avisa su posición.
  const posiciones = useRef(new Map<string, number>());
  // La clave de las filas visibles es un texto estable: depender del arreglo mismo repetiría el efecto
  // en cada render y, con él, el aviso al padre.
  const clavesVisibles = visibles.map((fila) => fila.clave).join('|');
  useEffect(() => {
    const claves = new Set(clavesVisibles.split('|'));
    for (const clave of posiciones.current.keys()) {
      if (!claves.has(clave)) posiciones.current.delete(clave);
    }
    const y = claveAncla ? posiciones.current.get(claveAncla) : undefined;
    if (y !== undefined) alUbicarAncla?.(y);
  }, [alUbicarAncla, claveAncla, clavesVisibles]);

  return (
    <View style={estilos.lista} testID="agenda-lista">
      {grupo ? (
        <EncabezadoPasado
          grupo={grupo}
          abierto={pasadoAbierto}
          alAlternar={() => setPasadoAbierto((abierto) => !abierto)}
        />
      ) : null}
      {visibles.map((fila, indice) => (
        <View
          key={fila.clave}
          onLayout={(evento) => {
            const { y } = evento.nativeEvent.layout;
            posiciones.current.set(fila.clave, y);
            if (fila.clave === claveAncla) alUbicarAncla?.(y);
          }}
          testID={`fila-${fila.clave}`}
        >
          <Entrada indice={Math.min(indice, FILAS_EN_CASCADA)}>
            {fila.tipo === 'cita' ? (
              <FilaCita
                fila={fila}
                ahora={ahora}
                alPresionar={alPresionarCita}
                alAccionar={alAccionarCita}
              />
            ) : fila.tipo === 'libre' ? (
              <FilaLibre fila={fila} alPresionar={alPresionarLibre} />
            ) : fila.tipo === 'bloqueo' ? (
              <FilaBloqueo fila={fila} />
            ) : fila.tipo === 'ahora' ? (
              <FilaAhora minutos={fila.inicio} />
            ) : (
              <FilaTexto fila={fila} />
            )}
          </Entrada>
        </View>
      ))}
    </View>
  );
}

interface GrupoPasado {
  claves: Set<string>;
  desde: number;
  hasta: number;
  citas: number;
}

// Hoy: lo que ya terminó antes de ahora (citas y bloqueos, desde el principio de la lista) se pliega.
// Va desde la apertura de la jornada, o desde la primera cita si fue antes, hasta la hora actual.
function grupoPasado(filas: Fila[], jornada: JornadaAgenda | null): GrupoPasado | null {
  const fin = filas.findIndex((fila) => fila.tipo === 'ahora');
  const prefijo: Fila[] = [];
  for (const fila of filas.slice(0, Math.max(fin, 0))) {
    if (!fila.pasada || (fila.tipo !== 'cita' && fila.tipo !== 'bloqueo')) break;
    if (fila.tipo === 'cita' && fila.sinCerrar) break;
    prefijo.push(fila);
  }
  const primera = prefijo[0];
  const ahora = filas[fin];
  if (!primera || !ahora) return null;
  const apertura = jornada ? minutosDeHora(jornada.inicio) : primera.inicio;
  return {
    claves: new Set(prefijo.map((fila) => fila.clave)),
    desde: Math.min(apertura, primera.inicio),
    hasta: ahora.inicio,
    citas: prefijo.filter((fila) => fila.tipo === 'cita').length,
  };
}

function EncabezadoPasado({
  grupo,
  abierto,
  alAlternar,
}: {
  grupo: GrupoPasado;
  abierto: boolean;
  alAlternar: () => void;
}) {
  const { colores } = useTema();
  const desde = horaDeMinutos(grupo.desde);
  const hasta = horaDeMinutos(grupo.hasta);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tl.etiquetaAntes(desde, hasta, grupo.citas)}
      accessibilityHint={abierto ? tl.pistaAntesAbierto : tl.pistaAntesCerrado}
      accessibilityState={{ expanded: abierto }}
      onPress={() => {
        haptica.toque();
        alAlternar();
      }}
      style={({ pressed }) => [
        estilos.encabezadoPasado,
        {
          backgroundColor: pressed ? colores.colorBorde : undefined,
          borderColor: colores.colorBorde,
        },
      ]}
      testID="grupo-pasado"
    >
      <Text
        numberOfLines={2}
        style={[
          tipografia.textoChicoMedio,
          estilos.textoLibre,
          { color: colores.colorTextoSecundario },
        ]}
      >
        {tl.antes(desde, hasta, grupo.citas)}
      </Text>
      <Icono
        nombre={abierto ? 'arriba' : 'abajo'}
        color={colores.colorTextoSecundario}
        tamano={20}
      />
    </Pressable>
  );
}

// La fila ancla del desplazamiento: la cita que empieza en ese minuto o, si no, la línea de ahora o la
// primera fila desde ese minuto. Si la línea de ahora queda justo encima, entra en la vista con ella.
function claveDeAncla(filas: Fila[], minuto: number | null, esHoy: boolean): string | null {
  if (minuto === null || filas.length === 0) return null;
  const deCita = filas.findIndex((fila) => fila.tipo === 'cita' && fila.inicio === minuto);
  const hallada =
    deCita >= 0
      ? deCita
      : filas.findIndex((fila) => fila.tipo === 'ahora' && fila.inicio === minuto);
  const indice =
    hallada >= 0
      ? hallada
      : Math.max(
          filas.findIndex((fila) => fila.tipo !== 'abre' && fila.inicio >= minuto),
          0,
        );
  const anterior = filas[indice - 1];
  const fila = esHoy && anterior?.tipo === 'ahora' ? anterior : filas[indice];
  if (!fila) return null;
  if (fila.tipo !== 'ahora') return fila.clave;
  // Las sin cerrar quedan justo encima de la línea de ahora: entran en la vista con ella.
  let primera = filas.indexOf(fila);
  while (primera > 0) {
    const previa = filas[primera - 1];
    if (previa?.tipo !== 'cita' || !previa.sinCerrar) break;
    primera -= 1;
  }
  return filas[primera]?.clave ?? null;
}

function FilaCita({
  fila,
  ahora,
  alPresionar,
  alAccionar,
}: {
  fila: Extract<Fila, { tipo: 'cita' }>;
  ahora: Date | null;
  alPresionar?: (cita: CitaAgenda) => void;
  alAccionar?: (cita: CitaAgenda, accion: AccionCita) => void;
}) {
  const { colores } = useTema();
  const { cita, destacada, marca, sinCerrar } = fila;
  const hora = horaDeMinutos(fila.inicio);
  const minutos = duracionMinutos(cita);
  const nombre = nombreCorto(cita.cliente.nombre, t.cliente);
  const estado =
    cita.estado === 'COMPLETADA' || cita.estado === 'AUSENTE' || cita.estado === 'PENDIENTE'
      ? cita.estado
      : null;
  const colorEstado =
    estado === 'COMPLETADA'
      ? colores.colorExito
      : estado === 'PENDIENTE'
        ? colores.colorAviso
        : colores.colorTextoSecundario;
  const palabraDestacada = destacada ? (destacada.enCurso ? t.enCurso : t.proxima) : null;
  // Lo pasado se atenúa por color de texto, nunca por opacidad.
  // Una cita sin cerrar pide acción: no se atenúa.
  const colorPrincipal =
    fila.pasada && !sinCerrar ? colores.colorTextoSecundario : colores.colorTinta;
  const colorNombre =
    cita.estado === 'COMPLETADA' || cita.estado === 'AUSENTE'
      ? colores.colorTextoSecundario
      : colorPrincipal;
  const etiqueta = [
    hora,
    tl.duracionAccesible(minutos),
    nombre,
    cita.servicio.nombre,
    marca ? tl.marcaAccesible[marca] : null,
    estado ? tl.estadoAccesible[estado] : null,
    sinCerrar ? tl.sinCerrarAccesible : null,
    destacada ? tl.destacadaAccesible[destacada.enCurso ? 'enCurso' : 'proxima'] : null,
  ]
    .filter(Boolean)
    .join(', ');
  const accionar =
    ahora && alAccionar && puedeCerrarCita(cita, ahora)
      ? (accion: AccionCita) => alAccionar(cita, accion)
      : undefined;

  const tarjeta = (
    <Pressable
      accessible
      accessibilityRole={alPresionar ? 'button' : undefined}
      accessibilityLabel={etiqueta}
      accessibilityHint={alPresionar ? t.pistaCita : undefined}
      accessibilityActions={
        accionar
          ? [
              { name: 'completar', label: t.premium.completar },
              { name: 'ausente', label: t.premium.ausente },
            ]
          : undefined
      }
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'completar' || nativeEvent.actionName === 'ausente') {
          haptica.toque();
          accionar?.(nativeEvent.actionName);
        }
      }}
      disabled={!alPresionar}
      onPress={() => {
        haptica.toque();
        alPresionar?.(cita);
      }}
      style={({ pressed }) => [
        estilos.fila,
        {
          backgroundColor: pressed ? colores.colorBorde : colores.colorSuperficie,
          borderColor: colores.colorBorde,
        },
        destacada && { borderLeftColor: colores.colorPrimario, borderLeftWidth: GROSOR_BARRA },
      ]}
      testID={destacada ? `cita-destacada-${cita.id}` : `cita-${cita.id}`}
    >
      <View style={estilos.columnaHora}>
        <Text
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA}
          style={[tipografia.hora, { color: colorPrincipal }]}
          testID={`hora-cita-${cita.id}`}
        >
          {hora}
        </Text>
        <Text
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA}
          style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          testID={`duracion-cita-${cita.id}`}
        >
          {tl.duracionCorta(minutos)}
        </Text>
      </View>
      <View style={estilos.datos}>
        <View style={estilos.filaNombre}>
          <Text
            numberOfLines={1}
            style={[tipografia.textoChicoFuerte, estilos.nombre, { color: colorNombre }]}
          >
            {nombre}
          </Text>
          {estado || sinCerrar || palabraDestacada ? (
            <Text style={[tipografia.ayudaFuerte, estilos.palabras]}>
              {sinCerrar ? (
                <Text style={{ color: colores.colorAviso }} testID={`sin-cerrar-${cita.id}`}>
                  {tl.sinCerrar}
                </Text>
              ) : null}
              {sinCerrar && (estado || palabraDestacada) ? (
                <Text style={{ color: colores.colorTextoSecundario }}>{' · '}</Text>
              ) : null}
              {estado ? (
                <Text style={{ color: colorEstado }} testID={`estado-cita-${cita.id}`}>
                  {tl.estado[estado]}
                </Text>
              ) : null}
              {estado && palabraDestacada ? (
                <Text style={{ color: colores.colorTextoSecundario }}>{' · '}</Text>
              ) : null}
              {palabraDestacada ? (
                <Text
                  style={{ color: colores.colorTinta }}
                  testID={`etiqueta-destacada-${cita.id}`}
                >
                  {palabraDestacada}
                </Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          testID={`servicio-cita-${cita.id}`}
        >
          {cita.servicio.nombre}
          {marca ? (
            <Text
              style={marca === 'AUSENCIAS' ? { color: colores.colorAviso } : undefined}
              testID={`marca-cita-${cita.id}`}
            >
              {` · ${tl.marca[marca]}`}
            </Text>
          ) : null}
        </Text>
      </View>
    </Pressable>
  );

  return accionar ? <DeslizarCita alAccionar={accionar}>{tarjeta}</DeslizarCita> : tarjeta;
}

function FilaLibre({
  fila,
  alPresionar,
}: {
  fila: Extract<Fila, { tipo: 'libre' }>;
  alPresionar?: (tramo: Tramo) => void;
}) {
  const { colores } = useTema();
  const desde = horaDeMinutos(fila.inicio);
  const hasta = horaDeMinutos(fila.fin);
  const texto = fila.empezado ? t.libreHasta(hasta) : tl.libreRango(desde, hasta);
  const actua = Boolean(alPresionar);

  return (
    <Pressable
      accessibilityRole={actua ? 'button' : undefined}
      accessibilityLabel={
        actua ? t.etiquetaLibre(desde, hasta) : tl.etiquetaLibreSinAccion(desde, hasta)
      }
      accessibilityHint={actua ? t.pistaLibre : undefined}
      accessibilityState={{ disabled: !actua }}
      disabled={!actua}
      onPress={() => {
        haptica.toque();
        alPresionar?.({ inicio: fila.inicio, fin: fila.fin });
      }}
      style={({ pressed }) => [
        estilos.libre,
        {
          // Con acción, borde punteado; sin ella (sin conexión) se ve distinta: puntos y sin «+».
          borderColor: colores.colorBorde,
          borderStyle: actua ? 'dashed' : 'dotted',
          backgroundColor: pressed && actua ? colores.colorSuperficie : undefined,
        },
      ]}
      testID={`libre-${desde}`}
    >
      <Text
        numberOfLines={1}
        style={[
          tipografia.textoChicoMedio,
          estilos.textoLibre,
          { color: actua ? colores.colorTinta : colores.colorTextoSecundario },
        ]}
      >
        {texto}
      </Text>
      {actua ? (
        <Icono nombre="mas" color={colores.colorAcentoTexto} tamano={20} />
      ) : (
        <Icono nombre="sinConexion" color={colores.colorTextoSecundario} tamano={16} />
      )}
    </Pressable>
  );
}

function FilaBloqueo({ fila }: { fila: Extract<Fila, { tipo: 'bloqueo' }> }) {
  const { colores } = useTema();
  const desde = horaDeMinutos(fila.inicio);
  const hasta = horaDeMinutos(fila.fin);
  const texto = t.bloqueado(fila.bloqueo.motivo);
  const color = fila.pasada ? colores.colorTextoSecundario : colores.colorTinta;

  return (
    <View
      accessible
      accessibilityLabel={t.etiquetaBloqueo(desde, hasta, texto)}
      style={[estilos.fila, estilos.bloqueo, { backgroundColor: colores.colorBorde }]}
      testID={`bloqueo-${fila.bloqueo.id}`}
    >
      <View style={estilos.columnaHora}>
        <Icono nombre="candado" color={colores.colorTextoSecundario} tamano={20} />
      </View>
      <View style={estilos.datos}>
        <Text style={[tipografia.textoChicoFuerte, { color }]}>
          {tl.rangoBloqueo(desde, hasta)}
        </Text>
        <Text numberOfLines={1} style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {texto}
        </Text>
      </View>
    </View>
  );
}

function FilaAhora({ minutos }: { minutos: number }) {
  const { colores } = useTema();
  const hora = horaDeMinutos(minutos);

  return (
    <View
      accessible
      accessibilityLabel={t.etiquetaAhora(hora)}
      style={estilos.ahora}
      testID="linea-ahora"
    >
      <View style={[estilos.pildoraAhora, { backgroundColor: colores.colorPrimario }]}>
        <Text style={[estilos.textoAhora, { color: colores.colorSobrePrimario }]}>{hora}</Text>
      </View>
      <View style={[estilos.puntoAhora, { backgroundColor: colores.colorPrimario }]} />
      <View style={[estilos.trazoAhora, { backgroundColor: colores.colorPrimario }]} />
    </View>
  );
}

// «Abre a las 09:00» y «Cierre · 20:00»: texto simple, sin cuadrícula vacía.
function FilaTexto({ fila }: { fila: Extract<Fila, { tipo: 'abre' | 'cierra' }> }) {
  const { colores } = useTema();
  const hora = horaDeMinutos(fila.inicio);
  const texto = fila.tipo === 'abre' ? tl.abreA(hora) : tl.cierre(hora);

  return (
    <View style={estilos.filaTexto}>
      <Text style={[tipografia.textoChicoMedio, { color: colores.colorTextoSecundario }]}>
        {texto}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espacios.espacio2 },
  fila: {
    alignItems: 'stretch',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: ALTO_MINIMO_FILA,
    overflow: 'hidden',
  },
  columnaHora: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingLeft: espacios.espacioOpcion,
    paddingVertical: espacios.espacio2,
    width: ANCHO_HORA,
  },
  datos: {
    flex: 1,
    gap: 1,
    justifyContent: 'center',
    paddingRight: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  filaNombre: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  nombre: { flexShrink: 1 },
  palabras: { flexShrink: 0 },
  bloqueo: { borderWidth: 0 },
  encabezadoPasado: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio2,
  },
  libre: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio2,
  },
  textoLibre: { flex: 1 },
  filaTexto: { paddingHorizontal: espacios.espacioOpcion, paddingVertical: espacios.espacio2 },
  ahora: {
    alignItems: 'center',
    flexDirection: 'row',
    height: PUNTO_AHORA + espacios.espacio1,
  },
  pildoraAhora: {
    borderRadius: radios.radioChico - 2,
    paddingHorizontal: espacios.espacioIcono,
    paddingVertical: 1,
    width: ANCHO_PILDORA_AHORA,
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
