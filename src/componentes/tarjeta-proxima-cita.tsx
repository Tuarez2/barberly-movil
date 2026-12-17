import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { urlArchivo } from '@/api/cliente';
import type { CitaResumida } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { INTERVALO_MINUTO_MS, useAhoraVisible } from '@/utilidades/usar-ahora-visible';

import { EtiquetaEstado } from './etiqueta-estado';
import { fechaCita, tonoEstadoCita, ZONA_CITAS } from './fila-cita';
import { PortadaVacia } from './fila-barberia';
import { Icono } from './icono';
import { useEscalaResorte } from './presion';

const t = textos.misCitas;
const tReserva = textos.reserva.exito;
const MILISEGUNDOS_DIA = 86_400_000;

// Medidas de la tarjeta destacada (71:518): portada baja de 120 px con un remate de unos 3° al pie
// que sube hacia la derecha (identidad visual §6: variante para tarjetas con portada baja).
const ALTO_PORTADA = 120;
const ALTO_REMATE = 18;
const ANCHO_REMATE = 100;
const TAMANO_ICONO_ENLACE = 18;
const ALTO_MINIMO_ENLACE = 48;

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

// La cita más cercana en Mis citas (71:518, RES-07, D-100) usa la superficie del tema.
export function TarjetaProximaCita({
  cita,
  alVer,
  urlPortada = cita.barberia.urlPortada,
  zona = cita.barberia.zonaHoraria,
  ahora,
}: PropiedadesTarjetaProximaCita) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const presion = useEscalaResorte();
  const instante = useAhoraVisible(INTERVALO_MINUTO_MS, ahora);
  const fecha = fechaCita(cita, zona);
  const estado = tReserva.estados[cita.estado];
  const detalle = t.enBarberia(
    cita.barberia.nombre,
    t.conBarbero(cita.servicio.nombre, cita.barbero.nombreVisible),
  );

  const faltan = t.faltan(diasHastaCita(fecha.fecha, zona, instante));

  // Toda la tarjeta es un solo botón: su etiqueta reúne lo que se ve y la acción.
  return (
    <Animated.View style={presion.estilo}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.etiquetaCita(estado, fecha.cuando, cita.barberia.nombre, detalle)}. ${faltan}. ${t.verCita}`}
        accessibilityHint={t.pistaCita}
        onPressIn={presion.alEntrar}
        onPressOut={presion.alSalir}
        onPress={() => {
          haptica.toque();
          alVer();
        }}
        style={[
          estilos.tarjeta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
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
          <View pointerEvents="none" style={estilos.remate} testID="remate-cita">
            <Svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${ANCHO_REMATE} ${ALTO_REMATE}`}
              preserveAspectRatio="none"
            >
              <Path
                d={`M0 ${ALTO_REMATE} L${ANCHO_REMATE} 0 V${ALTO_REMATE} Z`}
                fill={colores.colorSuperficie}
              />
            </Svg>
          </View>
          <View style={[estilos.faltan, { backgroundColor: colores.colorPrimario }]}>
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
              {faltan}
            </Text>
          </View>
        </View>
        <View style={estilos.cuerpo} testID="cuerpo-cita">
          <EtiquetaEstado texto={estado} tono={tonoEstadoCita(cita.estado)} conPunto={false} />
          <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>
            {fecha.cuando}
          </Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {detalle}
          </Text>
          <View style={estilos.enlace} testID={`ver-cita-${cita.id}`}>
            <Text style={[tipografia.enlace, estilos.subrayado, { color: colores.colorTinta }]}>
              {t.verCita}
            </Text>
            <Icono
              nombre="siguiente"
              color={colores.colorTextoPrimario}
              tamano={TAMANO_ICONO_ENLACE}
            />
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioPestana, borderWidth: 1, overflow: 'hidden' },
  portada: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  // Un píxel por debajo del borde para que no quede una línea de la foto entre remate y cuerpo.
  remate: { bottom: -1, height: ALTO_REMATE, left: 0, position: 'absolute', right: 0 },
  faltan: {
    borderRadius: radios.radioBoton,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
    position: 'absolute',
    right: espacios.espacioOpcion,
    top: espacios.espacioOpcion,
  },
  cuerpo: {
    gap: espacios.espacioIcono,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
  enlace: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    flexDirection: 'row',
    gap: espacios.espacio1,
    minHeight: ALTO_MINIMO_ENLACE,
  },
  subrayado: { textDecorationLine: 'underline' },
});
