// Disponibilidad de una barbería (RES-03, RES-04, T3.8): días del calendario con horario libre y
// horarios libres de una fecha. Sin barberoId = Cualquiera disponible (RES-02). Exigen sesión (Pub).
import { type QueryClient, useQueries, useQuery } from '@tanstack/react-query';

import { CLAVE_BARBERIAS, claveBarberia } from './barberias';
import { pedir } from './cliente';
import type {
  ConsultaDiasDisponibles,
  ConsultaDisponibilidad,
  DiaDisponible,
  Disponibilidad,
} from './contrato';

function parametros(consulta: Record<string, string | boolean | undefined>): string {
  return Object.entries(consulta)
    .filter((par): par is [string, string | boolean] => par[1] !== undefined)
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`)
    .join('&');
}

function rutaDisponibilidad(barberiaId: string): string {
  return `/barberias/${encodeURIComponent(barberiaId)}/disponibilidad`;
}

export async function listarDiasDisponibles(
  barberiaId: string,
  consulta: ConsultaDiasDisponibles,
): Promise<DiaDisponible[]> {
  const { datos } = await pedir<DiaDisponible[]>(
    `${rutaDisponibilidad(barberiaId)}/dias?${parametros({ ...consulta })}`,
    { autenticado: true },
  );
  return datos;
}

export async function obtenerDisponibilidad(
  barberiaId: string,
  consulta: ConsultaDisponibilidad,
): Promise<Disponibilidad> {
  const { datos } = await pedir<Disponibilidad>(
    `${rutaDisponibilidad(barberiaId)}?${parametros({ ...consulta })}`,
    { autenticado: true },
  );
  return datos;
}

function claveDisponibilidad(barberiaId: string) {
  return [...claveBarberia(barberiaId), 'disponibilidad'] as const;
}

// Invalida días y horarios disponibles de TODAS las barberías (RN-08, D-112): una cita del cliente
// en una barbería cambia los cruces propios al reservar o reprogramar en cualquier otra. También los
// próximos turnos de los barberos (D-123): salen del mismo cálculo y cambian con cada cita.
export function invalidarDisponibilidadTodasBarberias(clienteConsultas: QueryClient) {
  return clienteConsultas.invalidateQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === CLAVE_BARBERIAS[0] &&
      (queryKey[2] === 'disponibilidad' || queryKey[2] === 'proximos-turnos'),
  });
}

// null: aún falta lo necesario para consultar (servicio validado, zona de la barbería o fecha).
export function useDiasDisponibles(barberiaId: string, consulta: ConsultaDiasDisponibles | null) {
  return useQuery({
    queryKey: [...claveDisponibilidad(barberiaId), 'dias', consulta],
    queryFn: () => listarDiasDisponibles(barberiaId, consulta as ConsultaDiasDisponibles),
    enabled: consulta !== null,
  });
}

export function useDisponibilidad(
  barberiaId: string,
  consulta: ConsultaDisponibilidad | null,
  // Cuando un botón espera la respuesta, sin reintentos.
  { reintentar = true }: { reintentar?: boolean } = {},
) {
  return useQuery({
    queryKey: [...claveDisponibilidad(barberiaId), 'horarios', consulta],
    queryFn: () => obtenerDisponibilidad(barberiaId, consulta as ConsultaDisponibilidad),
    enabled: consulta !== null,
    ...(reintentar ? {} : { retry: false }),
  });
}

// Una consulta por barbero (D-141, «Cambiar de barbero»), con la misma clave que las demás.
export function useDisponibilidadDeBarberos(
  barberiaId: string,
  consultas: readonly ConsultaDisponibilidad[],
) {
  return useQueries({
    queries: consultas.map((consulta) => ({
      queryKey: [...claveDisponibilidad(barberiaId), 'horarios', consulta],
      queryFn: () => obtenerDisponibilidad(barberiaId, consulta),
    })),
  });
}

export type ResultadoValidacionHora = 'libre' | 'no-disponible' | 'error';

// Valida si una hora previamente elegida sigue libre y sin cruce propio (D-112, T10.132).
// Comparte la misma clave que useDisponibilidad para que Fecha y hora aproveche los datos sin
// volver a consultar. Si falla la red o el servidor, devuelve 'error' para no mostrar un aviso
// falso de hora ocupada.
export async function validarHoraDisponible(
  clienteConsultas: QueryClient,
  barberiaId: string,
  consulta: ConsultaDisponibilidad,
  iniciaEn: string,
  // Vuelve a leer: ni la respuesta guardada ni la lectura que esté en curso.
  { releer = false }: { releer?: boolean } = {},
): Promise<ResultadoValidacionHora> {
  const queryKey = [...claveDisponibilidad(barberiaId), 'horarios', consulta];
  try {
    // Sin cancelarla, se uniría a ella con sus reintentos y su pausa sin red.
    if (releer) await clienteConsultas.cancelQueries({ queryKey, exact: true });
    const respuesta = await clienteConsultas.fetchQuery({
      queryKey,
      queryFn: () => obtenerDisponibilidad(barberiaId, consulta),
      // D-140: un botón espera esta respuesta: sin reintento ni pausa por falta de red.
      retry: false,
      networkMode: 'always',
      ...(releer ? { staleTime: 0 } : {}),
    });
    const sigueLibre = respuesta.horarios.some(
      (horario) => horario.iniciaEn === iniciaEn && !horario.cruzaConTuCita,
    );
    return sigueLibre ? 'libre' : 'no-disponible';
  } catch {
    return 'error';
  }
}
