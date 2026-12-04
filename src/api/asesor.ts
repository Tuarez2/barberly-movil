// Asesor de estilo (asesor.md, Contratos; T5.2, T5.4, T5.7, T5.12; IA-01 a IA-10, D-48 a D-50).
// - PUT /usuarios/yo/consentimiento-ia: dar o retirar consentimiento (RN-28).
// - POST /asesor-estilo: asesor de la app sin barbería (estilos fijos de ESTILOS_CORTE, D-48/D-49).
// - GET /asesor-estilo/barberias: "Dónde hacértelo" por estilo, paginado (D-48/D-49).
// - POST /barberias/:id/asesor-estilo: asesor desde una barbería (catálogo de esa barbería).
// - POST /asesor-estilo/pruebatelo: único endpoint de Pruébatelo por estilo (D-50).
// Antes de construir y subir cualquier FormData, llama a asegurarTokenVigente() (< 60 s → renueva).
import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useRef } from 'react';

import {
  AMBITO_ASESOR_APP,
  descartarFotoAsesor,
  fotoAsesor,
  guardarFotoAsesor,
} from '@/asesor/foto-asesor';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { asegurarTokenVigente, ErrorApi, pedir } from './cliente';
import type {
  BarberiaPorEstilo,
  CodigoEstiloCorte,
  DatosConsultaEstilo,
  DatosConsultaEstiloApp,
  DatosPruebatelo,
  EstiloRecomendado,
  PerfilUsuario,
  RasgosConsultaEstilo,
  RecomendacionEstilo,
  RecomendacionEstiloApp,
  RespuestaBarberiasPorEstilo,
} from './contrato';

export interface DatosConsentimientoIa {
  consentimientoIaEn: string | null;
}

export async function cambiarConsentimientoIa(
  consentimiento: boolean,
): Promise<DatosConsentimientoIa> {
  const { datos } = await pedir<DatosConsentimientoIa>('/usuarios/yo/consentimiento-ia', {
    metodo: 'PUT',
    cuerpo: { consentimiento },
    autenticado: true,
  });
  return datos;
}

export function useCambiarConsentimientoIa() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: cambiarConsentimientoIa,
    onSuccess: async ({ consentimientoIaEn }) => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (perfil) =>
        perfil ? { ...perfil, consentimientoIaEn } : perfil,
      );
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
  });
}

export type {
  BarberiaPorEstilo,
  CodigoEstiloCorte,
  DatosConsultaEstilo,
  DatosConsultaEstiloApp,
  DatosPruebatelo,
  EstiloRecomendado,
  RasgosConsultaEstilo,
  RecomendacionEstilo,
  RecomendacionEstiloApp,
  RespuestaBarberiasPorEstilo,
};

// SEG-14: la API acepta JPEG o PNG de hasta 5 MB. La app envía siempre JPEG por debajo del límite.
export const LIMITE_FOTO = 5 * 1024 * 1024;
export const LIMITE_BARBERIAS_ESTILO = 10;

const INTENTOS_COMPRESION = [
  { ancho: 1280, calidad: 0.8 },
  { ancho: 960, calidad: 0.6 },
  { ancho: 720, calidad: 0.5 },
] as const;

export class ErrorFoto extends Error {
  constructor() {
    super('No se pudo preparar la foto');
    this.name = 'ErrorFoto';
  }
}

export interface FotoComprimida {
  uri: string;
  base64: string | undefined;
}

export async function comprimirFoto(uri: string, temporales: string[]): Promise<FotoComprimida> {
  for (const intento of INTENTOS_COMPRESION) {
    const contexto = ImageManipulator.manipulate(uri).resize({ width: intento.ancho });
    const imagen = await contexto.renderAsync();
    try {
      const resultado = await imagen.saveAsync({
        format: SaveFormat.JPEG,
        compress: intento.calidad,
        base64: true,
      });
      temporales.push(resultado.uri);
      const tamano = new File(resultado.uri).size;
      if (tamano > 0 && tamano < LIMITE_FOTO)
        return { uri: resultado.uri, base64: resultado.base64 };
    } finally {
      imagen.release();
      contexto.release();
    }
  }
  throw new ErrorFoto();
}

