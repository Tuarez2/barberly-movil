// Token push, bandeja y preferencias de notificaciones (NOT-01 a NOT-04, NOT-07, D-30, D-54, D-55).
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { CLAVE_PERFIL } from './claves-sesion';
import { pedir } from './cliente';
import {
  type EntradaActualizarPreferenciasNotificaciones,
  LIMITE_NOTIFICACIONES_DEFECTO,
  type NotificacionUsuario,
  type PerfilUsuario,
  type PreferenciasNotificaciones,
  type RespuestaNotificaciones,
} from './contrato';

export type PlataformaPush = 'ANDROID' | 'IOS';

export interface EntradaTokenPush {
  token: string;
  plataforma: PlataformaPush;
}

export const CLAVE_NOTIFICACIONES = ['notificaciones'] as const;

// 204: upsert por token; se llama al entrar y en cada apertura con sesión vigente.
// D-53: si la API responde 403 TERMINOS_PENDIENTES, se ignora en silencio sin disparar redireccion.
export async function registrarTokenPush(entrada: EntradaTokenPush): Promise<void> {
  await pedir<void>('/usuarios/yo/token-push', {
    metodo: 'PUT',
    cuerpo: entrada,
    autenticado: true,
    ignorarTerminosPendientes: true,
  });
}

// 204 también si el token no existe o es de otro usuario; se llama antes de cerrar sesión.
export async function borrarTokenPush(token: string): Promise<void> {
  await pedir<void>('/usuarios/yo/token-push', {
    metodo: 'DELETE',
    cuerpo: { token },
    autenticado: true,
  });
}

