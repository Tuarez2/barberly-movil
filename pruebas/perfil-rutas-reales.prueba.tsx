// E4B.E (T8.14): rutas reales (renderRouter) de Perfil 2.0 y sus subpantallas en modo cliente
// (/perfil/editar, /perfil/notificaciones, /perfil/eliminar-cuenta) y modo barbero
// (/agenda/perfil/editar, /agenda/perfil/notificaciones, /agenda/perfil/eliminar-cuenta).
import { notifyManager } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, testRouter } from 'expo-router/testing-library';

import type {
  BarberiaListada,
  DiaAgenda,
  InscripcionEspera,
  MembresiaUsuario,
  PerfilUsuario,
} from '@/api/contrato';
import { borrarCacheUsuario } from '@/api/persistencia-cache';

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
let responderPerfil: (() => Promise<Response>) | undefined;
let usarDatosAgenda = false;
const HOY = '2026-12-04';
const OTRO_DIA = '2026-12-03';
let mockFavoritas: BarberiaListada[] = [];
let mockBarberias: BarberiaListada[] = [];
let mockInscripcionesEspera: InscripcionEspera[] = [];
let desmontarActual: (() => void) | undefined;

jest.mock('@/api/metodos-acceso', () => ({
  useMetodosAcceso: () => jest.requireActual('./metodos-falsos').metodos({ correo: true }),
}));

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

const MEMBRESIA_NORTE: MembresiaUsuario = {
  ...MEMBRESIA_BARBERO,
  id: 'm-barbero-2',
  barberoId: '00000000-0000-4000-8000-0000000000e2',
  barberia: { id: '00000000-0000-4000-8000-0000000000b2', nombre: 'Barbería Norte' },
};

function diaDeAgenda(fecha: string, norte: boolean): DiaAgenda {
  return {
    fecha,
    totalCitas: 1,
    completadas: 0,
    ingresos: '0.00',
    bloqueos: [],
    huecos: [],
    jornada: { inicio: '09:00', fin: '17:00' },
    citas: [
      {
        id: norte ? '00000000-0000-4000-8000-0000000000c2' : '00000000-0000-4000-8000-0000000000c1',
        estado: 'CONFIRMADA',
        iniciaEn: `${fecha}T17:00:00.000Z`,
        terminaEn: `${fecha}T17:45:00.000Z`,
        pendienteDeCierre: false,
        cliente: { nombre: norte ? 'Visita Norte' : 'Visita Centro', telefono: null },
        servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
        barbero: { id: norte ? MEMBRESIA_NORTE.barberoId! : BARBERO_ID, nombreVisible: 'Ana' },
      },
    ],
  };
}

