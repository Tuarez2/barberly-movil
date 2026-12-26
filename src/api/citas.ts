// Citas del cliente (RES-05 a RES-10, T3.8 y T3.9). POST /citas con claveIdempotencia (D2): repetir
// la misma clave no crea otra cita, así un doble toque o un reintento tras un corte de red son
// seguros. Mis citas (GET /citas/mias), el detalle (GET /citas/:id) y cancelar
// (PATCH /citas/:id/cancelar) siguen docs/especificaciones/reservas.md. La foto de referencia
// (PUT y DELETE /citas/:id/foto-referencia; T4.11, RES-14, RN-31) sigue docs/especificaciones/agenda.md.
// El detalle, el cierre y la cancelación del barbero (T4.7) siguen agenda.md y pagos.md.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';

import { useAgenda } from '@/agenda/agenda';
import { sumarDias } from '@/utilidades/fechas';

import { claveBarberia, paginaSiguiente } from './barberias';
import { useListaAnterior } from './lista-anterior';
import { ErrorApi, pedir, urlApi } from './cliente';
import { invalidarDisponibilidadTodasBarberias } from './disponibilidad';
import { crearFormularioImagen } from './subida-archivo';
import type {
  Agenda,
  Cita,
  CitaAgenda,
  CitaConFoto,
  CitaPersonal,
  CitaResumida,
  EntradaCambiarEstadoCita,
  EntradaCambiarServicioCita,
  EntradaCancelarCita,
  EntradaCrearCita,
  EntradaReprogramarCita,
  EstadoCita,
  FichaEstilo,
  RespuestaMisCitas,
} from './contrato';

export const CLAVE_CITAS = ['citas'] as const;

export function claveCita(id: string) {
  return [...CLAVE_CITAS, id] as const;
}

// Prefijo de todas las listas de Mis citas: se invalida entero tras crear o cancelar.
export const CLAVE_MIS_CITAS = [...CLAVE_CITAS, 'mias'] as const;

function rutaCita(id: string): string {
  return `/citas/${encodeURIComponent(id)}`;
}

