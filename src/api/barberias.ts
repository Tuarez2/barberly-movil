// Listado y detalle publicos de barberias (BUS-01 a BUS-08, D-07, D-32). Exigen sesion (Pub, §10.2).
import {
  keepPreviousData,
  notifyManager,
  type QueryClient,
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { useListaAnterior } from './lista-anterior';

import { almacenSesion } from './almacen-sesion';
import { pedir } from './cliente';
import {
  esquemaAnticipoPrevisto,
  type BarberiaListada,
  type BarberiaPorEstilo,
  type BarberoBarberia,
  type CodigoEstiloCorte,
  type DetalleBarberia,
  type MetaPaginacion,
  type PerfilBarberoReserva,
  type ProximoTurnoBarbero,
  type RespuestaListadoBarberias,
  type ServicioBarberia,
} from './contrato';

export interface FiltrosBarberias {
  // 1 a 80 caracteres tras recortar; vacio no se envia (la API lo rechaza con DATOS_INVALIDOS).
  q?: string;
  servicio?: string;
  abierta?: boolean;
  // BUS-03, D-58: solo con un horario libre hoy / solo las favoritas del usuario.
  libreHoy?: boolean;
  // D-144: lo mismo para mañana; no va junto con libreHoy.
  libreManana?: boolean;
  favoritas?: boolean;
  // D-144: hasta esta distancia; solo se envía con lat y lng.
  radioKm?: number;
  // D-144: promedio mínimo, con 3 reseñas o más.
  calificacionMinima?: number;
  // BUS-04: nombre (defecto de la API), recomendado, cercania (exige lat y lng) o valoracion.
  orden?: OrdenBarberias;
  // RN-BUS-A: solo viajan en la consulta; se redondean a 3 decimales (~110 m) y no se guardan.
  lat?: number;
  lng?: number;
}

export type OrdenBarberias = 'nombre' | 'recomendado' | 'cercania' | 'valoracion';

// Coordenada aproximada a 3 decimales (RN-BUS-A): la API no necesita más precisión.
export function redondearCoordenada(valor: number): number {
  return Math.round(valor * 1000) / 1000;
}

export const LIMITE_BARBERIAS = 10;
export const CLAVE_BARBERIAS = ['barberias'] as const;

function consulta(filtros: FiltrosBarberias, pagina: number, limite: number): string {
  const parametros: [string, string][] = [];
  const q = filtros.q?.trim();
  const servicio = filtros.servicio?.trim();
  if (q) parametros.push(['q', q]);
  if (servicio) parametros.push(['servicio', servicio]);
  if (filtros.abierta) parametros.push(['abierta', 'true']);
  if (filtros.libreHoy) parametros.push(['libreHoy', 'true']);
  if (filtros.libreManana) parametros.push(['libreManana', 'true']);
  if (filtros.favoritas) parametros.push(['favoritas', 'true']);
  if (filtros.calificacionMinima !== undefined) {
    parametros.push(['calificacionMinima', String(filtros.calificacionMinima)]);
  }
  if (filtros.orden && filtros.orden !== 'nombre') parametros.push(['orden', filtros.orden]);
  // lat y lng siempre juntos (D-58).
  if (filtros.lat !== undefined && filtros.lng !== undefined) {
    parametros.push(
      ['lat', String(redondearCoordenada(filtros.lat))],
      ['lng', String(redondearCoordenada(filtros.lng))],
    );
    if (filtros.radioKm !== undefined) parametros.push(['radioKm', String(filtros.radioKm)]);
  }
  parametros.push(['pagina', String(pagina)], ['limite', String(limite)]);
  return parametros.map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`).join('&');
}

export async function listarBarberias(
  filtros: FiltrosBarberias,
  pagina = 1,
  limite = LIMITE_BARBERIAS,
  senal?: AbortSignal,
): Promise<RespuestaListadoBarberias> {
  const { datos, meta } = await pedir<BarberiaListada[]>(
    `/barberias?${consulta(filtros, pagina, limite)}`,
    { autenticado: true, senal },
  );
  return { datos, meta: meta ?? { pagina, limite, total: datos.length } };
}

// Hay pagina siguiente mientras lo recibido no alcance el total (BUS-01, HU-BUS-01).
export function paginaSiguiente({ pagina, limite, total }: MetaPaginacion): number | undefined {
  return pagina * limite < total ? pagina + 1 : undefined;
}

// Lo mismo sin lat ni lng: si solo cambió la ubicación, la lista visible no vuelve a cargar (D-118).
function sinUbicacion(filtros: FiltrosBarberias): string {
  return JSON.stringify({ ...filtros, lat: undefined, lng: undefined });
}

export function useBarberias(filtros: FiltrosBarberias) {
  const consulta = useInfiniteQuery({
    // Las coordenadas viven solo en la caché en memoria; nada se persiste (RN-BUS-A).
    queryKey: [...CLAVE_BARBERIAS, 'lista', filtros],
    // D-140: la señal corta las búsquedas de letras anteriores.
    queryFn: ({ pageParam, signal }) =>
      listarBarberias(filtros, pageParam, LIMITE_BARBERIAS, signal),
    initialPageParam: 1,
    getNextPageParam: (ultima) => paginaSiguiente(ultima.meta),
    // D-142: la lista anterior se sigue viendo hasta que llega la nueva.
    placeholderData: keepPreviousData,
  });
  // D-118: la ubicación que llega sin que cambie nada más no cuenta como otra lista.
  return { ...consulta, ...useListaAnterior(consulta, sinUbicacion(filtros)) };
}

// Detalle, servicios y barberos se piden aparte y en paralelo (busqueda.md, Duda 4; T2.13).
function rutaBarberia(id: string): string {
  return `/barberias/${encodeURIComponent(id)}`;
}

export function claveBarberia(id: string) {
  return [...CLAVE_BARBERIAS, id] as const;
}

export function claveServicios(id: string) {
  return [...claveBarberia(id), 'servicios'] as const;
}

export function clavePerfilBarberoReserva(barberiaId: string, perfilId: string | null) {
  return ['perfil-barbero-reserva', barberiaId, perfilId] as const;
}

export function reiniciarOfertaDeBarbero(
  cliente: QueryClient,
  barberiaId: string,
  perfilId: string,
) {
  return Promise.all([
    cliente.resetQueries({ queryKey: claveServicios(barberiaId), exact: true }),
    cliente.resetQueries({ queryKey: claveBarberos(barberiaId) }),
    cliente.resetQueries({
      queryKey: clavePerfilBarberoReserva(barberiaId, perfilId),
      exact: true,
    }),
  ]);
}

// La lista general conserva la clave persistible de D-73. Las muestras filtradas quedan en memoria.
export function claveBarberos(id: string, estilo?: CodigoEstiloCorte, servicioId?: string) {
  return estilo || servicioId
    ? ([...claveBarberia(id), 'barberos', { estilo, servicioId }] as const)
    : ([...claveBarberia(id), 'barberos'] as const);
}

export async function obtenerBarberia(id: string): Promise<DetalleBarberia> {
  const { datos } = await pedir<DetalleBarberia>(rutaBarberia(id), { autenticado: true });
  return datos;
}

export function usePerfilBarberoReserva(barberiaId: string, perfilId: string | null) {
  return useQuery({
    queryKey: clavePerfilBarberoReserva(barberiaId, perfilId),
    queryFn:
      perfilId === null
        ? skipToken
        : async ({ signal }) => {
            const { datos } = await pedir<PerfilBarberoReserva>(
              `${rutaBarberia(barberiaId)}/barberos/${encodeURIComponent(perfilId)}`,
              { autenticado: true, senal: signal },
            );
            return datos;
          },
  });
}

export async function listarServiciosBarberia(id: string): Promise<ServicioBarberia[]> {
  const { datos } = await pedir<ServicioBarberia[]>(`${rutaBarberia(id)}/servicios`, {
    autenticado: true,
  });
  return datos;
}

export async function listarBarberosBarberia(
  id: string,
  estilo?: CodigoEstiloCorte,
  servicioId?: string,
): Promise<BarberoBarberia[]> {
  const parametros = new URLSearchParams();
  if (estilo) parametros.set('estilo', estilo);
  if (servicioId) parametros.set('servicioId', servicioId);
  const consulta = parametros.toString();
  const sufijo = consulta ? `?${consulta}` : '';
  const { datos } = await pedir<BarberoBarberia[]>(`${rutaBarberia(id)}/barberos${sufijo}`, {
    autenticado: true,
  });
  return datos;
}

export function useBarberia(
  id: string,
  // `reintentar: false` cuando un botón espera la respuesta.
  { activa = true, reintentar = true }: { activa?: boolean; reintentar?: boolean } = {},
) {
  return useQuery({
    queryKey: claveBarberia(id),
    queryFn: () => obtenerBarberia(id),
    enabled: activa,
    ...(reintentar ? {} : { retry: false }),
  });
}

// D-143: de menor a mayor precio y, con el mismo precio, por nombre.
function porPrecio(servicios: ServicioBarberia[]): ServicioBarberia[] {
  return [...servicios].sort(
    (a, b) => Number(a.precio) - Number(b.precio) || a.nombre.localeCompare(b.nombre, 'es'),
  );
}

export function useServiciosBarberia(id: string, habilitado = true) {
  return useQuery({
    queryKey: claveServicios(id),
    queryFn: () => listarServiciosBarberia(id),
    select: porPrecio,
    enabled: habilitado,
  });
}

export function useBarberosBarberia(
  id: string,
  estilo?: CodigoEstiloCorte,
  servicioId?: string,
  habilitado = true,
) {
  return useQuery({
    queryKey: claveBarberos(id, estilo, servicioId),
    queryFn: () => listarBarberosBarberia(id, estilo, servicioId),
    enabled: habilitado,
  });
}

// T10.323, D-146: lo que se pedirá de anticipo si se reserva ahora. Depende de la hora: no se
// guarda en disco (su clave no está en la lista de D-73) ni se conserva al salir de la pantalla.
export function claveAnticipoPrevisto(id: string, servicioId: string, iniciaEn: string) {
  return [...claveBarberia(id), 'anticipo-previsto', servicioId, iniciaEn] as const;
}

export function useAnticipoPrevisto(
  id: string,
  servicioId: string,
  iniciaEn: string,
  habilitado: boolean,
) {
  return useQuery({
    queryKey: claveAnticipoPrevisto(id, servicioId, iniciaEn),
    queryFn: async () => {
      const consulta = `servicioId=${encodeURIComponent(servicioId)}&iniciaEn=${encodeURIComponent(iniciaEn)}`;
      const { datos } = await pedir<unknown>(`${rutaBarberia(id)}/anticipo-previsto?${consulta}`, {
        autenticado: true,
      });
      return esquemaAnticipoPrevisto.parse(datos);
    },
    enabled: habilitado,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

// D-123: primer turno de cada barbero. Va aparte de la lista de barberos y no se persiste (cambia
// con cada cita). Sin servicioId usa el servicio más corto de cada barbero.
export function claveProximosTurnos(id: string, servicioId: string | null) {
  return [...claveBarberia(id), 'proximos-turnos', servicioId] as const;
}

export async function listarProximosTurnos(
  id: string,
  servicioId: string | null,
): Promise<ProximoTurnoBarbero[]> {
  const consulta = servicioId ? `?servicioId=${encodeURIComponent(servicioId)}` : '';
  const { datos } = await pedir<ProximoTurnoBarbero[]>(
    `${rutaBarberia(id)}/barberos/proximos-turnos${consulta}`,
    { autenticado: true },
  );
  // Una respuesta con otra forma cuenta como error: la línea del turno se omite y la pantalla sigue.
  if (!Array.isArray(datos)) throw new Error('Respuesta de próximos turnos inválida');
  return datos;
}

// Se pide al abrir la pestaña Barberos y al cambiar de servicio (otra clave): mientras llega el del
// servicio nuevo se conservan las filas, pero `isPlaceholderData` avisa que esa hora es del servicio
// anterior. Sin reintentos: si falla (también con 429) la línea del turno simplemente no sale.
// D-124: la pestaña Horario usa la misma consulta; con 30 s de vigencia pasar de una pestaña a otra no
// la pide de nuevo. Al deslizar, al volver a la pantalla, al vencer un turno y al crear, cambiar o
// cancelar una cita se recarga siempre (refetch o invalidación, que ignoran la vigencia).
export const VIGENCIA_PROXIMOS_TURNOS_MS = 30_000;

export function useProximosTurnosBarberia(
  id: string,
  servicioId: string | null,
  habilitado: boolean,
) {
  return useQuery({
    queryKey: claveProximosTurnos(id, servicioId),
    queryFn: () => listarProximosTurnos(id, servicioId),
    enabled: habilitado,
    staleTime: VIGENCIA_PROXIMOS_TURNOS_MS,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

// D-142: los datos de una barbería se piden al apoyar el dedo en su tarjeta, con las mismas claves
// que su pantalla: lo que esté fresco o en camino no se pide de nuevo.
export function useAnticiparBarberia() {
  const cliente = useQueryClient();
  return useCallback(
    (id: string) => {
      void cliente.prefetchQuery({
        queryKey: claveBarberia(id),
        queryFn: () => obtenerBarberia(id),
      });
      void cliente.prefetchQuery({
        queryKey: claveServicios(id),
        queryFn: () => listarServiciosBarberia(id),
      });
      void cliente.prefetchQuery({
        queryKey: claveBarberos(id),
        queryFn: () => listarBarberosBarberia(id),
      });
    },
    [cliente],
  );
}

// La barbería tal como la trae alguno de los listados ya leídos (Explorar, Ver todas, Favoritas o
// «Dónde hacértelo»); si está en varios, el más reciente.
export function buscarBarberiaListada(cliente: QueryClient, id: string): BarberiaListada | null {
  type Fila = BarberiaListada | BarberiaPorEstilo;
  let hallada: BarberiaListada | null = null;
  let desde = -1;
  const listados = cliente.getQueryCache().findAll({
    predicate: ({ queryKey }) =>
      (queryKey[0] === CLAVE_BARBERIAS[0] && queryKey[1] === 'lista') ||
      (queryKey[0] === 'asesor' && queryKey[1] === 'barberias'),
  });
  for (const listado of listados) {
    if (listado.state.dataUpdatedAt <= desde) continue;
    const datos = listado.state.data as { pages?: { datos: Fila[] }[] } | undefined;
    for (const fila of datos?.pages?.flatMap((pagina) => pagina.datos) ?? []) {
      const barberia = 'barberia' in fila ? fila.barberia : fila;
      if (barberia.id !== id) continue;
      hallada = barberia;
      desde = listado.state.dataUpdatedAt;
    }
  }
  return hallada;
}

// Para pintar la cabecera mientras llega el detalle; sigue a los cambios de la caché (el corazón).
export function useBarberiaListada(id: string): BarberiaListada | null {
  const cliente = useQueryClient();
  const suscribir = useCallback(
    (avisar: () => void) => cliente.getQueryCache().subscribe(notifyManager.batchCalls(avisar)),
    [cliente],
  );
  return useSyncExternalStore(suscribir, () => buscarBarberiaListada(cliente, id));
}

// Favoritas (BUS-09, D-58): PUT/DELETE /barberias/:id/favorito, idempotentes, responden 204.
export async function cambiarFavorita(id: string, esFavorita: boolean): Promise<void> {
  await pedir<undefined>(`${rutaBarberia(id)}/favorito`, {
    metodo: esFavorita ? 'PUT' : 'DELETE',
    autenticado: true,
  });
}

// Pone `esFavorita` en la barbería `id` dentro de lo que haya en la caché: páginas de un listado o
// el detalle. Cualquier otra cosa (servicios, barberos, reseñas) se deja igual.
export function aplicarFavorita(datos: unknown, id: string, esFavorita: boolean): unknown {
  if (!datos || typeof datos !== 'object') return datos;
  if ('pages' in datos && Array.isArray(datos.pages)) {
    return {
      ...datos,
      pages: (datos.pages as RespuestaListadoBarberias[]).map((pagina) => ({
        ...pagina,
        datos: pagina.datos.map((b) => (b.id === id ? { ...b, esFavorita } : b)),
      })),
    };
  }
  if ('id' in datos && datos.id === id && 'esFavorita' in datos) return { ...datos, esFavorita };
  return datos;
}

interface EntradaFavorita {
  id: string;
  esFavorita: boolean;
}

interface CambiosFavorita {
  // Toques que esperan respuesta y el último valor que confirmó el servidor.
  pendientes: number;
  confirmado: boolean;
  cola: Promise<void>;
}

const cambiosPorCliente = new WeakMap<QueryClient, Map<string, CambiosFavorita>>();
// Lo que cada toque debe esperar antes de enviarse, en el orden en que se tocó, y de qué sesión es.
const turnos = new WeakMap<EntradaFavorita, { anterior: Promise<void>; sesion: number }>();

// Solo donde se ve el corazón: los listados y el detalle, no sus servicios, barberos ni turnos.
function consultasConCorazon(id: string) {
  return {
    queryKey: CLAVE_BARBERIAS,
    predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryKey[1] === 'lista' || (queryKey.length === 2 && queryKey[1] === id),
  };
}

// Corazón optimista: la caché cambia al instante. D-140: los toques seguidos sobre la misma barbería
// se envían en orden y gana el último; si falla, se revierte solo ese corazón.
export function useAlternarFavorita() {
  const clienteConsultas = useQueryClient();
  const pintar = (id: string, esFavorita: boolean) =>
    clienteConsultas.setQueriesData(consultasConCorazon(id), (datos: unknown) =>
      aplicarFavorita(datos, id, esFavorita),
    );
  return useMutation({
    mutationFn: async (entrada: EntradaFavorita) => {
      const turno = turnos.get(entrada);
      await turno?.anterior;
      // Si la sesión cambió mientras esperaba, no sale con la cuenta nueva ni sin ninguna.
      if (turno && turno.sesion !== almacenSesion.sesion()) return;
      await cambiarFavorita(entrada.id, entrada.esFavorita);
    },
    onMutate: async (entrada) => {
      const { id, esFavorita } = entrada;
      const sesion = almacenSesion.sesion();
      // Cada sesión lleva su propia cola: nada de la cuenta anterior pasa a la siguiente.
      const clave = `${sesion}:${id}`;
      const porBarberia =
        cambiosPorCliente.get(clienteConsultas) ?? new Map<string, CambiosFavorita>();
      cambiosPorCliente.set(clienteConsultas, porBarberia);
      const cambios = porBarberia.get(clave) ?? {
        pendientes: 0,
        confirmado: !esFavorita,
        cola: Promise.resolve(),
      };
      porBarberia.set(clave, cambios);
      cambios.pendientes += 1;
      turnos.set(entrada, { anterior: cambios.cola, sesion });
      let liberar = () => {};
      cambios.cola = new Promise<void>((resolver) => {
        liberar = resolver;
      });
      await clienteConsultas.cancelQueries(consultasConCorazon(id));
      pintar(id, esFavorita);
      return { cambios, porBarberia, clave, sesion, liberar };
    },
    onSuccess: (_respuesta, { esFavorita }, contexto) => {
      contexto.cambios.confirmado = esFavorita;
    },
    onSettled: async (_respuesta, error, { id }, contexto) => {
      if (!contexto) return;
      const { cambios, porBarberia, clave, sesion, liberar } = contexto;
      cambios.pendientes -= 1;
      liberar();
      // Con otro toque en camino manda ese.
      if (cambios.pendientes > 0) return;
      porBarberia.delete(clave);
      // La caché ya es de otra sesión: no se toca.
      if (sesion !== almacenSesion.sesion()) return;
      if (error) pintar(id, cambios.confirmado);
      await clienteConsultas.invalidateQueries(consultasConCorazon(id));
    },
  });
}
