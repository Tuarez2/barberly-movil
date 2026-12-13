// Utilidades compartidas de Pruébatelo para las pantallas de recomendaciones (IA-10, D-36, D-50).
import { ErrorApi } from '@/api/cliente';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { diaMesLocal } from '@/utilidades/fechas';

const t = textos.asesor;
// D-76: las pruebas y los análisis del mes se renuevan el día 1 a las 00:00 de Ecuador.
export const ZONA_LIMITE_IA = 'America/Guayaquil';

export interface FalloPrueba {
  clave: string;
  tipo: 'limite' | 'apagado' | 'fotoInvalida' | 'consentimiento' | 'noDisponible' | 'error';
  mensaje: string;
}

export interface PruebasRestantes {
  clave: string;
  cantidad: number;
  renuevaEn: string | null;
}

export function textoAgotadas(renuevaEn: string | null): string {
  return renuevaEn
    ? t.pruebasAgotadas(diaMesLocal(renuevaEn, ZONA_LIMITE_IA))
    : t.pruebasAgotadasSinHora;
}

export function textoUltimaPrueba(renuevaEn: string | null): string {
  return renuevaEn ? t.ultimaPrueba(diaMesLocal(renuevaEn, ZONA_LIMITE_IA)) : t.ultimaPruebaSinHora;
}

export function renovacionDe(error: unknown): string | null {
  if (!(error instanceof ErrorApi)) return null;
  const detalles = error.detalles as { renuevaEn?: unknown } | undefined;
  return typeof detalles?.renuevaEn === 'string' ? detalles.renuevaEn : null;
}

export function falloPruebateloDe(clave: string, error: unknown): FalloPrueba {
  if (error instanceof ErrorApi) {
    if (error.codigo === 'LIMITE_IA_ALCANZADO') {
      return { clave, tipo: 'limite', mensaje: textoAgotadas(renovacionDe(error)) };
    }
    if (error.codigo === 'NO_ENCONTRADO') {
      return { clave, tipo: 'apagado', mensaje: t.pruebateloNoDisponible };
    }
    if (error.codigo === 'IA_NO_DISPONIBLE') {
      return { clave, tipo: 'noDisponible', mensaje: t.pruebateloNoDisponible };
    }
    if (error.codigo === 'DATOS_INVALIDOS') {
      return { clave, tipo: 'fotoInvalida', mensaje: t.pruebateloFotoInvalida };
    }
    if (error.codigo === 'CONSENTIMIENTO_IA_REQUERIDO') {
      return { clave, tipo: 'consentimiento', mensaje: mensajeDeError(error) };
    }
  }
  return { clave, tipo: 'error', mensaje: mensajeDeError(error) };
}
