// E4B.E (T8.14): rutas reales (renderRouter) de Perfil 2.0 y sus subpantallas en modo cliente
// (/perfil/editar, /perfil/notificaciones, /perfil/eliminar-cuenta) y modo barbero
// (/agenda/perfil/editar, /agenda/perfil/notificaciones, /agenda/perfil/eliminar-cuenta).
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import type { MembresiaUsuario, PerfilUsuario } from '@/api/contrato';

jest.setTimeout(30_000);

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';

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
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;

  fetchSimulado.mockImplementation(async (url) => {
    const { pathname: ruta } = new URL(url);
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
    if (ruta === '/api/v1/barberias') {
      return respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, {
        datos: { id: BARBERIA_ID, nombre: 'Barbería Centro', zonaHoraria: 'America/Guayaquil' },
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
