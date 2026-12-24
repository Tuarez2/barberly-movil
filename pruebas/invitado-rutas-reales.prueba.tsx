// E4D.AG (D-115): «Explorar sin cuenta» con el árbol de rutas REAL de Expo Router (renderRouter),
// sin simular useRouter. Comprueba que la hoja de crear cuenta no desmonta al invitado, que el acceso
// deja la pila raíz sin pantallas del invitado ni de acceso, el destino pendiente y la sesión vencida.
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BackHandler, Keyboard } from 'react-native';
import { renderRouter, testRouter } from 'expo-router/testing-library';

import type { BarberiaListada, MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { limpiarDestinoPendiente, verDestinoPendiente } from '@/sesion/destino-pendiente';

jest.setTimeout(30_000);

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';
const USUARIO_ID = '00000000-0000-4000-8000-000000000001';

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
let mockAlInvalidar: (() => void) | undefined;
let mockMontajesDetalle = 0;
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
  escucharSesionInvalida: (funcion: (() => void) | undefined) => {
    mockAlInvalidar = funcion;
  },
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
// Cuenta cuántas veces se monta el detalle de la barbería: si la hoja lo desmontara, subiría.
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
  mockAlInvalidar = undefined;
  mockMontajesDetalle = 0;
  mockPerfil = crearPerfil();
  limpiarDestinoPendiente();
  mockAlmacen.clear();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;

  fetchSimulado.mockImplementation(async (url) => {
    const { pathname: ruta } = new URL(url);
    if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: mockPerfil });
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

type LlamadaFetch = [string, RequestInit?];
const llamadasDetalle = (): LlamadaFetch[] =>
  fetchSimulado.mock.calls.filter(
    ([url]) => new URL(url).pathname === `/api/v1/barberias/${BARBERIA_ID}`,
  );
const cabeceraAutorizacion = (llamada: LlamadaFetch | undefined) =>
  (llamada?.[1]?.headers as Record<string, string> | undefined)?.Authorization;

async function entrarComoInvitado() {
  await fireEvent.press(await screen.findByTestId('boton-explorar-sin-cuenta'));
  expect(await screen.findByTestId('explorar')).toBeTruthy();
}

async function abrirBarberiaComoInvitado(app: AppMontada) {
  await fireEvent.press(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`));
  await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
  expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
}

async function iniciarSesionDesdeLaHoja() {
  await fireEvent.press(await screen.findByTestId('hoja-pedir-cuenta-iniciar-sesion'));
  await entrarConCorreoDesdeAcceso();
}

async function entrarConCorreoDesdeAcceso() {
  await fireEvent.changeText(await screen.findByTestId('campo-correo'), 'ana@barberly.test');
  await fireEvent.changeText(screen.getByTestId('campo-clave'), 'Clave1234');
  await fireEvent.press(screen.getByTestId('boton-iniciar-sesion'));
}

describe('D-115 con rutas reales: la hoja de crear cuenta', () => {
  it('invitado en una barbería → Reservar → Crear cuenta: la pila raíz es solo (autenticacion) [bienvenida, registro]', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);
    expect(mockMontajesDetalle).toBe(1);

    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(await screen.findByTestId('hoja-pedir-cuenta')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-crear-cuenta'));

    await waitFor(() => expect(app.getPathname()).toBe('/registro'));
    // Una sola acción atómica: (cliente) ya no queda debajo y el destino queda guardado.
    expect(gruposRaiz(app).map((ruta) => ruta.name)).toEqual(['(autenticacion)']);
    expect(gruposRaiz(app)[0]?.state?.routes.map((ruta) => ruta.name)).toEqual([
      'bienvenida',
      'registro',
    ]);
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    expect(screen.queryByTestId('hoja-pedir-cuenta-crear-cuenta')).toBeNull();
  });

  it('la pestaña Perfil abre la hoja «tener tu perfil» sin cambiar de pestaña', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();

    await fireEvent.press(screen.getByTestId('pestana-perfil'));

    expect(await screen.findByLabelText('Crea tu cuenta para tener tu perfil')).toBeTruthy();
    expect(app.getPathname()).toBe('/explorar');
    expect(screen.getByTestId('pestana-perfil')).toBeTruthy();
    expect(screen.queryByTestId('pantalla-perfil')).toBeNull();
  });
});

describe('D-115 con rutas reales: entrar con cuenta desde el modo invitado', () => {
  it('desde una barbería → Ya tengo cuenta → sesión: abre esa barbería una sola vez y atrás va a Explorar', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    await iniciarSesionDesdeLaHoja();

    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
    expect(verDestinoPendiente()).toBeNull();
    expect(testRouter.canGoBack()).toBe(true);
    // La caché del invitado se descartó al entrar: el detalle se pidió de nuevo, ya con la sesión
    // (esFavorita se recarga), y el invitado no dejó nada en disco (sin usuario no se persiste).
    await waitFor(() => expect(llamadasDetalle().length).toBeGreaterThanOrEqual(2));
    expect(cabeceraAutorizacion(llamadasDetalle()[0])).toBeUndefined();
    expect(cabeceraAutorizacion(llamadasDetalle().at(-1))).toBe('Bearer acceso-nuevo');

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('desde Explorar → Ya tengo cuenta → sesión: Explorar una sola vez y sin destino anterior', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();
    await fireEvent.press(screen.getByTestId('pestana-citas'));
    await iniciarSesionDesdeLaHoja();

    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
    expect(verDestinoPendiente()).toBeNull();
  });

  it('una cuenta con rol de barbero activo va a su inicio, sin pantallas del invitado y sin destino guardado', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    const app = await montarApp('/');
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(verDestinoPendiente()).toBeNull();
    await fireEvent.press(await screen.findByTestId('hoja-pedir-cuenta-iniciar-sesion'));
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    await entrarConCorreoDesdeAcceso();

    await waitFor(() => expect(app.getPathname()).toBe('/agenda/hoy'));
    expect(hijosDelUnicoGrupo(app, '(barbero)')).toEqual(['agenda/(pestanas)']);
    expect(verDestinoPendiente()).toBeNull();
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('D-109: desde el perfil de un barbero, una cuenta de barbero abre ese perfil como cliente', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    mockAlmacen.set('barberly.membresiaActiva', MEMBRESIA_BARBERO.id);
    const app = await montarApp(`/`);
    await entrarComoInvitado();
    testRouter.push(`/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`);
    await waitFor(() =>
      expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`),
    );
    await fireEvent.press(await screen.findByText('Reservar con Luis'));
    await iniciarSesionDesdeLaHoja();

    await waitFor(() =>
      expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`),
    );
    expect(await screen.findByText('Reservar con Luis')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual([
      '(pestanas)',
      'barberias/[id]/barberos/[perfilId]/index',
    ]);
  });
});

describe('D-115 con rutas reales: sesión vencida', () => {
  it('una sesión vencida lleva a la Bienvenida, nunca al modo invitado', async () => {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    expect(await screen.findByTestId('explorar')).toBeTruthy();

    await act(async () => {
      mockAlInvalidar?.();
    });

    await waitFor(() => expect(app.getPathname()).toBe('/bienvenida'));
    expect(await screen.findByTestId('boton-explorar-sin-cuenta')).toBeTruthy();
    expect(screen.queryByTestId('explorar')).toBeNull();
  });
});

// Atrás de Android como lo despacha el sistema: del último manejador registrado al primero, hasta que
// uno responde true. Si ninguno lo hace, la app se cerraría.
type ManejadorAtras = Parameters<typeof BackHandler.addEventListener>[1];
const manejadoresAtras: ManejadorAtras[] = [];
function atrasDeAndroid(): boolean {
  for (let i = manejadoresAtras.length - 1; i >= 0; i -= 1) {
    if (manejadoresAtras[i]?.({ type: 'hardwareBackPress', timeStamp: 0 })) return true;
  }
  return false;
}
function registrarAtras() {
  manejadoresAtras.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((evento, manejador) => {
    if (evento === 'hardwareBackPress') manejadoresAtras.push(manejador);
    return {
      remove: () => {
        const indice = manejadoresAtras.indexOf(manejador);
        if (indice >= 0) manejadoresAtras.splice(indice, 1);
      },
    };
  });
}

describe('D-116 con rutas reales: atrás desde Registro e Iniciar sesión lleva a la Bienvenida', () => {
  beforeEach(registrarAtras);
  afterEach(() => jest.restoreAllMocks());

  async function abrirRegistroDesdeLaBarberia(app: AppMontada, destino: 'crear' | 'iniciar') {
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    await fireEvent.press(
      await screen.findByTestId(
        destino === 'crear' ? 'hoja-pedir-cuenta-crear-cuenta' : 'hoja-pedir-cuenta-iniciar-sesion',
      ),
    );
    await waitFor(() =>
      expect(app.getPathname()).toBe(destino === 'crear' ? '/registro' : '/iniciar-sesion'),
    );
  }

  async function volverALaBienvenidaYExplorar(app: AppMontada) {
    await waitFor(() => expect(app.getPathname()).toBe('/bienvenida'));
    // El destino guardado se conserva al volver a la Bienvenida.
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-explorar-sin-cuenta'));
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
    expect(verDestinoPendiente()).toBeNull();

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
  }

  it('barbería → Crear cuenta → atrás: Bienvenida; luego «Explorar sin cuenta» abre esa barbería con Explorar debajo', async () => {
    const app = await montarApp('/');
    await abrirRegistroDesdeLaBarberia(app, 'crear');

    await act(async () => {
      testRouter.back();
    });

    await volverALaBienvenidaYExplorar(app);
  });

  it('con el botón atrás de Android pasa lo mismo: Bienvenida', async () => {
    const app = await montarApp('/');
    await abrirRegistroDesdeLaBarberia(app, 'crear');

    await act(async () => {
      expect(atrasDeAndroid()).toBe(true);
    });

    await volverALaBienvenidaYExplorar(app);
  });

  it('barbería → Inicia sesión → atrás: Bienvenida; luego «Explorar sin cuenta» abre esa barbería', async () => {
    const app = await montarApp('/');
    await abrirRegistroDesdeLaBarberia(app, 'iniciar');

    await act(async () => {
      testRouter.back();
    });

    await volverALaBienvenidaYExplorar(app);
  });

  it('cambiar entre Registro e Iniciar sesión usa replace: atrás siempre es la Bienvenida', async () => {
    const app = await montarApp('/');
    await abrirRegistroDesdeLaBarberia(app, 'crear');

    await fireEvent.press(await screen.findByTestId('enlace-ir-iniciar-sesion'));
    await waitFor(() => expect(app.getPathname()).toBe('/iniciar-sesion'));
    await fireEvent.press(await screen.findByTestId('boton-ir-registro'));
    await waitFor(() => expect(app.getPathname()).toBe('/registro'));
    expect(gruposRaiz(app)[0]?.state?.routes.map((ruta) => ruta.name)).toEqual([
      'bienvenida',
      'registro',
    ]);

    await act(async () => {
      testRouter.back();
    });

    await volverALaBienvenidaYExplorar(app);
  });

  it('barbería → Crear cuenta → atrás → Iniciar sesión → sesión: esa barbería una sola vez y atrás va a Explorar', async () => {
    const app = await montarApp('/');
    await abrirRegistroDesdeLaBarberia(app, 'crear');
    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/bienvenida'));

    await fireEvent.press(await screen.findByTestId('boton-ir-iniciar-sesion'));
    await entrarConCorreoDesdeAcceso();

    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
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

describe('D-116 con rutas reales: atrás de Android en Explorar y en la barbería', () => {
  beforeEach(registrarAtras);
  afterEach(() => jest.restoreAllMocks());

  it('Explorar como invitado → atrás de Android: Bienvenida, y termina el modo invitado', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();

    await act(async () => {
      expect(atrasDeAndroid()).toBe(true);
    });

    await waitFor(() => expect(app.getPathname()).toBe('/bienvenida'));
    expect(await screen.findByTestId('boton-explorar-sin-cuenta')).toBeTruthy();
    expect(screen.queryByTestId('explorar')).toBeNull();
    // Con el modo invitado terminado, abrir Explorar sin cuenta lo activa de nuevo.
    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
  });

  it('Explorar como invitado con el teclado visible: atrás cierra primero el teclado', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();
    const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    const cerrar = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);

    await act(async () => {
      expect(atrasDeAndroid()).toBe(true);
    });

    expect(cerrar).toHaveBeenCalled();
    expect(app.getPathname()).toBe('/explorar');
    visible.mockRestore();
  });

  it('barbería de invitado → atrás de Android: Explorar (no la Bienvenida)', async () => {
    const app = await montarApp('/');
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);

    await act(async () => {
      expect(atrasDeAndroid()).toBe(true);
    });

    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(await screen.findByTestId('explorar')).toBeTruthy();
  });

  it('con sesión iniciada, atrás en Explorar no hace nada propio (la app se cerraría)', async () => {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    expect(await screen.findByTestId('explorar')).toBeTruthy();

    await act(async () => {
      expect(atrasDeAndroid()).toBe(false);
    });

    expect(app.getPathname()).toBe('/explorar');
  });
});

// Va al final: la caché persistida de esta cuenta (sin teléfono) sobrevive entre pruebas del archivo y
// haría que las anteriores, que parten de una cuenta con teléfono, vieran primero ese perfil.
describe('D-115 con rutas reales: cuenta nueva con la elección de uso pendiente', () => {
  // D-116: un cliente nuevo no tiene teléfono ni membresías y no ha elegido su uso; el perfil debe
  // estar antes de montar la app.
  beforeEach(() => {
    mockPerfil = { ...crearPerfil(), telefono: null, perfilCompleto: false };
  });

  async function llegarAComoUsaras(app: AppMontada) {
    await entrarComoInvitado();
    await abrirBarberiaComoInvitado(app);
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    await iniciarSesionDesdeLaHoja();
    await waitFor(() => expect(app.getPathname()).toBe('/como-usaras'));
  }

  it('«Soy barbero» abre Invitaciones, atrás va a Explorar, un solo grupo (cliente) y sin destino guardado', async () => {
    const app = await montarApp('/');
    await llegarAComoUsaras(app);
    expect(verDestinoPendiente()).toBe(`/barberias/${BARBERIA_ID}`);

    await fireEvent.press(await screen.findByTestId('opcion-soy-barbero'));

    await waitFor(() => expect(app.getPathname()).toBe('/perfil/invitaciones'));
    expect(await screen.findByTestId('pantalla-invitaciones')).toBeTruthy();
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'perfil/invitaciones']);
    expect(verDestinoPendiente()).toBeNull();

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('«Quiero reservar» abre esa barbería una sola vez y atrás va a Explorar', async () => {
    const app = await montarApp('/');
    await llegarAComoUsaras(app);

    await fireEvent.press(await screen.findByTestId('opcion-quiero-reservar'));

    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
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

describe('D-140: un enlace con la app cerrada', () => {
  beforeEach(registrarAtras);
  afterEach(() => jest.restoreAllMocks());

  const rutaBarbero = `/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`;

  async function atras() {
    let atendido = false;
    await act(async () => {
      atendido = atrasDeAndroid();
    });
    // Si nadie lo atiende, Android cierra la app.
    expect(atendido).toBe(true);
  }

  it.each([
    ['con sesión', true],
    ['como invitado', false],
  ])('%s: atrás desde la barbería lleva a Explorar', async (_, conSesion) => {
    if (conSesion) mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp(`/barberias/${BARBERIA_ID}`);
    if (!conSesion) {
      // Sin sesión, la Bienvenida guarda el destino y «Explorar sin cuenta» lo abre.
      await fireEvent.press(await screen.findByTestId('boton-explorar-sin-cuenta'));
    }
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();

    await atras();
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
  });

  it.each([
    ['Ver todas', '/barberias', '/explorar'],
    ['el detalle de una cita', '/citas/00000000-0000-4000-8000-0000000000c1', '/citas'],
  ])('con sesión: atrás desde %s no cierra la app', async (_, enlace, destino) => {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    // La cita del enlace ya no existe: la pantalla queda en su aviso, con la flecha.
    const previo = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, init) =>
      new URL(url).pathname.startsWith('/api/v1/citas/0')
        ? respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } })
        : previo!(url, init),
    );
    const app = await montarApp(enlace);
    await waitFor(() => expect(app.getPathname()).toBe(enlace));

    await atras();
    await waitFor(() => expect(app.getPathname()).toBe(destino));
  });

  it('con sesión: atrás desde el barbero pasa por su barbería y llega a Explorar', async () => {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp(rutaBarbero);
    await waitFor(() => expect(app.getPathname()).toBe(rutaBarbero));

    await atras();
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('boton-reservar')).toBeTruthy();
    await atras();
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
  });
});

describe('D-140 con rutas reales: toques repetidos y regreso', () => {
  beforeEach(registrarAtras);
  afterEach(() => jest.restoreAllMocks());

  const rutaBarberia = `/barberias/${BARBERIA_ID}`;
  const rutaBarbero = `${rutaBarberia}/barberos/${BARBERO_ID}`;

  async function abrirHastaTrabajos() {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    expect(await screen.findByTestId('explorar')).toBeTruthy();
    for (const ruta of [rutaBarberia, rutaBarbero, `${rutaBarbero}/trabajos`]) {
      await act(async () => {
        testRouter.push(ruta);
      });
      await waitFor(() => expect(app.getPathname()).toBe(ruta));
    }
    return app;
  }

  it('dos toques seguidos en una tarjeta abren una sola barbería', async () => {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    const tarjeta = await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`);

    await fireEvent.press(tarjeta);
    await fireEvent.press(tarjeta);

    await waitFor(() => expect(app.getPathname()).toBe(rutaBarberia));
    expect(hijosDelUnicoGrupo(app, '(cliente)')).toEqual(['(pestanas)', 'barberias/[id]/index']);
  });

  it('dos toques seguidos en la flecha regresan una sola pantalla', async () => {
    const app = await abrirHastaTrabajos();
    const flecha = await screen.findByTestId('boton-volver-galeria');

    await fireEvent.press(flecha);
    await fireEvent.press(flecha);

    await waitFor(() => expect(app.getPathname()).toBe(rutaBarbero));
  });

  it('el atrás de Android recorre trabajos, barbero, barbería y Explorar', async () => {
    const app = await abrirHastaTrabajos();

    for (const ruta of [rutaBarbero, rutaBarberia, '/explorar']) {
      await act(async () => {
        expect(atrasDeAndroid()).toBe(true);
      });
      await waitFor(() => expect(app.getPathname()).toBe(ruta));
    }
  });
});

