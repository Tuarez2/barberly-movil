// E4D.AH (D-116): registro sin fricción con el árbol de rutas REAL de Expo Router (renderRouter), sin
// simular useRouter. Google y correo llevan a ¿Cómo usarás Barlis? sin pasar por Completa tu perfil y
// abren el destino guardado después de elegir; barbero sin teléfono, cuenta antigua, cierre de la app
// en la elección y cliente que acepta una invitación sin teléfono.
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter, testRouter } from 'expo-router/testing-library';

import type { BarberiaListada, MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import {
  comprobarVerificacion,
  entrarConGoogle,
  registrarConCorreo,
  type ResultadoAcceso,
} from '@/firebase/acceso';
import { reiniciarEstadoUsuarioCache } from '@/api/persistencia-cache';
import { textos } from '@/textos';
import {
  guardarDestinoPendiente,
  limpiarDestinoPendiente,
  verDestinoPendiente,
} from '@/sesion/destino-pendiente';

jest.setTimeout(30_000);

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';
// Una cuenta distinta por prueba: la caché persistida de una no debe verla la siguiente.
let USUARIO_ID = '00000000-0000-4000-8000-000000000001';
let contadorUsuarios = 0;
const INVITACION_ID = '00000000-0000-4000-8000-0000000000c1';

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
let mockInvitaciones: unknown[] = [];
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
// Anota cada Redirect (así navega la entrada): permite comprobar por dónde pasó la app.
const mockRedirecciones: string[] = [];
jest.mock('expo-router', () => {
  const real = jest.requireActual<typeof import('expo-router')>('expo-router');
  return {
    ...real,
    Redirect: (props: React.ComponentProps<typeof real.Redirect>) => {
      mockRedirecciones.push(String(props.href));
      return real.Redirect(props);
    },
  };
});
jest.mock('@/firebase/acceso', () => ({
  ...jest.requireActual('@/firebase/acceso'),
  tieneProveedorCorreo: () => true,
  entrarConGoogle: jest.fn(),
  registrarConCorreo: jest.fn(),
  comprobarVerificacion: jest.fn(),
  hayVerificacionPendiente: () => true,
  abandonarVerificacion: jest.fn(async () => undefined),
  entrarConCorreo: jest.fn(async () => ({
    tipo: 'sesion',
    datos: {
      usuario: { id: '00000000-0000-4000-8000-000000000001', nombre: 'Ana Pérez' },
      tokenAcceso: 'acceso-nuevo',
      tokenRenovacion: 'renovacion-nueva',
    },
  })),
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
// Cuenta cuántas veces se monta el detalle de la barbería: si entrar con Google lo remontara, subiría.
let mockMontajesDetalle = 0;
// D-117: cuántas lecturas de GET /usuarios/yo deben fallar antes de responder bien.
let mockFallosPerfil = 0;
jest.mock('@/componentes/barra-inferior', () => {
  const real = jest.requireActual<typeof import('@/componentes/barra-inferior')>(
    '@/componentes/barra-inferior',
  );
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...real,
    BarraInferior: (props: React.ComponentProps<typeof real.BarraInferior>) => {
      useEffect(() => {
        mockMontajesDetalle += 1;
      }, []);
      return real.BarraInferior(props);
    },
  };
});

const MEMBRESIA_BARBERO: MembresiaUsuario = {
  id: 'm-barbero-1',
  rol: 'BARBERO',
  barberoId: BARBERO_ID,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
};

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
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '12.00',
  zonaHoraria: 'America/Guayaquil',
};

function crearPerfil(membresias: MembresiaUsuario[] = []): PerfilUsuario {
  return {
    id: USUARIO_ID,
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
  reiniciarEstadoUsuarioCache();
  contadorUsuarios += 1;
  USUARIO_ID = `00000000-0000-4000-8000-${String(contadorUsuarios).padStart(12, '0')}`;
  mockPerfil = crearPerfil();
  mockInvitaciones = [];
  mockMontajesDetalle = 0;
  mockFallosPerfil = 0;
  mockRedirecciones.length = 0;
  limpiarDestinoPendiente();
  mockAlmacen.clear();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;

  fetchSimulado.mockImplementation(async (url, init) => {
    const { pathname: ruta } = new URL(url);
    if (ruta === '/api/v1/usuarios/yo' && init?.method === 'PATCH') {
      const cuerpo = JSON.parse(String(init.body)) as { nombre?: string; telefono?: string };
      mockPerfil = { ...mockPerfil, ...cuerpo };
      mockPerfil.perfilCompleto = Boolean(mockPerfil.telefono);
      return respuesta(200, { datos: mockPerfil });
    }
    if (ruta === '/api/v1/usuarios/yo/aceptar-terminos') {
      mockPerfil = { ...mockPerfil, terminosVigentes: true };
      return respuesta(200, {
        datos: {
          terminosAceptadosEn: '2026-12-04T15:00:00.000Z',
          versionTerminos: '2026-12',
          terminosVigentes: true,
        },
      });
    }
    if (ruta === '/api/v1/usuarios/yo') {
      if (mockFallosPerfil > 0) {
        mockFallosPerfil -= 1;
        return respuesta(500, {
          error: { codigo: 'ERROR_INTERNO', mensaje: 'Error del servidor' },
        });
      }
      return respuesta(200, { datos: mockPerfil });
    }
    if (ruta === '/api/v1/invitaciones/mias') return respuesta(200, { datos: mockInvitaciones });
    if (ruta === `/api/v1/invitaciones/${INVITACION_ID}`) {
      mockInvitaciones = [];
      mockPerfil = { ...mockPerfil, membresias: [MEMBRESIA_BARBERO] };
      return respuesta(200, {
        datos: {
          id: INVITACION_ID,
          rol: 'BARBERO',
          estado: 'ACTIVO',
          barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
          barberoId: BARBERO_ID,
        },
      });
    }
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
    if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
    if (ruta === '/api/v1/barberias') {
      return respuesta(200, {
        datos: [BARBERIA_LISTADA],
        meta: { pagina: 1, limite: 10, total: 1 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, {
        datos: {
          ...BARBERIA_LISTADA,
          descripcion: null,
          telefono: '+593991234567',
          cierraA: '20:00',
          latitud: null,
          longitud: null,
          horarios: [],
          cierres: [],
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
      return respuesta(200, { datos: [], meta: { total: 0 } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
      return respuesta(200, { datos: [], meta: { total: 0 } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/resenas`) {
      return respuesta(200, {
        datos: [],
        meta: { pagina: 1, limite: 10, total: 0, promedio: null },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`) {
      return respuesta(200, {
        datos: {
          nombreVisible: 'Luis',
          urlFoto: null,
          barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
          aceptaReservas: true,
          servicios: [
            {
              id: '00000000-0000-4000-8000-0000000000a1',
              nombre: 'Corte clásico',
              precio: '12.00',
              duracionMinutos: 30,
            },
          ],
        },
      });
    }
    if (ruta.endsWith('/portafolio')) {
      return respuesta(200, { datos: [], meta: { total: 0, siguienteCursor: null } });
    }
    if (ruta.includes('/agenda')) {
      return respuesta(200, {
        datos: {
          zonaHoraria: 'America/Guayaquil',
          dias: [{ fecha: '2026-12-04', citas: [], bloqueos: [] }],
        },
      });
    }
    if (ruta === '/api/v1/citas' || ruta === '/api/v1/citas/mias') {
      return respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } });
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

type AppMontada = Awaited<ReturnType<typeof montarApp>>;

function gruposRaiz(app: AppMontada) {
  return app.getRouterState()?.routes[0]?.state?.routes ?? [];
}

// La pila raíz solo tiene (cliente) o (barbero), sin Bienvenida, acceso ni pantallas del invitado.
function hijosDelUnicoGrupo(app: AppMontada, grupo: '(cliente)' | '(barbero)') {
  const grupos = gruposRaiz(app);
  expect(grupos.map((ruta) => ruta.name)).toEqual([grupo]);
  return grupos[0]?.state?.routes.map((ruta) => ruta.name) ?? [];
}

async function entrarComoInvitado() {
  await fireEvent.press(await screen.findByTestId('boton-explorar-sin-cuenta'));
  expect(await screen.findByTestId('explorar')).toBeTruthy();
}

async function abrirBarberiaComoInvitado(app: AppMontada) {
  await fireEvent.press(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`));
  await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
  expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
}

const sesionNueva = (): ResultadoAcceso =>
  ({
    tipo: 'sesion',
    datos: {
      usuario: { id: USUARIO_ID, nombre: 'Ana Pérez' },
      tokenAcceso: 'acceso-nuevo',
      tokenRenovacion: 'renovacion-nueva',
    },
  }) as unknown as ResultadoAcceso;

// Cliente recién creado: sin teléfono, sin membresías y sin haber elegido cómo usar Barlis.
function cuentaNueva(cambios: Partial<PerfilUsuario> = {}) {
  mockPerfil = { ...crearPerfil(), telefono: null, perfilCompleto: false, ...cambios };
}

async function abrirRegistroDesdeUnaBarberia(app: AppMontada) {
  await entrarComoInvitado();
  await abrirBarberiaComoInvitado(app);
  await fireEvent.press(screen.getByTestId('boton-reservar'));
  await fireEvent.press(await screen.findByTestId('hoja-pedir-cuenta-crear-cuenta'));
  await waitFor(() => expect(app.getPathname()).toBe('/registro'));
}

function hayPantalla(titulo: string) {
  return screen.queryByText(titulo) !== null;
}

async function abrirLaHojaDesdeUnaBarberia(app: AppMontada) {
  await entrarComoInvitado();
  await abrirBarberiaComoInvitado(app);
  await fireEvent.press(screen.getByTestId('boton-reservar'));
  expect(await screen.findByTestId('hoja-pedir-cuenta')).toBeTruthy();
}

describe('D-116 con rutas reales: Registro ya no ofrece Google', () => {
  it('el Registro no muestra Continuar con Google ni «o con tu correo»', async () => {
    cuentaNueva();
    const app = await montarApp('/');
    await abrirRegistroDesdeUnaBarberia(app);

    expect(screen.queryByTestId('boton-google')).toBeNull();
    expect(screen.queryByText('Continuar con Google')).toBeNull();
    expect(screen.queryByText('o con tu correo', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('campo-nombre')).toBeTruthy();
    expect(screen.getByTestId('boton-registro')).toBeTruthy();
  });
});

describe('D-116 con rutas reales: Google desde la hoja del invitado', () => {
  it('cuenta nueva: Reservar → Google → términos → ¿Cómo usarás? → esa barbería una sola vez, y atrás va a Explorar', async () => {
    cuentaNueva({ terminosVigentes: false });
    jest.mocked(entrarConGoogle).mockResolvedValue(sesionNueva());
    const app = await montarApp('/');
    await abrirLaHojaDesdeUnaBarberia(app);
    expect(mockMontajesDetalle).toBe(1);

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));
    // El destino se guarda antes de empezar, igual que con Crear cuenta.
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);

    await waitFor(() => expect(app.getPathname()).toBe('/aceptar-terminos'));
    await fireEvent.press(await screen.findByTestId('casilla-terminos'));
    await fireEvent.press(screen.getByTestId('boton-aceptar-terminos'));

    await waitFor(() => expect(app.getPathname()).toBe('/como-usaras'));
    expect(screen.queryByTestId('explorar')).toBeNull();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    const montajesAntes = mockMontajesDetalle;

    await fireEvent.press(await screen.findByTestId('opcion-quiero-reservar'));
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
    // La barbería se abre una sola vez tras elegir.
    expect(mockMontajesDetalle - montajesAntes).toBe(1);
    expect(verDestinoPendiente()).toBeNull();
    expect(mockRedirecciones).not.toContain('/completar-perfil');
    expect(fetchSimulado.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('cuenta antigua: Reservar → Google → directo a esa barbería, sin remontarla ni pasar por «/»', async () => {
    mockPerfil = crearPerfil();
    jest.mocked(entrarConGoogle).mockResolvedValue(sesionNueva());
    const app = await montarApp('/');
    await abrirLaHojaDesdeUnaBarberia(app);
    expect(mockMontajesDetalle).toBe(1);
    mockRedirecciones.length = 0;

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

    // La hoja se va cuando termina la entrada y la barbería sigue donde estaba.
    await waitFor(() => expect(screen.queryByTestId('hoja-pedir-cuenta')).toBeNull());
    await waitFor(() => expect(verDestinoPendiente()).toBeNull());
    expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`);
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
    expect(mockMontajesDetalle).toBe(1);
    expect(mockRedirecciones).toEqual([]);

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('cancelar: sigue en la barbería con la hoja abierta, sin aviso y sin destino guardado', async () => {
    jest
      .mocked(entrarConGoogle)
      .mockRejectedValue(
        Object.assign(new Error('google/cancelado'), { code: 'google/cancelado' }),
      );
    const app = await montarApp('/');
    await abrirLaHojaDesdeUnaBarberia(app);

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

    await waitFor(() => expect(verDestinoPendiente()).toBeNull());
    expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`);
    expect(screen.getByTestId('hoja-pedir-cuenta').props.visible).toBe(true);
    expect(screen.queryByTestId('hoja-pedir-cuenta-aviso-google')).toBeNull();
    expect(
      screen.getByTestId('hoja-pedir-cuenta-google').props.accessibilityState?.disabled,
    ).toBeFalsy();
    expect(mockMontajesDetalle).toBe(1);
  });

  it('error: aviso visible dentro de la hoja, que se borra al cerrarla y reabrirla', async () => {
    jest
      .mocked(entrarConGoogle)
      .mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/network-request-failed' }));
    const app = await montarApp('/');
    await abrirLaHojaDesdeUnaBarberia(app);

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

    expect(await screen.findByTestId('hoja-pedir-cuenta-aviso-google')).toBeTruthy();
    expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`);
    expect(verDestinoPendiente()).toBeNull();

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(await screen.findByTestId('hoja-pedir-cuenta')).toBeTruthy();
    expect(screen.queryByTestId('hoja-pedir-cuenta-aviso-google')).toBeNull();
  });
});

describe('D-116 con rutas reales: registro con correo verificado', () => {
  it('Crear cuenta → verificar el correo → ¿Cómo usarás? → esa barbería, sin teléfono ni Completa tu perfil', async () => {
    cuentaNueva();
    jest.mocked(registrarConCorreo).mockResolvedValue({
      tipo: 'verificar-correo',
      correo: 'ana@barberly.test',
    });
    jest.mocked(comprobarVerificacion).mockResolvedValue(sesionNueva());
    const app = await montarApp('/');
    await abrirRegistroDesdeUnaBarberia(app);

    expect(screen.queryByTestId('campo-telefono')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Ana Pérez');
    await fireEvent.changeText(screen.getByTestId('campo-correo'), 'ana@barberly.test');
    await fireEvent.changeText(screen.getByTestId('campo-clave'), 'Clave1234');
    await fireEvent.press(screen.getByTestId('casilla-terminos'));
    await fireEvent.press(screen.getByTestId('boton-registro'));

    await waitFor(() => expect(app.getPathname()).toBe('/verificar-correo'));
    await fireEvent.press(await screen.findByTestId('boton-ya-verifique'));

    await waitFor(() => expect(app.getPathname()).toBe('/como-usaras'));
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);

    await fireEvent.press(await screen.findByTestId('opcion-quiero-reservar'));
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(mockRedirecciones).not.toContain('/completar-perfil');
  });
});

describe('D-116 con rutas reales: cuentas con membresía o con teléfono', () => {
  it('un barbero sin teléfono pasa por Completa tu perfil, solo pide el teléfono y va a su inicio', async () => {
    mockPerfil = {
      ...crearPerfil([MEMBRESIA_BARBERO]),
      telefono: null,
      perfilCompleto: false,
    };
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');

    await waitFor(() => expect(app.getPathname()).toBe('/completar-perfil'));
    expect(await screen.findByTestId('campo-telefono')).toBeTruthy();
    expect(screen.queryByTestId('campo-nombre')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(app.getPathname()).toBe('/agenda/hoy'));
    expect(mockRedirecciones).not.toContain('/como-usaras');
    expect(hijosDelUnicoGrupo(app, '(barbero)').length).toBeGreaterThan(0);
  });

  it('una cuenta antigua con teléfono entra directo a su inicio, sin ¿Cómo usarás? ni Completa tu perfil', async () => {
    mockPerfil = crearPerfil();
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');

    expect(await screen.findByTestId('explorar')).toBeTruthy();
    expect(app.getPathname()).toBe('/explorar');
    expect(mockRedirecciones).not.toContain('/como-usaras');
    expect(mockRedirecciones).not.toContain('/completar-perfil');
  });
});

describe('D-116 con rutas reales: cerrar la app en ¿Cómo usarás Barlis?', () => {
  it('al reabrir vuelve a aparecer y el destino guardado no se consume hasta elegir', async () => {
    cuentaNueva();
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    guardarDestinoPendiente(`/barberias/${BARBERIA_ID}`);
    const app = await montarApp('/');
    await waitFor(() => expect(app.getPathname()).toBe('/como-usaras'));
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);

    // Cierra la app sin elegir y la abre otra vez.
    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;
    jest.useRealTimers();
    const reabierta = await montarApp('/');

    await waitFor(() => expect(reabierta.getPathname()).toBe('/como-usaras'));
    expect(await screen.findByTestId('opcion-quiero-reservar')).toBeTruthy();
    expect(screen.queryByTestId('explorar')).toBeNull();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);

    await fireEvent.press(screen.getByTestId('opcion-quiero-reservar'));
    await waitFor(() => expect(reabierta.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(verDestinoPendiente()).toBeNull();
  });
});

describe('D-116 con rutas reales: cliente sin teléfono que acepta una invitación de barbero', () => {
  it('Completa tu perfil pide el teléfono y lo lleva a su inicio de barbero, sin ¿Cómo usarás? ni bucles', async () => {
    cuentaNueva();
    mockInvitaciones = [
      {
        id: INVITACION_ID,
        rol: 'BARBERO',
        estado: 'PENDIENTE',
        barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
      },
    ];
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    await waitFor(() => expect(app.getPathname()).toBe('/como-usaras'));
    const redireccionesAntes = mockRedirecciones.filter((ruta) => ruta === '/como-usaras').length;

    await fireEvent.press(await screen.findByTestId('opcion-soy-barbero'));
    await waitFor(() => expect(app.getPathname()).toBe('/perfil/invitaciones'));
    await fireEvent.press(await screen.findByTestId(`boton-aceptar-${INVITACION_ID}`));

    await waitFor(() => expect(app.getPathname()).toBe('/completar-perfil'));
    expect(await screen.findByTestId('campo-telefono')).toBeTruthy();
    expect(screen.queryByTestId('campo-nombre')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(app.getPathname()).toBe('/agenda/hoy'));
    expect(hayPantalla('¿Cómo usarás Barlis?')).toBe(false);
    expect(mockRedirecciones.filter((ruta) => ruta === '/como-usaras').length).toBe(
      redireccionesAntes,
    );
    expect(mockRedirecciones.filter((ruta) => ruta === '/completar-perfil').length).toBeLessThan(3);
  });
});

describe('D-117 con rutas reales: el perfil falla tras entrar con Google desde la hoja', () => {
  const lecturasDePerfil = () =>
    fetchSimulado.mock.calls.filter(
      ([url, init]) =>
        new URL(url).pathname === '/api/v1/usuarios/yo' && (init?.method ?? 'GET') === 'GET',
    ).length;

  it('va a «/», se queda quieta con «Reintentar» tras dos fallos seguidos y, al acertar, abre la barbería con Explorar debajo', async () => {
    mockPerfil = crearPerfil();
    mockFallosPerfil = 2;
    jest.mocked(entrarConGoogle).mockResolvedValue(sesionNueva());
    const app = await montarApp('/');
    await abrirLaHojaDesdeUnaBarberia(app);
    expect(lecturasDePerfil()).toBe(0);

    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

    // Primer fallo: la pantalla de error con «Reintentar» en «/», y el destino sigue guardado.
    expect(await screen.findByText(textos.sinConexion.reintentar)).toBeTruthy();
    expect(app.getPathname()).toBe('/');
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    expect(lecturasDePerfil()).toBe(1);

    // Quieta: sin reintentos ni redirecciones por su cuenta mientras nadie la toca.
    const redirecciones = mockRedirecciones.length;
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(screen.getByText(textos.sinConexion.reintentar)).toBeTruthy();
    expect(app.getPathname()).toBe('/');
    expect(lecturasDePerfil()).toBe(1);
    expect(mockRedirecciones.length).toBe(redirecciones);

    // Segundo fallo, tras tocar «Reintentar»: sigue en la misma pantalla.
    await fireEvent.press(screen.getByText(textos.sinConexion.reintentar));
    await waitFor(() => expect(lecturasDePerfil()).toBe(2));
    expect(await screen.findByText(textos.sinConexion.reintentar)).toBeTruthy();
    expect(app.getPathname()).toBe('/');
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    const redireccionesTrasSegundo = mockRedirecciones.length;
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(lecturasDePerfil()).toBe(2);
    expect(app.getPathname()).toBe('/');
    expect(mockRedirecciones.length).toBe(redireccionesTrasSegundo);

    // Éxito al tercer intento: esa barbería, con Explorar debajo, y el destino consumido.
    await fireEvent.press(screen.getByText(textos.sinConexion.reintentar));
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(lecturasDePerfil()).toBe(3);
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
    expect(verDestinoPendiente()).toBeNull();

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
  });
});
