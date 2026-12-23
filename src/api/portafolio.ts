// Portafolio por barbero (E4D.F, D-74).
// Reglas:
// - Las claves empiezan en 'portafolio', nunca en 'barberias', y quedan fuera de la cache sin
//   conexion de D-73 (esClavePersistible las rechaza).
// - Las imagenes son publicas (`expo-image` con `cachePolicy="disk"`).
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';

import { claveBarberia, claveBarberos, claveServicios } from './barberias';
import { asegurarTokenVigente, pedir } from './cliente';
import {
  ESTILOS_CORTE,
  LIMITE_PORTAFOLIO_DEFECTO,
  MAXIMO_FOTOS_PORTAFOLIO,
  type AnalisisFotoPortafolio,
  type CodigoEstiloCorte,
  type EntradaEditarFotoPortafolio,
  type EntradaEliminarFotosPortafolio,
  type FotoPortafolio,
  type RespuestaPortafolio,
} from './contrato';
import { crearFormularioImagen } from './subida-archivo';

export function clavePortafolioRaiz(barberiaId: string, perfilId: string) {
  return ['portafolio', barberiaId, perfilId] as const;
}

export function clavePortafolio(
  barberiaId: string,
  perfilId: string,
  estilo?: CodigoEstiloCorte,
  limite = LIMITE_PORTAFOLIO_DEFECTO,
) {
  return [
    ...clavePortafolioRaiz(barberiaId, perfilId),
    { estilo: estilo ?? null, limite },
  ] as const;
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
    meta: meta ?? { total: respuesta.datos.length, estilosConFotos: [], siguienteCursor: null },
  };
}

export function usePortafolioBarbero(
  barberiaId: string,
  perfilId: string,
  estilo?: CodigoEstiloCorte,
  habilitado = true,
  limite = LIMITE_PORTAFOLIO_DEFECTO,
) {
  return useInfiniteQuery({
    queryKey: clavePortafolio(barberiaId, perfilId, estilo, limite),
    queryFn: ({ pageParam }) =>
      listarPortafolio(barberiaId, perfilId, {
        estilo,
        cursor: pageParam,
        limite,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (ultima) => ultima.meta.siguienteCursor ?? undefined,
    enabled: habilitado && barberiaId.length > 0 && perfilId.length > 0,
  });
}

function invalidarPortafolio(cliente: QueryClient, barberiaId: string, perfilId: string) {
  return Promise.all([
    cliente.invalidateQueries({ queryKey: clavePortafolioRaiz(barberiaId, perfilId) }),
    cliente.invalidateQueries({ queryKey: claveBarberia(barberiaId), exact: true }),
    cliente.invalidateQueries({ queryKey: claveServicios(barberiaId) }),
    cliente.invalidateQueries({ queryKey: claveBarberos(barberiaId) }),
    cliente.invalidateQueries({ queryKey: ['asesor', 'barberias'] }),
  ]);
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
    onSuccess: () => invalidarPortafolio(clienteConsultas, barberiaId, perfilId),
  });
}

export function useEditarFotoPortafolio(barberiaId: string, perfilId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: async ({
      fotoId,
      cambios,
    }: {
      fotoId: string;
      cambios: EntradaEditarFotoPortafolio;
    }) => {
      const { datos } = await pedir<FotoPortafolio>(
        `/barberias/${encodeURIComponent(barberiaId)}/portafolio/${encodeURIComponent(fotoId)}`,
        { metodo: 'PATCH', autenticado: true, cuerpo: cambios },
      );
      return datos;
    },
    onSuccess: (foto) => {
      clienteConsultas.setQueryData<InfiniteData<RespuestaPortafolio>>(
        clavePortafolio(barberiaId, perfilId, undefined, MAXIMO_FOTOS_PORTAFOLIO),
        (anterior) =>
          anterior && {
            ...anterior,
            pages: anterior.pages.map((pagina) => ({
              ...pagina,
              datos: pagina.datos.map((dato) => (dato.id === foto.id ? foto : dato)),
            })),
          },
      );
      void invalidarPortafolio(clienteConsultas, barberiaId, perfilId);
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

function actualizarPortafolioTrasBorrado(
  clienteConsultas: QueryClient,
  barberiaId: string,
  perfilId: string,
  ids: readonly string[],
) {
  const eliminadas = new Set(ids);
  clienteConsultas.setQueryData<InfiniteData<RespuestaPortafolio>>(
    clavePortafolio(barberiaId, perfilId, undefined, MAXIMO_FOTOS_PORTAFOLIO),
    (anterior) => {
      if (!anterior) return anterior;
      const retiradas = anterior.pages
        .flatMap((pagina) => pagina.datos)
        .filter((foto) => eliminadas.has(foto.id)).length;
      if (retiradas === 0) return anterior;
      return {
        ...anterior,
        pages: anterior.pages.map((pagina) => ({
          datos: pagina.datos.filter((foto) => !eliminadas.has(foto.id)),
          meta: { ...pagina.meta, total: Math.max(0, pagina.meta.total - retiradas) },
        })),
      };
    },
  );
  void invalidarPortafolio(clienteConsultas, barberiaId, perfilId);
}

export function useEliminarFotoPortafolio(barberiaId: string, perfilId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: (fotoId: string) => eliminarFotoPortafolio(barberiaId, fotoId),
    onSuccess: (ignorado, fotoId) =>
      actualizarPortafolioTrasBorrado(clienteConsultas, barberiaId, perfilId, [fotoId]),
  });
}

export function useEliminarFotosPortafolio(barberiaId: string, perfilId: string) {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: async (cuerpo: EntradaEliminarFotosPortafolio) => {
      await pedir<void>(`/barberias/${encodeURIComponent(barberiaId)}/portafolio/eliminar`, {
        metodo: 'POST',
        autenticado: true,
        cuerpo,
      });
    },
    onSuccess: (ignorado, { ids }) =>
      actualizarPortafolioTrasBorrado(clienteConsultas, barberiaId, perfilId, ids),
  });
}
