// Fechas para mostrar: la API entrega ISO 8601 UTC y la app las muestra en la zona horaria de la
// barbería (`zonaHoraria` del detalle, T3.7). Usa Intl (Hermes lo trae) porque Luxon aún no está
// instalado en la app.
const IDIOMA = 'es-EC';
// Si Intl no reconoce la zona que llega, se usa la de Ecuador, la que la app mostraba antes de T3.7.
const ZONA_RESPALDO = 'America/Guayaquil';

export function zonaLocalDispositivo(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ZONA_RESPALDO;
  } catch {
    return ZONA_RESPALDO;
  }
}

interface Formatos {
  fecha: Intl.DateTimeFormat;
  hora: Intl.DateTimeFormat;
  dia: Intl.DateTimeFormat;
  diaMes: Intl.DateTimeFormat;
}

// Crear un Intl.DateTimeFormat es costoso: uno por zona y se reutiliza.
const formatosPorZona = new Map<string, Formatos>();

function formatos(zona: string): Formatos {
  const guardados = formatosPorZona.get(zona);
  if (guardados) return guardados;
  let nuevos: Formatos;
  try {
    nuevos = crearFormatos(zona);
  } catch {
    // RangeError: zona IANA inválida.
    nuevos = crearFormatos(ZONA_RESPALDO);
  }
  formatosPorZona.set(zona, nuevos);
  return nuevos;
}

function crearFormatos(zona: string): Formatos {
  return {
    fecha: new Intl.DateTimeFormat(IDIOMA, {
      timeZone: zona,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }),
    hora: new Intl.DateTimeFormat(IDIOMA, {
      timeZone: zona,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }),
    // "1 de febrero" (D-76: cuándo se renuevan los límites mensuales del asesor).
    diaMes: new Intl.DateTimeFormat(IDIOMA, { timeZone: zona, day: 'numeric', month: 'long' }),
    // en-CA da "AAAA-MM-DD": sirve para comparar días locales.
    dia: new Intl.DateTimeFormat('en-CA', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }),
  };
}

const MEDIANOCHE = '00:00';
const FIN_DEL_DIA = '24:00';

// Rango local de un cierre: "jue, 24 dic, 08:00" y "18:00" si es el mismo día; si no, fecha completa.
// Un fin a las 00:00 cierra el día anterior completo: se muestra como 24:00 de ese día, no como
// 00:00 del siguiente.
export function rangoLocal(iniciaEn: string, terminaEn: string, zona: string): [string, string] {
  const { fecha, hora, dia } = formatos(zona);
  const inicio = new Date(iniciaEn);
  const fin = new Date(terminaEn);
  const aMedianoche = hora.format(fin) === MEDIANOCHE && fin > inicio;
  // Un milisegundo antes cae en el día que termina.
  const diaFin = aMedianoche ? new Date(fin.getTime() - 1) : fin;
  const horaFin = aMedianoche ? FIN_DEL_DIA : hora.format(fin);
  const desde = `${fecha.format(inicio)}, ${hora.format(inicio)}`;
  const mismoDia = dia.format(inicio) === dia.format(diaFin);
  return [desde, mismoDia ? horaFin : `${fecha.format(diaFin)}, ${horaFin}`];
}

// Fecha local AAAA-MM-DD de un instante en la zona de la barbería (T3.8: el "hoy" del calendario).
export function fechaLocal(instante: Date, zona: string): string {
  return formatos(zona).dia.format(instante);
}

// Hora local "HH:mm" de un instante ISO UTC en la zona de la barbería (RES-04).
export function horaLocal(iso: string, zona: string): string {
  return formatos(zona).hora.format(new Date(iso));
}

// Día y mes local "1 de febrero" de un instante ISO UTC (D-76).
export function diaMesLocal(iso: string, zona: string): string {
  return formatos(zona).diaMes.format(new Date(iso));
}

// Fechas AAAA-MM-DD sin zona (las del calendario): se calculan y se muestran en UTC al mediodía,
// así ningún cambio de horario mueve el día.
const FORMATO_FECHA_LOCAL = /^\d{4}-\d{2}-\d{2}$/;

// Comprueba que el texto tenga formato AAAA-MM-DD y sea una fecha real del calendario.
export function esFechaLocalValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !FORMATO_FECHA_LOCAL.test(valor)) return false;
  const [anio, mes, dia] = valor.split('-').map(Number) as [number, number, number];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio && fecha.getUTCMonth() + 1 === mes && fecha.getUTCDate() === dia
  );
}

function mediodiaUtc(fecha: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, dia, 12));
}

