// E4B.E (T8.14): rutas reales (renderRouter) de Perfil 2.0 y sus subpantallas en modo cliente
// (/perfil/editar, /perfil/notificaciones, /perfil/eliminar-cuenta) y modo barbero
// (/agenda/perfil/editar, /agenda/perfil/notificaciones, /agenda/perfil/eliminar-cuenta).
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter, testRouter } from 'expo-router/testing-library';

import type {
  BarberiaListada,
  InscripcionEspera,
  MembresiaUsuario,
  PerfilUsuario,
} from '@/api/contrato';

jest.setTimeout(30_000);

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';
const SERVICIO_ID = '00000000-0000-4000-8000-0000000000s1'.replace('s', 'a');

const AHORA = new Date('2026-12-04T15:00:00.000Z');
const SOLO_FECHA_FALSA = {
  now: AHORA,
  doNotFake: [
    'hrtime',
    'nextTick',
    'performance',
    'queueMicrotask',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'requestIdleCallback',
    'cancelIdleCallback',
    'setImmediate',
    'clearImmediate',
    'setInterval',
    'clearInterval',
    'setTimeout',
    'clearTimeout',
  ] as const,
};

const mockAlmacen = new Map<string, string>();
let mockPerfil: PerfilUsuario;
let mockFavoritas: BarberiaListada[] = [];
let mockInscripcionesEspera: InscripcionEspera[] = [];
let desmontarActual: (() => void) | undefined;

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
}));
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: '' })),
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-device', () => ({ isDevice: false, modelName: 'Test' }));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/firebase/acceso', () => ({
  ...jest.requireActual('@/firebase/acceso'),
  tieneProveedorCorreo: () => true,
}));
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  renovarSesion: jest.fn(async () => true),
}));
jest.mock('@/api/cliente-consultas', () => {
  const { QueryClient } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    crearClienteConsultas: () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
          mutations: { retry: false, gcTime: Infinity },
        },
      }),
  };
});

const MEMBRESIA_BARBERO: MembresiaUsuario = {
  id: 'm-barbero-1',
  rol: 'BARBERO',
  barberoId: BARBERO_ID,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
};

function crearPerfil(membresias: MembresiaUsuario[] = []): PerfilUsuario {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Ana Pérez',
    correo: 'ana@barberly.test',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: null,
    pruebasIaRestantes: 2,
    renuevaEn: '2026-12-05T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias,
  };
}

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;
const microtaskReal = globalThis.queueMicrotask;

async function montarApp(initialUrl: string) {
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  const resultado = await renderRouter('./app', { initialUrl });
  desmontarActual = resultado.unmount;
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  return resultado;
}

beforeAll(() => {
  notifyManager.setScheduler((cb) => microtaskReal(cb));
});

afterAll(() => {
  notifyManager.setScheduler((cb) => {
    setTimeout(cb, 0);
  });
  globalThis.fetch = fetchOriginal;
});