const BARBERIA_LISTADA: BarberiaListada = {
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
  abreEn: null,
  precioDesde: '12.00',
  zonaHoraria: 'America/Guayaquil',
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

beforeEach(async () => {
  await borrarCacheUsuario('00000000-0000-4000-8000-000000000001');
  jest.clearAllMocks();
  desmontarActual = undefined;
  mockFavoritas = [];
  mockBarberias = [];
  mockInscripcionesEspera = [];
  responderPerfil = undefined;
  usarDatosAgenda = false;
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
    if (ruta === '/api/v1/usuarios/yo')
      return responderPerfil?.() ?? respuesta(200, { datos: mockPerfil });
    if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
    if (ruta === '/api/v1/invitaciones/mias') {
      // D-138: la fila de Perfil solo sale con invitaciones pendientes.
      const barberia = { id: 'b-invita', nombre: 'Barbería Norte' };
      const invitacion = { id: 'inv-1', rol: 'BARBERO', estado: 'INVITADO', barberia };
      return respuesta(200, { datos: [invitacion] });
    }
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
      const lista = searchParams.get('favoritas') === 'true' ? mockFavoritas : mockBarberias;
      return respuesta(200, { datos: lista, meta: { pagina: 1, limite: 10, total: lista.length } });
    }
    if (
      ruta === `/api/v1/barberias/${BARBERIA_ID}` ||
      ruta === `/api/v1/barberias/${MEMBRESIA_NORTE.barberia.id}`
    ) {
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
      if (usarDatosAgenda) {
        const norte = ruta.includes(MEMBRESIA_NORTE.barberia.id);
        const fecha = searchParams.get('fecha');
        return respuesta(200, {
          datos: {
            zonaHoraria: 'America/Guayaquil',
            dias: (fecha ? [fecha] : [OTRO_DIA, HOY]).map((dia) => diaDeAgenda(dia, norte)),
          },
        });
      }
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

describe('D-138: Perfil se pone al día al volver a él', () => {
  it.each([
    ['cliente', '/(cliente)/(pestanas)/perfil', '/(cliente)/(pestanas)/explorar', 'explorar'],
    [
      'barbero',
      '/(barbero)/agenda/(pestanas)/perfil',
      '/(barbero)/agenda/(pestanas)/hoy',
      'titulo-agenda',
    ],
  ] as const)(
    '%s: el nombre y el rol cambiados se ven al volver',
    async (rol, rutaPerfil, otraRuta, marca) => {
      const conRol = rol === 'barbero';
      mockPerfil = crearPerfil(conRol ? [MEMBRESIA_BARBERO] : []);
      if (conRol) mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      await montarApp(rutaPerfil);
      expect(await screen.findByLabelText('Ana Pérez')).toBeTruthy();

      await act(async () => router.navigate(otraRuta));
      expect(await screen.findByTestId(marca)).toBeTruthy();
      // Cambia en otro lado: el nombre y, en cada rol, su membresía.
      const cambiada = {
        ...MEMBRESIA_BARBERO,
        barberia: { ...MEMBRESIA_BARBERO.barberia, nombre: 'Barbería Sur' },
      };
      mockPerfil = { ...crearPerfil([cambiada]), nombre: 'Ana Zambrano' };
      await act(async () => router.navigate(rutaPerfil));

      expect(await screen.findByLabelText('Ana Zambrano')).toBeTruthy();
      expect(await screen.findByTestId('boton-abrir-cambiar-rol')).toBeTruthy();
      if (conRol) expect(screen.getByText('Barbería Sur')).toBeTruthy();
    },
  );
});

describe('T10.146 (D-114): rutas reales de Bandeja Premium (ajustes → Avisos y sin historial)', () => {
  it('cliente: Explorar → campana → ajustes → Avisos → atrás → Bandeja → atrás → Explorar', async () => {
    mockPerfil = crearPerfil([]);
    await montarApp('/(cliente)/(pestanas)/explorar');

    expect(await screen.findByTestId('explorar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-notificaciones'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ajustes-avisos'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
  });

  it('barbero: Hoy → campana → ajustes → Avisos → atrás → Bandeja → atrás → Hoy', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    await montarApp('/(barbero)/agenda/(pestanas)/hoy');

    expect(await screen.findByTestId('titulo-agenda')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-notificaciones'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-ajustes-avisos'));
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('titulo-agenda')).toBeTruthy();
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
    mockFavoritas = [BARBERIA_LISTADA];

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

type AppMontada = Awaited<ReturnType<typeof montarApp>>;

function comprobarPilaInicio(app: AppMontada, barbero: boolean) {
  const raiz = app.getRouterState()?.routes[0];
  const grupos = raiz?.state?.routes;
  expect(grupos?.map((ruta) => ruta.name)).toEqual([barbero ? '(barbero)' : '(cliente)']);
  const pestanas = grupos?.[0]?.state?.routes;
  expect(pestanas?.map((ruta) => ruta.name)).toEqual([
    barbero ? 'agenda/(pestanas)' : '(pestanas)',
  ]);
  expect(testRouter.canGoBack()).toBe(false);
  return pestanas?.[0]?.key;
}

async function abrirCambioDesdePerfil() {
  await fireEvent.press(await screen.findByTestId('boton-abrir-cambiar-rol'));
  expect(await screen.findByRole('header', { name: '¿Cómo entras ahora?' })).toBeTruthy();
}

describe.each([true, false])('T10.150 (AUT-09): cambios con historial %s', (historial) => {
  it.each([
    [MEMBRESIA_BARBERO.id, MEMBRESIA_NORTE.id, true],
    [MEMBRESIA_BARBERO.id, 'cliente', false],
    ['cliente', MEMBRESIA_BARBERO.id, true],
  ] as const)('%s → %s deja el destino como única pila', async (origen, destino, esBarbero) => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO, MEMBRESIA_NORTE]);
    mockAlmacen.set('barberly.membresiaActiva', origen);
    const prefijo = origen === 'cliente' ? '/(cliente)' : '/(barbero)/agenda';
    const app = await montarApp(
      prefijo + (historial ? '/(pestanas)/perfil' : '/perfil/cambiar-rol'),
    );
    if (historial) await abrirCambioDesdePerfil();
    expect(testRouter.canGoBack()).toBe(historial);
    await fireEvent.press(await screen.findByTestId(`opcion-rol-${destino}`));
    await waitFor(() => expect(app.getPathname()).toBe(esBarbero ? '/agenda/hoy' : '/explorar'));
    expect(await screen.findByTestId(esBarbero ? 'titulo-agenda' : 'explorar')).toBeTruthy();
    comprobarPilaInicio(app, esBarbero);
  });
});

describe('T10.150 (D-114): rutas reales, agenda, respaldo y opción activa', () => {
  it.each([false, true])(
    'reinicia el día y los datos al ir a B y volver a A (desde Semana: %s)',
    async (semana) => {
      usarDatosAgenda = true;
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO, MEMBRESIA_NORTE]);
      mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      const app = await montarApp(semana ? '/agenda/semana' : `/agenda/hoy?fecha=${OTRO_DIA}`);
      if (semana) await fireEvent.press(await screen.findByTestId(`dia-${OTRO_DIA}`));
      expect(await screen.findByTestId('boton-volver-hoy')).toBeTruthy();
      expect(await screen.findByTestId('cita-00000000-0000-4000-8000-0000000000c1')).toBeTruthy();
      const stackA = app.getRouterState()?.routes[0]?.state?.routes[0]?.state?.routes[0]?.key;
      expect(stackA).toBeTruthy();
      await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
      await abrirCambioDesdePerfil();

      const peticionesPrevias = fetchSimulado.mock.calls.length;
      await fireEvent.press(screen.getByTestId(`opcion-rol-${MEMBRESIA_NORTE.id}`));
      expect(
        await screen.findByTestId('cita-destacada-00000000-0000-4000-8000-0000000000c2'),
      ).toBeTruthy();
      expect(screen.queryByTestId(/^cita-.*c1$/)).toBeNull();
      expect(screen.queryByTestId('boton-volver-hoy')).toBeNull();
      expect(app.getPathname()).toBe('/agenda/hoy');
      const stackB = comprobarPilaInicio(app, true);
      expect(stackB).toBeTruthy();
      expect(stackB).not.toBe(stackA);
      const agendaPedida = fetchSimulado.mock.calls
        .slice(peticionesPrevias)
        .map(([url]) => new URL(url))
        .filter((url) => url.pathname.endsWith('/agenda'));
      expect(agendaPedida.some((url) => url.searchParams.get('fecha') === HOY)).toBe(true);
      expect(
        agendaPedida.every(
          (url) => url.pathname === `/api/v1/barberias/${MEMBRESIA_NORTE.barberia.id}/agenda`,
        ),
      ).toBe(true);

      await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
      await abrirCambioDesdePerfil();
      await fireEvent.press(screen.getByTestId(`opcion-rol-${MEMBRESIA_BARBERO.id}`));
      expect(
        await screen.findByTestId('cita-destacada-00000000-0000-4000-8000-0000000000c1'),
      ).toBeTruthy();
      expect(screen.queryByTestId(/^cita-.*c2$/)).toBeNull();
      expect(comprobarPilaInicio(app, true)).not.toBe(stackB);
    },
  );

  it.each([true, false])(
    'AUT-09 resuelve la opción que desaparece del perfil (queda otra: %s)',
    async (quedaOtra) => {
      mockPerfil = crearPerfil(
        quedaOtra ? [MEMBRESIA_BARBERO, MEMBRESIA_NORTE] : [MEMBRESIA_NORTE],
      );
      mockAlmacen.set('barberly.membresiaActiva', 'cliente');
      const app = await montarApp('/(cliente)/(pestanas)/perfil');
      await screen.findByTestId('pantalla-perfil');

      let entregar!: (respuesta: Response) => void;
      const perfilActualizado = new Promise<Response>((resolver) => {
        entregar = resolver;
      });
      responderPerfil = () => perfilActualizado;
      await abrirCambioDesdePerfil();
      await fireEvent.press(screen.getByTestId(`opcion-rol-${MEMBRESIA_NORTE.id}`));
      await act(async () => {
        mockPerfil = crearPerfil(quedaOtra ? [MEMBRESIA_BARBERO] : []);
        entregar(respuesta(200, { datos: mockPerfil }));
        responderPerfil = undefined;
      });

      await waitFor(() => expect(app.getPathname()).toBe(quedaOtra ? '/agenda/hoy' : '/explorar'));
      expect(await screen.findByTestId(quedaOtra ? 'titulo-agenda' : 'explorar')).toBeTruthy();
      if (quedaOtra) {
        comprobarPilaInicio(app, true);
        expect(
          fetchSimulado.mock.calls.some(
            ([url]) => new URL(url).pathname === `/api/v1/barberias/${BARBERIA_ID}/agenda`,
          ),
        ).toBe(true);
      }
    },
  );

  it.each(['cliente', 'barbero'])(
    'tocar la opción activa desde Perfil de %s vuelve sin guardar ni reiniciar',
    async (modo) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
      const id = modo === 'cliente' ? 'cliente' : MEMBRESIA_BARBERO.id;
      mockAlmacen.set('barberly.membresiaActiva', id);
      const rutaPerfil = modo === 'cliente' ? '/perfil' : '/agenda/perfil';
      const app = await montarApp(rutaPerfil);
      const raiz = () => app.getRouterState()?.routes[0]?.state?.routes[0]?.state?.routes[0]?.key;
      const anterior = raiz();
      expect(anterior).toBeTruthy();
      await abrirCambioDesdePerfil();
      const escrituras = jest.mocked(SecureStore.setItemAsync).mock.calls.length;
      await fireEvent.press(screen.getByTestId(`opcion-rol-${id}`));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
      expect(app.getPathname()).toBe(rutaPerfil);
      expect(raiz()).toBe(anterior);
      expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(escrituras);
    },
  );

  it('tocar la opción activa de barbero desde un enlace de cliente abre Hoy sin guardar', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    const app = await montarApp('/(cliente)/perfil/cambiar-rol');
    const opcion = await screen.findByTestId(`opcion-rol-${MEMBRESIA_BARBERO.id}`);
    expect(opcion.props.accessibilityState).toMatchObject({ checked: true });
    const escrituras = jest.mocked(SecureStore.setItemAsync).mock.calls.length;
    await fireEvent.press(opcion);
    expect(await screen.findByTestId('titulo-agenda')).toBeTruthy();
    comprobarPilaInicio(app, true);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(escrituras);
  });

  it('desde Cómo usarás Barlis, Invitaciones abre con Explorar debajo (D-116) y vuelve a Explorar', async () => {
    mockPerfil = crearPerfil([]);
    mockAlmacen.set(`barberly.eleccionUsoPendiente.${mockPerfil.id}`, '1');
    const app = await montarApp('/(autenticacion)/como-usaras');
    await fireEvent.press(await screen.findByTestId('opcion-soy-barbero'));
    expect(await screen.findByTestId('pantalla-invitaciones')).toBeTruthy();
    // D-116: la pila se arma siempre como [Explorar, Invitaciones].
    expect(testRouter.canGoBack()).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
    expect(app.getPathname()).toBe('/explorar');
  });
});

