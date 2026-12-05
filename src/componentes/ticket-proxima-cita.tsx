import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CitaResumida } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { fechaCita, ZONA_CITAS } from './fila-cita';
import { diasHastaCita } from './tarjeta-proxima-cita';

interface PropiedadesTicketProximaCita {
  cita: CitaResumida;
  alAbrir: () => void;
  zona?: string;
  // "Ahora" para la cuenta regresiva; en las pruebas se fija.
  ahora?: Date;
}

const MILISEGUNDOS_HORA = 3_600_000;
const HORAS_DIA = 24;
const HORAS_CUENTA_EN_HORAS = 48;
const t = textos.explorar.ticket;

// Cuenta regresiva del ticket: horas si faltan menos de 48, días si faltan más (Figma 56:20).
export function cuentaRegresiva(
  iniciaEn: string,
  ahora = new Date(),
): { numero: number; unidad: string } {
  const horas = Math.max(
    0,
    Math.ceil((Date.parse(iniciaEn) - ahora.getTime()) / MILISEGUNDOS_HORA),
  );
  if (horas < HORAS_CUENTA_EN_HORAS) {
    const numero = Math.max(1, horas);
    return { numero, unidad: t.horas(numero) };
  }
  const numero = Math.floor(horas / HORAS_DIA);
  return { numero, unidad: t.dias(numero) };
}

// Ticket oscuro "PRÓXIMA CITA" de Explorar (App 2.0, 56:20): fecha y hora, servicio con barbero y
// barbería, línea perforada vertical y la cuenta regresiva en rojo. Siempre oscuro, como el diseño.
export function TicketProximaCita(propiedades: PropiedadesTicketProximaCita) {
  return (
    <ForzarModo modo="oscuro">
      <Contenido {...propiedades} />
    </ForzarModo>
  );
}

function Contenido({ cita, alAbrir, zona = ZONA_CITAS, ahora }: PropiedadesTicketProximaCita) {
  const { colores } = useTema();
  const fecha = fechaCita(cita, zona);
  const dias = diasHastaCita(fecha.fecha, zona, ahora);
  const cuando =
    dias <= 0
      ? t.cuando(t.hoy, fecha.hora)
      : dias === 1
        ? t.cuando(t.manana, fecha.hora)
        : fecha.cuando;
  const detalle = `${cita.servicio.nombre} con ${cita.barbero.nombreVisible} · ${cita.barberia.nombre}`;
  const falta = cuentaRegresiva(cita.iniciaEn, ahora);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.accesible(cuando, detalle, `${falta.numero} ${falta.unidad}`)}
      onPress={() => {
        haptica.toque();
        alAbrir();
      }}
      style={[
        estilos.ticket,
        { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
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
      <View style={estilos.cuenta}>
        <Text style={[tipografia.tituloTicket, { color: colores.colorPrimario }]}>
          {falta.numero}
        </Text>
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {falta.unidad}
        </Text>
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
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  info: { flex: 1, gap: espacios.espacioIcono },
  perforado: { alignSelf: 'stretch', borderLeftWidth: 1, borderStyle: 'dashed' },
  cuenta: { alignItems: 'center', minWidth: 56 },
});