export function borrarTemporales(uris: readonly string[]): void {
  const cache = Paths.cache.uri;
  for (const uri of uris) {
    if (!uri.startsWith(cache)) continue;
    try {
      const archivo = new File(uri);
      if (archivo.exists) archivo.delete();
    } catch {
      // Sin registro: ni la ruta ni la foto van a los logs (RN-27, SEG-13).
    }
  }
}

function crearFormularioFoto(uriFoto: string): FormData {
  const formulario = new FormData();
  formulario.append('imagen', {
    uri: uriFoto,
    name: 'rostro.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  return formulario;
}

// Flujo desde barbería: POST /barberias/:id/asesor-estilo.
export async function consultarEstilo(
  barberiaId: string,
  uriFoto: string,
): Promise<DatosConsultaEstilo> {
  await asegurarTokenVigente();
  const formulario = crearFormularioFoto(uriFoto);
  const { datos } = await pedir<DatosConsultaEstilo>(
    `/barberias/${encodeURIComponent(barberiaId)}/asesor-estilo`,
    { metodo: 'POST', cuerpo: formulario, autenticado: true },
  );
  return datos;
}

// Flujo directo de la app (D-48, D-49): POST /asesor-estilo.
export async function consultarEstiloApp(uriFoto: string): Promise<DatosConsultaEstiloApp> {
  await asegurarTokenVigente();
  const formulario = crearFormularioFoto(uriFoto);
  const { datos } = await pedir<DatosConsultaEstiloApp>('/asesor-estilo', {
    metodo: 'POST',
    cuerpo: formulario,
    autenticado: true,
  });
  return datos;
}

export const claveResultadoAsesor = (barberiaId: string) =>
  ['asesor', 'resultado', barberiaId] as const;

export const claveResultadoAsesorApp = ['asesor', 'resultado', 'app'] as const;

function useActualizarContadorIa() {
  const clienteConsultas = useQueryClient();
  return (consultasIaRestantes: number, renuevaEn: string) =>
    clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (perfil) =>
      perfil ? { ...perfil, consultasIaRestantes, renuevaEn } : perfil,
    );
}

function aplicarErrorLimite(
  error: unknown,
  actualizarContador: (restantes: number, renuevaEn: string) => void,
) {
  if (!(error instanceof ErrorApi) || error.codigo !== 'LIMITE_IA_ALCANZADO') return;
  const detalles = error.detalles as { renuevaEn?: unknown } | undefined;
  if (typeof detalles?.renuevaEn === 'string') actualizarContador(0, detalles.renuevaEn);
}

export function useConsultarEstilo(barberiaId: string) {
  const clienteConsultas = useQueryClient();
  const actualizarContador = useActualizarContadorIa();
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  return useMutation({
    gcTime: 0,
    mutationFn: async (uriOriginal: string) => {
      descartarFotoAsesor();
      const temporales = [uriOriginal];
      try {
        const comprimida = await comprimirFoto(uriOriginal, temporales);
        const datos = await consultarEstilo(barberiaId, comprimida.uri);
        if (
          montado.current &&
          datos.pruebateloDisponible &&
          !datos.sinCoincidencias &&
          comprimida.base64
        ) {
          guardarFotoAsesor(barberiaId, `data:image/jpeg;base64,${comprimida.base64}`);
        }
        clienteConsultas.setQueryData(claveResultadoAsesor(barberiaId), datos);
        return datos;
      } finally {
        borrarTemporales(temporales);
      }
    },
    onSuccess: (datos) => {
      clienteConsultas.setQueryData(claveResultadoAsesor(barberiaId), datos);
      actualizarContador(datos.consultasRestantes, datos.renuevaEn);
    },
    onError: (error) => aplicarErrorLimite(error, actualizarContador),
  });
}

export function useConsultarEstiloApp() {
  const clienteConsultas = useQueryClient();
  const actualizarContador = useActualizarContadorIa();
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  return useMutation({
    gcTime: 0,
    mutationFn: async (uriOriginal: string) => {
      descartarFotoAsesor();
      const temporales = [uriOriginal];
      try {
        const comprimida = await comprimirFoto(uriOriginal, temporales);
        const datos = await consultarEstiloApp(comprimida.uri);
        if (
          montado.current &&
          datos.pruebateloDisponible &&
          !datos.sinCoincidencias &&
          comprimida.base64
        ) {
          guardarFotoAsesor(AMBITO_ASESOR_APP, `data:image/jpeg;base64,${comprimida.base64}`);
        }
        clienteConsultas.setQueryData(claveResultadoAsesorApp, datos);
        return datos;
      } finally {
        borrarTemporales(temporales);
      }
    },
    onSuccess: (datos) => {
      clienteConsultas.setQueryData(claveResultadoAsesorApp, datos);
      actualizarContador(datos.consultasRestantes, datos.renuevaEn);
    },
    onError: (error) => aplicarErrorLimite(error, actualizarContador),
  });
}

export function useResultadoAsesor(barberiaId: string) {
  return useQuery<DatosConsultaEstilo>({
    queryKey: claveResultadoAsesor(barberiaId),
    queryFn: skipToken,
    staleTime: Infinity,
  });
}

export function useResultadoAsesorApp() {
  return useQuery<DatosConsultaEstiloApp>({
    queryKey: claveResultadoAsesorApp,
    queryFn: skipToken,
    staleTime: Infinity,
  });
}

// "Dónde hacértelo" (D-48, D-49): GET /asesor-estilo/barberias?estilo=&pagina=&limite=.
export async function listarBarberiasPorEstilo(
  estilo: CodigoEstiloCorte,
  pagina = 1,
  limite = LIMITE_BARBERIAS_ESTILO,
): Promise<RespuestaBarberiasPorEstilo> {
  const parametros = new URLSearchParams({
    estilo,
    pagina: String(pagina),
    limite: String(limite),
  });
  const respuesta = await pedir<BarberiaPorEstilo[]>(
    `/asesor-estilo/barberias?${parametros.toString()}`,
    { autenticado: true },
  );
  return {
    datos: respuesta.datos,
    meta: (respuesta.meta as RespuestaBarberiasPorEstilo['meta']) ?? {
      pagina,
      limite,
      total: respuesta.datos.length,
    },
  };
}

export function useBarberiasPorEstilo(estilo: CodigoEstiloCorte | null) {
  return useInfiniteQuery<RespuestaBarberiasPorEstilo>({
    queryKey: ['asesor', 'barberias', estilo],
    enabled: estilo !== null,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listarBarberiasPorEstilo(estilo as CodigoEstiloCorte, Number(pageParam)),
    getNextPageParam: (ultima) =>
      ultima.meta.pagina * ultima.meta.limite < ultima.meta.total
        ? ultima.meta.pagina + 1
        : undefined,
  });
}

// Pruébatelo (asesor.md, Contratos; IA-10, D-36, D-50): único endpoint POST /asesor-estilo/pruebatelo.
export async function generarPruebatelo(
  estilo: CodigoEstiloCorte,
  foto: string,
): Promise<DatosPruebatelo> {
  await asegurarTokenVigente();
  const formulario = crearFormularioFoto(foto);
  formulario.append('estilo', estilo);
  const { datos } = await pedir<DatosPruebatelo>('/asesor-estilo/pruebatelo', {
    metodo: 'POST',
    cuerpo: formulario,
    autenticado: true,
  });
  return datos;
}

export interface SolicitudPruebatelo {
  clave: string;
  estilo: CodigoEstiloCorte;
}

// La foto se lee de la memoria al enviar, así la mutación nunca la guarda. gcTime 0 y la pantalla
// llama a reset() al recibir la imagen (RN-27, RN-IA-B).
export function useGenerarPruebatelo(ambito: string) {
  return useMutation({
    gcTime: 0,
    mutationFn: ({ estilo }: SolicitudPruebatelo) => {
      const foto = fotoAsesor(ambito);
      if (!foto) return Promise.reject(new ErrorFoto());
      return generarPruebatelo(estilo, foto);
    },
  });
}
