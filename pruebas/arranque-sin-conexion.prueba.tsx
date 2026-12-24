// T10.15 (E4D.E, D-73): pruebas de arranque sin conexión en ProveedorSesion, recuperación al
// volver la red (renovación previa antes de refrescar consultas, y cierre si la sesión es inválida),
// y cambio de cuenta A -> B sin filtración de datos de A.
import { fotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import { guardarSimulacion, simulacionesDe } from '@/asesor/simulaciones-asesor';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { almacenSesion } from '@/api/almacen-sesion';
import { CLAVE_PERFIL } from '@/api/claves-sesion';
import { comprobarSaludYReconectar, reiniciarConexionParaPruebas } from '@/api/conexion';
import type { DatosSesion, PerfilUsuario } from '@/api/contrato';
import {
  CARPETA_CACHE,
  crearPersisterCache,
  debePersistirConsulta,
  fijarUsuarioCache,
  MAX_EDAD_CACHE_MS,
  obtenerBusterCache,
  reiniciarEstadoUsuarioCache,
} from '@/api/persistencia-cache';
import { ProveedorSesion, useSesion } from '@/sesion/proveedor-sesion';

const mockAlmacenSeguro = new Map<string, string>();
const mockArchivos = new Map<string, string>();
const mockDirectorios = new Set<string>();

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(
    async (clave: string, valor: string) => void mockAlmacenSeguro.set(clave, valor),
  ),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacenSeguro.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacenSeguro.delete(clave)),
}));

jest.mock('expo-file-system', () => {
  class DirectoryMock {
    uri: string;
    constructor(...partes: (string | { uri: string })[]) {
      this.uri = partes
        .map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, ''))
        .join('/');
    }
    get exists() {
      return mockDirectorios.has(this.uri);
    }
    create() {
      mockDirectorios.add(this.uri);
    }
  }
  class FileMock {
    uri: string;
    constructor(...partes: (string | { uri: string })[]) {
      this.uri = partes
        .map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, ''))
        .join('/');
    }
    get exists() {
      return mockArchivos.has(this.uri);
    }
    async text() {
      const contenido = mockArchivos.get(this.uri);
      if (contenido === undefined) throw new Error('Archivo no existe');
      return contenido;
    }
    async write(valor: string) {
      mockArchivos.set(this.uri, valor);
    }
    delete() {
      mockArchivos.delete(this.uri);
    }
  }
  return {
    Paths: { document: new DirectoryMock('file:///documentos') },
    Directory: DirectoryMock,
    File: FileMock,
  };
});

jest.mock('expo-device', () => ({ isDevice: false, modelName: 'Test' }));
jest.mock('@/notificaciones/push', () => ({
  registrarDispositivo: jest.fn(async () => undefined),
  olvidarDispositivo: jest.fn(async () => undefined),
}));

const PERFIL_A: PerfilUsuario = {
  id: 'usuario-a',
  nombre: 'Andrés Barbero',
  correo: 'andres@barberly.test',
  telefono: '+593991111111',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-07T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [
    {
      id: 'mem-barbero-1',
      rol: 'BARBERO',
      barberoId: 'barbero-1',
      puedeEditarHorario: false,
      barberia: { id: 'barb-1', nombre: 'Barbería Centro' },
    },
  ],
};

const PERFIL_B: PerfilUsuario = {
  ...PERFIL_A,
  id: 'usuario-b',
  nombre: 'Beto Cliente',
  correo: 'beto@barberly.test',
  membresias: [],
};

