import { textos } from '@/textos';

import type { Pestana } from './nav-pestanas';

export const PESTANAS_CLIENTE = [
  { seccion: 'explorar', etiqueta: textos.navegacion.explorar, icono: 'brujula' },
  { seccion: 'citas', etiqueta: textos.navegacion.citas, icono: 'calendario' },
  { seccion: 'asesor', etiqueta: textos.navegacion.asesor, icono: 'destello' },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
] as const satisfies readonly Pestana<string>[];

// D-115: sin cuenta no hay Perfil.
export const PESTANAS_INVITADO = PESTANAS_CLIENTE.filter((pestana) => pestana.seccion !== 'perfil');

export const PESTANAS_BARBERO = [
  { seccion: 'hoy', etiqueta: textos.navegacion.hoy, icono: 'reloj' },
  { seccion: 'semana', etiqueta: textos.navegacion.semana, icono: 'calendario' },
  {
    seccion: 'agregar',
    etiqueta: textos.navegacion.agenda,
    pista: textos.agenda.premium.acciones,
    icono: 'mas',
    esAccion: true,
  },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
] as const satisfies readonly Pestana<string>[];
