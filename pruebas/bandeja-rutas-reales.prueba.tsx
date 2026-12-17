// E4B.D (T8.10): rutas reales (renderRouter) de la bandeja de notificaciones en modo cliente
// (Explorar → campana → /notificaciones → detalle de cita) y modo barbero
// (Hoy → campana → /agenda/notificaciones → /agenda/hoy y actualización del punto rojo).
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { renderRouter } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import type {
  BarberiaListada,
  CitaConFoto,
  MembresiaUsuario,
  NotificacionUsuario,
  PerfilUsuario,
} from '@/api/contrato';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';

jest.setTimeout(30_000);
const SERVICIO_ID = '00000000-0000-4000-8000-0000000000a1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';
const CITA_ID = '00000000-0000-4000-8000-0000000000c1';
const NOTIF_CLIENTE_ID = '00000000-0000-4000-8000-0000000000d1';
const NOTIF_BARBERO_ID = '00000000-0000-4000-8000-0000000000d2';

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

function crearPerfil(
  notificacionesNoLeidas: number,
  membresias: MembresiaUsuario[] = [],
): PerfilUsuario {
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
    consultasIaRestantes: 5,
    pruebasIaRestantes: 2,
    renuevaEn: '2026-12-05T05:00:00.000Z',
    notificacionesNoLeidas,
    membresias,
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
  calificacionPromedio: '0.00',
  totalResenas: 0,
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  precioDesde: '8.00',
  zonaHoraria: 'America/Guayaquil',
};

const CITA_DETALLE: CitaConFoto = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: '2026-12-05T15:00:00.000Z',
  terminaEn: '2026-12-05T15:45:00.000Z',
  duracionReserva: 45,
  precioReserva: '12.00',
  anticipoVenceEn: null,
  barberia: {
    id: BARBERIA_ID,
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
    latitud: null,
    longitud: null,
    nombre: 'Barbería Centro',
    direccion: 'Av. Amazonas 123',
    telefono: '+593991234567',
  },
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Luis', urlFoto: null },
  puedeCancelar: true,
  tieneResena: false,
  puedeResenar: false,
  resena: null,
  notas: null,
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  urlFotoReferencia: null,
  cancelableHastaEn: null,
  anticipoPagado: null,
};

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
});

