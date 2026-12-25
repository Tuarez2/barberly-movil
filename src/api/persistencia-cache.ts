// Persistencia local de la caché de TanStack Query por usuario (E4D.E, D-73, T10.14).
// Reglas:
// - Solo lectura sin conexión: se guarda en el almacenamiento privado (Paths.document), separado
//   por usuarioId, con máximo 7 días y buster = versión de la app + versión de esquema.
// - Lista permitida por forma EXACTA de la clave (longitud y cada segmento), nunca por prefijo.
// - Antes de escribir al disco se quitan urlFotoReferencia, cualquier URL firmada o privada
//   (citas/, usuarios/, incluida perfil.urlFoto), cliente.telefono y telefonoCliente.
// - Si el archivo está dañado o es de otra versión (buster), se borra y la app arranca sin error.
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type {
  AsyncStorage,
  PersistedClient,
  Persister,
} from '@tanstack/react-query-persist-client';
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';

import { almacenSesion } from './almacen-sesion';
import { CLAVE_PERFIL } from './claves-sesion';

export const MAX_EDAD_CACHE_MS = 7 * 24 * 60 * 60 * 1000;
// v3 (D-112): descarta cachés previas de /disponibilidad sin cruzaConTuCita ni soloCruzaConTusCitas.
export const VERSION_ESQUEMA_CACHE = 3;
export const CARPETA_CACHE = 'cache-consultas';
const CLAVE_ALMACEN = 'barberly-cache-consultas';

const ESTADOS_NO_PROXIMOS = new Set(['COMPLETADA', 'CANCELADA', 'AUSENTE']);
const CLAVES_SUBDETALLE_BARBERIA = new Set(['servicios', 'barberos']);
const PATRON_RUTA_PRIVADA = /(?:^|\/)(?:citas|usuarios)\//i;
const PATRON_PARAMETRO_FIRMADO =
  /[?&](?:firma|expira|signature|x-amz-signature|x-amz-credential|x-goog-signature|token)=/i;
const PATRON_URI_LOCAL = /^(?:data:|file:\/\/|content:\/\/)/i;

let usuarioActivoId: string | null = null;
let usuarioInicializado = false;

export function obtenerUsuarioCache(): string | null {
  return usuarioActivoId;
}

export function fijarUsuarioCache(usuarioId: string | null): void {
  usuarioActivoId = usuarioId && usuarioId.trim().length > 0 ? usuarioId.trim() : null;
  usuarioInicializado = true;
}

export function reiniciarEstadoUsuarioCache(): void {
  usuarioActivoId = null;
  usuarioInicializado = false;
}

async function resolverUsuarioInicial(): Promise<string | null> {
  if (usuarioInicializado) return usuarioActivoId;
  const [token, id] = await Promise.all([
    almacenSesion.tokenRenovacion().catch(() => null),
    almacenSesion.usuarioId().catch(() => null),
  ]);
  // Si mientras se leía SecureStore ya se llamó fijarUsuarioCache (p. ej. entrar/salir), gana ese valor.
  if (usuarioInicializado) return usuarioActivoId;
  if (!token) {
    if (id) await borrarCacheUsuario(id);
    fijarUsuarioCache(null);
    return null;
  }
  fijarUsuarioCache(id);
  return usuarioActivoId;
}

