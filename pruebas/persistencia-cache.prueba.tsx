// T10.14 (E4D.E, D-73): pruebas de persistencia de caché de TanStack Query por usuarioId,
// lista permitida por forma exacta (nunca por prefijo), sanitización pura de URLs firmadas
// y teléfonos de clientes, y recuperación ante archivo dañado o versión distinta (buster).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
  type PersistedClient,
} from '@tanstack/react-query-persist-client';
import { render } from '@testing-library/react-native';

import { claveAgenda, GC_TIME_OTRA_SEMANA_MS, useAgenda } from '@/agenda/agenda';
import {
  aplicarDefaultsPersistencia,
  borrarCacheUsuario,
  CARPETA_CACHE,
  crearAlmacenArchivoCache,
  crearPersisterCache,
  debePersistirConsulta,
  esClavePersistible,
  fijarUsuarioCache,
  MAX_EDAD_CACHE_MS,
  obtenerBusterCache,
  sanitizarClientePersistido,
  sanitizarDatosPersistidos,
} from '@/api/persistencia-cache';

const mockArchivos = new Map<string, string>();
const mockDirectorios = new Set<string>();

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

const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '55555555-5555-4555-8555-555555555555';

beforeEach(() => {
  mockArchivos.clear();
  mockDirectorios.clear();
  fijarUsuarioCache(null);
});

describe('D-73: lista permitida por forma exacta de la clave', () => {
  it('permite únicamente perfil, Mis citas próximas, detalle de cita, detalle de barbería (y servicios/barberos) y agenda', () => {
    expect(esClavePersistible(['perfil'])).toBe(true);
    expect(
      esClavePersistible([
        'citas',
        'mias',
        { estados: ['PENDIENTE', 'CONFIRMADA'], desdeAhora: true },
      ]),
    ).toBe(true);
    expect(esClavePersistible(['citas', CITA_ID])).toBe(true);
    expect(esClavePersistible(['barberias', BARBERIA_ID])).toBe(true);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'servicios'])).toBe(true);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'barberos'])).toBe(true);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'agenda', { fecha: '2026-12-06' }])).toBe(
      true,
    );
    expect(
      esClavePersistible([
        'barberias',
        BARBERIA_ID,
        'agenda',
        { desde: '2026-12-01', hasta: '2026-12-07' },
      ]),
    ).toBe(true);
  });

  it('rechaza disponibilidad, clientes por teléfono, lista de Explorar, asesor, Mis citas pasadas y claves extra', () => {
    // Disponibilidad (todas las variantes)
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'disponibilidad'])).toBe(false);
    expect(
      esClavePersistible([
        'barberias',
        BARBERIA_ID,
        'disponibilidad',
        'dias',
        { servicioId: 's1', mes: '2026-12' },
      ]),
    ).toBe(false);
    expect(
      esClavePersistible([
        'barberias',
        BARBERIA_ID,
        'disponibilidad',
        'horarios',
        { servicioId: 's1', fecha: '2026-12-06' },
      ]),
    ).toBe(false);

    // Búsqueda de clientes (lleva teléfono en la clave)
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'clientes', '+593991234567'])).toBe(false);

    // Lista de Explorar (puede llevar coordenadas en la clave, RN-BUS-A)
    expect(esClavePersistible(['barberias', 'lista', { lat: -2.19, lng: -79.88 }])).toBe(false);
    expect(esClavePersistible(['barberias', 'lista'])).toBe(false);

    // Otras subrutas de barbería
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'bloqueos', '2026-12-06'])).toBe(false);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'horarios'])).toBe(false);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'resenas'])).toBe(false);
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'agenda'])).toBe(false);

    // Asesor y Pruébatelo
    expect(esClavePersistible(['asesor', 'resultado', BARBERIA_ID])).toBe(false);
    expect(esClavePersistible(['asesor', 'resultado', 'app'])).toBe(false);
    expect(esClavePersistible(['asesor', 'barberias', 'fade'])).toBe(false);

    // Mis citas pasadas / historial / volver y vistas del personal
    expect(
      esClavePersistible([
        'citas',
        'mias',
        { estados: ['COMPLETADA', 'CANCELADA', 'AUSENTE'], desdeAhora: false },
      ]),
    ).toBe(false);
    expect(
      esClavePersistible(['citas', 'mias', { estados: ['COMPLETADA'], desdeAhora: true }]),
    ).toBe(false);
    expect(esClavePersistible(['citas', 'mias', 'ultima-completada-volver'])).toBe(false);
    expect(esClavePersistible(['citas', 'mias'])).toBe(false);
    expect(esClavePersistible(['citas', 'personal', CITA_ID])).toBe(false);
    expect(esClavePersistible(['citas', CITA_ID, 'ficha-estilo'])).toBe(false);

    // Notificaciones, invitaciones y lista de espera
    expect(esClavePersistible(['notificaciones'])).toBe(false);
    expect(esClavePersistible(['invitaciones'])).toBe(false);
    expect(esClavePersistible(['lista-espera'])).toBe(false);
  });
});