afterEach(async () => {
  if (desmontarActual) {
    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;
  }
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('E4B.D (T8.10): rutas reales de bandeja en modo cliente y modo barbero', () => {
  it.each(['web', 'android'] as const)('cliente en %s: abre una cita', async (sistema) => {
    jest.replaceProperty(Platform, 'OS', sistema);
    mockPerfil = crearPerfil(1, []);
    let notificacionActual: NotificacionUsuario = {
      id: NOTIF_CLIENTE_ID,
      tipo: 'CITA_CREADA',
      titulo: 'Cita confirmada',
      cuerpo: 'Tu cita de Corte clásico en Barbería Centro',
      datos: { tipo: 'CITA_CREADA', citaId: CITA_ID },
      leidaEn: null,
      creadoEn: AHORA.toISOString(),
    };

    fetchSimulado.mockImplementation(async (url, init) => {
      const { pathname: ruta } = new URL(url);
      if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: mockPerfil });
      if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (ruta === '/api/v1/barberias') {
        return respuesta(200, {
          datos: [BARBERIA_LISTADA],
          meta: { pagina: 1, limite: 10, total: 1 },
        });
      }
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [notificacionActual],
          meta: {
            limite: 20,
            siguienteCursor: null,
            noLeidas: notificacionActual.leidaEn ? 0 : 1,
          },
        });
      }
      if (ruta === `/api/v1/notificaciones/${NOTIF_CLIENTE_ID}/leida` && init?.method === 'PATCH') {
        notificacionActual = { ...notificacionActual, leidaEn: AHORA.toISOString() };
        mockPerfil = { ...mockPerfil, notificacionesNoLeidas: 0 };
        return respuesta(200, { datos: notificacionActual });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: CITA_DETALLE });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: `No existe ${ruta}` } });
    });

    await montarApp('/');

    expect(await screen.findByTestId('explorar')).toBeTruthy();
    expect(screen.getByTestId('punto-notificaciones')).toBeTruthy();

    for (const metodo of [
      Notifications.useLastNotificationResponse,
      Notifications.setNotificationHandler,
      Notifications.addNotificationReceivedListener,
    ]) {
      if (sistema === 'web') {
        expect(metodo).not.toHaveBeenCalled();
      } else {
        expect(metodo).toHaveBeenCalled();
      }
    }

    await fireEvent.press(screen.getByTestId('boton-notificaciones'));

    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();
    expect(await screen.findByTestId(`notificacion-${NOTIF_CLIENTE_ID}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`notificacion-${NOTIF_CLIENTE_ID}`));

    expect(await screen.findByText(/^Corte clásico · /)).toBeTruthy();
    // D-101: la barbería va en el ticket y en su tarjeta.
    expect(screen.getAllByText('Barbería Centro')).toHaveLength(2);
    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalledWith(
        expect.stringContaining(`/notificaciones/${NOTIF_CLIENTE_ID}/leida`),
        expect.objectContaining({ method: 'PATCH' }),
      );
    });
  });

  it('barbero: desde Hoy toca la campana, abre /agenda/notificaciones, toca aviso y vuelve a Hoy sin punto rojo', async () => {
    mockPerfil = crearPerfil(1, [MEMBRESIA_BARBERO]);
    let notificacionActual: NotificacionUsuario = {
      id: NOTIF_BARBERO_ID,
      // E4B.L: el bloqueo rechazado lleva al barbero a su agenda (los de cita abren su detalle).
      tipo: 'BLOQUEO_RECHAZADO',
      titulo: 'Bloqueo no aprobado',
      cuerpo: 'Tu bloqueo del sáb 5 dic, 10:00 a 11:00 no fue aprobado.',
      datos: {
        tipo: 'BLOQUEO_RECHAZADO',
        barberiaId: BARBERIA_ID,
        bloqueoId: '00000000-0000-4000-8000-0000000000c9',
      },
      leidaEn: null,
      creadoEn: AHORA.toISOString(),
    };

    fetchSimulado.mockImplementation(async (url, init) => {
      const { pathname: ruta, searchParams } = new URL(url);
      if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: mockPerfil });
      if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
        return respuesta(200, { datos: { zonaHoraria: 'America/Guayaquil' } });
      }
      if (ruta === `/api/v1/barberias/${BARBERIA_ID}/agenda`) {
        const fecha = searchParams.get('fecha') ?? '2026-12-04';
        return respuesta(200, {
          datos: {
            zonaHoraria: 'America/Guayaquil',
            dias: [{ fecha, totalCitas: 0, citas: [], bloqueos: [], huecos: [], jornada: null }],
          },
        });
      }
      if (ruta === `/api/v1/barberias/${BARBERIA_ID}/citas/sin-cerrar`) {
        return respuesta(200, { datos: [] });
      }
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [notificacionActual],
          meta: {
            limite: 20,
            siguienteCursor: null,
            noLeidas: notificacionActual.leidaEn ? 0 : 1,
          },
        });
      }
      if (ruta === `/api/v1/notificaciones/${NOTIF_BARBERO_ID}/leida` && init?.method === 'PATCH') {
        notificacionActual = { ...notificacionActual, leidaEn: AHORA.toISOString() };
        mockPerfil = { ...mockPerfil, notificacionesNoLeidas: 0 };
        return respuesta(200, { datos: notificacionActual });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: `No existe ${ruta}` } });
    });

    await montarApp('/');

    expect(await screen.findByTestId('titulo-agenda')).toBeTruthy();
    expect(screen.getByTestId('punto-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-notificaciones'));

    expect(await screen.findByTestId('pantalla-notificaciones')).toBeTruthy();
    expect(await screen.findByTestId(`notificacion-${NOTIF_BARBERO_ID}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`notificacion-${NOTIF_BARBERO_ID}`));

    await waitFor(() => {
      expect(screen.getByTestId('titulo-agenda')).toBeTruthy();
      expect(screen.queryByTestId('punto-notificaciones')).toBeNull();
    });
  });
});
