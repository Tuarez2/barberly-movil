// Registrar cita del barbero (T9.9; RES-16, ADM-09, D-66, D-67, RN-PNL-C). GET
// /barberias/:id/clientes?telefono busca un cliente con cuenta que ya tuvo citas aquí (si no,
// responde [] y se pide el nombre); POST /barberias/:id/citas crea la cita CONFIRMADA con una
// claveIdempotencia por intento (D2): los reintentos del mismo envío la reutilizan.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { claveBarberia } from './barberias';
import { ErrorApi, pedir } from './cliente';
import {
  type Cita,
  type EntradaRegistrarCita,
  esquemaConsultaClientes,
  type RespuestaClientes,
} from './contrato';

export type ClienteEncontrado = RespuestaClientes['datos'][number];

function rutaBarberia(barberiaId: string): string {
  return `/barberias/${encodeURIComponent(barberiaId)}`;
}

// "09XXXXXXXX" o "+593XXXXXXXXX" → "+593XXXXXXXXX"; null si no es un teléfono de Ecuador.
export function telefonoEcuador(texto: string): string | null {
  const resultado = esquemaConsultaClientes.safeParse({ telefono: texto });
  return resultado.success ? resultado.data.telefono : null;
}

export async function buscarClientePorTelefono(
  barberiaId: string,
  telefono: string,
): Promise<ClienteEncontrado | null> {
  const { datos } = await pedir<ClienteEncontrado[]>(
    `${rutaBarberia(barberiaId)}/clientes?telefono=${encodeURIComponent(telefono)}`,
    { autenticado: true },
  );
  return datos[0] ?? null;
}

// `telefono` null = aún no es válido: no se consulta. El teléfono vive solo en la caché en memoria.
export function useClientePorTelefono(barberiaId: string, telefono: string | null) {
  return useQuery({
    queryKey: [...claveBarberia(barberiaId), 'clientes', telefono],
    queryFn: () => buscarClientePorTelefono(barberiaId, telefono as string),
    enabled: telefono !== null,
  });
}

// Sin límite, un POST colgado dejaría el envío «en curso» para siempre. Al vencer se aborta y el
// Resumen lo trata como un envío dudoso: se reintenta con la misma clave (D2).
export const TIEMPO_MAXIMO_REGISTRO_MS = 20_000;

export async function registrarCita(
  barberiaId: string,
  entrada: EntradaRegistrarCita,
): Promise<Cita> {
  const control = new AbortController();
  // `pedir` puede esperar a la renovación del token, que no lleva esta señal: se compite contra el
  // vencimiento para que la mutación siempre termine y el envío no quede «en curso» para siempre.
  const vencido = new Promise<never>((_, rechazar) => {
    control.signal.addEventListener('abort', () =>
      rechazar(Object.assign(new Error('Tiempo agotado'), { name: 'AbortError' })),
    );
  });
  const temporizador = setTimeout(() => control.abort(), TIEMPO_MAXIMO_REGISTRO_MS);
  try {
    const { datos } = await Promise.race([
      pedir<Cita>(`${rutaBarberia(barberiaId)}/citas`, {
        metodo: 'POST',
        cuerpo: entrada,
        autenticado: true,
        senal: control.signal,
      }),
      vencido,
    ]);
    return datos;
  } finally {
    clearTimeout(temporizador);
  }
}

export function useRegistrarCita(barberiaId: string) {
  const clienteConsultas = useQueryClient();
  const invalidar = () => {
    void clienteConsultas.invalidateQueries({
      queryKey: [...claveBarberia(barberiaId), 'agenda'],
    });
    void clienteConsultas.invalidateQueries({
      queryKey: [...claveBarberia(barberiaId), 'disponibilidad'],
    });
  };
  return useMutation({
    mutationFn: (entrada: EntradaRegistrarCita) => registrarCita(barberiaId, entrada),
    onSuccess: invalidar,
    // Un rechazo de horario deja la disponibilidad guardada desactualizada.
    onError: (error) => {
      if (error instanceof ErrorApi) invalidar();
    },
  });
}

// Una claveIdempotencia por intento de registro: se reutiliza mientras los datos no cambien (también
// en el reintento tras un error de red) y se renueva al cambiarlos.
export interface ClaveIntento {
  firma: string;
  clave: string;
}

export function claveDelIntento(
  anterior: ClaveIntento | null,
  entrada: Omit<EntradaRegistrarCita, 'claveIdempotencia'>,
  generar: () => string,
): ClaveIntento {
  const firma = JSON.stringify(entrada, Object.keys(entrada).sort());
  return anterior && anterior.firma === firma ? anterior : { firma, clave: generar() };
}