describe('T10.150 (AUT-09): el refresco lento del perfil no controla la navegación', () => {
  it.each([
    ['cliente', '/explorar', 'explorar', '/perfil'],
    [MEMBRESIA_NORTE.id, '/agenda/hoy', 'titulo-agenda', '/agenda/perfil'],
  ] as const)(
    'desde Barbero hacia %s navega antes de recibir el perfil y respeta la pestaña elegida',
    async (destino, inicio, marcador, rutaPerfil) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO, MEMBRESIA_NORTE]);
      mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      const app = await montarApp('/(barbero)/agenda/(pestanas)/perfil');
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();

      let entregar!: (respuesta: Response) => void;
      const respuestaEnEspera = new Promise<Response>((resolver) => {
        entregar = resolver;
      });
      const pedirPerfilLento = jest.fn(() => respuestaEnEspera);
      responderPerfil = pedirPerfilLento;
      try {
        await abrirCambioDesdePerfil();
        await waitFor(() => expect(pedirPerfilLento).toHaveBeenCalledTimes(1));
        await fireEvent.press(screen.getByTestId(`opcion-rol-${destino}`));
        await waitFor(() => expect(app.getPathname()).toBe(inicio));
        expect(await screen.findByTestId(marcador)).toBeTruthy();
        comprobarPilaInicio(app, destino !== 'cliente');

        await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
        expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
        expect(app.getPathname()).toBe(rutaPerfil);

        await act(async () => {
          mockPerfil = { ...mockPerfil, nombre: 'Nombre Actualizado' };
          entregar(respuesta(200, { datos: mockPerfil }));
          responderPerfil = undefined;
        });

        expect(await screen.findByLabelText('Nombre Actualizado')).toBeTruthy();
        expect(app.getPathname()).toBe(rutaPerfil);
      } finally {
        await act(async () => {
          entregar(respuesta(200, { datos: mockPerfil }));
          responderPerfil = undefined;
        });
      }
    },
  );
});

