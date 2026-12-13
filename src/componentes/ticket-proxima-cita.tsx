import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CitaResumida } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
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

// Ticket oscuro "PRÓXIMA CITA" de Explorar (App 2.0, 56:20, E4B.P T8.59): fecha y hora, servicio
// con barbero y barbería, línea perforada vertical, cuenta regresiva "en 1 h" y flecha tocable.
export function TicketProximaCita(propiedades: PropiedadesTicketProximaCita) {
  return (
    <ForzarModo modo="oscuro">
      <Contenido {...propiedades} />
    </ForzarModo>
  );
}

function Contenido({
  cita,
  alAbrir,
  zona = cita.barberia.zonaHoraria ?? ZONA_CITAS,
  ahora,
}: PropiedadesTicketProximaCita) {
  const { colores } = useTema();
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
        {
          backgroundColor: colores.colorFondo,
          borderColor: colores.colorBorde,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
      testID="ticket-proxima-cita"
    >
      <View style={estilos.info}>
        <Text style={[tipografia.etiqueta, { color: colores.colorAcento }]}>{t.etiqueta}</Text>
        <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>{cuando}</Text>
        <Text
          numberOfLines={2}
          style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
        >
          {detalle}
        </Text>
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[estilos.perforado, { borderColor: colores.colorBorde }]}
      />
      <View style={estilos.derecha}>
        <View style={estilos.cuenta} testID="cuenta-regresiva">
          <Text
            style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTextoPrimario }]}
          >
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
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  info: { flex: 1, gap: espacios.espacioIcono },
  perforado: { alignSelf: 'stretch', borderLeftWidth: 1, borderStyle: 'dashed' },
  derecha: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  cuenta: { alignItems: 'center', minWidth: 52 },
  cifra: { fontVariant: ['tabular-nums'] },
});
