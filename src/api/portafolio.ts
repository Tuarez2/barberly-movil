// Portafolio por barbero (E4D.F, D-74).
// Reglas:
// - Las claves empiezan en 'portafolio', nunca en 'barberias', y quedan fuera de la cache sin
//   conexion de D-73 (esClavePersistible las rechaza).
// - Las imagenes son publicas (`expo-image` con `cachePolicy="disk"`).
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { claveBarberos } from './barberias';
import { asegurarTokenVigente, pedir } from './cliente';
import {
  ESTILOS_CORTE,
  LIMITE_PORTAFOLIO_DEFECTO,
  type AnalisisFotoPortafolio,
  type CodigoEstiloCorte,
  type FotoPortafolio,
  type RespuestaPortafolio,
} from './contrato';
import { crearFormularioImagen } from './subida-archivo';

export function clavePortafolioRaiz(barberiaId: string, perfilId: string) {
  return ['portafolio', barberiaId, perfilId] as const;
}

export function clavePortafolio(barberiaId: string, perfilId: string, estilo?: CodigoEstiloCorte) {
  return ['portafolio', barberiaId, perfilId, { estilo: estilo ?? null }] as const;
}

export function nombreEstiloCorte(codigo: CodigoEstiloCorte): string {
  return ESTILOS_CORTE.find((item) => item.codigo === codigo)?.nombre ?? codigo;
}

export async function listarPortafolio(
  barberiaId: string,
  perfilId: string,
  opciones: {
    estilo?: CodigoEstiloCorte;
    cursor?: string;
    limite?: number;
  } = {},
): Promise<RespuestaPortafolio> {
  const parametros: [string, string][] = [];
  if (opciones.estilo) parametros.push(['estilo', opciones.estilo]);
  if (opciones.cursor) parametros.push(['cursor', opciones.cursor]);
  parametros.push(['limite', String(opciones.limite ?? LIMITE_PORTAFOLIO_DEFECTO)]);
  const query = parametros.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const respuesta = await pedir<FotoPortafolio[]>(
    `/barberias/${encodeURIComponent(barberiaId)}/barberos/${encodeURIComponent(perfilId)}/portafolio?${query}`,
    { autenticado: true },
  );
  const meta = respuesta.meta as unknown as RespuestaPortafolio['meta'] | undefined;
  return {
    datos: respuesta.datos,
    meta: meta ?? { total: respuesta.datos.length, siguienteCursor: null },
  };
}

export function usePortafolioBarbero(
  barberiaId: string,
  perfilId: string,
  estilo?: CodigoEstiloCorte,
  habilitado = true,
) {
  return useInfiniteQuery({
    queryKey: clavePortafolio(barberiaId, perfilId, estilo),
    queryFn: ({ pageParam }) =>
      listarPortafolio(barberiaId, perfilId, {
        estilo,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (ultima) => ultima.meta.siguienteCursor ?? undefined,
    enabled: habilitado && barberiaId.length > 0 && perfilId.length > 0,
  });
}

export const TIEMPO_MAXIMO_ANALISIS_PORTAFOLIO_MS = 8_000;

// D-77, I1, RN-27: analiza una copia reducida (~768 px, sin metadatos) en memoria antes de subirla.
// Devuelve estilo/descripcion sugeridos (o null con confianza baja) y rostroFrontal. Nunca guarda
// nada ni bloquea el flujo de subida.
export async function analizarFotoPortafolio(
  barberiaId: string,
  perfilId: string,
  uri: string,
  senal?: AbortSignal,
): Promise<AnalisisFotoPortafolio> {
  await asegurarTokenVigente();
  const formulario = crearFormularioImagen(uri, 'analisis.jpg');
  const { datos } = await pedir<AnalisisFotoPortafolio>(
    `/barberias/${encodeURIComponent(barberiaId)}/barberos/${encodeURIComponent(perfilId)}/portafolio/analizar`,
    {
      metodo: 'POST',
      cuerpo: formulario,
      autenticado: true,
      senal,
    },
  );
  return datos;
}

export interface EntradaSubidaFotoPortafolio {
  barberiaId: string;
  perfilId: string;
  uri: string;
  estilo: CodigoEstiloCorte;
  descripcion?: string;
  consentimiento: boolean;
}

// Renueva el token antes de construir el multipart y usa crearFormularioImagen (Expo SDK 58).
export async function subirFotoPortafolio(
  entrada: EntradaSubidaFotoPortafolio,
): Promise<FotoPortafolio> {
  await asegurarTokenVigente();
  const campos: Record<string, string> = {
    estilo: entrada.estilo,
    consentimiento: entrada.consentimiento ? 'true' : 'false',
  };
  const descripcionLimpia = entrada.descripcion?.trim();
  if (descripcionLimpia) campos.descripcion = descripcionLimpia;
  const formulario = crearFormularioImagen(entrada.uri, 'trabajo.jpg', campos);
  const { datos } = await pedir<FotoPortafolio>(
    `/barberias/${encodeURIComponent(entrada.barberiaId)}/barberos/${encodeURIComponent(entrada.perfilId)}/portafolio`,
    {
      metodo: 'POST',
      cuerpo: formulario,
      autenticado: true,
    },
  );
  return datos;
}

export function useSubirFotoPortafolio(barberiaId: string, perfilId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: subirFotoPortafolio,
    gcTime: 0,
    onSuccess: async () => {
      await Promise.all([
        clienteConsultas.invalidateQueries({ queryKey: clavePortafolioRaiz(barberiaId, perfilId) }),
        clienteConsultas.invalidateQueries({ queryKey: claveBarberos(barberiaId) }),
      ]);
    },
  });
}

export async function eliminarFotoPortafolio(barberiaId: string, fotoId: string): Promise<void> {
  await pedir<void>(
    `/barberias/${encodeURIComponent(barberiaId)}/portafolio/${encodeURIComponent(fotoId)}`,
    {
      metodo: 'DELETE',
      autenticado: true,
    },
  );
}

export function useEliminarFotoPortafolio(barberiaId: string, perfilId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: (fotoId: string) => eliminarFotoPortafolio(barberiaId, fotoId),
    onSuccess: async () => {
      await Promise.all([
        clienteConsultas.invalidateQueries({ queryKey: clavePortafolioRaiz(barberiaId, perfilId) }),
        clienteConsultas.invalidateQueries({ queryKey: claveBarberos(barberiaId) }),
      ]);
    },
  });
}
