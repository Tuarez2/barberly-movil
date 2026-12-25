import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { EtiquetaEstado, type TonoEtiquetaEstado } from './etiqueta-estado';
import { Icono } from './icono';
import { FilaPresionable } from './fila-presionable';

const t = textos.misCitas;
const tReserva = textos.reserva.exito;

// Zona de respaldo (Ecuador) para quien no tiene la zona de la barbería a mano.
export const ZONA_CITAS = 'America/Guayaquil';

// Bloque de fecha de la fila (71:533).
const ANCHO_FECHA = 54;
const ALTO_FECHA = 60;
const TAMANO_FLECHA = 18;
const TAMANO_ESTRELLA = 14;
// Mínimo táctil de «Reservar de nuevo» y de los enlaces de reseña (D-120).
const ALTO_ACCION = 44;

export interface FechaCita {
  // "Martes 1 dic · 10:30"
  cuando: string;
  diaSemana: string;
  dia: string;
  mes: string;
  hora: string;
  // AAAA-MM-DD local.
  fecha: string;
  // "Diciembre de 2026": agrupa el historial por mes.
  mesAnio: string;
}

export function fechaCita(cita: Pick<CitaResumida, 'iniciaEn'>, zona = ZONA_CITAS): FechaCita {
  const fecha = fechaLocal(new Date(cita.iniciaEn), zona);
  const partes = partesFecha(fecha);
  const hora = horaLocal(cita.iniciaEn, zona);
  return {
    // D-120: el día completo («Martes 22 dic · 09:00»); el bloque de la fila conserva las abreviaturas.
    cuando: tReserva.cuando(
      tReserva.diaLargo(partes.diaSemanaLargo, partes.dia, partes.mesCorto),
      hora,
    ),
    diaSemana: partes.diaSemana,
    dia: partes.dia,
    mes: partes.mesCorto,
    hora,
    fecha,
    mesAnio: partes.mesAnio,
  };
}

// Única fuente del color de un estado de cita (D-120): confirmada verde, pendiente ámbar, cancelada
// roja; completada y ausente, neutras. Siempre se muestra junto a su texto.
export function tonoEstadoCita(estado: EstadoCita): TonoEtiquetaEstado {
  if (estado === 'CONFIRMADA') return 'exito';
  if (estado === 'PENDIENTE') return 'aviso';
  if (estado === 'CANCELADA') return 'error';
  return 'neutro';
}

interface PropiedadesFilaCita {
  cita: CitaResumida;
  // Próximas agregan la hora al detalle ("Corte con Luis · 16:00"); el historial no.
  conHora?: boolean;
  zona?: string;
  alPresionar: () => void;
  // Solo en una cita completada (71:588).
  alReservarDeNuevo?: () => void;
  // Consultando si lo de la cita sigue disponible: sin segundo toque.
  reservando?: boolean;
  // E4B.F: abre la pantalla de reseñar/ver reseña cuando aplica (`puedeResenar` o `tieneResena`).
  alResenar?: () => void;
  // Historial con un filtro por estado (D-121): el estado ya lo dice el filtro, así que no se dibuja
  // la etiqueta; el lector de pantalla lo sigue oyendo en la etiqueta accesible de la fila.
  ocultarEstado?: boolean;
}