describe('D-73: sanitización pura antes de persistir', () => {
  it('quita urlFotoReferencia, URLs firmadas (citas/, usuarios/) y teléfonos de clientes, conservando barberia.telefono y perfil.telefono', () => {
    const perfilOriginal = {
      id: 'u-1',
      nombre: 'Ana',
      telefono: '+593991111111',
      urlFoto: 'https://cdn.test/almacen/usuarios/u-1/avatar.jpg?firma=abc&expira=999',
    };
    const perfilLimpio = sanitizarDatosPersistidos(perfilOriginal);
    expect(perfilLimpio.telefono).toBe('+593991111111');
    expect(perfilLimpio.urlFoto).toBeNull();
    // No muta el objeto original en memoria.
    expect(perfilOriginal.urlFoto).toContain('usuarios/u-1');

    const citaDetalle = {
      id: CITA_ID,
      urlFotoReferencia: 'https://api.test/api/v1/almacen/citas/555/ref.jpg?firma=xyz',
      telefonoCliente: '+593987654321',
      cliente: { nombre: 'Luis', telefono: '+593987654321' },
      barberia: {
        id: BARBERIA_ID,
        nombre: 'Barbería Centro',
        telefono: '+593990000001',
        urlPortada: 'https://cdn.test/almacen/barberias/portada.jpg',
      },
      barbero: {
        id: 'b-1',
        nombreVisible: 'Carlos',
        urlFoto: 'https://cdn.test/almacen/barberos/carlos.jpg',
      },
    };
    const citaLimpia = sanitizarDatosPersistidos(citaDetalle);
    expect(citaLimpia.urlFotoReferencia).toBeNull();
    expect(citaLimpia.telefonoCliente).toBeNull();
    expect(citaLimpia.cliente.telefono).toBeNull();
    expect(citaLimpia.cliente.nombre).toBe('Luis');
    expect(citaLimpia.barberia.telefono).toBe('+593990000001');
    expect(citaLimpia.barberia.urlPortada).toBe('https://cdn.test/almacen/barberias/portada.jpg');
    expect(citaLimpia.barbero.urlFoto).toBe('https://cdn.test/almacen/barberos/carlos.jpg');
    // Original intacto en memoria
    expect(citaDetalle.cliente.telefono).toBe('+593987654321');
    expect(citaDetalle.telefonoCliente).toBe('+593987654321');

    const agenda = {
      dias: [
        {
          fecha: '2026-12-06',
          citas: [
            {
              id: CITA_ID,
              cliente: { nombre: 'Pedro', telefono: '+593998887777' },
              telefonoCliente: '+593998887777',
              urlFotoReferencia: 'https://r2.test/bucket/foto.jpg?X-Amz-Signature=deadbeef',
            },
          ],
        },
      ],
    };
    const agendaLimpia = sanitizarDatosPersistidos(agenda);
    expect(agendaLimpia.dias[0]?.citas[0]?.cliente.telefono).toBeNull();
    expect(agendaLimpia.dias[0]?.citas[0]?.telefonoCliente).toBeNull();
    expect(agendaLimpia.dias[0]?.citas[0]?.urlFotoReferencia).toBeNull();
    expect(agendaLimpia.dias[0]?.citas[0]?.cliente.nombre).toBe('Pedro');
  });

  it('sanitizarClientePersistido filtra claves no permitidas, vacía mutations y sanitiza datos', () => {
    const persistido: PersistedClient = {
      timestamp: Date.now(),
      buster: obtenerBusterCache('1.0.0'),
      clientState: {
        mutations: [{ mutationKey: ['citas'], state: {} } as never],
        queries: [
          {
            queryKey: ['barberias', BARBERIA_ID, 'clientes', '+593991234567'],
            queryHash: 'h1',
            dehydratedAt: Date.now(),
            state: { status: 'success', data: [{ telefono: '+593991234567' }] } as never,
          },
          {
            queryKey: ['citas', CITA_ID],
            queryHash: 'h2',
            dehydratedAt: Date.now(),
            state: {
              status: 'success',
              data: { id: CITA_ID, urlFotoReferencia: '/api/v1/almacen/citas/1/f.jpg?firma=1' },
            } as never,
          },
        ],
      },
    };
    const limpio = sanitizarClientePersistido(persistido);
    expect(limpio.clientState.mutations).toEqual([]);
    expect(limpio.clientState.queries).toHaveLength(1);
    expect(limpio.clientState.queries[0]?.queryKey).toEqual(['citas', CITA_ID]);
    expect(
      (limpio.clientState.queries[0]?.state.data as { urlFotoReferencia: unknown })
        .urlFotoReferencia,
    ).toBeNull();
  });
});