describe('D-140 con rutas reales: los datos se ponen al día al volver', () => {
  const pedidas = (ruta: string) =>
    fetchSimulado.mock.calls.filter(([url]) => new URL(url).pathname === ruta).length;
  const listados = () => pedidas('/api/v1/barberias');
  const citas = () => pedidas('/api/v1/citas/mias') + pedidas('/api/v1/citas');

  async function ir(app: AppMontada, ruta: string) {
    await act(async () => {
      testRouter.navigate(ruta);
    });
    await waitFor(() => expect(app.getPathname()).toBe(ruta));
  }

  async function abrir() {
    mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
    const app = await montarApp('/');
    expect(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`)).toBeTruthy();
    return app;
  }

  const pasaUnMinuto = () => jest.setSystemTime(new Date(Date.now() + 61_000));

  it('Explorar y Mis citas piden de nuevo lo que tiene más de un minuto, sin esqueleto', async () => {
    const app = await abrir();
    await ir(app, '/citas');
    const antes = { listados: listados(), citas: citas() };

    // Antes del minuto no se pide nada.
    await ir(app, '/explorar');
    await ir(app, '/citas');
    expect({ listados: listados(), citas: citas() }).toEqual(antes);

    pasaUnMinuto();
    await ir(app, '/explorar');
    await waitFor(() => expect(listados()).toBeGreaterThan(antes.listados));
    expect(screen.getByTestId(`tarjeta-barberia-${BARBERIA_ID}`)).toBeTruthy();

    const citasAntes = citas();
    pasaUnMinuto();
    await ir(app, '/citas');
    await waitFor(() => expect(citas()).toBeGreaterThan(citasAntes));
  });

  it('Ver todas también al volver desde una barbería', async () => {
    const app = await abrir();
    await ir(app, '/barberias');
    await act(async () => {
      testRouter.push(`/barberias/${BARBERIA_ID}`);
    });
    await waitFor(() => expect(app.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    const antes = listados();

    pasaUnMinuto();
    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(app.getPathname()).toBe('/barberias'));
    await waitFor(() => expect(listados()).toBeGreaterThan(antes));
    expect(screen.queryByTestId('esqueleto-todas')).toBeNull();
  });
});