// E4B.D (D-54): paginación por cursor `antesDe` (<creadoEn ISO>|<id UUID>) sin duplicados.
export async function listarNotificaciones(
  antesDe?: string,
  limite = LIMITE_NOTIFICACIONES_DEFECTO,
): Promise<RespuestaNotificaciones> {
  const parametros: [string, string][] = [['limite', String(limite)]];
  if (antesDe) parametros.push(['antesDe', antesDe]);
  const consulta = parametros
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`)
    .join('&');
  const respuesta = (await pedir<NotificacionUsuario[]>(`/notificaciones?${consulta}`, {
    autenticado: true,
  })) as unknown as RespuestaNotificaciones;
  return {
    datos: respuesta.datos,
    meta: respuesta.meta ?? { limite, siguienteCursor: null },
  };
}

export async function marcarNotificacionLeida(id: string): Promise<NotificacionUsuario> {
  const { datos } = await pedir<NotificacionUsuario>(
    `/notificaciones/${encodeURIComponent(id)}/leida`,
    {
      metodo: 'PATCH',
      autenticado: true,
    },
  );
  return datos;
}

export async function marcarTodasNotificacionesLeidas(): Promise<void> {
  await pedir<void>('/notificaciones/leidas', {
    metodo: 'PATCH',
    autenticado: true,
  });
}

export function useNotificaciones() {
  return useInfiniteQuery({
    queryKey: CLAVE_NOTIFICACIONES,
    queryFn: ({ pageParam }) => listarNotificaciones(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (ultima) => ultima.meta.siguienteCursor ?? undefined,
  });
}

export function useMarcarNotificacionLeida() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: marcarNotificacionLeida,
    onSuccess: (actualizada) => {
      let pasoALeida = false;
      cliente.setQueryData<InfiniteData<RespuestaNotificaciones>>(
        CLAVE_NOTIFICACIONES,
        (anterior) => {
          if (!anterior) return anterior;
          const paginas = anterior.pages.map((pagina) => ({
            ...pagina,
            datos: pagina.datos.map((item) => {
              if (item.id !== actualizada.id) return item;
              if (item.leidaEn === null && actualizada.leidaEn !== null) pasoALeida = true;
              return actualizada;
            }),
          }));
          if (pasoALeida && paginas[0]?.meta.noLeidas !== undefined) {
            paginas[0] = {
              ...paginas[0],
              meta: {
                ...paginas[0].meta,
                noLeidas: Math.max(0, paginas[0].meta.noLeidas - 1),
              },
            };
          }
          return { ...anterior, pages: paginas };
        },
      );
      if (pasoALeida) {
        cliente.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
          anterior
            ? {
                ...anterior,
                notificacionesNoLeidas: Math.max(0, anterior.notificacionesNoLeidas - 1),
              }
            : anterior,
        );
      }
      void cliente.invalidateQueries({ queryKey: CLAVE_PERFIL });
      void cliente.invalidateQueries({ queryKey: CLAVE_NOTIFICACIONES });
    },
  });
}

export function useMarcarTodasLeidas() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: marcarTodasNotificacionesLeidas,
    onSuccess: () => {
      const marca = new Date().toISOString();
      cliente.setQueryData<InfiniteData<RespuestaNotificaciones>>(
        CLAVE_NOTIFICACIONES,
        (anterior) => {
          if (!anterior) return anterior;
          return {
            ...anterior,
            pages: anterior.pages.map((pagina, indice) => ({
              ...pagina,
              meta:
                indice === 0 && pagina.meta.noLeidas !== undefined
                  ? { ...pagina.meta, noLeidas: 0 }
                  : pagina.meta,
              datos: pagina.datos.map((item) =>
                item.leidaEn ? item : { ...item, leidaEn: marca },
              ),
            })),
          };
        },
      );
      cliente.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
        anterior ? { ...anterior, notificacionesNoLeidas: 0 } : anterior,
      );
      void cliente.invalidateQueries({ queryKey: CLAVE_PERFIL });
      void cliente.invalidateQueries({ queryKey: CLAVE_NOTIFICACIONES });
    },
  });
}

// E4B.E (NOT-07, RN-NOT-D, D-55): preferencias de notificaciones opcionales del usuario.
export const CLAVE_PREFERENCIAS_NOTIFICACIONES = ['notificaciones', 'preferencias'] as const;

export async function consultarPreferenciasNotificaciones(): Promise<PreferenciasNotificaciones> {
  const { datos } = await pedir<PreferenciasNotificaciones>(
    '/usuarios/yo/preferencias-notificaciones',
    { autenticado: true },
  );
  return datos;
}

export async function actualizarPreferenciasNotificaciones(
  entrada: EntradaActualizarPreferenciasNotificaciones,
): Promise<PreferenciasNotificaciones> {
  const { datos } = await pedir<PreferenciasNotificaciones>(
    '/usuarios/yo/preferencias-notificaciones',
    {
      metodo: 'PATCH',
      cuerpo: entrada,
      autenticado: true,
    },
  );
  return datos;
}

export function usePreferenciasNotificaciones() {
  return useQuery({
    queryKey: CLAVE_PREFERENCIAS_NOTIFICACIONES,
    queryFn: consultarPreferenciasNotificaciones,
  });
}

// D-141: los cambios se guardan de uno en uno y en orden, así dos seguidos no se pisan.
const CLAVE_GUARDAR_PREFERENCIAS = ['guardar-preferencias-notificaciones'] as const;

export function useActualizarPreferenciasNotificaciones() {
  const cliente = useQueryClient();
  return useMutation({
    mutationKey: CLAVE_GUARDAR_PREFERENCIAS,
    scope: { id: CLAVE_GUARDAR_PREFERENCIAS[0] },
    mutationFn: actualizarPreferenciasNotificaciones,
    onSuccess: async (actualizadas) => {
      // Una lectura en curso podría traer los valores de antes de este cambio.
      await cliente.cancelQueries({ queryKey: CLAVE_PREFERENCIAS_NOTIFICACIONES });
      cliente.setQueryData<PreferenciasNotificaciones>(
        CLAVE_PREFERENCIAS_NOTIFICACIONES,
        actualizadas,
      );
    },
    onSettled: () => {
      // Solo tras el último: releer entre dos cambios traería el valor de antes del segundo.
      if (cliente.isMutating({ mutationKey: CLAVE_GUARDAR_PREFERENCIAS }) > 1) return;
      void cliente.invalidateQueries({ queryKey: CLAVE_PREFERENCIAS_NOTIFICACIONES });
    },
  });
}

// Lo elegido que aún no responde, por preferencia: manda el último toque.
export function usePreferenciasPendientes(): EntradaActualizarPreferenciasNotificaciones {
  const pendientes = useMutationState({
    filters: { mutationKey: CLAVE_GUARDAR_PREFERENCIAS, status: 'pending' },
    select: (mutacion) =>
      mutacion.state.variables as EntradaActualizarPreferenciasNotificaciones | undefined,
  });
  return Object.assign({}, ...pendientes) as EntradaActualizarPreferenciasNotificaciones;
}