// Una cita en la lista (App 2.0, 71:532 y 71:588; RES-07, RES-08): fecha en bloque, barbería,
// servicio con barbero y estado. "Reservar de nuevo" y "Califica tu visita" / "Ver tu reseña" van
// fuera de la fila presionable para que el lector de pantalla los encuentre como botones propios.
export function FilaCita({
  cita,
  conHora = false,
  zona = cita.barberia.zonaHoraria,
  alPresionar,
  alReservarDeNuevo,
  reservando = false,
  alResenar,
  ocultarEstado = false,
}: PropiedadesFilaCita) {
  const { colores } = useTema();
  const fecha = fechaCita(cita, zona);
  const estado = tReserva.estadosCliente[cita.estado];
  const conBarbero = t.conBarbero(cita.servicio.nombre, cita.barbero.nombreVisible);
  // D-121: la completada termina con lo que costó; las demás no llevan precio.
  const conPrecio =
    cita.estado === 'COMPLETADA'
      ? t.conPrecio(conBarbero, textos.detalleBarberia.precio(cita.precioReserva))
      : conBarbero;
  const detalle = conHora ? t.conHora(conPrecio, fecha.hora) : conPrecio;
  const mostrarResena = Boolean(alResenar && (cita.puedeResenar || cita.tieneResena));
  const hayAcciones = Boolean(alReservarDeNuevo) || mostrarResena;

  return (
    <View
      style={[
        estilos.fila,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      <FilaPresionable
        etiqueta={t.etiquetaCita(estado, fecha.cuando, cita.barberia.nombre, conPrecio)}
        pista={t.pistaCita}
        alPresionar={alPresionar}
        testID={`cita-${cita.id}`}
        estilo={estilos.contenido}
      >
        <View style={[estilos.fecha, { backgroundColor: colores.colorFondo }]}>
          <Text style={[tipografia.bloqueFecha, { color: colores.colorTextoSecundario }]}>
            {fecha.diaSemana}
          </Text>
          <Text style={[tipografia.numeroDia, { color: colores.colorTinta }]}>{fecha.dia}</Text>
          <Text style={[tipografia.bloqueFecha, { color: colores.colorTextoSecundario }]}>
            {fecha.mes}
          </Text>
        </View>
        <View style={estilos.texto}>
          <Text numberOfLines={1} style={[tipografia.enlace, { color: colores.colorTinta }]}>
            {cita.barberia.nombre}
          </Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {detalle}
          </Text>
          {ocultarEstado ? null : (
            <EtiquetaEstado texto={estado} tono={tonoEstadoCita(cita.estado)} conPunto={false} />
          )}
        </View>
        <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
      </FilaPresionable>
      {hayAcciones ? (
        <View style={estilos.acciones} testID={`acciones-cita-${cita.id}`}>
          {alReservarDeNuevo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.etiquetaReservarDeNuevo(cita.barberia.nombre)}
              accessibilityState={{ busy: reservando, disabled: reservando }}
              disabled={reservando}
              onPress={() => {
                haptica.toque();
                alReservarDeNuevo();
              }}
              style={estilos.accion}
              testID={`reservar-de-nuevo-${cita.id}`}
            >
              {reservando ? (
                <View testID={`cargando-reservar-${cita.id}`}>
                  <Esqueleto
                    ancho={espacios.espacio7 * 2}
                    alto={tipografia.detalleFuerte.lineHeight}
                    radio={radios.radioChico}
                  />
                </View>
              ) : (
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {t.reservarDeNuevo}
                </Text>
              )}
            </Pressable>
          ) : null}
          {mostrarResena && alResenar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                cita.tieneResena
                  ? t.etiquetaVerTuResena(cita.barberia.nombre)
                  : t.etiquetaCalificaTuVisita(cita.barberia.nombre)
              }
              onPress={() => {
                haptica.toque();
                alResenar();
              }}
              style={estilos.accion}
              testID={cita.tieneResena ? `ver-resena-${cita.id}` : `calificar-cita-${cita.id}`}
            >
              {cita.tieneResena ? null : (
                <Icono
                  nombre="estrella"
                  color={colores.colorAcentoTexto}
                  relleno={colores.colorAcentoTexto}
                  tamano={TAMANO_ESTRELLA}
                  testID={`estrella-calificar-${cita.id}`}
                />
              )}
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoSecundario }]}>
                {cita.tieneResena ? t.verTuResena : t.calificaTuVisita}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { borderRadius: radios.radioCita, borderWidth: 1, overflow: 'hidden' },
  contenido: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioOpcion,
    paddingLeft: espacios.espacio3,
    paddingRight: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  fecha: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    height: ALTO_FECHA,
    justifyContent: 'center',
    width: ANCHO_FECHA,
  },
  texto: { flex: 1, gap: espacios.espacio1 },
  // Alineadas con el texto. Cada acción mide 44 de alto sin hitSlop: al pasar a otra línea con letra
  // grande, sus áreas táctiles no se encimen.
  acciones: {
    alignItems: 'center',
    columnGap: espacios.espacio4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    // «Reservar de nuevo» a la izquierda y la reseña a la derecha; si no caben, la segunda pasa a otra
    // línea y queda a la izquierda, y si solo hay una, va a la izquierda (D-121).
    justifyContent: 'space-between',
    marginLeft: espacios.espacio3 + ANCHO_FECHA + espacios.espacioOpcion,
    marginTop: -espacios.espacio2,
    paddingBottom: espacios.espacio1,
    paddingRight: espacios.espacio3,
  },
  accion: {
    alignItems: 'center',
    columnGap: espacios.espacio1,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: ALTO_ACCION,
  },
});