export async function crearCita(entrada: EntradaCrearCita): Promise<Cita> {
  const { datos } = await pedir<Cita>('/citas', {
    metodo: 'POST',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// En la caché puede estar la <cita> de POST /citas (sin foto ni reseña) o la de GET /citas/:id / PUT foto-referencia.
export type CitaEnCache = Cita &
  Partial<
    Pick<
      CitaConFoto,
      'urlFotoReferencia' | 'tieneResena' | 'puedeResenar' | 'resena' | 'anticipoPagado'
    >
  >;

// La cita recién creada, tal como la dejó useCrearCita (o la subida de su foto) en la caché: si no
// está (por ejemplo, al abrir el éxito desde un enlace), da undefined y no se pide nada. Se congela al
// montar para que la limpieza de la caché no la quite de una pantalla ya abierta.
export function useCitaEnCache(id: string): CitaEnCache | undefined {
  const clienteConsultas = useQueryClient();
  const [cita] = useState(() => clienteConsultas.getQueryData<CitaEnCache>(claveCita(id)));
  return cita;
}

// Rechazos de negocio de POST /citas: la cita no se creó y repetir no sirve (el resumen ofrece
// otra hora, otro servicio o barbero, o volver). Los demás (red, INTERNO) se reintentan con la
// misma clave.
export const CODIGOS_RECHAZO = new Set([
  'HORARIO_OCUPADO',
  'HORARIO_PASADO',
  'ANTICIPACION_INSUFICIENTE',
  'FECHA_DEMASIADO_LEJANA',
  'FUERA_DE_HORARIO',
  'BARBERO_NO_DISPONIBLE',
  'CRUCE_DEL_CLIENTE',
  'TELEFONO_REQUERIDO',
  'LIMITE_DE_CITAS',
  'RECURSO_INACTIVO',
  'SERVICIO_NO_OFRECIDO',
  'NO_ENCONTRADO',
]);

export function useCrearCita() {
  const clienteConsultas = useQueryClient();

  return useMutation({
    mutationFn: crearCita,
    // Sin await: la recarga de la disponibilidad no debe demorar la navegación.
    onSuccess: (cita) => {
      clienteConsultas.setQueryData(claveCita(cita.id), cita);
      // No se invalida ['citas'] entero: la cita recién guardada se refrescaría sin necesidad.
      // RN-08, D-112: invalida disponibilidad de todas las barberías para reflejar cruces propios.
      void invalidarDisponibilidadTodasBarberias(clienteConsultas);
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
    },
    onError: (error) => {
      // El horario ya no está libre (u otra regla cambió): la disponibilidad guardada no sirve.
      if (error instanceof ErrorApi && CODIGOS_RECHAZO.has(error.codigo)) {
        void invalidarDisponibilidadTodasBarberias(clienteConsultas);
      }
    },
  });
}

// Mis citas (RES-07, RES-08, D3). Próximas = PENDIENTE y CONFIRMADA desde ahora, por fecha
// ascendente; historial = COMPLETADA, CANCELADA y AUSENTE, de la más reciente a la más antigua.
export const ESTADOS_PROXIMAS = ['PENDIENTE', 'CONFIRMADA'] as const satisfies EstadoCita[];
export const ESTADOS_HISTORIAL = [
  'COMPLETADA',
  'CANCELADA',
  'AUSENTE',
] as const satisfies EstadoCita[];
export const LIMITE_MIS_CITAS = 20;

export interface FiltrosMisCitas {
  estados: readonly EstadoCita[];
  // ISO 8601 con zona; filtran iniciaEn, inclusive.
  desde?: string;
  hasta?: string;
}

export async function listarMisCitas(
  filtros: FiltrosMisCitas,
  pagina = 1,
  limite = LIMITE_MIS_CITAS,
): Promise<RespuestaMisCitas> {
  const parametros: [string, string][] = [];
  if (filtros.estados.length > 0) parametros.push(['estado', filtros.estados.join(',')]);
  if (filtros.desde) parametros.push(['desde', filtros.desde]);
  if (filtros.hasta) parametros.push(['hasta', filtros.hasta]);
  parametros.push(['pagina', String(pagina)], ['limite', String(limite)]);
  const consulta = parametros
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`)
    .join('&');
  const { datos, meta } = await pedir<CitaResumida[]>(`/citas/mias?${consulta}`, {
    autenticado: true,
  });
  return { datos, meta: meta ?? { pagina, limite, total: datos.length } };
}

interface PaginaMisCitas {
  pagina: number;
  // "Ahora" de la primera página: las siguientes lo repiten para que la lista no se corra.
  desde?: string;
}

// `desdeAhora` pide solo las que empiezan desde este momento (Próximas). El instante se toma al
// pedir la primera página, no en la clave, para que la consulta no cambie en cada render.
export function useMisCitas({
  estados,
  desdeAhora = false,
  habilitada = true,
}: {
  estados: readonly EstadoCita[];
  desdeAhora?: boolean;
  // D-115: quien explora sin cuenta no lanza esta consulta privada.
  habilitada?: boolean;
}) {
  const consulta = useInfiniteQuery({
    enabled: habilitada,
    queryKey: [...CLAVE_MIS_CITAS, { estados, desdeAhora }],
    // D-142: al cambiar el filtro se sigue viendo la lista anterior; entre Próximas e Historial no.
    placeholderData: <T>(anterior: T, consultaAnterior?: { queryKey: readonly unknown[] }) => {
      const previa = consultaAnterior?.queryKey[2] as { desdeAhora: boolean } | undefined;
      return previa?.desdeAhora === desdeAhora ? anterior : undefined;
    },
    queryFn: async ({ pageParam }) => {
      const desde = desdeAhora ? (pageParam.desde ?? new Date().toISOString()) : undefined;
      const respuesta = await listarMisCitas({ estados, desde }, pageParam.pagina);
      return { ...respuesta, desde };
    },
    initialPageParam: { pagina: 1 } as PaginaMisCitas,
    getNextPageParam: (ultima): PaginaMisCitas | undefined => {
      const siguiente = paginaSiguiente(ultima.meta);
      return siguiente ? { pagina: siguiente, desde: ultima.desde } : undefined;
    },
  });
  return { ...consulta, ...useListaAnterior(consulta, `${desdeAhora}:${estados.join(',')}`) };
}

// Perfil (D-138): una sola consulta da la última cita completada y cuántas van. La API ordena el
// historial de la más reciente a la más antigua. Cuelga de CLAVE_MIS_CITAS para refrescarse con las
// demás; D-73 no la guarda en disco.
export const CLAVE_ULTIMA_VISITA = [...CLAVE_MIS_CITAS, 'ultima-visita'] as const;

export function useUltimaVisita({ habilitada = true }: { habilitada?: boolean } = {}) {
  return useQuery({
    enabled: habilitada,
    queryKey: CLAVE_ULTIMA_VISITA,
    queryFn: async () => {
      const { datos, meta } = await listarMisCitas({ estados: ['COMPLETADA'] }, 1, 1);
      return { cita: datos[0] ?? null, total: meta.total };
    },
  });
}

// Detalle de una cita propia (RES-09). Ajena o inexistente: NO_ENCONTRADO. Trae urlFotoReferencia
// (T4.11): URL temporal de 10 minutos, nula sin foto o en estado final.
export async function obtenerCita(id: string): Promise<CitaConFoto> {
  const { datos } = await pedir<CitaConFoto>(rutaCita(id), { autenticado: true });
  return datos;
}

// D-140: relee la cita tras un guardado sin confirmar. Va directa, sin reintentos ni pausa por falta
// de red: la espera siempre termina. `undefined` = no se pudo saber.
export async function releerCita(
  cliente: QueryClient,
  id: string,
): Promise<CitaConFoto | undefined> {
  try {
    const cita = await obtenerCita(id);
    cliente.setQueryData(claveCita(id), cita);
    return cita;
  } catch {
    return undefined;
  }
}

export async function abrirAnticipo(id: string) {
  const { datos } = await pedir<{ url: string }>(`${rutaCita(id)}/anticipo`, {
    metodo: 'POST',
    autenticado: true,
    cuerpo: { acepto: true },
  });
  const url = new URL(datos.url);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.origin !== new URL(urlApi() ?? '').origin ||
    !['/api/v1/pagos/prueba', '/api/v1/pagos/abrir'].includes(url.pathname)
  ) {
    throw new Error('URL de pago inválida');
  }
  return datos;
}

export function useCita(id: string) {
  return useQuery({
    queryKey: claveCita(id),
    queryFn: () => obtenerCita(id),
    enabled: Boolean(id),
    refetchInterval: (consulta) =>
      consulta.state.data?.estado === 'PENDIENTE' && consulta.state.data.politicaAnticipo
        ? 10000
        : false,
  });
}

// Cancelar (RES-10, RN-13, RN-16, RN-17). Errores: NO_ENCONTRADO, TRANSICION_INVALIDA y
// CANCELACION_TARDIA (con el teléfono de la barbería en `detalles`).
export async function cancelarCita(id: string, entrada: EntradaCancelarCita = {}): Promise<Cita> {
  const { datos } = await pedir<Cita>(`${rutaCita(id)}/cancelar`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// Rechazos de PATCH /citas/:id/cancelar: la cita cambió en el servidor (otra pestaña, el barbero, el
// plazo venció): lo guardado ya no sirve.
const CODIGOS_RECHAZO_CANCELAR = new Set([
  'NO_ENCONTRADO',
  'TRANSICION_INVALIDA',
  'CANCELACION_TARDIA',
]);

export function useCancelarCita() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({ id, entrada }: { id: string; entrada?: EntradaCancelarCita }) =>
      cancelarCita(id, entrada),
    onSuccess: (cita) => {
      clienteConsultas.setQueryData(claveCita(cita.id), cita);
      // La <cita> del PATCH no trae portada ni zona: se vuelve a pedir la forma completa.
      void clienteConsultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      // El horario queda libre al instante (RN-17) y deja de marcar cruce en otras barberías (D-112).
      void invalidarDisponibilidadTodasBarberias(clienteConsultas);
    },
    onError: (error, { id }) => {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_CANCELAR.has(error.codigo)) {
        void clienteConsultas.invalidateQueries({ queryKey: claveCita(id) });
        void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
        void invalidarDisponibilidadTodasBarberias(clienteConsultas);
      }
    },
  });
}

// Reprogramar cita (RES-11, E4D.C, D-71): solo el cliente dueño, dentro del plazo de cancelación.
export async function reprogramarCita(id: string, entrada: EntradaReprogramarCita): Promise<Cita> {
  const { datos } = await pedir<Cita>(`${rutaCita(id)}/reprogramar`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

const CODIGOS_RECHAZO_REPROGRAMAR = new Set([
  ...CODIGOS_RECHAZO,
  'TRANSICION_INVALIDA',
  'CANCELACION_TARDIA',
  // D-146: al cambiar también el servicio.
  'ANTICIPO_SUPERA_PRECIO',
]);

export function useReprogramarCita() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      entrada,
    }: {
      id: string;
      barberiaId: string;
      entrada: EntradaReprogramarCita;
    }) => reprogramarCita(id, entrada),
    onSuccess: (cita) => {
      clienteConsultas.setQueryData<CitaEnCache>(claveCita(cita.id), (anterior) =>
        anterior
          ? {
              ...anterior,
              ...cita,
              barberia: { ...anterior.barberia, ...cita.barberia },
            }
          : cita,
      );
      void clienteConsultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      void invalidarDisponibilidadTodasBarberias(clienteConsultas);
    },
    onError: (error, { id }) => {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_REPROGRAMAR.has(error.codigo)) {
        void clienteConsultas.invalidateQueries({ queryKey: claveCita(id) });
        void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
        void invalidarDisponibilidadTodasBarberias(clienteConsultas);
      }
    },
  });
}

// Cambiar servicio de una cita (O6, E4D.H, D-83, RN-CS-A, RN-CS-B): solo en estado CONFIRMADA.
export async function cambiarServicioCita(
  id: string,
  entrada: EntradaCambiarServicioCita,
): Promise<Cita> {
  const { datos } = await pedir<Cita>(`${rutaCita(id)}/servicio`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

const CODIGOS_RECHAZO_CAMBIAR_SERVICIO = new Set([
  ...CODIGOS_RECHAZO_REPROGRAMAR,
  'ANTICIPO_SUPERA_PRECIO',
  'BARBERIA_PAUSADA',
]);

export function useCambiarServicioCita() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      entrada,
    }: {
      id: string;
      barberiaId: string;
      entrada: EntradaCambiarServicioCita;
    }) => cambiarServicioCita(id, entrada),
    onSuccess: (cita, { barberiaId }) => {
      clienteConsultas.setQueryData<CitaEnCache>(claveCita(cita.id), (anterior) =>
        anterior
          ? {
              ...anterior,
              ...cita,
              barberia: { ...anterior.barberia, ...cita.barberia },
            }
          : cita,
      );
      void clienteConsultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      void clienteConsultas.invalidateQueries({
        queryKey: [...claveBarberia(barberiaId), 'agenda'],
      });
      void invalidarDisponibilidadTodasBarberias(clienteConsultas);
    },
    onError: (error, { id, barberiaId }) => {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_CAMBIAR_SERVICIO.has(error.codigo)) {
        void clienteConsultas.invalidateQueries({ queryKey: claveCita(id) });
        void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
        void clienteConsultas.invalidateQueries({
          queryKey: [...claveBarberia(barberiaId), 'agenda'],
        });
        void invalidarDisponibilidadTodasBarberias(clienteConsultas);
      }
    },
  });
}

// Foto de referencia (RES-14, RN-31, CU-07 A6): multipart con el campo `imagen` (JPEG o PNG de hasta
// 5 MB; la app manda siempre JPEG comprimido). Solo el cliente dueño, con la cita PENDIENTE o
// CONFIRMADA y antes del inicio (si no, TRANSICION_INVALIDA). Una segunda foto reemplaza a la
// anterior. Si la subida falla, la cita sigue válida.
export async function subirFotoReferencia(id: string, uri: string): Promise<CitaConFoto> {
  const formulario = crearFormularioImagen(uri, 'referencia.jpg');
  const { datos } = await pedir<CitaConFoto>(`${rutaCita(id)}/foto-referencia`, {
    metodo: 'PUT',
    cuerpo: formulario,
    autenticado: true,
  });
  return datos;
}

// 204 también sin foto.
export async function quitarFotoReferencia(id: string): Promise<void> {
  await pedir<undefined>(`${rutaCita(id)}/foto-referencia`, {
    metodo: 'DELETE',
    autenticado: true,
  });
}

// La cita cambió en el servidor (estado final, ya empezó o no existe): lo guardado ya no sirve.
const CODIGOS_RECHAZO_FOTO = new Set(['NO_ENCONTRADO', 'TRANSICION_INVALIDA']);

function useAlRechazarFoto() {
  const clienteConsultas = useQueryClient();
  return (error: unknown, id: string) => {
    if (error instanceof ErrorApi && CODIGOS_RECHAZO_FOTO.has(error.codigo)) {
      void clienteConsultas.invalidateQueries({ queryKey: claveCita(id) });
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
    }
  };
}

// gcTime 0: la mutación no se queda con la ruta del archivo temporal.
export function useSubirFotoReferencia() {
  const clienteConsultas = useQueryClient();
  const alRechazar = useAlRechazarFoto();
  return useMutation({
    mutationFn: ({ id, uri }: { id: string; uri: string }) => subirFotoReferencia(id, uri),
    gcTime: 0,
    onSuccess: (cita) => clienteConsultas.setQueryData(claveCita(cita.id), cita),
    onError: (error, { id }) => alRechazar(error, id),
  });
}

export function useQuitarFotoReferencia() {
  const clienteConsultas = useQueryClient();
  const alRechazar = useAlRechazarFoto();
  return useMutation({
    mutationFn: quitarFotoReferencia,
    onSuccess: (_vacio, id) =>
      clienteConsultas.setQueryData<CitaEnCache>(claveCita(id), (cita) =>
        cita ? { ...cita, urlFotoReferencia: null } : cita,
      ),
    onError: alRechazar,
  });
}

// --- Personal (barbero asignado, T4.7) ---
// Detalle para el personal (AGE-04, AGE-07, AGE-11, D-46): <cita> más cliente, pendienteDeCierre,
// urlFotoReferencia, montoSugerido (solo en CONFIRMADA) y pago. Ajena o de otro barbero:
// NO_ENCONTRADO (D-41). Va en su propia clave bajo la de la cita: invalidar la cita la refresca y el
// detalle del cliente no la pisa.
export function claveCitaPersonal(id: string) {
  return [...claveCita(id), 'personal'] as const;
}

export async function obtenerCitaPersonal(id: string): Promise<CitaPersonal> {
  const { datos } = await pedir<CitaPersonal>(rutaCita(id), { autenticado: true });
  return datos;
}

export function useCitaPersonal(id: string) {
  return useQuery({ queryKey: claveCitaPersonal(id), queryFn: () => obtenerCitaPersonal(id) });
}

// Ficha de estilo (AGE-12, IA-06, HU-IA-03, RES-14, D-38, D-43): notas, foto de referencia (URL
// temporal de 10 minutos, nula sin foto o en estado final; solo vive en la caché en memoria) y el
// último servicio COMPLETADA del cliente en la barbería. Nunca rasgos ni recomendaciones del asesor.
// Cliente: ACCESO_DENEGADO; ajena o de otro barbero: NO_ENCONTRADO. Bajo la clave de la cita: cerrar
// o cancelar la refresca.
export function claveFichaEstilo(id: string) {
  return [...claveCita(id), 'ficha-estilo'] as const;
}

export async function obtenerFichaEstilo(id: string): Promise<FichaEstilo> {
  const { datos } = await pedir<FichaEstilo>(`${rutaCita(id)}/ficha-estilo`, { autenticado: true });
  return datos;
}

// staleTime menor que la vida de la URL firmada (10 min): al volver a la pantalla se pide otra.
const VIGENCIA_FICHA = 5 * 60_000;

export function useFichaEstilo(id: string) {
  return useQuery({
    queryKey: claveFichaEstilo(id),
    queryFn: () => obtenerFichaEstilo(id),
    staleTime: VIGENCIA_FICHA,
  });
}

// Dinero en texto decimal ("12.00", D4) a centavos enteros: se compara sin redondeo flotante.
export function centavos(monto: string): number {
  const [enteros = '0', decimales = ''] = monto.split('.');
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2));
}

export function textoDeCentavos(total: number): string {
  return `${Math.floor(total / 100)}.${String(total % 100).padStart(2, '0')}`;
}

// Anticipo aprobado = precio menos el monto sugerido (RN-32, RN-36); solo se conoce en CONFIRMADA.
export function anticipoPagado(cita: Pick<CitaPersonal, 'precioReserva' | 'montoSugerido'>) {
  if (cita.montoSugerido === null) return null;
  const anticipo = centavos(cita.precioReserva) - centavos(cita.montoSugerido);
  return anticipo > 0 ? textoDeCentavos(anticipo) : null;
}

// Cerrar una cita, PATCH /citas/:id/estado (AGE-05, AGE-13, PAG-01, RN-19, RN-32, RN-33, D-46):
// AUSENTE, o COMPLETADA con método y monto (sin ellos si el anticipo cubrió el precio).
export async function cambiarEstadoCita(
  id: string,
  entrada: EntradaCambiarEstadoCita,
): Promise<Cita> {
  const { datos } = await pedir<Cita>(`${rutaCita(id)}/estado`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

interface CambioCitaPersonal {
  id: string;
  barberiaId: string;
}

// Tras cerrar o cancelar (o un rechazo: la cita cambió en el servidor), el detalle y la agenda de
// la barbería ya no sirven; un horario cancelado queda libre al instante (RN-17).
function useRefrescarCitaPersonal() {
  const clienteConsultas = useQueryClient();
  return ({ id, barberiaId }: CambioCitaPersonal) =>
    Promise.all([
      clienteConsultas.invalidateQueries({ queryKey: claveCita(id) }),
      clienteConsultas.invalidateQueries({ queryKey: [...claveBarberia(barberiaId), 'agenda'] }),
      clienteConsultas.invalidateQueries({
        queryKey: [...claveBarberia(barberiaId), 'disponibilidad'],
      }),
    ]);
}

const CODIGOS_RECHAZO_PERSONAL = new Set([
  'NO_ENCONTRADO',
  'TRANSICION_INVALIDA',
  'PAGO_YA_REGISTRADO',
]);

function useMutacionPersonal<V extends CambioCitaPersonal>(
  enviar: (variables: V) => Promise<Cita>,
) {
  const refrescar = useRefrescarCitaPersonal();
  return useMutation({
    mutationFn: enviar,
    onSuccess: (_cita, variables) => refrescar(variables),
    onError: (error, variables) => {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_PERSONAL.has(error.codigo)) {
        void refrescar(variables);
      }
    },
  });
}

export function useCambiarEstadoCita() {
  return useMutacionPersonal(
    ({ id, entrada }: CambioCitaPersonal & { entrada: EntradaCambiarEstadoCita }) =>
      cambiarEstadoCita(id, entrada),
  );
}

// Cancelar como barbero (RN-14, RN-17, D-41): motivo obligatorio de 1 a 200 caracteres, sin plazo
// mínimo pero antes del inicio (si no, TRANSICION_INVALIDA).
export function useCancelarCitaPersonal() {
  return useMutacionPersonal(({ id, motivo }: CambioCitaPersonal & { motivo: string }) =>
    cancelarCita(id, { motivo }),
  );
}

export interface ResultadoCancelarVarias {
  canceladas: string[];
  // Citas que ya cambiaron en el servidor (TRANSICION_INVALIDA o NO_ENCONTRADO): no se consideran
  // canceladas porque una cita iniciada sigue activa y ocupa su tramo.
  omitidas: string[];
  // La primera cita que no se pudo cancelar por otro error; las siguientes no se intentan.
  fallo: { id: string; error: unknown } | null;
}

const CODIGOS_CITA_OMITIDA = new Set(['NO_ENCONTRADO', 'TRANSICION_INVALIDA']);

// Cancelar varias citas con el mismo motivo (78:1316: las citas en conflicto de un bloqueo; RN-14,
// RN-17, D-113). Una por una con PATCH /citas/:id/cancelar: si una ya cambió (TRANSICION_INVALIDA
// o NO_ENCONTRADO) se registra aparte en `omitidas` y se continúa con las demás; ante otro rechazo
// se detiene y lo informa. Al final invalida cada cita una vez y agenda/disponibilidad una sola vez.
export function useCancelarCitasPersonal() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: async ({
      ids,
      motivo,
      alProgresar,
    }: {
      ids: string[];
      barberiaId: string;
      motivo: string;
      alProgresar?: (procesadas: number, total: number) => void;
    }): Promise<ResultadoCancelarVarias> => {
      const canceladas: string[] = [];
      const omitidas: string[] = [];
      for (const id of ids) {
        try {
          await cancelarCita(id, { motivo });
          canceladas.push(id);
          alProgresar?.(canceladas.length + omitidas.length, ids.length);
        } catch (error) {
          if (error instanceof ErrorApi && CODIGOS_CITA_OMITIDA.has(error.codigo)) {
            omitidas.push(id);
            alProgresar?.(canceladas.length + omitidas.length, ids.length);
            continue;
          }
          return { canceladas, omitidas, fallo: { id, error } };
        }
      }
      return { canceladas, omitidas, fallo: null };
    },
    onSettled: (_resultado, _error, { ids, barberiaId }) =>
      Promise.all([
        ...ids.map((id) => clienteConsultas.invalidateQueries({ queryKey: claveCita(id) })),
        clienteConsultas.invalidateQueries({ queryKey: [...claveBarberia(barberiaId), 'agenda'] }),
        clienteConsultas.invalidateQueries({
          queryKey: [...claveBarberia(barberiaId), 'disponibilidad'],
        }),
      ]),
  });
}

// Citas sin cerrar (AGE-11, RN-20): la API marca `pendienteDeCierre` (CONFIRMADA que terminó hace
// 24 h o más, sin cambiar el estado); la app pide la agenda propia de los últimos 31 días (el máximo
// del rango, hoy incluido) y las filtra, de la más antigua a la más reciente.
export const DIAS_SIN_CERRAR = 31;

export function rangoSinCerrar(hoy: string): { desde: string; hasta: string } {
  return { desde: sumarDias(hoy, -(DIAS_SIN_CERRAR - 1)), hasta: hoy };
}

export function citasSinCerrar(agenda: Agenda | undefined): CitaAgenda[] {
  return (agenda?.dias ?? [])
    .flatMap((dia) => dia.citas)
    .filter((cita) => cita.pendienteDeCierre)
    .sort((a, b) => Date.parse(a.iniciaEn) - Date.parse(b.iniciaEn));
}

// `hoy` es la fecha local AAAA-MM-DD (hoyLocal): Hoy y Citas sin cerrar comparten la consulta.
export function useCitasSinCerrar(barberiaId: string, barberoId: string, hoy: string) {
  const consulta = useAgenda(barberiaId, { ...rangoSinCerrar(hoy), barberoId });
  return { consulta, citas: citasSinCerrar(consulta.data) };
}
