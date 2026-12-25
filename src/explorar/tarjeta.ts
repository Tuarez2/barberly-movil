// D-118, T10.171: lo que dicen las tarjetas de barbería (Explorar, Ver todas, Favoritas y la fila).
// Una función arma las dos líneas bajo el nombre y otra el estado («Abre mañana 09:00»); ambas son
// puras para probarlas sin pantalla.
import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { textos } from '@/textos';
import { diferenciaDias, fechaLocal, horaLocal } from '@/utilidades/fechas';

const t = textos.explorar;
const SEPARADOR = ' · ';
const ESPACIO_FIJO = '\u00A0';
const METROS_POR_KM = 1000;
// La API da la distancia con 1 decimal (100 m): por debajo no hay precisión que mostrar.
const METROS_MINIMOS = 100;
// Desde aquí un decimal no ayuda a decidir (D-140).
const KM_SIN_DECIMAL = 10;
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;

// «A 800 m» por debajo de 1 km, «A 1,2 km» (o «A 3 km») desde 1 km, «A 202 km» sin decimales desde
// 10 km y «A menos de 100 m» si llega 0 (o menos de 100 m).
export function textoDistancia(km: number | null): string | null {
  if (km === null || !Number.isFinite(km)) return null;
  if (km < 1) {
    const metros = Math.round(km * METROS_POR_KM);
    return metros < METROS_MINIMOS ? t.distanciaMuyCerca : t.distanciaMetros(metros);
  }
  if (km >= KM_SIN_DECIMAL) return t.distanciaKm(String(Math.round(km)));
  // «A 3 km» si el decimal es 0; «A 1,2 km» si no.
  const texto = km.toFixed(1);
  return t.distanciaKm(texto.endsWith('.0') ? texto.slice(0, -2) : texto.replace('.', ','));
}

// «desde $5» sin decimales si el precio es exacto, «desde $5.50» si no; nada si es 0 o falta.
export function textoPrecioDesde(precio: string | null | undefined): string | null {
  const numero = Number(precio);
  if (!precio || !Number.isFinite(numero) || numero <= 0) return null;
  return t.precioDesde(textos.detalleBarberia.precio(precio));
}

// «★ 4.8 (8) · A 800 m», para «Dónde hacértelo» (D-135): ahí el precio es el del servicio.
export function lineaCalificacionDistancia(barberia: BarberiaListada): string {
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  return [calificacion.texto, textoDistancia(barberia.distanciaKm)]
    .filter((parte): parte is string => parte !== null)
    .map((parte) => parte.replace(/ /g, ESPACIO_FIJO))
    .join(SEPARADOR);
}

// La misma línea para el lector de pantalla.
export function etiquetaCalificacionDistancia(barberia: BarberiaListada): string {
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  return [
    calificacion.esNueva
      ? calificacion.texto
      : t.calificacionAccesible(calificacion.promedioCorto ?? '', barberia.totalResenas),
    textoDistancia(barberia.distanciaKm),
  ]
    .filter((parte): parte is string => Boolean(parte))
    .join(', ');
}

// D-140 (ajusta D-118): las dos líneas bajo el nombre, «★ 4.8 (8) · desde $5» y la distancia o, sin
// ella, la dirección; `lugar` es nulo si faltan las dos.
export function lineasBarberia(barberia: BarberiaListada): {
  calificacion: string;
  lugar: string | null;
} {
  const { texto } = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  return {
    calificacion: [texto, textoPrecioDesde(barberia.precioDesde)]
      .filter((parte): parte is string => parte !== null)
      .join(SEPARADOR),
    lugar: textoDistancia(barberia.distanciaKm) ?? (barberia.direccion || null),
  };
}

// D-144: la hora libre que se muestra (la de mañana si llegó con «Libre mañana», si no la de hoy) y
// cuántos días faltan según su fecha en la zona de la barbería, no según el filtro: una lista abierta
// antes de medianoche no dice «mañana» al día siguiente. Las de días pasados se descartan.
function horaLibre(barberia: BarberiaListada, ahora: Date): { iso: string; dias: number } | null {
  const zona = barberia.zonaHoraria;
  for (const iso of [barberia.proximoHorarioManana, barberia.proximoHorarioHoy]) {
    if (!iso) continue;
    const dias = diferenciaDias(fechaLocal(ahora, zona), fechaLocal(new Date(iso), zona));
    if (dias === 0 || dias === 1) return { iso, dias };
  }
  return null;
}

// Estado en este orden: pausada, libre (hoy o mañana), abierta, abre (hoy, mañana o día) y cerrada.
// Las horas van en la zona de la barbería; si abreEn falta o ya pasó, «Cerrada».
export function estadoBarberia(barberia: BarberiaListada, ahora: Date = new Date()): string {
  if (!barberia.visibleParaClientes) return t.cerradaTemporalmente;
  const libre = horaLibre(barberia, ahora);
  if (libre) {
    const hora = horaLocal(libre.iso, barberia.zonaHoraria);
    return libre.dias === 0 ? t.libreHoyHora(hora) : t.libreMananaHora(hora);
  }
  if (barberia.abierta) return t.abierta;
  if (!barberia.abreEn) return t.cerrada;
  const apertura = new Date(barberia.abreEn);
  if (Number.isNaN(apertura.getTime()) || apertura.getTime() <= ahora.getTime()) return t.cerrada;
  const zona = barberia.zonaHoraria;
  const hora = horaLocal(barberia.abreEn, zona);
  const dias = diferenciaDias(fechaLocal(ahora, zona), fechaLocal(apertura, zona));
  if (dias <= 0) return t.abreHoy(hora);
  if (dias === 1) return t.abreManana(hora);
  const [anio, mes, dia] = fechaLocal(apertura, zona).split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return t.abreDia(DIAS_CORTOS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()] ?? '', hora);
}

// El punto del estado va en verde si está abierta o con horario libre hoy; «Cerrada temporalmente» no.
export function estaDisponibleAhora(barberia: BarberiaListada, ahora: Date = new Date()): boolean {
  if (!barberia.visibleParaClientes) return false;
  return barberia.abierta || horaLibre(barberia, ahora)?.dias === 0;
}

// Lo que lee el lector de pantalla: estado, calificación, distancia, precio y dirección.
export function etiquetaAccesibleBarberia(barberia: BarberiaListada, estado: string): string {
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  const distancia = textoDistancia(barberia.distanciaKm);
  const precio = textoPrecioDesde(barberia.precioDesde);
  return [
    barberia.nombre,
    estado,
    calificacion.esNueva
      ? calificacion.texto
      : t.calificacionAccesible(calificacion.promedioCorto ?? '', barberia.totalResenas),
    distancia,
    precio,
    barberia.direccion,
  ]
    .filter((parte): parte is string => Boolean(parte))
    .join(', ');
}

// D-118: al unir páginas se descartan las barberías repetidas por id. El orden por «abierta» puede
// mover una barbería de página mientras se desplaza la lista; la primera aparición manda.
export function barberiasUnicas(
  paginas: readonly { datos: BarberiaListada[] }[] | undefined,
): BarberiaListada[] {
  const vistas = new Set<string>();
  const unicas: BarberiaListada[] = [];
  for (const pagina of paginas ?? []) {
    for (const barberia of pagina.datos) {
      if (vistas.has(barberia.id)) continue;
      vistas.add(barberia.id);
      unicas.push(barberia);
    }
  }
  return unicas;
}