function guardarArchivoCache(usuarioId: string, perfil: PerfilUsuario) {
  const ruta = `file:///documentos/${CARPETA_CACHE}/${usuarioId}.json`;
  mockDirectorios.add(`file:///documentos/${CARPETA_CACHE}`);
  mockArchivos.set(
    ruta,
    JSON.stringify({
      timestamp: Date.now(),
      buster: obtenerBusterCache(),
      clientState: {
        mutations: [],
        queries: [
          {
            queryKey: CLAVE_PERFIL,
            queryHash: JSON.stringify(CLAVE_PERFIL),
            dehydratedAt: Date.now(),
            state: {
              data: perfil,
              dataUpdateCount: 1,
              dataUpdatedAt: Date.now(),
              error: null,
              errorUpdateCount: 0,
              errorUpdatedAt: 0,
              fetchFailureCount: 0,
              fetchFailureReason: null,
              fetchMeta: null,
              isInvalidated: false,
              status: 'success',
              fetchStatus: 'idle',
            },
          },
        ],
      },
    }),
  );
  return ruta;
}

function respuestaJson(status: number, cuerpo?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
  } as unknown as Response;
}

let controlSesion: ReturnType<typeof useSesion> | null = null;

function VisorSesion({ alCambiar }: { alCambiar: (sesion: ReturnType<typeof useSesion>) => void }) {
  const sesion = useSesion();
  useEffect(() => {
    alCambiar(sesion);
  }, [sesion, alCambiar]);
  return (
    <>
      <Text testID="estado-sesion">{sesion.estado}</Text>
      <Text testID="nombre-perfil">{sesion.perfil?.nombre ?? 'ninguno'}</Text>
      <Text testID="activa-id">{sesion.activa ? sesion.activa.id : String(sesion.activa)}</Text>
    </>
  );
}

