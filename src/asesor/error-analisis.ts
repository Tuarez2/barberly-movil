// D-129 (asesor.md, Fase 4): los errores del analisis que tienen salida en su propia pantalla. Solo
// se dice que no se desconto cuando es seguro: con 45 s o sin conexion no se sabe.
import { ErrorApi } from '@/api/cliente';
import { textos } from '@/textos';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

const t = textos.asesor.errorAnalisis;
// Los topes son del dia local de Ecuador, como el limite de analisis (RN-29).
const ZONA = 'America/Guayaquil';
const MINUTO_MS = 60_000;

export type FalloAnalisis =
  | { causa: 'sinConexion' | 'tiempo' | 'noDisponible' | 'interno' | 'ocupado' }
  // Demasiados intentos seguidos: la API dice cuando vuelve a haber cupo.
  | { causa: 'tope'; renuevaEn: Date };

// null: el error no permite reintentar con las mismas fotos.
export function falloDe(error: unknown): FalloAnalisis | null {
  if (!(error instanceof ErrorApi)) return null;
  switch (error.codigo) {
    case 'SIN_CONEXION':
      return { causa: 'sinConexion' };
    case 'IA_NO_DISPONIBLE':
    case 'TIEMPO_AGOTADO':
      return { causa: 'noDisponible' };
    case 'DEMASIADAS_SOLICITUDES': {
      const { renuevaEn } = (error.detalles ?? {}) as { renuevaEn?: unknown };
      const fecha = typeof renuevaEn === 'string' ? new Date(renuevaEn) : null;
      return fecha && !Number.isNaN(fecha.getTime())
        ? { causa: 'tope', renuevaEn: fecha }
        : { causa: 'ocupado' };
    }
    default:
      return error.codigo === 'INTERNO' || error.http >= 500 ? { causa: 'interno' } : null;
  }
}

// «a las 15:05» si es hoy; si no, con el dia completo. Se redondea al minuto siguiente para no decir
// una hora en la que todavia no hay cupo.
function cuandoHayCupo(renuevaEn: Date, ahora: Date): string {
  const instante = new Date(Math.ceil(renuevaEn.getTime() / MINUTO_MS) * MINUTO_MS);
  const hora = horaLocal(instante.toISOString(), ZONA);
  const dia = fechaLocal(instante, ZONA);
  return dia === fechaLocal(ahora, ZONA) ? t.hoy(hora) : t.otroDia(partesFecha(dia).completa, hora);
}

export function textoDelFallo(
  fallo: FalloAnalisis,
  ahora: Date = new Date(),
): { titulo: readonly [string, string]; mensaje: string } {
  if (fallo.causa === 'tope') {
    return {
      titulo: t.tope.titulo,
      mensaje: t.tope.mensaje(cuandoHayCupo(fallo.renuevaEn, ahora)),
    };
  }
  return t[fallo.causa];
}
