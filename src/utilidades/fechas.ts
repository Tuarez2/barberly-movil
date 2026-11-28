// Fechas para mostrar: la API entrega ISO 8601 UTC y la app las muestra en la zona horaria de la
// barbería (`zonaHoraria` del detalle, T3.7). Usa Intl (Hermes lo trae) porque Luxon aún no está
// instalado en la app.
const IDIOMA = 'es-EC';
// Si Intl no reconoce la zona que llega, se usa la de Ecuador, la que la app mostraba antes de T3.7.
const ZONA_RESPALDO = 'America/Guayaquil';

interface Formatos {
  fecha: Intl.DateTimeFormat;
  hora: Intl.DateTimeFormat;
  dia: Intl.DateTimeFormat;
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
