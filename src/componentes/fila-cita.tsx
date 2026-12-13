import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { EtiquetaEstado, type TonoEtiquetaEstado } from './etiqueta-estado';
import { FilaPresionable } from './fila-presionable';

const t = textos.misCitas;
const tReserva = textos.reserva.exito;

// Zona de respaldo (Ecuador) para quien no tiene la zona de la barbería a mano.
export const ZONA_CITAS = 'America/Guayaquil';

// Bloque de fecha de la fila (71:533).
const ANCHO_FECHA = 54;
const ALTO_FECHA = 60;

export interface FechaCita {
  // "Mar 1 dic · 10:30"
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
    cuando: tReserva.cuando(tReserva.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto), hora),
    diaSemana: partes.diaSemana,
    dia: partes.dia,
    mes: partes.mesCorto,
    hora,
    fecha,
    mesAnio: partes.mesAnio,
  };
}

// Confirmada en verde y cancelada en rojo (72:751); las demás, neutras.
export function tonoEstadoCita(estado: EstadoCita): TonoEtiquetaEstado {
  if (estado === 'CONFIRMADA') return 'exito';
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
  alReservarOtraVez?: () => void;
  // Consultando si lo de la cita sigue disponible: sin segundo toque.
  reservando?: boolean;
  // E4B.F: abre la pantalla de reseñar/ver reseña cuando aplica (`puedeResenar` o `tieneResena`).
  alResenar?: () => void;
}

// Una cita en la lista (App 2.0, 71:532 y 71:588; RES-07, RES-08): fecha en bloque, barbería,
// servicio con barbero y estado. "Reservar otra vez" y "Califica tu visita" / "Ver tu reseña" van
// fuera de la fila presionable para que el lector de pantalla los encuentre como botones propios.
export function FilaCita({
  cita,
  conHora = false,
  zona = cita.barberia.zonaHoraria,
  alPresionar,
  alReservarOtraVez,
  reservando = false,
  alResenar,
}: PropiedadesFilaCita) {
  const { colores } = useTema();
  const fecha = fechaCita(cita, zona);
  const estado = tReserva.estados[cita.estado];
  const conBarbero = t.conBarbero(cita.servicio.nombre, cita.barbero.nombreVisible);
  const detalle = conHora ? t.conHora(conBarbero, fecha.hora) : conBarbero;
  const mostrarResena = Boolean(alResenar && (cita.puedeResenar || cita.tieneResena));
  const hayAcciones = Boolean(alReservarOtraVez) || mostrarResena;

  return (
    <View
      style={[
        estilos.fila,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      <FilaPresionable
        etiqueta={t.etiquetaCita(estado, fecha.cuando, cita.barberia.nombre, conBarbero)}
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
          <Text style={[tipografia.bloqueFecha, { color: colores.colorTextoPrimario }]}>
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
          <EtiquetaEstado texto={estado} tono={tonoEstadoCita(cita.estado)} conPunto={false} />
        </View>
      </FilaPresionable>
      {hayAcciones ? (
        <View style={estilos.acciones}>
          {alReservarOtraVez ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.etiquetaReservarOtraVez(cita.barberia.nombre)}
              accessibilityState={{ busy: reservando, disabled: reservando }}
              disabled={reservando}
              hitSlop={espacios.espacio3}
              onPress={() => {
                haptica.toque();
                alReservarOtraVez();
              }}
              testID={`reservar-otra-vez-${cita.id}`}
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
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoPrimario }]}>
                  {t.reservarOtraVez}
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
              hitSlop={espacios.espacio3}
              onPress={() => {
                haptica.toque();
                alResenar();
              }}
              testID={cita.tieneResena ? `ver-resena-${cita.id}` : `calificar-cita-${cita.id}`}
            >
              <Text style={[tipografia.detalleFuerte, { color: colores.colorAcentoTexto }]}>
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
  // Alineadas con el texto; con hitSlop el área táctil pasa de 44 px de alto.
  acciones: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio4,
    marginLeft: espacios.espacio3 + ANCHO_FECHA + espacios.espacioOpcion,
    marginTop: -espacios.espacio1,
    paddingBottom: espacios.espacio3,
    paddingRight: espacios.espacio3,
  },
});