export function obtenerBusterCache(versionApp?: string): string {
  const version = versionApp ?? Constants.expoConfig?.version ?? '0.0.0';
  return `${version}-v${VERSION_ESQUEMA_CACHE}`;
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esIdValido(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function esConsultaAgenda(valor: unknown): boolean {
  if (!esObjetoPlano(valor)) return false;
  const claves = Object.keys(valor);
  const tieneBarbero = 'barberoId' in valor;
  if (tieneBarbero && !esIdValido(valor.barberoId)) return false;
  const esperadasFecha = tieneBarbero ? 2 : 1;
  if (
    claves.length === esperadasFecha &&
    typeof valor.fecha === 'string' &&
    valor.fecha.length > 0
  ) {
    return true;
  }
  const esperadasRango = tieneBarbero ? 3 : 2;
  return (
    claves.length === esperadasRango &&
    typeof valor.desde === 'string' &&
    valor.desde.length > 0 &&
    typeof valor.hasta === 'string' &&
    valor.hasta.length > 0
  );
}

// D-73: lista permitida por forma EXACTA de la clave (longitud y cada segmento), nunca por prefijo.
export function esClavePersistible(clave: QueryKey): boolean {
  if (!Array.isArray(clave) || clave.length === 0) return false;

  // 1. Perfil propio: ['perfil']
  if (clave.length === 1) {
    return clave[0] === 'perfil';
  }

  // 2. Detalle de cita del cliente: ['citas', id]
  if (
    clave.length === 2 &&
    clave[0] === 'citas' &&
    esIdValido(clave[1]) &&
    clave[1] !== 'mias' &&
    clave[1] !== 'personal'
  ) {
    return true;
  }

  // 3. Mis citas (próximas): ['citas', 'mias', { estados, desdeAhora: true }]
  if (clave.length === 3 && clave[0] === 'citas' && clave[1] === 'mias') {
    const filtros = clave[2];
    if (!esObjetoPlano(filtros) || filtros.desdeAhora !== true) return false;
    if (filtros.estados !== undefined) {
      if (!Array.isArray(filtros.estados)) return false;
      if (filtros.estados.some((estado) => ESTADOS_NO_PROXIMOS.has(String(estado)))) {
        return false;
      }
    }
    return true;
  }

  // 4. Detalle de barbería: ['barberias', id] y sus subconsultas públicas servicios/barberos
  if (clave.length === 2 && clave[0] === 'barberias' && esIdValido(clave[1])) {
    return clave[1] !== 'lista';
  }
  if (
    clave.length === 3 &&
    clave[0] === 'barberias' &&
    esIdValido(clave[1]) &&
    clave[1] !== 'lista' &&
    typeof clave[2] === 'string' &&
    CLAVES_SUBDETALLE_BARBERIA.has(clave[2])
  ) {
    return true;
  }

  // 5. Agenda del barbero: ['barberias', id, 'agenda', { fecha } | { desde, hasta }]
  if (
    clave.length === 4 &&
    clave[0] === 'barberias' &&
    esIdValido(clave[1]) &&
    clave[1] !== 'lista' &&
    clave[2] === 'agenda' &&
    esConsultaAgenda(clave[3])
  ) {
    return true;
  }

  return false;
}

export function debePersistirConsulta(consulta: Query): boolean {
  return consulta.state.status === 'success' && esClavePersistible(consulta.queryKey);
}

export function esUrlPrivadaOFirmada(valor: string): boolean {
  return (
    PATRON_URI_LOCAL.test(valor) ||
    PATRON_RUTA_PRIVADA.test(valor) ||
    PATRON_PARAMETRO_FIRMADO.test(valor)
  );
}

function sanitizarValor(valor: unknown, dentroDeCliente: boolean): unknown {
  if (valor === null || valor === undefined) return valor;
  if (typeof valor === 'string') {
    return esUrlPrivadaOFirmada(valor) ? null : valor;
  }
  if (Array.isArray(valor)) {
    return valor.map((elemento) => sanitizarValor(elemento, dentroDeCliente));
  }
  if (!esObjetoPlano(valor)) return valor;

  const resultado: Record<string, unknown> = {};
  for (const [propiedad, contenido] of Object.entries(valor)) {
    // Nunca se guarda urlFotoReferencia ni teléfono de clientes (cliente.telefono, telefonoCliente).
    if (propiedad === 'urlFotoReferencia' || propiedad === 'telefonoCliente') {
      resultado[propiedad] = null;
      continue;
    }
    // El portafolio (D-74) y las redes personales del propietario requieren datos en línea.
    if (
      propiedad === 'miniaturasPortafolio' ||
      propiedad === 'fotosPortafolio' ||
      propiedad === 'redesPropietarios'
    ) {
      resultado[propiedad] = [];
      continue;
    }
    if (dentroDeCliente && propiedad === 'telefono') {
      resultado[propiedad] = null;
      continue;
    }
    if (propiedad === 'cliente' && esObjetoPlano(contenido)) {
      resultado[propiedad] = sanitizarValor(contenido, true);
      continue;
    }
    resultado[propiedad] = sanitizarValor(contenido, dentroDeCliente);
  }
  return resultado;
}

// Función pura: devuelve una copia sin urlFotoReferencia, sin URLs firmadas o privadas (citas/,
// usuarios/, perfil.urlFoto) y sin teléfonos de clientes (cliente.telefono, telefonoCliente).
// Conserva barberia.telefono y perfil.telefono. No muta los datos en memoria.
export function sanitizarDatosPersistidos<T>(datos: T): T {
  return sanitizarValor(datos, false) as T;
}

export function sanitizarClientePersistido(cliente: PersistedClient): PersistedClient {
  const queries = cliente.clientState.queries
    .filter((consulta) => esClavePersistible(consulta.queryKey))
    .map((consulta) => ({
      ...consulta,
      state: {
        ...consulta.state,
        data: sanitizarDatosPersistidos(consulta.state.data),
      },
    }));

  return {
    ...cliente,
    clientState: {
      ...cliente.clientState,
      mutations: [],
      queries,
    },
  };
}

function esClientePersistidoValido(valor: unknown): valor is PersistedClient {
  if (!esObjetoPlano(valor)) return false;
  if (typeof valor.timestamp !== 'number' || !Number.isFinite(valor.timestamp)) return false;
  if (typeof valor.buster !== 'string') return false;
  if (!esObjetoPlano(valor.clientState)) return false;
  if (!Array.isArray(valor.clientState.queries)) return false;
  return true;
}

function sanitizarNombreArchivo(usuarioId: string): string {
  return usuarioId.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function obtenerArchivoUsuario(usuarioId: string): File | null {
  try {
    if (!Paths?.document) return null;
    const directorio = new Directory(Paths.document, CARPETA_CACHE);
    return new File(directorio, `${sanitizarNombreArchivo(usuarioId)}.json`);
  } catch {
    return null;
  }
}

export async function borrarCacheUsuario(usuarioId: string | null | undefined): Promise<void> {
  if (!usuarioId) return;
  try {
    const archivo = obtenerArchivoUsuario(usuarioId);
    if (archivo?.exists) archivo.delete();
  } catch {
    // Si no existe o el FS no está disponible en pruebas, no bloquea el flujo.
  }
}

export function crearAlmacenArchivoCache(
  obtenerUsuario?: () => string | null,
): AsyncStorage<string> {
  return {
    async getItem(): Promise<string | null> {
      const usuarioId = obtenerUsuario ? obtenerUsuario() : await resolverUsuarioInicial();
      if (!usuarioId) return null;
      const archivo = obtenerArchivoUsuario(usuarioId);
      if (!archivo) return null;
      try {
        if (!archivo.exists) return null;
        return await archivo.text();
      } catch {
        try {
          if (archivo.exists) archivo.delete();
        } catch {
          // Ignorar error secundario al limpiar un archivo dañado.
        }
        return null;
      }
    },
    async setItem(_clave: string, valor: string): Promise<void> {
      const usuarioId = obtenerUsuario ? obtenerUsuario() : obtenerUsuarioCache();
      if (!usuarioId) return;
      try {
        if (!Paths?.document) return;
        const directorio = new Directory(Paths.document, CARPETA_CACHE);
        if (!directorio.exists) {
          directorio.create({ intermediates: true, idempotent: true });
        }
        const archivo = new File(directorio, `${sanitizarNombreArchivo(usuarioId)}.json`);
        await archivo.write(valor);
      } catch {
        // Sin espacio o FS no disponible: la app sigue funcionando en memoria.
      }
    },
    async removeItem(): Promise<void> {
      const usuarioId = obtenerUsuario ? obtenerUsuario() : obtenerUsuarioCache();
      await borrarCacheUsuario(usuarioId);
    },
  };
}

export function crearPersisterCache(opciones?: {
  almacen?: AsyncStorage<string>;
  throttleTime?: number;
}): Persister {
  const throttlePorDefecto = process.env.NODE_ENV === 'test' ? 0 : 500;
  return createAsyncStoragePersister({
    storage: opciones?.almacen ?? crearAlmacenArchivoCache(),
    key: CLAVE_ALMACEN,
    throttleTime: opciones?.throttleTime ?? throttlePorDefecto,
    serialize: (cliente) => JSON.stringify(sanitizarClientePersistido(cliente)),
    deserialize: (cadena) => {
      const parseado: unknown = JSON.parse(cadena);
      if (!esClientePersistidoValido(parseado)) {
        throw new Error('Archivo de caché dañado');
      }
      return parseado;
    },
  });
}

// D-73: las consultas persistidas necesitan gcTime >= maxAge (setQueryDefaults por clave) para no
// recolectarse a los 5 min; el filtrado real de qué se guarda en disco lo hace esClavePersistible
// por forma exacta (longitud y cada segmento), nunca por prefijo.
export function aplicarDefaultsPersistencia(cliente: QueryClient): void {
  cliente.setQueryDefaults(CLAVE_PERFIL, { gcTime: MAX_EDAD_CACHE_MS });
  cliente.setQueryDefaults(['citas'], { gcTime: MAX_EDAD_CACHE_MS });
  cliente.setQueryDefaults(['barberias'], { gcTime: MAX_EDAD_CACHE_MS });
}
