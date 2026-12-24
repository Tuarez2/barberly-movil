// Asesor de estilo (asesor.md, Contratos; T5.2, T5.4, T5.7, T5.12; IA-01 a IA-10, D-48 a D-50).
// - PUT /usuarios/yo/consentimiento-ia: dar o retirar consentimiento (RN-28).
// - GET /asesor-estilo/cortes-disponibles: si hay algún corte que recomendar sin barbería (D-131).
// - POST /asesor-estilo: asesor de la app sin barbería (cortes que alguna barbería ofrece, D-131).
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
  type FotosDelAsesor,
  guardarFotoAsesor,
} from '@/asesor/foto-asesor';

import type { Coordenadas } from '@/utilidades/ubicacion';

import { redondearCoordenada } from './barberias';
import { CLAVE_PERFIL } from './claves-sesion';
import { asegurarTokenVigente, ErrorApi, pedir } from './cliente';
import { crearFormularioFotos, crearFormularioImagen } from './subida-archivo';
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

// D-76, D-133: cada foto se vuelve a codificar a JPEG. La imagen nueva se arma desde los píxeles,
// así que no lleva los metadatos del original (EXIF, ubicación GPS, cámara). Nunca se agranda.
export const ANCHO_FOTO_ASESOR = 1024;
const INTENTOS_ASESOR = [
  { ancho: ANCHO_FOTO_ASESOR, calidad: 0.9 },
  { ancho: ANCHO_FOTO_ASESOR, calidad: 0.8 },
  { ancho: 768, calidad: 0.7 },
] as const;
// Las demás fotos que pasan por aquí (referencia de la cita).
const INTENTOS_COMPRESION = [
  { ancho: 768, calidad: 0.8 },
  { ancho: 768, calidad: 0.6 },
  { ancho: 640, calidad: 0.5 },
] as const;

// D-76: las poses del análisis, en el orden de la captura guiada; solo frente es obligatoria.
export const POSES_ASESOR = ['frente', 'perfil', 'nuca'] as const;
export type PoseAsesor = (typeof POSES_ASESOR)[number];
export type FotosAsesor = { frente: string } & Partial<Record<'perfil' | 'nuca', string>>;

interface FotosComprimidas {
  formulario: FormData;
  // D-131: lo que se guarda en memoria para Pruébatelo, como URI data: (frente y, si se tomó, perfil).
  memoria: FotosDelAsesor | null;
  // Copia comprimida de frente, para marcar los puntos del rostro (D-129).
  frente: string;
}

// D-129: un intento cancelado o vencido deja de estar vigente y nada de lo suyo se usa.
export interface ControlIntento {
  readonly senal: AbortSignal;
  vigente: () => boolean;
}

export interface EnvioAnalisis {
  fotos: FotosAsesor;
  intento: ControlIntento;
  // Se llama con la copia comprimida de frente cuando el envío ya salió.
  alEnviar?: (frente: string) => void;
}

export class IntentoDescartado extends Error {
  constructor() {
    super('El intento de analisis se cancelo o vencio');
    this.name = 'IntentoDescartado';
  }
}

function exigirVigente(intento: ControlIntento): void {
  if (!intento.vigente()) throw new IntentoDescartado();
}

