import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { CitaResumida } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { INTERVALO_MINUTO_MS, useAhoraVisible } from '@/utilidades/usar-ahora-visible';

import { fechaCita, ZONA_CITAS } from './fila-cita';
import { diasHastaCita } from './tarjeta-proxima-cita';

interface PropiedadesTicketProximaCita {
  cita: CitaResumida;
  alAbrir: () => void;
  zona?: string;
  // "Ahora" para la cuenta regresiva; en las pruebas se fija.
  ahora?: Date;
}

const MILISEGUNDOS_MINUTO = 60_000;
const MINUTOS_HORA = 60;
const MINUTOS_DIA = 24 * MINUTOS_HORA;
const MINUTOS_CUENTA_EN_HORAS = 48 * MINUTOS_HORA;
const ANCHO_MINIMO_BOLETO_HORIZONTAL = 360;
const ESCALA_MAXIMA_BOLETO_HORIZONTAL = 1.3;
const t = textos.explorar.ticket;

export interface CuentaRegresiva {
  numero: string;
  unidad: string;
  compacta: string;
}

// Cuenta regresiva del ticket (T10.6, T8.59): nunca sobreestima el tiempo (redondeo hacia abajo).
// Menos de 1 min → "Ahora"; 1–59 min → "en N min"; 60 min a 47 h 59 min → "en N h"; 48 h+ → "en N d".
export function cuentaRegresiva(iniciaEn: string, ahora = new Date()): CuentaRegresiva {
  const diffMs = Math.max(0, Date.parse(iniciaEn) - ahora.getTime());
  const totalMinutos = Math.floor(diffMs / MILISEGUNDOS_MINUTO);
  if (totalMinutos < 1) {
    return { numero: t.ahora, unidad: '', compacta: t.ahora };
  }
  if (totalMinutos < MINUTOS_HORA) {
    return {
      numero: String(totalMinutos),
      unidad: t.minutos,
      compacta: t.enMinutos(totalMinutos),
    };
  }
  if (totalMinutos < MINUTOS_CUENTA_EN_HORAS) {
    const horas = Math.floor(totalMinutos / MINUTOS_HORA);
    return { numero: String(horas), unidad: t.horas(horas), compacta: t.enHoras(horas) };
  }
  const dias = Math.floor(totalMinutos / MINUTOS_DIA);
  return { numero: String(dias), unidad: t.dias(dias), compacta: t.enDias(dias) };
}

// Boleto de Explorar con fecha y hora, datos del servicio y cuenta separada por una línea perforada.
export function TicketProximaCita({
  cita,
  alAbrir,
  zona = cita.barberia.zonaHoraria ?? ZONA_CITAS,
  ahora,
}: PropiedadesTicketProximaCita) {
  const { colores, modo } = useTema();
  const { width: ancho, fontScale: escalaTexto } = useWindowDimensions();
  const apilado =
    ancho < ANCHO_MINIMO_BOLETO_HORIZONTAL || escalaTexto > ESCALA_MAXIMA_BOLETO_HORIZONTAL;
  const instante = useAhoraVisible(INTERVALO_MINUTO_MS, ahora);
  const fecha = fechaCita(cita, zona);
  const dias = diasHastaCita(fecha.fecha, zona, instante);
  const cuando =
    dias <= 0
      ? t.cuando(t.hoy, fecha.hora)
      : dias === 1
        ? t.cuando(t.manana, fecha.hora)
        : fecha.cuando;
  const detalle = `${cita.servicio.nombre} con ${cita.barbero.nombreVisible} · ${cita.barberia.nombre}`;
  const falta = cuentaRegresiva(cita.iniciaEn, instante);
  const etiquetaAccesible = falta.unidad
    ? t.accesible(cuando, detalle, falta.compacta)
    : t.accesibleAhora(cuando, detalle);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      onPress={() => {
        haptica.toque();
        alAbrir();
      }}
      style={({ pressed }) => [
        estilos.ticket,
        apilado && estilos.ticketApilado,
        {
          backgroundColor: modo === 'oscuro' ? colores.colorFondo : colores.colorSuperficie,
          borderColor: colores.colorBorde,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
      testID="ticket-proxima-cita"
    >
      <View style={[estilos.info, !apilado && estilos.infoHorizontal]}>
        <View style={estilos.encabezado}>
          <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
            {t.etiqueta}
          </Text>
          <View pointerEvents="none" style={estilos.lineaEncabezado}>
            <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
              <Defs>
                <LinearGradient id="linea-boleto" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={colores.colorTextoSecundario} stopOpacity={0.76} />
                  <Stop offset="1" stopColor={colores.colorTextoSecundario} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#linea-boleto)" />
            </Svg>
          </View>
        </View>
        <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>{cuando}</Text>
        <Text
          numberOfLines={apilado ? undefined : 2}
          style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
        >
          {detalle}
        </Text>
      </View>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={apilado ? estilos.perforadoHorizontal : estilos.perforadoVertical}
      >
        {/* El dibujo llena la línea después de que el contenido determine la altura del boleto. */}
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Line
            x1={apilado ? 0 : 0.5}
            y1={apilado ? 0.5 : 0}
            x2={apilado ? '100%' : 0.5}
            y2={apilado ? 0.5 : '100%'}
            stroke={conAlfa(colores.colorTextoSecundario, 0.48)}
            strokeWidth={1}
            strokeDasharray="3 4"
          />
        </Svg>
      </View>
      <View style={[estilos.derecha, apilado && estilos.derechaApilada]}>
        <View style={estilos.cuenta} testID="cuenta-regresiva">
          <Text style={[tipografia.hora, { color: colores.colorTextoPrimario }]}>
            {falta.compacta}
          </Text>
        </View>
        <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={18} />
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  ticket: {
    alignItems: 'center',
    borderRadius: radios.radioTicket,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio2,
    padding: espacios.espacio4,
  },
  ticketApilado: { alignItems: 'stretch', flexDirection: 'column', gap: espacios.espacio3 },
  info: { gap: espacios.espacioIcono },
  infoHorizontal: { flex: 1 },
  encabezado: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  lineaEncabezado: { flex: 1, height: 1 },
  perforadoVertical: { alignSelf: 'stretch', width: 1 },
  perforadoHorizontal: { height: 1 },
  derecha: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  derechaApilada: { justifyContent: 'space-between' },
  cuenta: { alignItems: 'center', minWidth: 52 },
});
