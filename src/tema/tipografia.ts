import type { TextStyle } from 'react-native';

// Claves con las que useFonts registra cada archivo (app/_layout.tsx).
export const fuentes = {
  fraunces600: 'Fraunces_600SemiBold',
  fraunces700: 'Fraunces_700Bold',
  fraunces600Cursiva: 'Fraunces_600SemiBold_Italic',
  dmSans400: 'DMSans_400Regular',
  dmSans500: 'DMSans_500Medium',
  dmSans600: 'DMSans_600SemiBold',
  dmSans700: 'DMSans_700Bold',
} as const;

// docs/identidad-visual.md §3. letterSpacing va en px: 0.08 em a 12 px ≈ 1.
export const tipografia = {
  tituloGrande: { fontFamily: fuentes.fraunces700, fontSize: 32, lineHeight: 38 },
  titulo: { fontFamily: fuentes.fraunces700, fontSize: 24, lineHeight: 30 },
  subtitulo: { fontFamily: fuentes.fraunces600, fontSize: 18, lineHeight: 24 },
  cuerpo: { fontFamily: fuentes.dmSans400, fontSize: 16, lineHeight: 24 },
  cuerpoFuerte: { fontFamily: fuentes.dmSans600, fontSize: 16, lineHeight: 24 },
  textoChico: { fontFamily: fuentes.dmSans400, fontSize: 14, lineHeight: 20 },
  etiqueta: {
    fontFamily: fuentes.dmSans600,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  // App 2.0 (Figma 51:2179): títulos de pantalla con la palabra destacada en cursiva.
  tituloPantalla: {
    fontFamily: fuentes.fraunces600,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -0.64,
  },
  // Nombre en el detalle de la barbería (56:148): como tituloPantalla, con más interlineado.
  tituloDetalle: {
    fontFamily: fuentes.fraunces600,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.64,
  },
  // Cita lista (70:566) y su ticket (70:571).
  tituloCelebracion: {
    fontFamily: fuentes.fraunces600,
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -0.8,
  },
  horaTicket: {
    fontFamily: fuentes.fraunces600,
    fontSize: 72,
    lineHeight: 83,
    fontVariant: ['tabular-nums'],
  },
  // Hora principal del ticket en Resumen Premium (D-110).
  horaResumen: {
    fontFamily: fuentes.fraunces600,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -1.1,
    fontVariant: ['tabular-nums'],
  },
  // Horas grandes en ParHoras (Bloquear y Editar mi día, D-113).
  horaRango: {
    fontFamily: fuentes.fraunces600,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  nombrePortada: {
    fontFamily: fuentes.fraunces600,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1,
  },
  cifraAgenda: {
    fontFamily: fuentes.dmSans600,
    fontSize: 37,
    lineHeight: 44,
    fontVariant: ['tabular-nums'],
  },
  tituloTicket: {
    fontFamily: fuentes.fraunces600,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.26,
    fontVariant: ['tabular-nums'],
  },
  // Número del día en la tira semanal (57:148).
  numeroDia: {
    fontFamily: fuentes.fraunces600,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  tituloSeccion: {
    fontFamily: fuentes.fraunces600,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  // «Hoy, 16:30» en Lo más pronto y fecha/hora de la barra inferior (Reserva Premium, D-110).
  valorCita: {
    fontFamily: fuentes.fraunces600,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  // Total en la barra inferior del Resumen (Reserva Premium, D-110).
  totalBarra: {
    fontFamily: fuentes.fraunces600,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.24,
    fontVariant: ['tabular-nums'],
  },
  // Estados vacíos y totales de la barra inferior (con números tabulares).
  tituloEstado: {
    fontFamily: fuentes.fraunces600,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    fontVariant: ['tabular-nums'],
  },
  tituloTarjeta: { fontFamily: fuentes.fraunces600, fontSize: 18, lineHeight: 24 },
  // Precio en Fraunces 600 18 con cifras tabulares (tarjeta «tu reserva», D-110).
  precioTarjeta: {
    fontFamily: fuentes.fraunces600,
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  textoChicoFuerte: { fontFamily: fuentes.dmSans600, fontSize: 14, lineHeight: 20 },
  cuerpoMedio: { fontFamily: fuentes.dmSans400, fontSize: 15, lineHeight: 20 },
  textoChicoMedio: { fontFamily: fuentes.dmSans500, fontSize: 14, lineHeight: 20 },
  enlace: { fontFamily: fuentes.dmSans700, fontSize: 15, lineHeight: 20 },
  inicial: { fontFamily: fuentes.fraunces600, fontSize: 20, lineHeight: 26 },
  opcion: { fontFamily: fuentes.dmSans700, fontSize: 16, lineHeight: 21 },
  hora: {
    fontFamily: fuentes.dmSans600,
    fontSize: 16,
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
  },
  detalle: { fontFamily: fuentes.dmSans400, fontSize: 13, lineHeight: 17 },
  detalleFuerte: { fontFamily: fuentes.dmSans600, fontSize: 13, lineHeight: 17 },
  ayuda: { fontFamily: fuentes.dmSans500, fontSize: 12, lineHeight: 16 },
  ayudaFuerte: { fontFamily: fuentes.dmSans600, fontSize: 12, lineHeight: 16 },
  // Encabezado de bloque de horas ("MAÑANA", 57:173).
  bloque: {
    fontFamily: fuentes.dmSans700,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.32,
    textTransform: 'uppercase',
  },
  // Día de la semana y mes en el bloque de fecha de una cita ("SÁB", "DIC", 71:533).
  bloqueFecha: {
    fontFamily: fuentes.dmSans700,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  // Fecha y hora en el detalle de una cita (72:602).
  tituloCita: {
    fontFamily: fuentes.fraunces600,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  // Título de una hoja inferior ("¿Cancelar tu *cita?*", 72:684).
  tituloHoja: {
    fontFamily: fuentes.fraunces600,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.56,
  },
  pestana: { fontFamily: fuentes.dmSans600, fontSize: 14, lineHeight: 18 },
  pestanaBarbero: { fontFamily: fuentes.dmSans600, fontSize: 15, lineHeight: 20 },
  cifra: {
    fontFamily: fuentes.dmSans600,
    fontSize: 24,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
} as const satisfies Record<string, TextStyle>;
