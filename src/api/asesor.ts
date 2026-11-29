// Asesor de estilo (asesor.md, Contratos; T5.2, IA-01, RN-28, HU-IA-01). PUT
// /usuarios/yo/consentimiento-ia da (true) o retira (false) el consentimiento; el resultado se
// refleja en el perfil de la sesión (GET /usuarios/yo ya trae `consentimientoIaEn`).
// T5.4 (IA-02, IA-03, RN-27, SEG-13, SEG-14): POST /barberias/:id/asesor-estilo con la foto.
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { ErrorApi, pedir } from './cliente';
import type { PerfilUsuario } from './contrato';

// Respuesta de la API (api/src/modulos/asesor/esquemas.ts, DatosConsentimientoIa): fecha ISO 8601
// UTC o null. Se declara aquí hasta que pase al contrato compartido.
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

// Deja la fecha en el perfil al instante (la pantalla cambia sin esperar) y lo vuelve a pedir.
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

// Respuesta de POST /barberias/:id/asesor-estilo (api/src/modulos/asesor/esquemas.ts,
// DatosConsultaEstilo): precio en texto con 2 decimales y fechas ISO 8601 UTC. Se declara aquí
// hasta que pase al contrato compartido.
export interface RasgosConsultaEstilo {
  formaRostro: string;
  tipoCabello: string;
  largoCabello: string;
  notas: string | null;
}

export interface RecomendacionEstilo {
  servicio: {
    id: string;
    nombre: string;
    descripcion: string | null;
    precio: string;
    duracionMinutos: number;
  };
  motivo: string;
  barberos: { id: string; nombreVisible: string; urlFoto: string | null }[];
}

export interface DatosConsultaEstilo {
  consultaId: string;
  rasgos: RasgosConsultaEstilo;
  sinCoincidencias: boolean;
  recomendaciones: RecomendacionEstilo[];
  consultasRestantes: number;
  renuevaEn: string;
}

// SEG-14: la API acepta JPEG o PNG de hasta 5 MB. La app envía siempre JPEG por debajo del límite.
export const LIMITE_FOTO = 5 * 1024 * 1024;
const INTENTOS_COMPRESION = [
  { ancho: 1280, calidad: 0.8 },
  { ancho: 960, calidad: 0.6 },
  { ancho: 720, calidad: 0.5 },
] as const;

// La foto no se pudo preparar en el teléfono (cámara, galería o compresión). Nunca lleva la foto.
export class ErrorFoto extends Error {
  constructor() {
    super('No se pudo preparar la foto');
    this.name = 'ErrorFoto';
  }
}

// Comprime a JPEG en el teléfono hasta quedar bajo 5 MB. Cada archivo que crea se anota en
// `temporales` para borrarlo después (RN-27).
export async function comprimirFoto(uri: string, temporales: string[]): Promise<string> {
  for (const intento of INTENTOS_COMPRESION) {
    const contexto = ImageManipulator.manipulate(uri).resize({ width: intento.ancho });
    const imagen = await contexto.renderAsync();
    try {
      const resultado = await imagen.saveAsync({
        format: SaveFormat.JPEG,
        compress: intento.calidad,
      });
      temporales.push(resultado.uri);
      const tamano = new File(resultado.uri).size;
      if (tamano > 0 && tamano < LIMITE_FOTO) return resultado.uri;
    } finally {
      imagen.release();
      contexto.release();
    }
  }
  throw new ErrorFoto();
}

// RN-27: borra los archivos de cámara, galería y compresión. Solo los de la caché de la app: el
// original de la galería del teléfono nunca se toca. Un fallo al borrar no rompe la pantalla.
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

// Multipart con el campo `imagen` (asesor.md, Contratos). La foto sale del archivo temporal.
export async function consultarEstilo(
  barberiaId: string,
  uriFoto: string,
): Promise<DatosConsultaEstilo> {
  const formulario = new FormData();
  // React Native sube el archivo desde su URI con este objeto; no hay Blob en memoria.
  formulario.append('imagen', {
    uri: uriFoto,
    name: 'rostro.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  const { datos } = await pedir<DatosConsultaEstilo>(
    `/barberias/${encodeURIComponent(barberiaId)}/asesor-estilo`,
    { metodo: 'POST', cuerpo: formulario, autenticado: true },
  );
  return datos;
}

// Resultado de la última consulta por barbería, solo en memoria (sin la foto) para T5.5.
export const claveResultadoAsesor = (barberiaId: string) =>
  ['asesor', 'resultado', barberiaId] as const;

// Comprime, envía y borra los temporales, con éxito o con error (RN-27). gcTime 0: la mutación no
// se queda con la ruta del archivo. También deja al día el contador de consultas del perfil (T5.8).
export function useConsultarEstilo(barberiaId: string) {
  const clienteConsultas = useQueryClient();
  // IA-07, D-35: el contador del perfil (GET /usuarios/yo) se ajusta con la respuesta, sin otra
  // solicitud.
  const actualizarContador = (consultasIaRestantes: number, renuevaEn: string) =>
    clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (perfil) =>
      perfil ? { ...perfil, consultasIaRestantes, renuevaEn } : perfil,
    );
  return useMutation({
    gcTime: 0,
    mutationFn: async (uriOriginal: string) => {
      const temporales = [uriOriginal];
      try {
        const comprimida = await comprimirFoto(uriOriginal, temporales);
        return await consultarEstilo(barberiaId, comprimida);
      } finally {
        borrarTemporales(temporales);
      }
    },
    onSuccess: (datos) => {
      clienteConsultas.setQueryData(claveResultadoAsesor(barberiaId), datos);
      actualizarContador(datos.consultasRestantes, datos.renuevaEn);
    },
    // LIMITE_IA_ALCANZADO trae `detalles.renuevaEn`: el contador queda en 0 hasta esa hora.
    onError: (error) => {
      if (!(error instanceof ErrorApi) || error.codigo !== 'LIMITE_IA_ALCANZADO') return;
      const detalles = error.detalles as { renuevaEn?: unknown } | undefined;
      if (typeof detalles?.renuevaEn === 'string') actualizarContador(0, detalles.renuevaEn);
    },
  });
}

// Lee el resultado guardado por useConsultarEstilo; nunca llama a la API.
export function useResultadoAsesor(barberiaId: string) {
  return useQuery<DatosConsultaEstilo>({
    queryKey: claveResultadoAsesor(barberiaId),
    queryFn: skipToken,
    staleTime: Infinity,
  });
}