function renderConPersistencia(cliente: QueryClient) {
  const persister = crearPersisterCache({ throttleTime: 0 });
  return render(
    <PersistQueryClientProvider
      client={cliente}
      persistOptions={{
        persister,
        maxAge: MAX_EDAD_CACHE_MS,
        buster: obtenerBusterCache(),
        dehydrateOptions: { shouldDehydrateQuery: debePersistirConsulta },
      }}
    >
      <ProveedorSesion>
        <VisorSesion
          alCambiar={(sesion) => {
            controlSesion = sesion;
          }}
        />
      </ProveedorSesion>
    </PersistQueryClientProvider>,
  );
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

beforeEach(async () => {
  jest.clearAllMocks();
  mockAlmacenSeguro.clear();
  mockArchivos.clear();
  mockDirectorios.clear();
  controlSesion = null;
  reiniciarEstadoUsuarioCache();
  reiniciarConexionParaPruebas();
  await almacenSesion.limpiar();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T10.15: Arranque sin conexión y recuperación de sesión', () => {
  it('con token y perfil guardado entra en modo sin conexión con su membresía sin pantalla de error', async () => {
    mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-a');
    mockAlmacenSeguro.set('barberly.usuarioId', 'usuario-a');
    mockAlmacenSeguro.set('barberly.membresiaActiva', 'mem-barbero-1');
    guardarArchivoCache('usuario-a', PERFIL_A);

    fetchSimulado.mockRejectedValue(new TypeError('Network request failed'));

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
    });
    renderConPersistencia(cliente);

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion'),
    );
    expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Andrés Barbero');
    expect(screen.getByTestId('activa-id')).toHaveTextContent('mem-barbero-1');
    expect(onlineManager.isOnline()).toBe(false);
    // Mientras está offline las consultas quedan pausadas: solo se intentó /autenticacion/renovar.
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    expect(fetchSimulado.mock.calls[0]?.[0]).toContain('/autenticacion/renovar');
  });

  it('sin perfil guardado mantiene el estado sin-conexion como antes', async () => {
    mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-a');
    mockAlmacenSeguro.set('barberly.usuarioId', 'usuario-a');

    fetchSimulado.mockRejectedValue(new TypeError('Network request failed'));

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
    });
    renderConPersistencia(cliente);

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-conexion'),
    );
    expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('ninguno');
  });

  it.each([500, 429])(
    'D-140: con un %s al renovar entra con el perfil guardado y luego se recupera sola',
    async (status) => {
      mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-a');
      mockAlmacenSeguro.set('barberly.usuarioId', 'usuario-a');
      guardarArchivoCache('usuario-a', PERFIL_A);
      let fallando = true;
      const sinToken: string[] = [];
      fetchSimulado.mockImplementation(async (url, init) => {
        const ruta = new URL(url).pathname;
        if (ruta.endsWith('/salud')) return respuestaJson(200, { estado: 'ok' });
        if (ruta.endsWith('/autenticacion/renovar')) {
          if (fallando) return respuestaJson(status, { error: { codigo: 'INTERNO' } });
          return respuestaJson(200, {
            datos: { tokenAcceso: 'nuevo-jwt', tokenRenovacion: 'refresh-a-2' },
          });
        }
        if (!(init?.headers as Record<string, string>).Authorization) sinToken.push(ruta);
        return respuestaJson(200, { datos: { ...PERFIL_A, nombre: 'Andrés Actualizado' } });
      });
      const cliente = new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
      });
      renderConPersistencia(cliente);

      await waitFor(() =>
        expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion'),
      );
      expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Andrés Barbero');

      // La API sigue fallando: se queda como estaba, sin cerrar sesión.
      await act(async () => {
        expect(await comprobarSaludYReconectar()).toBe(false);
      });
      expect(onlineManager.isOnline()).toBe(false);
      expect(mockAlmacenSeguro.get('barberly.tokenRenovacion')).toBe('refresh-a');

      fallando = false;
      await act(async () => {
        await comprobarSaludYReconectar(() => {
          void cliente.invalidateQueries({ refetchType: 'active' });
        });
      });

      await waitFor(() =>
        expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Andrés Actualizado'),
      );
      expect(sinToken).toEqual([]);
    },
  );

  it.each([500, 429])(
    'D-140: con un %s al renovar y sin perfil guardado ofrece reintentar, no la Bienvenida',
    async (status) => {
      mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-a');
      fetchSimulado.mockResolvedValue(respuestaJson(status, { error: { codigo: 'INTERNO' } }));
      const cliente = new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
      });
      renderConPersistencia(cliente);

      await waitFor(() =>
        expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-conexion'),
      );
      expect(mockAlmacenSeguro.get('barberly.tokenRenovacion')).toBe('refresh-a');
    },
  );

  it('al volver la red renueva la sesión ANTES de refrescar consultas', async () => {
    mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-a');
    mockAlmacenSeguro.set('barberly.usuarioId', 'usuario-a');
    mockAlmacenSeguro.set('barberly.membresiaActiva', 'mem-barbero-1');
    guardarArchivoCache('usuario-a', PERFIL_A);

    const orden: string[] = [];
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      orden.push(ruta);
      if (orden.length === 1) throw new TypeError('Network request failed');
      if (ruta.endsWith('/salud')) return respuestaJson(200, { estado: 'ok' });
      if (ruta.endsWith('/autenticacion/renovar')) {
        return respuestaJson(200, {
          datos: { tokenAcceso: 'nuevo-jwt', tokenRenovacion: 'refresh-a-2' },
        });
      }
      if (ruta.endsWith('/usuarios/yo')) {
        return respuestaJson(200, { datos: { ...PERFIL_A, nombre: 'Andrés Actualizado' } });
      }
      return respuestaJson(404);
    });

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
    });
    renderConPersistencia(cliente);

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion'),
    );
    expect(onlineManager.isOnline()).toBe(false);

    await act(async () => {
      await comprobarSaludYReconectar(() => {
        void cliente.invalidateQueries({ refetchType: 'active' });
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Andrés Actualizado'),
    );
    expect(onlineManager.isOnline()).toBe(true);
    // Orden estricto: /salud -> /autenticacion/renovar -> /usuarios/yo
    const indiceSalud = orden.indexOf('/api/v1/salud');
    const indiceRenovar = orden.lastIndexOf('/api/v1/autenticacion/renovar');
    const indiceYo = orden.indexOf('/api/v1/usuarios/yo');
    expect(indiceSalud).toBeGreaterThan(0);
    expect(indiceRenovar).toBeGreaterThan(indiceSalud);
    expect(indiceYo).toBeGreaterThan(indiceRenovar);
  });

  it('si al volver la red la renovación responde sesión inválida, borra todo y vuelve a sin-sesion', async () => {
    mockAlmacenSeguro.set('barberly.tokenRenovacion', 'refresh-revocado');
    mockAlmacenSeguro.set('barberly.usuarioId', 'usuario-a');
    const rutaA = guardarArchivoCache('usuario-a', PERFIL_A);

    let primerIntento = true;
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (primerIntento && ruta.endsWith('/autenticacion/renovar')) {
        primerIntento = false;
        throw new TypeError('Network request failed');
      }
      if (ruta.endsWith('/salud')) return respuestaJson(200, { estado: 'ok' });
      if (ruta.endsWith('/autenticacion/renovar')) {
        return respuestaJson(401, {
          error: { codigo: 'AUTENTICACION_REQUERIDA', mensaje: 'Sesión revocada' },
        });
      }
      return respuestaJson(404);
    });

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
    });
    renderConPersistencia(cliente);

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion'),
    );
    expect(mockArchivos.has(rutaA)).toBe(true);

    await act(async () => {
      await comprobarSaludYReconectar(() => {
        void cliente.invalidateQueries({ refetchType: 'active' });
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion'),
    );
    expect(mockArchivos.has(rutaA)).toBe(false);
    expect(cliente.getQueryData(CLAVE_PERFIL)).toBeUndefined();
  });

  it('entrar con A, cerrar sesión y entrar con B borra todo de A y no muestra nada de A', async () => {
    let perfilActual: PerfilUsuario = PERFIL_A;
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/usuarios/yo')) return respuestaJson(200, { datos: perfilActual });
      if (ruta.endsWith('/autenticacion/cerrar-sesion')) return respuestaJson(204);
      return respuestaJson(404);
    });

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
    });
    renderConPersistencia(cliente);

    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion'),
    );

    const datosA: DatosSesion = {
      usuario: PERFIL_A,
      tokenAcceso: 'jwt-a',
      tokenRenovacion: 'ref-a',
    };
    await act(async () => {
      await controlSesion?.entrar(datosA);
    });
    await waitFor(() =>
      expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Andrés Barbero'),
    );
    const rutaA = `file:///documentos/${CARPETA_CACHE}/usuario-a.json`;
    await waitFor(() => expect(mockArchivos.has(rutaA)).toBe(true));
    // T10.81: lo que el asesor guarda en memoria (foto y simulaciones) se va al cerrar sesión (RN-27).
    guardarFotoAsesor('__app__', 'data:image/jpeg;base64,Rk9UTw==');
    guardarSimulacion('c-a', 'estilo', {
      dataUri: 'data:image/png;base64,AA',
      base64: 'AA',
      tipoMime: 'image/png',
    });
    expect(fotoAsesor('__app__')).not.toBeNull();

    await act(async () => {
      await controlSesion?.salir();
    });
    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion'),
    );
    expect(mockArchivos.has(rutaA)).toBe(false);
    expect(fotoAsesor('__app__')).toBeNull();
    expect(simulacionesDe('c-a')).toEqual({});
    expect(cliente.getQueryData(CLAVE_PERFIL)).toBeUndefined();

    // Incluso si quedara un archivo residual de A al cambiar de cuenta, entrar con B lo borra antes.
    guardarArchivoCache('usuario-a', PERFIL_A);
    fijarUsuarioCache('usuario-a');
    perfilActual = PERFIL_B;
    const datosB: DatosSesion = {
      usuario: PERFIL_B,
      tokenAcceso: 'jwt-b',
      tokenRenovacion: 'ref-b',
    };
    await act(async () => {
      await controlSesion?.entrar(datosB);
    });
    await waitFor(() =>
      expect(screen.getByTestId('nombre-perfil')).toHaveTextContent('Beto Cliente'),
    );
    expect(mockArchivos.has(rutaA)).toBe(false);
    expect(screen.queryByText('Andrés Barbero')).toBeNull();
  });
});