// Comprime cada foto y arma el multipart con un campo por pose. Las copias comprimidas quedan en
// `temporales`, que el llamador borra en finally; las originales son de quien lanza el analisis
// (RN-27, D-129).
async function prepararFotos(
  fotos: FotosAsesor,
  temporales: string[],
  intento: ControlIntento,
): Promise<FotosComprimidas> {
  const partes: { campo: string; uri: string; nombreArchivo: string }[] = [];
  const enMemoria: Partial<Record<PoseAsesor, string>> = {};
  for (const pose of POSES_ASESOR) {
    const uri = fotos[pose];
    if (!uri) continue;
    exigirVigente(intento);
    // RN-IA-B: solo las fotos de Pruébatelo se piden en base64 (la de la nuca no queda en memoria).
    const comprimida = await comprimirFoto(uri, temporales, pose !== 'nuca', INTENTOS_ASESOR);
    if (comprimida.base64) enMemoria[pose] = `data:image/jpeg;base64,${comprimida.base64}`;
    partes.push({ campo: pose, uri: comprimida.uri, nombreArchivo: `${pose}.jpg` });
  }
  const frente = partes.find((parte) => parte.campo === 'frente')?.uri;
  if (!frente) throw new ErrorFoto();
  const memoria = enMemoria.frente
    ? { frente: enMemoria.frente, perfil: enMemoria.perfil ?? null }
    : null;
  return { formulario: crearFormularioFotos(partes), memoria, frente };
}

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

// `conBase64`: solo las fotos que se guardan para Pruébatelo necesitan su copia en base64 (RN-IA-B).
export async function comprimirFoto(
  uri: string,
  temporales: string[],
  conBase64 = true,
  intentos: readonly { ancho: number; calidad: number }[] = INTENTOS_COMPRESION,
): Promise<FotoComprimida> {
  const lectura = ImageManipulator.manipulate(uri);
  const original = await lectura.renderAsync();
  try {
    for (const intento of intentos) {
      const contexto = ImageManipulator.manipulate(original);
      if (original.width > intento.ancho) contexto.resize({ width: intento.ancho });
      const imagen = await contexto.renderAsync();
      try {
        const resultado = await imagen.saveAsync({
          format: SaveFormat.JPEG,
          compress: intento.calidad,
          base64: conBase64,
        });
        temporales.push(resultado.uri);
        const tamano = new File(resultado.uri).size;
        if (tamano > 0 && tamano < LIMITE_FOTO) {
          // Solo desarrollo y solo números: para comprobar en el teléfono cuánto pesa (RN-27).
          if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.log(`[asesor] Foto comprimida: ${Math.round(tamano / 1024)} KB`);
          }
          return { uri: resultado.uri, base64: resultado.base64 };
        }
      } finally {
        imagen.release();
        contexto.release();
      }
    }
    throw new ErrorFoto();
  } finally {
    original.release();
    lectura.release();
  }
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

// Flujo desde barbería: POST /barberias/:id/asesor-estilo con frente, perfil y nuca (D-76).
export async function consultarEstilo(
  barberiaId: string,
  formulario: FormData,
  senal?: AbortSignal,
  alEnviar?: () => void,
): Promise<DatosConsultaEstilo> {
  await asegurarTokenVigente();
  // D-129: cancelado durante la renovación del token, no se envía nada.
  if (senal?.aborted) throw new IntentoDescartado();
  const { datos } = await pedir<DatosConsultaEstilo>(
    `/barberias/${encodeURIComponent(barberiaId)}/asesor-estilo`,
    {
      metodo: 'POST',
      cuerpo: formulario,
      autenticado: true,
      ...(senal ? { senal } : {}),
      ...(alEnviar ? { alEnviar } : {}),
    },
  );
  return datos;
}

// Flujo directo de la app (D-48, D-49, D-76): POST /asesor-estilo con frente, perfil y nuca.
export async function consultarEstiloApp(
  formulario: FormData,
  senal?: AbortSignal,
  alEnviar?: () => void,
): Promise<DatosConsultaEstiloApp> {
  await asegurarTokenVigente();
  if (senal?.aborted) throw new IntentoDescartado();
  const { datos } = await pedir<DatosConsultaEstiloApp>('/asesor-estilo', {
    metodo: 'POST',
    cuerpo: formulario,
    autenticado: true,
    ...(senal ? { senal } : {}),
    ...(alEnviar ? { alEnviar } : {}),
  });
  return datos;
}

export const claveResultadoAsesor = (barberiaId: string) =>
  ['asesor', 'resultado', barberiaId] as const;

