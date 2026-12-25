// La lista de Explorar y «Ver todas» a partir de los filtros compartidos (D-144). Los toques
// seguidos en la fila y la hoja se agrupan antes de consultar (el chip se marca al instante), para no
// gastar el límite por minuto de «Libre hoy» y «Libre mañana».
import { useMemo } from 'react';

import { type FiltrosBarberias, useBarberias } from '@/api/barberias';
import { aConsulta, useFiltrosExplorar } from '@/explorar/filtros';
import { useValorConRetardo } from '@/utilidades/retardo';

export const RETARDO_FILTROS = 300;

function soloFiltros(clave: string): string {
  const filtros = JSON.parse(clave) as FiltrosBarberias;
  return JSON.stringify({ ...filtros, q: undefined, lat: undefined, lng: undefined });
}

export function useConsultaExplorar(invitado: boolean) {
  const filtros = useFiltrosExplorar();
  // D-115: sin cuenta no hay favoritas; un filtro que quedó de otra sesión no se envía.
  const pedida = JSON.stringify(
    aConsulta(invitado ? { ...filtros, favoritas: false } : filtros, filtros.texto.trim()),
  );
  const aplicada = useValorConRetardo(pedida, RETARDO_FILTROS);
  const aplicados = useMemo(() => JSON.parse(aplicada) as FiltrosBarberias, [aplicada]);
  const consulta = useBarberias(aplicados);
  // D-142: lo que se ve deja de ser lo pedido desde el toque, no cuando sale la consulta. Escribir y
  // la ubicación que llega sola no cuentan.
  const filtrosPendientes = soloFiltros(pedida) !== soloFiltros(aplicada);
  return {
    filtros,
    // Lo que de verdad se está consultando: los mensajes hablan de esto.
    aplicados,
    busqueda: aplicados.q ?? '',
    pendiente: pedida !== aplicada,
    desactualizada: consulta.desactualizada || filtrosPendientes,
    consulta,
  };
}