describe('T10.151 (D-114): Ayuda Premium en rutas reales', () => {
  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ] as const)(
    'vuelve al Perfil correcto (barbero: %s, historial: %s)',
    async (barbero, historial) => {
      mockPerfil = crearPerfil(barbero ? [MEMBRESIA_BARBERO] : []);
      if (barbero) mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      const grupo = barbero ? '/(barbero)/agenda' : '/(cliente)';
      const rutaPerfil = barbero ? '/agenda/perfil' : '/perfil';
      const app = await montarApp(grupo + (historial ? '/(pestanas)/perfil' : '/perfil/ayuda'));

      if (historial) await fireEvent.press(await screen.findByTestId('boton-abrir-ayuda'));
      expect(await screen.findByRole('header', { name: '¿En qué te ayudamos?' })).toBeTruthy();
      expect(
        screen.getByRole('button', {
          name: barbero ? '¿Cómo bloqueo un horario?' : '¿Cómo cancelo o cambio una cita?',
          expanded: true,
        }),
      ).toBeTruthy();
      expect(testRouter.canGoBack()).toBe(historial);

      await fireEvent.press(screen.getByTestId('boton-volver'));
      expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
      expect(app.getPathname()).toBe(rutaPerfil);
    },
  );
});

describe('T10.152 (D-114): accesos y respaldos pendientes de Perfil Premium', () => {
  it.each([true, false])('Ver todas vuelve a Explorar con historial %s', async (historial) => {
    mockPerfil = crearPerfil([]);
    mockBarberias = [BARBERIA_LISTADA];
    const app = await montarApp(historial ? '/explorar' : '/(cliente)/barberias');
    if (historial) await fireEvent.press(await screen.findByTestId('ver-todas'));
    expect(await screen.findByTestId('todas-barberias')).toBeTruthy();
    expect(testRouter.canGoBack()).toBe(historial);
    await fireEvent.press(screen.getByTestId('boton-atras'));
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
  });

  it.each([
    ['/agenda/perfil/invitaciones', 'pantalla-invitaciones', 'boton-volver', '/agenda/perfil'],
    ['/agenda/perfil/cambiar-rol', 'opcion-rol-cliente', 'boton-volver', '/agenda/perfil'],
    ['/agenda/perfil/redes', 'titulo-pantalla', 'boton-volver', '/agenda/perfil'],
    ['/agenda/perfil/enlace', 'titulo-pantalla', 'boton-volver', '/agenda/perfil'],
    [
      '/agenda/perfil/trabajos',
      'pantalla-mis-trabajos',
      'boton-volver-mis-trabajos',
      '/agenda/perfil',
    ],
    ['/agenda/disponibilidad', 'pantalla-disponibilidad', 'boton-volver', '/agenda/hoy'],
  ] as const)(
    '%s abierta sin historial vuelve al respaldo',
    async (ruta, pantalla, atras, respaldo) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
      mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
      const app = await montarApp(ruta);
      expect(await screen.findByTestId(pantalla)).toBeTruthy();
      expect(testRouter.canGoBack()).toBe(false);
      await fireEvent.press(screen.getByTestId(atras));
      await waitFor(() => expect(app.getPathname()).toBe(respaldo));
      expect(
        await screen.findByTestId(respaldo === '/agenda/hoy' ? 'agenda-hoy' : 'pantalla-perfil'),
      ).toBeTruthy();
    },
  );

  it('Cambiar rol de cliente abierta sin historial vuelve a Perfil', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', 'cliente');
    const app = await montarApp('/(cliente)/perfil/cambiar-rol');
    expect(await screen.findByTestId('opcion-rol-cliente')).toBeTruthy();
    expect(testRouter.canGoBack()).toBe(false);
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(app.getPathname()).toBe('/perfil');
  });
});