// D-145: si en `fecha` el reloj de la barbería y el del teléfono marcan distinto.
export function difiereDelTelefono(fecha: string, zona: string): boolean {
  const mediodia = mediodiaUtc(fecha);
  const [horas = 0, minutos = 0] = horaLocal(mediodia.toISOString(), zona).split(':').map(Number);
  const dias = diferenciaDias(fecha, fechaLocal(mediodia, zona));
  const enBarberia = (dias * 24 + horas - 12) * 60 + minutos;
  return enBarberia !== -mediodia.getTimezoneOffset();
}

export function sumarDias(fecha: string, dias: number): string {
  const resultado = mediodiaUtc(fecha);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

const MS_POR_DIA = 86_400_000;
const MS_POR_MINUTO = 60_000;

// Días calendario entre dos fechas locales AAAA-MM-DD (positivo si `hasta` es posterior).
export function diferenciaDias(desde: string, hasta: string): number {
  return Math.round((mediodiaUtc(hasta).getTime() - mediodiaUtc(desde).getTime()) / MS_POR_DIA);
}

const formatosFecha = {
  diaSemana: new Intl.DateTimeFormat(IDIOMA, { timeZone: 'UTC', weekday: 'short' }),
  diaSemanaLargo: new Intl.DateTimeFormat(IDIOMA, { timeZone: 'UTC', weekday: 'long' }),
  diaLargoNumero: new Intl.DateTimeFormat(IDIOMA, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
  }),
  completa: new Intl.DateTimeFormat(IDIOMA, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
  mes: new Intl.DateTimeFormat(IDIOMA, { timeZone: 'UTC', month: 'long' }),
  mesAnio: new Intl.DateTimeFormat(IDIOMA, { timeZone: 'UTC', month: 'long', year: 'numeric' }),
  mesCorto: new Intl.DateTimeFormat(IDIOMA, { timeZone: 'UTC', month: 'short' }),
};

export function mayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export interface PartesFecha {
  // "Mar", "Sáb": sin el punto que algunos motores agregan a la abreviatura.
  diaSemana: string;
  // "Martes"
  diaSemanaLargo: string;
  // "1"
  dia: string;
  // "martes 1" (sin coma, para etiquetas accesibles y mensajes cortos)
  diaLargoNumero: string;
  // "martes, 1 de diciembre"
  completa: string;
  // "Diciembre"
  mes: string;
  // "Diciembre de 2026"
  mesAnio: string;
  // "dic": sin el punto de la abreviatura.
  mesCorto: string;
}

// Momento ISO UTC visto en la zona de la barbería: dia "mar 1 dic" (minúsculas, sin punto) y hora
// "08:30" (plazo de cancelación, D-59). El día de calendario es el de la zona, no el del teléfono.
export function cuandoLocal(iso: string, zona: string): { dia: string; hora: string } {
  const partes = partesFecha(fechaLocal(new Date(iso), zona));
  return {
    dia: `${partes.diaSemana.toLowerCase()} ${partes.dia} ${partes.mesCorto}`,
    hora: horaLocal(iso, zona),
  };
}

// Plazo límite de cancelación en Confirmar reserva (T9.13, RN-13): resta `minutosMinCancelacion` a
// `iniciaEn` y lo expresa en la zona de la barbería, indicando si cae el mismo día local o antes,
// además de su fecha local AAAA-MM-DD para formateo relativo ("hoy", "mañana", E4B.P).
export function limiteCancelacion(
  iniciaEn: string,
  minutosMinCancelacion: number,
  zona: string,
): { mismoDia: boolean; fecha: string; dia: string; hora: string } {
  const inicio = new Date(iniciaEn);
  const limite = new Date(inicio.getTime() - minutosMinCancelacion * MS_POR_MINUTO);
  const fecha = fechaLocal(limite, zona);
  const mismoDia = fechaLocal(inicio, zona) === fecha;
  return { mismoDia, fecha, ...cuandoLocal(limite.toISOString(), zona) };
}

export function partesFecha(fecha: string): PartesFecha {
  const instante = mediodiaUtc(fecha);
  return {
    diaSemana: mayuscula(formatosFecha.diaSemana.format(instante).replace(/\.$/, '')),
    diaSemanaLargo: mayuscula(formatosFecha.diaSemanaLargo.format(instante)),
    dia: String(instante.getUTCDate()),
    diaLargoNumero: formatosFecha.diaLargoNumero.format(instante).replace(/,/g, ''),
    completa: formatosFecha.completa.format(instante),
    mes: mayuscula(formatosFecha.mes.format(instante)),
    mesAnio: mayuscula(formatosFecha.mesAnio.format(instante)),
    mesCorto: formatosFecha.mesCorto.format(instante).replace(/\.$/, ''),
  };
}
