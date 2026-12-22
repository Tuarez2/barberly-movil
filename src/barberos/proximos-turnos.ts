// Próximo turno de cada barbero en el detalle de la barbería (D-123, BUS-07).
import { useEffect, useRef } from 'react';

import { useProximosTurnosBarberia } from '@/api/barberias';
import { textos } from '@/textos';
import { fechaLocal, horaLocal, partesFecha, sumarDias } from '@/utilidades/fechas';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';

const t = textos.detalleBarberia;

// Lo que muestra la línea del turno de un barbero: esqueleto, «Hoy 16:30» (con el punto verde), «Sin
// turnos en 7 días» (punto gris) o nada.
export type TurnoBarbero =
  | { tipo: 'cargando' }
  | { tipo: 'turno'; etiqueta: string }
  | { tipo: 'sin-turnos' }
  | { tipo: 'oculto' };

// «Hoy 16:30», «Mañana 09:00» o «Viernes 09:00» en la zona de la barbería, no en la del teléfono.
export function etiquetaTurno(iso: string, zona: string, ahora: Date): string {
  const hoy = fechaLocal(ahora, zona);
  const dia = fechaLocal(new Date(iso), zona);
  const hora = horaLocal(iso, zona);
  if (dia === hoy) return t.turnoHoy(hora);
  if (dia === sumarDias(hoy, 1)) return t.turnoManana(hora);
  return t.turnoDia(partesFecha(dia).diaSemanaLargo, hora);
}

interface OpcionesTurnos {
  barberiaId: string;
  // Servicio marcado: los turnos se calculan con su duración. null = el servicio más corto de cada uno.
  servicioId: string | null;
  // Solo se piden con la pestaña Barberos abierta y la barbería recibiendo citas.
  habilitado: boolean;
  enfocada: boolean;
  zona: string;
}

export function useTurnosBarberos({
  barberiaId,
  servicioId,
  habilitado,
  enfocada,
  zona,
}: OpcionesTurnos) {
  const consulta = useProximosTurnosBarberia(barberiaId, servicioId, habilitado);
  const ahora = useAhoraVisible();
  const { data, isPlaceholderData, isFetching, isError, fetchStatus, refetch } = consulta;
  const instante = ahora.getTime();

  // Un turno que la app ya ve vencido se vuelve a pedir una sola vez por cada barbero y hora. Si el
  // teléfono tiene la hora adelantada, la API puede devolver otro que la app también ve vencido: sin
  // este freno pediría sin parar. Si sigue vencido tras recargar, la línea no sale.
  const recargados = useRef(new Set<string>());
  const vencidos =
    habilitado && !isPlaceholderData && data
      ? data
          .filter((fila) => fila.proximoTurno && new Date(fila.proximoTurno).getTime() <= instante)
          .map((fila) => `${fila.barberoId}|${fila.proximoTurno}`)
      : [];
  const clavesVencidas = vencidos.join(',');
  useEffect(() => {
    const nuevos = clavesVencidas === '' ? [] : clavesVencidas.split(',');
    const pendientes = nuevos.filter((clave) => !recargados.current.has(clave));
    if (pendientes.length === 0) return;
    for (const clave of pendientes) recargados.current.add(clave);
    void refetch();
  }, [clavesVencidas, refetch]);

  // Al volver a la pantalla (por ejemplo desde Fecha y hora) los turnos pueden haber cambiado.
  const estabaEnfocada = useRef(enfocada);
  useEffect(() => {
    const volvio = enfocada && !estabaEnfocada.current;
    estabaEnfocada.current = enfocada;
    if (volvio && habilitado) void refetch();
  }, [enfocada, habilitado, refetch]);

  const estadoDe = (barberoId: string): TurnoBarbero => {
    if (!habilitado || isError) return { tipo: 'oculto' };
    // Las filas se conservan al cambiar de servicio, pero esa hora se calculó con otra duración.
    if (isPlaceholderData) return { tipo: 'cargando' };
    if (!data) return fetchStatus === 'paused' ? { tipo: 'oculto' } : { tipo: 'cargando' };
    const fila = data.find((elemento) => elemento.barberoId === barberoId);
    if (!fila) return { tipo: 'oculto' };
    if (fila.proximoTurno === null) return { tipo: 'sin-turnos' };
    if (new Date(fila.proximoTurno).getTime() <= instante) {
      return isFetching ? { tipo: 'cargando' } : { tipo: 'oculto' };
    }
    return { tipo: 'turno', etiqueta: etiquetaTurno(fila.proximoTurno, zona, ahora) };
  };

  return { estadoDe, refrescar: () => (habilitado ? refetch() : Promise.resolve()) };
}
