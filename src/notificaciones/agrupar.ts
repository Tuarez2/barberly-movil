// Agrupación y formato local de notificaciones para la bandeja (E4B.D, D-54, T8.10).
// Usa la zona horaria local del dispositivo (Intl / Date local).
import type { NotificacionUsuario } from '@/api/contrato';
import { textos } from '@/textos';

export type ClaveGrupoNotificacion = 'hoy' | 'estaSemana' | 'anteriores';

export interface GrupoNotificaciones {
  clave: ClaveGrupoNotificacion;
  titulo: string;
  elementos: NotificacionUsuario[];
}

const IDIOMA = 'es-EC';
const DIAS_ESTA_SEMANA = 6;

const formatoHoraLocal = new Intl.DateTimeFormat(IDIOMA, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function inicioDelDiaLocal(fecha: Date): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

export function clasificarNotificacion(
  creadoEn: string,
  ahora: Date = new Date(),
): ClaveGrupoNotificacion {
  const instante = new Date(creadoEn);
  const inicioHoy = inicioDelDiaLocal(ahora);
  if (instante >= inicioHoy) return 'hoy';
  const inicioSemana = new Date(
    inicioHoy.getFullYear(),
    inicioHoy.getMonth(),
    inicioHoy.getDate() - DIAS_ESTA_SEMANA,
  );
  if (instante >= inicioSemana) return 'estaSemana';
  return 'anteriores';
}

export function agruparNotificaciones(
  notificaciones: readonly NotificacionUsuario[],
  ahora: Date = new Date(),
): GrupoNotificaciones[] {
  const porGrupo: Record<ClaveGrupoNotificacion, NotificacionUsuario[]> = {
    hoy: [],
    estaSemana: [],
    anteriores: [],
  };

  for (const notificacion of notificaciones) {
    porGrupo[clasificarNotificacion(notificacion.creadoEn, ahora)].push(notificacion);
  }

  const orden: ClaveGrupoNotificacion[] = ['hoy', 'estaSemana', 'anteriores'];
  return orden
    .filter((clave) => porGrupo[clave].length > 0)
    .map((clave) => ({
      clave,
      titulo: textos.notificaciones.grupos[clave],
      elementos: porGrupo[clave],
    }));
}

// D-126: hoy «17:00»; ayer «Ayer»; antes «15 dic» (con el año solo si es otro). Hora local del
// dispositivo.
export function formatearHoraNotificacion(creadoEn: string, ahora: Date = new Date()): string {
  const instante = new Date(creadoEn);
  const inicioHoy = inicioDelDiaLocal(ahora);
  if (instante >= inicioHoy) return formatoHoraLocal.format(instante);
  const inicioAyer = new Date(
    inicioHoy.getFullYear(),
    inicioHoy.getMonth(),
    inicioHoy.getDate() - 1,
  );
  if (instante >= inicioAyer) return textos.notificaciones.ayer;
  const fecha = `${instante.getDate()} ${textos.notificaciones.mesesCortos[instante.getMonth()]}`;
  return instante.getFullYear() === ahora.getFullYear()
    ? fecha
    : `${fecha} ${instante.getFullYear()}`;
}
