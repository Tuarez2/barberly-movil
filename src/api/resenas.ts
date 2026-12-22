// Reseñas del cliente y listado público de barberías (E4B.F, T8.16, D-57, RN-RES-A a RN-RES-C).
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { CLAVE_BARBERIAS, claveBarberia, paginaSiguiente } from './barberias';
import { CLAVE_MIS_CITAS, claveCita } from './citas';
import { ErrorApi, pedir } from './cliente';
import {
  LIMITE_RESENAS_DEFECTO,
  type EntradaCrearResena,
  type EntradaEditarResena,
  type MetaResenas,
  type Resena,
  type RespuestaResenas,
} from './contrato';

export function claveResenasBarberia(barberiaId: string) {
  return [...claveBarberia(barberiaId), 'resenas'] as const;
}

// Formato de tarjetas y cabecera: "★ 4.8 (12)" con 1 decimal; sin reseñas, "Nueva" (sin estrellas ni "0.0").
export function formatearPromedioCorto(promedio: string): string {
  const numero = Number(promedio);
  return Number.isFinite(numero) ? numero.toFixed(1) : '0.0';
}

export function resumenCalificacion(
  promedio: string,
  totalResenas: number,
  etiquetaSinResenas = 'Nueva',
): { esNueva: boolean; texto: string; promedioCorto: string | null } {
  if (totalResenas <= 0) {
    return { esNueva: true, texto: etiquetaSinResenas, promedioCorto: null };
  }
  const promedioCorto = formatearPromedioCorto(promedio);
  return { esNueva: false, texto: `★ ${promedioCorto} (${totalResenas})`, promedioCorto };
}

// D-123: calificación del barbero en toda la app. 0 reseñas «Nuevo»; 1 o 2, «1 reseña» o «2 reseñas» sin
// promedio (pocas para promediar); desde 3, estrella con promedio y total. La de la barbería no cambia.
export const MINIMO_RESENAS_PROMEDIO_BARBERO = 3;

export interface CalificacionBarbero {
  esNueva: boolean;
  // Con estrella (desde 3 reseñas): promedio y total; si no, texto atenuado sin promedio.
  conPromedio: boolean;
  // Texto del carrusel y de las listas: «★ 4.8 (12)», «2 reseñas» o «Nuevo».
  texto: string;
  // Solo «4.8 (12)», sin estrella, para filas que dibujan su propio ícono.
  textoSinEstrella: string;
  promedioCorto: string | null;
}

export function resumenCalificacionBarbero(
  promedio: string,
  totalResenas: number,
  etiquetaNuevo = 'Nuevo',
): CalificacionBarbero {
  if (totalResenas <= 0) {
    return {
      esNueva: true,
      conPromedio: false,
      texto: etiquetaNuevo,
      textoSinEstrella: etiquetaNuevo,
      promedioCorto: null,
    };
  }
  if (totalResenas < MINIMO_RESENAS_PROMEDIO_BARBERO) {
    const texto = totalResenas === 1 ? '1 reseña' : `${totalResenas} reseñas`;
    return {
      esNueva: false,
      conPromedio: false,
      texto,
      textoSinEstrella: texto,
      promedioCorto: null,
    };
  }
  const promedioCorto = formatearPromedioCorto(promedio);
  const textoSinEstrella = `${promedioCorto} (${totalResenas})`;
  return {
    esNueva: false,
    conPromedio: true,
    texto: `★ ${textoSinEstrella}`,
    textoSinEstrella,
    promedioCorto,
  };
}

// D-125: con `barberoId` (id del PerfilBarbero) el servidor filtra la lista; el resumen de `meta` sigue
// siendo el de toda la barbería.
export async function listarResenasBarberia(
  barberiaId: string,
  pagina = 1,
  limite = LIMITE_RESENAS_DEFECTO,
  barberoId: string | null = null,
): Promise<RespuestaResenas> {
  const consulta =
    `pagina=${encodeURIComponent(String(pagina))}&limite=${encodeURIComponent(String(limite))}` +
    (barberoId ? `&barberoId=${encodeURIComponent(barberoId)}` : '');
  const respuesta = await pedir<Resena[]>(
    `/barberias/${encodeURIComponent(barberiaId)}/resenas?${consulta}`,
    { autenticado: true },
  );
  const meta: MetaResenas = (respuesta.meta as unknown as MetaResenas | undefined) ?? {
    pagina,
    limite,
    total: respuesta.datos.length,
    promedio: '0.00',
    totalResenas: respuesta.datos.length,
    distribucion: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    porBarbero: [],
  };
  return { datos: respuesta.datos, meta };
}