beforeEach(() => {
  jest.clearAllMocks();
  desmontarActual = undefined;
  mockFavoritas = [];
  mockInscripcionesEspera = [];
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;

  fetchSimulado.mockImplementation(async (url) => {
    const { pathname: ruta, searchParams } = new URL(url);
    if (ruta === '/api/v1/usuarios/yo/preferencias-notificaciones') {
      return respuesta(200, {
        datos: {
          recordatorios: true,
          listaEspera: true,
          resenas: true,
          volver: null,
          volverPreguntadoVeces: 0,
          volverPreguntadoCitaId: null,
        },
      });
    }
    if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: mockPerfil });
    if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
    if (ruta === '/api/v1/invitaciones/mias') return respuesta(200, { datos: [] });
    if (ruta === '/api/v1/lista-espera/mias') {
      return respuesta(200, { datos: mockInscripcionesEspera });
    }
    if (ruta === '/api/v1/notificaciones') {
      return respuesta(200, {
        datos: [],
        meta: { limite: 20, siguienteCursor: null, noLeidas: 0 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/mis-redes`) {
      return respuesta(200, { datos: { enlaces: {}, publicar: true } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`) {
      return respuesta(200, {
        datos: {
          nombreVisible: 'Ana',
          urlFoto: null,
          barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
          aceptaReservas: true,
          servicios: [],
        },
      });
    }
    if (ruta.endsWith('/portafolio')) {
      return respuesta(200, { datos: [], meta: { total: 0, siguienteCursor: null } });
    }
    if (ruta === '/api/v1/barberias') {
      const lista = searchParams.get('favoritas') === 'true' ? mockFavoritas : [];
      return respuesta(200, { datos: lista, meta: { pagina: 1, limite: 10, total: lista.length } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, {
        datos: {
          id: BARBERIA_ID,
          nombre: 'Barbería Centro',
          descripcion: null,
          direccion: 'Av. Amazonas 123',
          telefono: '+593991234567',
          urlPortada: null,
          abierta: true,
          visibleParaClientes: true,
          fechaRegresoEn: null,
          cierraA: '20:00',
          calificacionPromedio: '4.80',
          totalResenas: 12,
          esFavorita: true,
          precioDesde: '12.00',
          latitud: null,
          longitud: null,
          horarios: [],
          cierres: [],
          zonaHoraria: 'America/Guayaquil',
          reglas: {
            minutosMinCancelacion: 120,
            minutosMinAnticipacion: 30,
            diasMaxAnticipacion: 30,
            maxCitasActivas: 3,
          },
        },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/servicios`) {
      return respuesta(200, {
        datos: [
          {
            id: SERVICIO_ID,
            nombre: 'Corte clásico',
            descripcion: null,
            precio: '12.00',
            duracionMinutos: 30,
          },
        ],
        meta: { total: 1 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
      return respuesta(200, {
        datos: [
          {
            id: BARBERO_ID,
            nombreVisible: 'Luis',
            urlFoto: null,
            servicios: [SERVICIO_ID],
            calificacionPromedio: '4.90',
            totalResenas: 5,
            totalTrabajos: 0,
            miniaturasPortafolio: [],
          },
        ],
        meta: { total: 1 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad/dias`) {
      return respuesta(200, {
        datos: [
          {
            fecha: '2026-12-08',
            disponible: true,
            libres: 3,
            cerrado: false,
            primerInicio: '2026-12-08T15:00:00.000Z',
          },
          {
            fecha: '2026-12-09',
            disponible: true,
            libres: 2,
            cerrado: false,
            primerInicio: '2026-12-09T15:00:00.000Z',
          },
        ],
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad`) {
      const fecha = searchParams.get('fecha') ?? '2026-12-08';
      return respuesta(200, {
        datos: {
          fecha,
          horarios: [{ iniciaEn: `${fecha}T15:00:00.000Z` }],
        },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/horarios`) {
      return respuesta(200, {
        datos: [
          {
            id: 'h-gen-1',
            barberoId: null,
            diaSemana: 1,
            horaApertura: '09:00',
            horaCierre: '20:00',
            inicioPausa: '13:00',
            finPausa: '14:00',
          },
          {
            id: 'h-bar-1',
            barberoId: BARBERO_ID,
            diaSemana: 1,
            horaApertura: '09:00',
            horaCierre: '20:00',
            inicioPausa: '13:00',
            finPausa: '14:00',
          },
        ],
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/bloqueos`) {
      return respuesta(200, { datos: [], meta: { pagina: 1, limite: 50, total: 0 } });
    }
    if (ruta.includes('/agenda')) {
      return respuesta(200, {
        datos: {
          zonaHoraria: 'America/Guayaquil',
          dias: [{ fecha: '2026-12-04', citas: [], bloqueos: [] }],
        },
      });
    }
    return respuesta(200, { datos: [] });
  });
});

afterEach(async () => {
  if (desmontarActual) {
    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;
  }
  jest.useRealTimers();
});

describe('E4B.E (T8.14): rutas reales de Perfil 2.0', () => {
  it('en modo cliente navega desde Perfil a Editar, Preferencias de notificaciones y Eliminar mi cuenta', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.queryByTestId('boton-abrir-mi-disponibilidad')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));
    expect(await screen.findByTestId('seccion-foto-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-abrir-preferencias-notificaciones'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-abrir-eliminar-cuenta'));
    expect(await screen.findByTestId('campo-confirmacion-eliminar')).toBeTruthy();
  });

  it('en modo barbero navega desde Perfil a Editar, Preferencias de notificaciones y Eliminar mi cuenta', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));
    expect(await screen.findByTestId('seccion-foto-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));

    await waitFor(() => expect(screen.getByTestId('pantalla-perfil')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('boton-abrir-preferencias-notificaciones'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));

    await waitFor(() => expect(screen.getByTestId('pantalla-perfil')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('boton-abrir-eliminar-cuenta'));
    expect(await screen.findByTestId('campo-confirmacion-eliminar')).toBeTruthy();
  });

  it('T10.143 (D-113): con rutas reales recorre Perfil → Mi disponibilidad → Editar mi día', async () => {
    const membresiaConPermiso: MembresiaUsuario = {
      ...MEMBRESIA_BARBERO,
      puedeEditarHorario: true,
    };
    mockPerfil = crearPerfil([membresiaConPermiso]);
    mockAlmacen.set('barberly.membresiaActiva', membresiaConPermiso.id);
    await montarApp('/(barbero)/agenda/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    const filaDisponibilidad = screen.getByTestId('boton-abrir-mi-disponibilidad');
    await fireEvent.press(filaDisponibilidad);

    expect(await screen.findByTestId('pantalla-disponibilidad')).toBeTruthy();
    const diaLunes = await screen.findByTestId('dia-horario-lunes');
    await fireEvent.press(diaLunes);

    expect(await screen.findByTestId('pantalla-editar-dia')).toBeTruthy();
    expect(await screen.findByTestId('tarjeta-trabajo-dia')).toBeTruthy();
    expect(screen.getByTestId('boton-guardar-horario')).toBeTruthy();
  });

  it('T10.144 (D-114): Eliminar mi cuenta abierta sin historial vuelve al Perfil de su propio grupo', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/perfil/eliminar-cuenta');

    expect(await screen.findByTestId('campo-confirmacion-eliminar')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Eliminar mi cuenta.' })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-lista-espera')).toBeTruthy();
    expect(screen.queryByTestId('boton-abrir-mi-disponibilidad')).toBeNull();

    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;

    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/perfil/eliminar-cuenta');

    expect(await screen.findByTestId('campo-confirmacion-eliminar')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Eliminar mi cuenta.' })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-mi-disponibilidad')).toBeTruthy();
    expect(screen.queryByTestId('boton-abrir-lista-espera')).toBeNull();
  });
});

describe('T10.145 (D-114): rutas reales de cada acceso desde Perfil (cliente y barbero)', () => {
  it.each([
    ['Campana (Bandeja)', 'boton-notificaciones', 'pantalla-notificaciones', 'boton-volver'],
    ['Editar perfil', 'boton-editar-perfil', 'seccion-foto-perfil', 'boton-volver'],
    ['Cambiar rol', 'boton-abrir-cambiar-rol', 'opcion-rol-cliente', 'boton-volver'],
    ['Favoritas', 'boton-abrir-favoritas', 'favoritas-vacio', 'boton-volver'],
    ['Lista de espera', 'boton-abrir-lista-espera', 'pantalla-lista-espera', 'boton-volver'],
    ['Avisos', 'boton-abrir-preferencias-notificaciones', 'switch-recordatorios', 'boton-volver'],
    ['Contraseña', 'boton-abrir-cambiar-clave', 'campo-clave-actual', 'boton-volver'],
    ['Invitaciones', 'boton-abrir-invitaciones', 'pantalla-invitaciones', 'boton-volver'],
    ['Ayuda', 'boton-abrir-ayuda', 'faq-pregunta-0', 'boton-volver'],
    ['Términos', 'boton-abrir-terminos', 'boton-volver-legal', 'boton-volver-legal'],
    ['Política', 'boton-abrir-privacidad', 'boton-volver-legal', 'boton-volver-legal'],
    [
      'Eliminar mi cuenta',
      'boton-abrir-eliminar-cuenta',
      'campo-confirmacion-eliminar',
      'boton-volver',
    ],
  ] as const)(
    'cliente: %s abre su pantalla desde Perfil y atrás vuelve a Perfil',
    async (_nombre, botonAcceso, marcadorDestino, botonAtras) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
      mockAlmacen.set('barberly.membresiaActiva', 'cliente');
      await montarApp('/(cliente)/(pestanas)/perfil');

      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
      await fireEvent.press(screen.getByTestId(botonAcceso));
      expect(await screen.findByTestId(marcadorDestino)).toBeTruthy();

      await fireEvent.press(screen.getByTestId(botonAtras));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    },
  );

  it.each([
    ['Campana (Bandeja)', 'boton-notificaciones', 'pantalla-notificaciones', 'boton-volver'],
    ['Editar perfil', 'boton-editar-perfil', 'seccion-foto-perfil', 'boton-volver'],
    ['Cambiar rol', 'boton-abrir-cambiar-rol', 'opcion-rol-cliente', 'boton-volver'],
    [
      'Mi disponibilidad',
      'boton-abrir-mi-disponibilidad',
      'pantalla-disponibilidad',
      'boton-volver',
    ],
    ['Mi enlace', 'boton-abrir-mi-enlace', 'aviso-sin-base-publica', 'boton-volver'],
    [
      'Mis trabajos',
      'boton-abrir-mis-trabajos',
      'pantalla-mis-trabajos',
      'boton-volver-mis-trabajos',
    ],
    ['Mis redes', 'boton-abrir-mis-redes', 'titulo-pantalla', 'boton-volver'],
    ['Avisos', 'boton-abrir-preferencias-notificaciones', 'switch-recordatorios', 'boton-volver'],
    ['Contraseña', 'boton-abrir-cambiar-clave', 'campo-clave-actual', 'boton-volver'],
    ['Invitaciones', 'boton-abrir-invitaciones', 'pantalla-invitaciones', 'boton-volver'],
    ['Ayuda', 'boton-abrir-ayuda', 'faq-pregunta-0', 'boton-volver'],
    ['Términos', 'boton-abrir-terminos', 'boton-volver-legal', 'boton-volver-legal'],
    ['Política', 'boton-abrir-privacidad', 'boton-volver-legal', 'boton-volver-legal'],
    [
      'Eliminar mi cuenta',
      'boton-abrir-eliminar-cuenta',
      'campo-confirmacion-eliminar',
      'boton-volver',
    ],
  ] as const)(
    'barbero: %s abre su pantalla desde Perfil y atrás vuelve a Perfil',
    async (_nombre, botonAcceso, marcadorDestino, botonAtras) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
      mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      await montarApp('/(barbero)/agenda/(pestanas)/perfil');

      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
      await fireEvent.press(screen.getByTestId(botonAcceso));
      expect(await screen.findByTestId(marcadorDestino)).toBeTruthy();

      await fireEvent.press(screen.getByTestId(botonAtras));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    },
  );
});

describe('T10.146 (D-114): rutas reales de Bandeja Premium (ajustes → Avisos y sin historial)', () => {
  it('cliente: Perfil → campana → ajustes → Avisos → atrás → Bandeja → atrás → Perfil', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-notificaciones'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ajustes-avisos'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('barbero: Perfil → campana → ajustes → Avisos → atrás → Bandeja → atrás → Perfil', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-notificaciones'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ajustes-avisos'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('cliente: bandeja abierta sin historial vuelve a Explorar', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/notificaciones');

    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
  });

  it('barbero: bandeja abierta sin historial vuelve a Hoy', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/notificaciones');

    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('titulo-agenda')).toBeTruthy();
  });
});

describe('T10.147 (D-114): rutas reales de Avisos Premium (cliente y barbero, con y sin historial)', () => {
  it('cliente: desde Perfil abre Avisos en modo cliente y vuelve a Perfil', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', 'cliente');
    await montarApp('/(cliente)/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-abrir-preferencias-notificaciones'));

    expect(await screen.findByTestId('pantalla-avisos')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Elige tus avisos.' })).toBeTruthy();
    expect(screen.getByText('Tú decides')).toBeTruthy();
    expect(screen.getByText('Confirmación de tus citas')).toBeTruthy();
    expect(screen.queryByText('Bloqueos que no se aprueban')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('barbero: desde Perfil abre Avisos en modo barbero y vuelve a Perfil', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-abrir-preferencias-notificaciones'));

    expect(await screen.findByTestId('pantalla-avisos')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Elige tus avisos.' })).toBeTruthy();
    expect(screen.getByText('Cuando reservas como cliente')).toBeTruthy();
    expect(screen.getByText('Bloqueos que no se aprueban')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('cliente: Avisos abierto sin historial vuelve al Perfil del cliente', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/perfil/notificaciones');

    expect(await screen.findByTestId('pantalla-avisos')).toBeTruthy();
    expect(screen.getByText('Tú decides')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-lista-espera')).toBeTruthy();
    expect(screen.queryByTestId('boton-abrir-mi-disponibilidad')).toBeNull();
  });

  it('barbero: Avisos abierto sin historial vuelve al Perfil del barbero', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/perfil/notificaciones');

    expect(await screen.findByTestId('pantalla-avisos')).toBeTruthy();
    expect(screen.getByText('Cuando reservas como cliente')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-mi-disponibilidad')).toBeTruthy();
    expect(screen.queryByTestId('boton-abrir-lista-espera')).toBeNull();
  });
});

describe('T10.148 (D-114): rutas reales de Editar perfil y Contraseña (con y sin historial)', () => {
  it('cliente: desde Perfil abre Editar perfil (nota cliente) y Contraseña y vuelve a Perfil', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));
    expect(await screen.findByRole('header', { name: 'Edita tu perfil.' })).toBeTruthy();
    expect(screen.getByText('Tu barbero ve tu nombre y teléfono en tus citas.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-abrir-cambiar-clave'));
    expect(await screen.findByRole('header', { name: 'Cambia tu contraseña.' })).toBeTruthy();
    expect(screen.getByTestId('requisitos-clave')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('barbero: desde Perfil abre Editar perfil (nota barbero) y Contraseña y vuelve a Perfil', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/(pestanas)/perfil');

    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));
    expect(await screen.findByRole('header', { name: 'Edita tu perfil.' })).toBeTruthy();
    expect(
      screen.getByText('El nombre que ven tus clientes lo cambia el propietario desde el panel.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-abrir-cambiar-clave'));
    expect(await screen.findByRole('header', { name: 'Cambia tu contraseña.' })).toBeTruthy();
    expect(screen.getByTestId('requisitos-clave')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('cliente: Editar perfil y Contraseña abiertos sin historial vuelven al Perfil del cliente', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/perfil/editar');
    expect(await screen.findByTestId('seccion-foto-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-lista-espera')).toBeTruthy();

    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;

    await montarApp('/(cliente)/perfil/cambiar-clave');
    expect(await screen.findByTestId('pantalla-cambiar-clave')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-lista-espera')).toBeTruthy();
  });

  it('barbero: Editar perfil y Contraseña abiertos sin historial vuelven al Perfil del barbero', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/perfil/editar');
    expect(await screen.findByTestId('seccion-foto-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-mi-disponibilidad')).toBeTruthy();

    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;

    await montarApp('/(barbero)/agenda/perfil/cambiar-clave');
    expect(await screen.findByTestId('pantalla-cambiar-clave')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-mi-disponibilidad')).toBeTruthy();
  });
});

interface NodoEstadoRuta {
  name?: string;
  key?: string;
  state?: { routes?: NodoEstadoRuta[] };
}

function extraerRutasCliente(
  estado: ReturnType<Awaited<ReturnType<typeof montarApp>>['getRouterState']>,
): NodoEstadoRuta[] {
  const buscar = (rutas: NodoEstadoRuta[] | undefined): NodoEstadoRuta[] | null => {
    if (!rutas) return null;
    for (const ruta of rutas) {
      if (ruta.name === '(cliente)' && ruta.state?.routes) {
        return ruta.state.routes;
      }
      const encontrada = buscar(ruta.state?.routes);
      if (encontrada) return encontrada;
    }
    return null;
  };
  return buscar(estado?.routes as NodoEstadoRuta[] | undefined) ?? [];
}

describe('T10.149 (D-114): rutas reales de Favoritas, Lista de espera y «Explorar barberías»', () => {
  it('Perfil → Favoritas → detalle de barbería → atrás → atrás regresa a Perfil', async () => {
    mockPerfil = crearPerfil([]);
    mockFavoritas = [
      {
        id: BARBERIA_ID,
        nombre: 'Barbería Centro',
        direccion: 'Av. Amazonas 123',
        urlPortada: null,
        abierta: true,
        visibleParaClientes: true,
        fechaRegresoEn: null,
        calificacionPromedio: '4.80',
        totalResenas: 12,
        esFavorita: true,
        distanciaKm: null,
        proximoHorarioHoy: null,
        precioDesde: '12.00',
        zonaHoraria: 'America/Guayaquil',
      },
    ];

    await montarApp('/(cliente)/(pestanas)/perfil');
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-abrir-favoritas'));
    expect(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`tarjeta-barberia-${BARBERIA_ID}`));
    expect(await screen.findByTestId('barra-reserva-barberia')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('Perfil → Lista de espera → Ver horarios (con y sin barbero) → atrás → atrás regresa a Perfil con params exactos', async () => {
    mockPerfil = crearPerfil([]);
    mockInscripcionesEspera = [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        fecha: '2026-12-08',
        barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
        servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
        barbero: { id: BARBERO_ID, nombreVisible: 'Luis' },
        creadoEn: '2026-12-04T15:00:00.000Z',
      },
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
        fecha: '2026-12-09',
        barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
        servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
        barbero: null,
        creadoEn: '2026-12-04T15:05:00.000Z',
      },
    ];

    const app = await montarApp('/(cliente)/(pestanas)/perfil');
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-abrir-lista-espera'));
    expect(
      await screen.findByTestId('boton-ver-horarios-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
    ).toBeTruthy();

    // 1. Con barbero específico
    await fireEvent.press(
      screen.getByTestId('boton-ver-horarios-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
    );
    expect(await screen.findByTestId('dia-2026-12-08')).toBeTruthy();
    expect(app.getSearchParams()).toMatchObject({
      id: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      barberoId: BARBERO_ID,
      fecha: '2026-12-08',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByTestId('pantalla-lista-espera')).toBeTruthy();

    // 2. Con «Cualquiera disponible» (sin clave barberoId)
    await fireEvent.press(
      screen.getByTestId('boton-ver-horarios-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'),
    );
    expect(await screen.findByTestId('dia-2026-12-09')).toBeTruthy();
    const paramsSinBarbero = app.getSearchParams();
    expect(paramsSinBarbero).toMatchObject({
      id: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      fecha: '2026-12-09',
    });
    expect(paramsSinBarbero.barberoId).toBeUndefined();

    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByTestId('pantalla-lista-espera')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it('Favoritas y Lista de espera abiertas sin historial vuelven al Perfil del cliente', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/perfil/favoritas');
    expect(await screen.findByTestId('favoritas-vacio')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;

    await montarApp('/(cliente)/perfil/lista-espera');
    expect(await screen.findByTestId('sin-lista-espera')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
  });

  it.each([
    ['Favoritas', 'boton-abrir-favoritas', 'favoritas-vacio'],
    ['Lista de espera', 'boton-abrir-lista-espera', 'sin-lista-espera'],
  ] as const)(
    '«Explorar barberías» desde %s vacío deja una sola (pestanas) con misma key, Explorar activa, canGoBack() falso y permite volver a Perfil → Favoritas → atrás',
    async (_nombre, botonAcceso, marcadorVacio) => {
      mockPerfil = crearPerfil([]);
      const app = await montarApp('/(cliente)/(pestanas)/perfil');
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

      const rutasIniciales = extraerRutasCliente(app.getRouterState());
      const keyPestanasInicial = rutasIniciales.find((r) => r.name === '(pestanas)')?.key;
      expect(keyPestanasInicial).toBeTruthy();

      await fireEvent.press(screen.getByTestId(botonAcceso));
      expect(await screen.findByTestId(marcadorVacio)).toBeTruthy();

      await fireEvent.press(screen.getByTestId('boton-explorar'));
      await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
      expect(await screen.findByTestId('explorar')).toBeTruthy();

      const rutasFinales = extraerRutasCliente(app.getRouterState());
      expect(rutasFinales).toHaveLength(1);
      expect(rutasFinales[0]?.name).toBe('(pestanas)');
      expect(rutasFinales[0]?.key).toBe(keyPestanasInicial);
      expect(screen.getByRole('tab', { name: 'Explorar' }).props.accessibilityState.selected).toBe(
        true,
      );
      expect(testRouter.canGoBack()).toBe(false);

      // Vuelve a abrir Perfil → Favoritas y atrás regresa a Perfil sin duplicados.
      await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-abrir-favoritas'));
      expect(await screen.findByTestId('favoritas-vacio')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-volver'));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    },
  );

  it.each([
    ['Favoritas sin historial', '/(cliente)/perfil/favoritas', 'favoritas-vacio'],
    ['Lista de espera sin historial', '/(cliente)/perfil/lista-espera', 'sin-lista-espera'],
  ] as const)(
    '«Explorar barberías» desde %s crea una sola (pestanas) y abre Explorar con canGoBack() falso',
    async (_nombre, rutaInicial, marcadorVacio) => {
      mockPerfil = crearPerfil([]);
      const app = await montarApp(rutaInicial);
      expect(await screen.findByTestId(marcadorVacio)).toBeTruthy();

      await fireEvent.press(screen.getByTestId('boton-explorar'));
      await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
      expect(await screen.findByTestId('explorar')).toBeTruthy();

      const rutasFinales = extraerRutasCliente(app.getRouterState());
      expect(rutasFinales).toHaveLength(1);
      expect(rutasFinales[0]?.name).toBe('(pestanas)');
      expect(testRouter.canGoBack()).toBe(false);
    },
  );
});