export const claveResultadoAsesorApp = ['asesor', 'resultado', 'app'] as const;

// D-102: el contador visible es el de simulaciones del mes (pruebasIaRestantes). El analisis solo
// tiene un tope diario antiabuso que no se muestra.
function useActualizarContadorIa() {
  const clienteConsultas = useQueryClient();
  return (pruebasIaRestantes: number, renuevaEn: string) =>
    clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (perfil) =>
      perfil ? { ...perfil, pruebasIaRestantes, renuevaEn } : perfil,
    );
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
    mutationFn: async ({ fotos, intento, alEnviar }: EnvioAnalisis) => {
      descartarFotoAsesor();
      const temporales: string[] = [];
      try {
        const { formulario, memoria, frente } = await prepararFotos(fotos, temporales, intento);
        exigirVigente(intento);
        const datos = await consultarEstilo(barberiaId, formulario, intento.senal, () =>
          alEnviar?.(frente),
        );
        // D-129: la respuesta de un intento cancelado o vencido no guarda ni muestra nada.
        exigirVigente(intento);
        if (montado.current && datos.pruebateloDisponible && !datos.sinCoincidencias && memoria) {
          guardarFotoAsesor(barberiaId, memoria.frente, memoria.perfil);
        }
        clienteConsultas.setQueryData(claveResultadoAsesor(barberiaId), datos);
        return datos;
      } finally {
        borrarTemporales(temporales);
      }
    },
    onSuccess: (datos, { intento }) => {
      if (!intento.vigente()) return;
      clienteConsultas.setQueryData(claveResultadoAsesor(barberiaId), datos);
      actualizarContador(datos.pruebasRestantes, datos.renuevaEn);
    },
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
    mutationFn: async ({ fotos, intento, alEnviar }: EnvioAnalisis) => {
      descartarFotoAsesor();
      const temporales: string[] = [];
      try {
        const { formulario, memoria, frente } = await prepararFotos(fotos, temporales, intento);
        exigirVigente(intento);
        const datos = await consultarEstiloApp(formulario, intento.senal, () => alEnviar?.(frente));
        // D-129: la respuesta de un intento cancelado o vencido no guarda ni muestra nada.
        exigirVigente(intento);
        if (montado.current && datos.pruebateloDisponible && !datos.sinCoincidencias && memoria) {
          guardarFotoAsesor(AMBITO_ASESOR_APP, memoria.frente, memoria.perfil);
        }
        clienteConsultas.setQueryData(claveResultadoAsesorApp, datos);
        return datos;
      } finally {
        borrarTemporales(temporales);
      }
    },
    onSuccess: (datos, { intento }) => {
      if (!intento.vigente()) return;
      clienteConsultas.setQueryData(claveResultadoAsesorApp, datos);
      actualizarContador(datos.pruebasRestantes, datos.renuevaEn);
    },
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

export const CLAVE_CORTES_DISPONIBLES = ['asesor', 'cortes-disponibles'] as const;
// Se pregunta antes del consentimiento y de la cámara: si tarda, se deja entrar.
export const ESPERA_CORTES_MS = 4000;

async function hayCortesDisponibles(): Promise<boolean> {
  const control = new AbortController();
  let espera: ReturnType<typeof setTimeout> | undefined;
  // El límite cubre toda la espera, también la renovación del token antes de la petición.
  const vencido = new Promise<never>((_, rechazar) => {
    espera = setTimeout(() => {
      control.abort();
      rechazar(new Error('Tiempo agotado'));
    }, ESPERA_CORTES_MS);
  });
  try {
    const { datos } = await Promise.race([
      pedir<{ hayCortes: boolean }>('/asesor-estilo/cortes-disponibles', {
        autenticado: true,
        senal: control.signal,
      }),
      vencido,
    ]);
    return datos.hayCortes !== false;
  } finally {
    clearTimeout(espera);
  }
}