// Cada filtro de barbero tiene su propia clave (y su propia paginación); sin filtro es la lista completa.
export function useResenasBarberia(
  barberiaId: string,
  habilitado = true,
  barberoId: string | null = null,
) {
  return useInfiniteQuery({
    queryKey: [...claveResenasBarberia(barberiaId), { barberoId }],
    queryFn: ({ pageParam }) =>
      listarResenasBarberia(barberiaId, pageParam, LIMITE_RESENAS_DEFECTO, barberoId),
    initialPageParam: 1,
    getNextPageParam: (ultima) => paginaSiguiente(ultima.meta),
    enabled: habilitado,
  });
}

export async function crearResena(citaId: string, entrada: EntradaCrearResena): Promise<Resena> {
  const { datos } = await pedir<Resena>(`/citas/${encodeURIComponent(citaId)}/resena`, {
    metodo: 'POST',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

export async function editarResena(
  resenaId: string,
  entrada: EntradaEditarResena,
): Promise<Resena> {
  const { datos } = await pedir<Resena>(`/resenas/${encodeURIComponent(resenaId)}`, {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

export async function eliminarResena(resenaId: string): Promise<void> {
  await pedir<undefined>(`/resenas/${encodeURIComponent(resenaId)}`, {
    metodo: 'DELETE',
    autenticado: true,
  });
}

const CODIGOS_REFRESCAR_CITA = new Set([
  'RESENA_YA_EXISTE',
  'PLAZO_RESENA_VENCIDO',
  'PLAZO_EDICION_RESENA_VENCIDO',
  'TRANSICION_INVALIDA',
  'NO_ENCONTRADO',
]);

function useRefrescarTrasResena() {
  const clienteConsultas = useQueryClient();
  return (citaId: string) =>
    Promise.all([
      clienteConsultas.invalidateQueries({ queryKey: claveCita(citaId) }),
      clienteConsultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS }),
      clienteConsultas.invalidateQueries({ queryKey: CLAVE_BARBERIAS }),
    ]);
}

export function useCrearResena() {
  const refrescar = useRefrescarTrasResena();
  return useMutation({
    mutationFn: ({ citaId, entrada }: { citaId: string; entrada: EntradaCrearResena }) =>
      crearResena(citaId, entrada),
    onSuccess: (_resena, { citaId }) => {
      void refrescar(citaId);
    },
    onError: (error, { citaId }) => {
      if (error instanceof ErrorApi && CODIGOS_REFRESCAR_CITA.has(error.codigo)) {
        void refrescar(citaId);
      }
    },
  });
}

export function useEditarResena() {
  const refrescar = useRefrescarTrasResena();
  return useMutation({
    mutationFn: ({
      resenaId,
      entrada,
    }: {
      citaId: string;
      resenaId: string;
      entrada: EntradaEditarResena;
    }) => editarResena(resenaId, entrada),
    onSuccess: (_resena, { citaId }) => {
      void refrescar(citaId);
    },
    onError: (error, { citaId }) => {
      if (error instanceof ErrorApi && CODIGOS_REFRESCAR_CITA.has(error.codigo)) {
        void refrescar(citaId);
      }
    },
  });
}

export function useEliminarResena() {
  const refrescar = useRefrescarTrasResena();
  return useMutation({
    mutationFn: ({ resenaId }: { citaId: string; resenaId: string }) => eliminarResena(resenaId),
    onSuccess: (_vacio, { citaId }) => {
      void refrescar(citaId);
    },
    onError: (error, { citaId }) => {
      if (error instanceof ErrorApi && CODIGOS_REFRESCAR_CITA.has(error.codigo)) {
        void refrescar(citaId);
      }
    },
  });
}
