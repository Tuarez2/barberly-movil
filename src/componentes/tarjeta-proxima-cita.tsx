import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { CitaResumida } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, ForzarModo, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal } from '@/utilidades/fechas';
import { INTERVALO_MINUTO_MS, useAhoraVisible } from '@/utilidades/usar-ahora-visible';

import { Boton } from './boton';
import { EtiquetaEstado } from './etiqueta-estado';
import { fechaCita, tonoEstadoCita, ZONA_CITAS } from './fila-cita';
import { PortadaVacia } from './fila-barberia';

const t = textos.misCitas;
const tReserva = textos.reserva.exito;
const MILISEGUNDOS_DIA = 86_400_000;

// Medidas de la tarjeta destacada (71:518): portada de 120 px con el corte de 9° que sube hacia la
// derecha y el contenido que arranca un poco sobre él.
const ALTO_PORTADA = 120;
const CORTE = { alto: 80, sobrante: 40, arriba: 96, giro: '-9deg' } as const;

interface PropiedadesTarjetaProximaCita {
  cita: CitaResumida;
  alVer: () => void;
  // Por omisión, la portada y la zona horaria de la barbería de la cita (D-59); sin portada va la vacía.
  urlPortada?: string | null;
  zona?: string;
  // "Hoy" para calcular cuánto falta; en las pruebas se fija.
  ahora?: Date;
}

// Días de calendario que faltan para la cita en la zona de la barbería: 0 hoy, 1 mañana (una cita a
// las 00:30 locales de mañana es mañana aunque falten menos de 24 h).
export function diasHastaCita(fecha: string, zona = ZONA_CITAS, ahora = new Date()): number {
  const hoy = fechaLocal(ahora, zona);
  return Math.round((Date.parse(fecha) - Date.parse(hoy)) / MILISEGUNDOS_DIA);
}

// La cita más cercana en Mis citas (App 2.0, 71:518; RES-07): tarjeta oscura en cualquier modo, con
// cuánto falta, estado, fecha y hora, barbería, servicio y barbero, y el botón "Ver cita".
export function TarjetaProximaCita(propiedades: PropiedadesTarjetaProximaCita) {
  return (
    <ForzarModo modo="oscuro">
      <ContenidoProximaCita {...propiedades} />
    </ForzarModo>
  );
}

function ContenidoProximaCita({
  cita,
  alVer,
  urlPortada = cita.barberia.urlPortada,
  zona = cita.barberia.zonaHoraria,
  ahora,
}: PropiedadesTarjetaProximaCita) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const instante = useAhoraVisible(INTERVALO_MINUTO_MS, ahora);
  const fecha = fechaCita(cita, zona);
  const estado = tReserva.estados[cita.estado];
  const detalle = t.enBarberia(
    cita.barberia.nombre,
    t.conBarbero(cita.servicio.nombre, cita.barbero.nombreVisible),
  );

  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
      ]}
      testID={`cita-destacada-${cita.id}`}
    >
      <View style={estilos.portada}>
        {urlPortada ? (
          <Image
            accessible={false}
            source={{ uri: urlArchivo(urlPortada) }}
            cachePolicy="disk"
            contentFit="cover"
            transition={reducir ? 0 : movimiento.duracionBase}
            style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorSuperficie }]}
            testID="portada-cita"
          />
        ) : (
          <PortadaVacia alto={ALTO_PORTADA} nombre={cita.barberia.nombre} />
        )}
        <View style={[estilos.corte, { backgroundColor: colores.colorFondo }]} />
        <View style={[estilos.faltan, { backgroundColor: colores.colorPrimario }]}>
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
            {t.faltan(diasHastaCita(fecha.fecha, zona, instante))}
          </Text>
        </View>
      </View>
      <View style={estilos.cuerpo}>
        <View
          accessible
          accessibilityLabel={t.etiquetaCita(estado, fecha.cuando, cita.barberia.nombre, detalle)}
          style={estilos.info}
        >
          <EtiquetaEstado texto={estado} tono={tonoEstadoCita(cita.estado)} conPunto={false} />
          <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>
            {fecha.cuando}
          </Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {detalle}
          </Text>
        </View>
        <Boton
          etiqueta={t.verCita}
          tipo="secundario"
          alPresionar={alVer}
          testID={`ver-cita-${cita.id}`}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioPestana, borderWidth: 1, overflow: 'hidden' },
  portada: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  // Más ancho que la tarjeta para que el giro cubra las esquinas en cualquier pantalla.
  corte: {
    height: CORTE.alto,
    left: -CORTE.sobrante,
    position: 'absolute',
    right: -CORTE.sobrante,
    top: CORTE.arriba,
    transform: [{ rotate: CORTE.giro }],
  },
  faltan: {
    borderRadius: radios.radioBoton,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
    position: 'absolute',
    right: espacios.espacioOpcion,
    top: espacios.espacioOpcion,
  },
  // El estado sube sobre el corte, como en el diseño.
  cuerpo: {
    gap: espacios.espacio4,
    marginTop: -espacios.espacio3,
    paddingBottom: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
  },
  info: { gap: espacios.espacioIcono },
});