// D-131: se pregunta cada vez que se entra al asesor sin barbería. Si no se puede leer, no hay dato y
// se deja entrar (la API responde SIN_CORTES_DISPONIBLES sin descontar).
export function useCortesDisponibles(activo: boolean) {
  return useQuery({
    queryKey: CLAVE_CORTES_DISPONIBLES,
    queryFn: hayCortesDisponibles,
    enabled: activo,
    staleTime: 0,
    retry: false,
  });
}

// "Dónde hacértelo" (D-48, D-49): GET /asesor-estilo/barberias?estilo=&pagina=&limite=.
export async function listarBarberiasPorEstilo(
  estilo: CodigoEstiloCorte,
  pagina = 1,
  limite = LIMITE_BARBERIAS_ESTILO,
  coordenadas: Coordenadas | null = null,
): Promise<RespuestaBarberiasPorEstilo> {
  const parametros = new URLSearchParams({
    estilo,
    pagina: String(pagina),
    limite: String(limite),
  });
  // D-135, RN-BUS-A: juntas, redondeadas a 3 decimales y solo en la consulta.
  if (coordenadas) {
    parametros.set('lat', String(redondearCoordenada(coordenadas.lat)));
    parametros.set('lng', String(redondearCoordenada(coordenadas.lng)));
  }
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

export function useBarberiasPorEstilo(
  estilo: CodigoEstiloCorte | null,
  coordenadas: Coordenadas | null = null,
  habilitada = true,
) {
  return useInfiniteQuery({
    // Las coordenadas viven solo en la caché en memoria: esta clave no se guarda en el teléfono.
    queryKey: ['asesor', 'barberias', estilo, coordenadas],
    enabled: habilitada && estilo !== null,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listarBarberiasPorEstilo(
        estilo as CodigoEstiloCorte,
        Number(pageParam),
        LIMITE_BARBERIAS_ESTILO,
        coordenadas,
      ),
    // Al llegar la ubicación se sigue viendo la lista anterior hasta que llega la ordenada.
    placeholderData: (anterior, consultaAnterior) =>
      consultaAnterior?.queryKey[2] === estilo ? anterior : undefined,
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
  senal?: AbortSignal,
): Promise<DatosPruebatelo> {
  await asegurarTokenVigente();
  const formulario = crearFormularioImagen(foto, 'rostro.jpg', { estilo });
  const { datos } = await pedir<DatosPruebatelo>('/asesor-estilo/pruebatelo', {
    metodo: 'POST',
    cuerpo: formulario,
    autenticado: true,
    ...(senal ? { senal } : {}),
  });
  return datos;
}

export interface SolicitudPruebatelo {
  clave: string;
  estilo: CodigoEstiloCorte;
  // D-102: la simulacion automatica se cancela si el cliente sale antes de que termine.
  senal?: AbortSignal;
}

// La foto se lee de la memoria al enviar, así la mutación nunca la guarda. gcTime 0 y la pantalla
// llama a reset() al recibir la imagen (RN-27, RN-IA-B).
export function useGenerarPruebatelo(ambito: string) {
  const actualizarContador = useActualizarContadorIa();
  return useMutation({
    gcTime: 0,
    mutationFn: ({ estilo, senal }: SolicitudPruebatelo) => {
      const foto = fotoAsesor(ambito, estilo);
      if (!foto) return Promise.reject(new ErrorFoto());
      return generarPruebatelo(estilo, foto, senal);
    },
    // El contador de la camara y del perfil sigue a cada simulacion, manual o automatica.
    onSuccess: (datos) => actualizarContador(datos.pruebasRestantes, datos.renuevaEn),
    onError: (error) => {
      if (!(error instanceof ErrorApi) || error.codigo !== 'LIMITE_IA_ALCANZADO') return;
      const detalles = error.detalles as { renuevaEn?: unknown } | undefined;
      if (typeof detalles?.renuevaEn === 'string') actualizarContador(0, detalles.renuevaEn);
    },
  });
}
