// D-144, T10.315: qué decir cuando no sale ninguna barbería (nombrando la combinación que falló), las
// salidas útiles (como máximo dos) y el aviso de que todas quedan lejos. Funciones puras sobre lo que
// de verdad se consultó.
import type { FiltrosBarberias } from '@/api/barberias';
import type { BarberiaListada } from '@/api/contrato';
import { textos } from '@/textos';

import { RADIO_CERCA_KM } from './filtros';

const t = textos.explorar;

export type Salida = 'ver-manana' | 'cualquier-distancia' | 'quitar-filtros';

const MAXIMO_SALIDAS = 2;

const cuandoDe = (filtros: FiltrosBarberias) => {
  if (filtros.libreHoy) return t.estaLibreHoy;
  if (filtros.libreManana) return t.estaLibreManana;
  return filtros.abierta ? t.estaAbierta : undefined;
};

// Los filtros que dejan barberías fuera (las favoritas van aparte; el orden no quita nada).
function filtrosQueQuitan(filtros: FiltrosBarberias): number {
  return [filtros.servicio, cuandoDe(filtros), filtros.radioKm, filtros.calificacionMinima].filter(
    Boolean,
  ).length;
}

function mensaje(filtros: FiltrosBarberias): string {
  const cantidad = filtrosQueQuitan(filtros);
  if (filtros.q) {
    return cantidad || filtros.favoritas
      ? t.sinCoincidenciasFiltradas(filtros.q)
      : t.sinCoincidencias(filtros.q);
  }
  if (filtros.favoritas) return cantidad ? t.sinFavoritasFiltradas : t.sinFavoritas;
  if (!cantidad) return t.sinBarberias;
  const cuando = cuandoDe(filtros);
  const detalle = [
    filtros.calificacionMinima !== undefined ? t.conCalificacion : '',
    filtros.servicio ? t.queOfrece(filtros.servicio, cuando === undefined) : '',
    filtros.radioKm !== undefined ? t.aLoSumo(filtros.radioKm) : '',
  ].join('');
  return cuando ? t.ningunaBarberia(detalle, cuando) : t.noHayBarberias(detalle);
}

function salidas(filtros: FiltrosBarberias): Salida[] {
  const cantidad = filtrosQueQuitan(filtros) + (filtros.favoritas ? 1 : 0);
  if (!filtros.q && !cantidad) return [];
  const lista: Salida[] = [];
  if (filtros.libreHoy || filtros.abierta) lista.push('ver-manana');
  if (filtros.radioKm !== undefined) lista.push('cualquier-distancia');
  // Con la distancia como único filtro, «Quitar filtros» haría lo mismo.
  const soloDistancia = !filtros.q && cantidad === 1 && filtros.radioKm !== undefined;
  if (!soloDistancia) lista.push('quitar-filtros');
  return lista.slice(0, MAXIMO_SALIDAS);
}

export function sinResultados(filtros: FiltrosBarberias): { mensaje: string; salidas: Salida[] } {
  return { mensaje: mensaje(filtros), salidas: salidas(filtros) };
}

// Sin filtros ni búsqueda y con «Recomendadas», si la primera ya está a más de 25 km no hay ninguna
// cerca. Con filtros no se dice: puede haber barberías cerca que no los cumplen.
export function todasQuedanLejos(
  filtros: FiltrosBarberias,
  primera: BarberiaListada | undefined,
): boolean {
  return (
    filtros.orden === 'recomendado' &&
    filtros.lat !== undefined &&
    !filtros.q &&
    !filtros.favoritas &&
    filtrosQueQuitan(filtros) === 0 &&
    (primera?.distanciaKm ?? 0) > RADIO_CERCA_KM
  );
}