describe('D-140, AUT-03: cerrar sesión no espera al servidor más de 5 s', () => {
  const DATOS_A: DatosSesion = {
    usuario: PERFIL_A,
    tokenAcceso: 'jwt-a',
    tokenRenovacion: 'ref-a',
  };
  const DATOS_B: DatosSesion = {
    usuario: PERFIL_B,
    tokenAcceso: 'jwt-b',
    tokenRenovacion: 'ref-b',
  };
  let perfilActual: PerfilUsuario;
  let cierre: { responder: (respuesta: Response) => void; fallar: (error: Error) => void };
  let cierreColgado: boolean;

  beforeEach(() => {
    perfilActual = PERFIL_A;
    cierreColgado = true;
    fetchSimulado.mockImplementation((url) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/usuarios/yo')) {
        return Promise.resolve(respuestaJson(200, { datos: perfilActual }));
      }
      if (ruta.endsWith('/autenticacion/cerrar-sesion')) {
        if (!cierreColgado) return Promise.resolve(respuestaJson(204));
        return new Promise<Response>((responder, fallar) => {
          cierre = { responder, fallar };
        });
      }
      return Promise.resolve(respuestaJson(404));
    });
  });

  afterEach(() => jest.useRealTimers());

  async function entrarComoA() {
    renderConPersistencia(
      new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion'),
    );
    await act(async () => {
      await controlSesion?.entrar(DATOS_A);
    });
  }

  const cierresPedidos = () =>
    fetchSimulado.mock.calls.filter(([url]) => url.endsWith('/autenticacion/cerrar-sesion'));

  it('con el servidor normal avisa con su token y cierra al momento', async () => {
    cierreColgado = false;
    await entrarComoA();

    await act(async () => {
      await controlSesion?.salir();
    });

    expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion');
    expect(cierresPedidos()).toHaveLength(1);
    expect(cierresPedidos()[0]?.[1]?.body).toBe(JSON.stringify({ tokenRenovacion: 'ref-a' }));
    expect(mockAlmacenSeguro.has('barberly.tokenRenovacion')).toBe(false);
  });

  it('con el servidor colgado cierra en el teléfono a los 5 s, con la petición ya enviada', async () => {
    await entrarComoA();
    jest.useFakeTimers();
    let salida: Promise<void> | undefined;
    await act(async () => {
      salida = controlSesion?.salir();
      await jest.advanceTimersByTimeAsync(4_900);
    });
    expect(cierresPedidos()).toHaveLength(1);
    expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion');
    expect(mockAlmacenSeguro.get('barberly.tokenRenovacion')).toBe('ref-a');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
      await salida;
    });

    expect(screen.getByTestId('estado-sesion')).toHaveTextContent('sin-sesion');
    expect(mockAlmacenSeguro.has('barberly.tokenRenovacion')).toBe(false);
  });

  it.each([
    [
      'un rechazo',
      () =>
        cierre.responder(
          respuestaJson(401, { error: { codigo: 'AUTENTICACION_REQUERIDA', mensaje: '' } }),
        ),
    ],
    ['un fallo de red', () => cierre.fallar(new TypeError('Network request failed'))],
  ])('entrar con B antes de que llegue %s tardío no toca su sesión', async (_, llegar) => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await entrarComoA();
    jest.useFakeTimers();
    await act(async () => {
      const salida = controlSesion?.salir();
      await jest.advanceTimersByTimeAsync(5_000);
      await salida;
    });
    jest.useRealTimers();
    perfilActual = PERFIL_B;
    await act(async () => {
      await controlSesion?.entrar(DATOS_B);
    });

    await act(async () => {
      llegar();
    });

    expect(screen.getByTestId('estado-sesion')).toHaveTextContent('con-sesion');
    expect(mockAlmacenSeguro.get('barberly.tokenRenovacion')).toBe('ref-b');
    expect(almacenSesion.tokenAcceso()).toBe('jwt-b');
    expect(onlineManager.isOnline()).toBe(true);
    aviso.mockRestore();
  });
});