describe('D-73: adaptador de archivo por usuarioId, buster y archivos dañados', () => {
  it('guarda solo claves permitidas sanitizadas en el archivo del usuario y lo restaura', async () => {
    fijarUsuarioCache('usuario-a');
    const cliente = new QueryClient({ defaultOptions: { queries: { gcTime: MAX_EDAD_CACHE_MS } } });
    cliente.setQueryData(['perfil'], {
      id: 'usuario-a',
      nombre: 'Ana',
      telefono: '+593991111111',
      urlFoto: '/api/v1/almacen/usuarios/usuario-a/foto.jpg?firma=123',
    });
    cliente.setQueryData(
      ['barberias', BARBERIA_ID, 'disponibilidad', 'horarios', { fecha: '2026-12-06' }],
      ['10:00'],
    );

    const persister = crearPersisterCache({ throttleTime: 0 });
    const buster = obtenerBusterCache('1.0.0');
    await persistQueryClientSave({
      queryClient: cliente,
      persister,
      buster,
      dehydrateOptions: { shouldDehydrateQuery: debePersistirConsulta },
    });

    const rutaEsperada = `file:///documentos/${CARPETA_CACHE}/usuario-a.json`;
    const guardado = mockArchivos.get(rutaEsperada);
    expect(guardado).toBeDefined();
    expect(guardado).not.toContain('disponibilidad');
    expect(guardado).not.toContain('firma=123');
    expect(guardado).toContain('+593991111111');

    const restaurado = new QueryClient({
      defaultOptions: { queries: { gcTime: MAX_EDAD_CACHE_MS } },
    });
    await persistQueryClientRestore({
      queryClient: restaurado,
      persister,
      maxAge: MAX_EDAD_CACHE_MS,
      buster,
    });
    expect(restaurado.getQueryData(['perfil'])).toEqual({
      id: 'usuario-a',
      nombre: 'Ana',
      telefono: '+593991111111',
      urlFoto: null,
    });
    expect(
      restaurado.getQueryData([
        'barberias',
        BARBERIA_ID,
        'disponibilidad',
        'horarios',
        { fecha: '2026-12-06' },
      ]),
    ).toBeUndefined();
  });

  it('borra el archivo si el JSON está dañado o si el buster no coincide', async () => {
    fijarUsuarioCache('usuario-a');
    const ruta = `file:///documentos/${CARPETA_CACHE}/usuario-a.json`;
    const persister = crearPersisterCache({ throttleTime: 0 });

    // Archivo dañado
    mockArchivos.set(ruta, '{json-roto');
    const busterVigente = obtenerBusterCache('1.0.0');
    const cliente1 = new QueryClient();
    await expect(
      persistQueryClientRestore({
        queryClient: cliente1,
        persister,
        maxAge: MAX_EDAD_CACHE_MS,
        buster: busterVigente,
      }),
    ).rejects.toThrow();
    expect(mockArchivos.has(ruta)).toBe(false);

    // Buster de un esquema anterior (v1 antes de D-110): se descarta automáticamente.
    mockArchivos.set(
      ruta,
      JSON.stringify({
        timestamp: Date.now(),
        buster: '1.0.0-v1',
        clientState: { mutations: [], queries: [] },
      }),
    );
    const cliente2 = new QueryClient();
    await persistQueryClientRestore({
      queryClient: cliente2,
      persister,
      maxAge: MAX_EDAD_CACHE_MS,
      buster: busterVigente,
    });
    expect(mockArchivos.has(ruta)).toBe(false);
  });

  it('borrarCacheUsuario elimina únicamente el archivo del usuario indicado', async () => {
    const rutaA = `file:///documentos/${CARPETA_CACHE}/usuario-a.json`;
    const rutaB = `file:///documentos/${CARPETA_CACHE}/usuario-b.json`;
    mockArchivos.set(rutaA, '{}');
    mockArchivos.set(rutaB, '{}');

    await borrarCacheUsuario('usuario-a');
    expect(mockArchivos.has(rutaA)).toBe(false);
    expect(mockArchivos.has(rutaB)).toBe(true);
  });

  it('D-73 / D-113 (T10.136): otra semana no se persiste en disco y usa gcTime de 5 min aunque aplicarDefaultsPersistencia fije 7 días', async () => {
    const rangoActual = {
      desde: '2026-12-21',
      hasta: '2026-12-27',
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    };
    const rangoOtra = {
      desde: '2026-12-28',
      hasta: '2027-01-03',
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    };

    const claveActual = claveAgenda(BARBERIA_ID, rangoActual);
    const claveOtra = claveAgenda(BARBERIA_ID, rangoOtra, { otraSemana: true });
    expect(esClavePersistible(claveActual)).toBe(true);
    expect(esClavePersistible(claveOtra)).toBe(false);

    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, enabled: false } },
    });
    aplicarDefaultsPersistencia(cliente);

    function Sonda() {
      useAgenda(BARBERIA_ID, rangoActual);
      useAgenda(BARBERIA_ID, rangoOtra, { otraSemana: true });
      return null;
    }

    await render(
      <QueryClientProvider client={cliente}>
        <Sonda />
      </QueryClientProvider>,
    );

    const consultaActual = cliente.getQueryCache().find({ queryKey: claveActual });
    const consultaOtra = cliente.getQueryCache().find({ queryKey: claveOtra });
    expect(consultaActual?.gcTime).toBe(MAX_EDAD_CACHE_MS);
    expect(consultaOtra?.gcTime).toBe(GC_TIME_OTRA_SEMANA_MS);
    expect(GC_TIME_OTRA_SEMANA_MS).toBe(5 * 60 * 1000);
    cliente.clear();
  });
});

describe('D-115: el invitado no deja nada en disco', () => {
  it('sin usuario activo, setItem no escribe ningún archivo ni getItem restaura nada', async () => {
    fijarUsuarioCache(null);
    const almacen = crearAlmacenArchivoCache(() => null);

    await almacen.setItem('cache', JSON.stringify({ barberias: [BARBERIA_ID] }));

    expect(mockArchivos.size).toBe(0);
    expect(mockDirectorios.size).toBe(0);
    expect(await almacen.getItem('cache')).toBeNull();
  });
});
