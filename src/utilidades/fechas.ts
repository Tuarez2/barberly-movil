// Fechas para mostrar: la API entrega ISO 8601 UTC y la app las muestra en America/Guayaquil.
// Usa Intl (Hermes lo trae) porque Luxon aún no está instalado en la app.
const ZONA = 'America/Guayaquil';
const IDIOMA = 'es-EC';

const formatoFecha = new Intl.DateTimeFormat(IDIOMA, {
  timeZone: ZONA,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const formatoHora = new Intl.DateTimeFormat(IDIOMA, {
  timeZone: ZONA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
// en-CA da "AAAA-MM-DD": sirve para comparar días locales.
const formatoDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const MEDIANOCHE = '00:00';
const FIN_DEL_DIA = '24:00';

// Rango local de un cierre: "jue, 24 dic, 08:00" y "18:00" si es el mismo día; si no, fecha completa.
// Un fin a las 00:00 cierra el día anterior completo: se muestra como 24:00 de ese día, no como
// 00:00 del siguiente.
export function rangoLocal(iniciaEn: string, terminaEn: string): [string, string] {
  const inicio = new Date(iniciaEn);
  const fin = new Date(terminaEn);
  const aMedianoche = formatoHora.format(fin) === MEDIANOCHE && fin > inicio;
  // Un milisegundo antes cae en el día que termina.
  const diaFin = aMedianoche ? new Date(fin.getTime() - 1) : fin;
  const horaFin = aMedianoche ? FIN_DEL_DIA : formatoHora.format(fin);
  const desde = `${formatoFecha.format(inicio)}, ${formatoHora.format(inicio)}`;
  const mismoDia = formatoDia.format(inicio) === formatoDia.format(diaFin);
  return [desde, mismoDia ? horaFin : `${formatoFecha.format(diaFin)}, ${horaFin}`];
}
