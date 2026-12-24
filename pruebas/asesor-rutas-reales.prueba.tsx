// Diagnóstico y regresión de E5.E con rutas reales (renderRouter de expo-router/testing-library):
// Pestaña Asesor (/asesor) → toma foto → POST /api/v1/asesor-estilo 200 → Recomendaciones
// (/asesor/recomendaciones) con "Tu corte ideal" y los estilos → "Dónde hacértelo".
import 'react-native-gesture-handler/jestSetup';

import { notifyManager } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';

import type { DatosConsultaEstiloApp, PerfilUsuario } from '@/api/contrato';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';
import {
  descartarFotoPruebateloReserva,
  fotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';

jest.setTimeout(30_000);

const mockAlmacen = new Map<string, string>();
const mockTomarFoto = camara.tomarFoto;

jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  isLoaded: () => true,
}));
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
}));
jest.mock('expo-device', () => ({ isDevice: false, modelName: 'Test' }));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: () => contexto,
    renderAsync: () =>
      Promise.resolve({
        saveAsync: () =>
          Promise.resolve({
            uri: 'file:///cache/ImageManipulator/comprimida.jpg',
            base64: 'Rk9UTw==',
          }),
        release: () => undefined,
      }),
    release: () => undefined,
  };
  return { ImageManipulator: { manipulate: () => contexto }, SaveFormat: { JPEG: 'jpeg' } };
});
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    exists = true;
    size = 800_000;
    delete() {}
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

const PERFIL: PerfilUsuario = {
  id: '00000000-0000-4000-8000-000000000001',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: '2026-12-01T15:00:00.000Z',
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-05T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const RESULTADO: DatosConsultaEstiloApp = {
  consultaId: '00000000-0000-4000-8000-000000000901',
  rasgos: {
    formaRostro: 'Ovalado',
    tipoCabello: 'Ondulado',
    largoCabello: 'Medio',
    notas: 'Buen volumen arriba',
  },
  sinCoincidencias: false,
  recomendaciones: [
    {
      estilo: {
        codigo: 'fade-bajo',
        nombre: 'Fade bajo',
        descripcion: 'Degradado que empieza sobre la oreja',
      },
      motivo: 'Suaviza los laterales y equilibra tu rostro',
      indicacionBarbero: 'Degradado bajo en los lados y arriba con textura.',
      semanasMantenimiento: 2,
      minutosPeinado: 3,
    },
    {
      estilo: {
        codigo: 'pompadour',
        nombre: 'Pompadour',
        descripcion: 'Volumen alto hacia arriba y atrás',
      },
      motivo: 'Aprovecha tu cabello ondulado',
      indicacionBarbero: 'Degradado bajo en los lados y arriba con textura.',
      semanasMantenimiento: 2,
      minutosPeinado: 3,
    },
  ],
  pruebasRestantes: 4,
  renuevaEn: '2026-12-05T05:00:00.000Z',
  pruebateloDisponible: true,
};

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
let desmontarActual: (() => void) | null = null;
const microtaskReal = globalThis.queueMicrotask;

beforeAll(() => {
  notifyManager.setScheduler((cb) => microtaskReal(cb));
});

afterAll(() => {
  notifyManager.setScheduler((cb) => {
    setTimeout(cb, 0);
  });
});

beforeEach(() => {
  reiniciarCamaraSimulada();
  jest.clearAllMocks();
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'token-renovacion');
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const { pathname } = new URL(url);
    if (pathname === '/api/v1/autenticacion/renovar') {
      return respuesta(200, {
        datos: { tokenAcceso: 'token-fresco', tokenRenovacion: 'token-renovacion-2' },
      });
    }
    if (pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
    if (pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
    if (pathname === '/api/v1/asesor-estilo' && opciones?.method === 'POST') {
      return respuesta(200, { datos: RESULTADO });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
  });
  mockTomarFoto.mockResolvedValue({ uri: 'file:///cache/Camera/selfie.jpg' });
});

afterEach(() => {
  desmontarActual?.();
  desmontarActual = null;
  descartarFotoPruebateloReserva();
  jest.useRealTimers();
});

describe('E5.E: flujo real del asesor con renderRouter', () => {
  it('desde la pestaña Asesor, tras POST /asesor-estilo 200 abre /asesor/recomendaciones y muestra "Tu corte ideal" con los estilos', async () => {
    const router = await renderRouter('./app', { initialUrl: '/asesor' });
    desmontarActual = router.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    const disparador = await screen.findByTestId('boton-capturar');
    await fireEvent.press(disparador);
    // T10.84: solo la foto de frente; se pasa a la revisión sin perfil y se analiza.
    // «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    // D-129: tras la respuesta se ven los pasos completos antes de abrir los resultados.
    await waitFor(() => expect(router.getPathname()).toBe('/asesor/recomendaciones'), {
      timeout: 5_000,
    });
    expect(await screen.findByText('Tu corte ideal')).toBeTruthy();
    expect(screen.getByText('Fade bajo')).toBeTruthy();
    expect(screen.getByText('Pompadour')).toBeTruthy();
    expect(screen.getByTestId('boton-donde-hacertelo')).toBeTruthy();
  });

  it('si /asesor/recomendaciones se abre sin datos en caché, no vuelve en silencio y muestra aviso + botón para volver', async () => {
    const router = await renderRouter('./app', { initialUrl: '/asesor/recomendaciones' });
    desmontarActual = router.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    expect(await screen.findByTestId('recomendaciones-app-sin-resultado')).toBeTruthy();
    expect(screen.getByText('No pudimos mostrar tus resultados, intenta de nuevo.')).toBeTruthy();
    expect(router.getPathname()).toBe('/asesor/recomendaciones');

    await fireEvent.press(screen.getByTestId('boton-volver-asesor'));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor'));
  });

  it('si /barberias/:id/asesor/recomendaciones se abre sin datos en caché, muestra aviso + botón para volver', async () => {
    const router = await renderRouter('./app', {
      initialUrl: '/barberias/00000000-0000-4000-8000-000000000101/asesor/recomendaciones',
    });
    desmontarActual = router.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    expect(await screen.findByTestId('recomendaciones-sin-resultado')).toBeTruthy();
    expect(screen.getByText('No pudimos mostrar tus resultados, intenta de nuevo.')).toBeTruthy();
    expect(router.getPathname()).toBe(
      '/barberias/00000000-0000-4000-8000-000000000101/asesor/recomendaciones',
    );
  });

  it('con un error sin reintento, vuelve a la cámara mostrando el aviso visible encima de la cámara', async () => {
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/autenticacion/renovar') {
        return respuesta(200, {
          datos: { tokenAcceso: 'token-fresco', tokenRenovacion: 'token-renovacion-2' },
        });
      }
      if (pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
      if (pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (pathname === '/api/v1/asesor-estilo' && opciones?.method === 'POST') {
        return respuesta(422, { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'x' } });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
    });

    const router = await renderRouter('./app', { initialUrl: '/asesor' });
    desmontarActual = router.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    // T10.84: solo la foto de frente; se pasa a la revisión sin perfil y se analiza.
    // «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    expect(await screen.findByTestId('aviso-asesor')).toBeTruthy();
    expect(screen.getByText('Revisa los datos marcados.')).toBeTruthy();
    // T10.83: el aviso va en una hoja inferior, completo, y la cámara sigue montada detrás.
    expect(screen.getByTestId('camara-asesor')).toBeTruthy();
    expect(screen.getByTestId('hoja-aviso-asesor')).toBeTruthy();
  });

  it('D-72 (rutas reales): Recomendaciones sigue montada al reservar y volver atrás a otra barbería, y al salir descarta la foto', async () => {
    const BARBERIA_1 = '00000000-0000-4000-8000-000000000101';
    const BARBERIA_2 = '00000000-0000-4000-8000-000000000102';
    const SERVICIO_1 = '00000000-0000-4000-8000-000000000201';
    const SERVICIO_2 = '00000000-0000-4000-8000-000000000202';
    const detalleBase = (id: string, nombre: string) => ({
      id,
      nombre,
      descripcion: null,
      direccion: 'Av. Principal 100',
      telefono: '0991234567',
      urlPortada: null,
      abierta: true,
      calificacionPromedio: '4.80',
      totalResenas: 5,
      cierraA: null,
      esFavorita: false,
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
    });
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/autenticacion/renovar') {
        return respuesta(200, {
          datos: { tokenAcceso: 'token-fresco', tokenRenovacion: 'token-renovacion-2' },
        });
      }
      if (pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
      if (pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (pathname === '/api/v1/asesor-estilo' && opciones?.method === 'POST') {
        return respuesta(200, { datos: RESULTADO });
      }
      if (pathname === '/api/v1/asesor-estilo/pruebatelo' && opciones?.method === 'POST') {
        return respuesta(200, {
          datos: {
            imagen: 'U0lNVUxBREE=',
            tipoMime: 'image/jpeg',
            pruebasRestantes: 1,
            renuevaEn: '2026-12-07T05:00:00.000Z',
          },
        });
      }
      if (pathname === '/api/v1/asesor-estilo/barberias') {
        return respuesta(200, {
          datos: [
            {
              barberia: {
                id: BARBERIA_1,
                nombre: 'Barbería Norte',
                direccion: 'Av. Norte 1',
                urlPortada: null,
                abierta: true,
              },
              servicio: { id: SERVICIO_1, nombre: 'Fade bajo' },
              precioDesde: '12.00',
              duracionMinutos: 30,
            },
            {
              barberia: {
                id: BARBERIA_2,
                nombre: 'Barbería Sur',
                direccion: 'Av. Sur 2',
                urlPortada: null,
                abierta: true,
              },
              servicio: { id: SERVICIO_2, nombre: 'Fade bajo' },
              precioDesde: '14.00',
              duracionMinutos: 30,
            },
          ],
          meta: { pagina: 1, limite: 10, total: 2 },
        });
      }
      if (pathname === `/api/v1/barberias/${BARBERIA_1}`) {
        return respuesta(200, { datos: detalleBase(BARBERIA_1, 'Barbería Norte') });
      }
      if (pathname === `/api/v1/barberias/${BARBERIA_2}`) {
        return respuesta(200, { datos: detalleBase(BARBERIA_2, 'Barbería Sur') });
      }
      if (pathname === `/api/v1/barberias/${BARBERIA_1}/servicios`) {
        return respuesta(200, {
          datos: [
            {
              id: SERVICIO_1,
              nombre: 'Fade bajo',
              descripcion: null,
              precio: '12.00',
              duracionMinutos: 30,
            },
          ],
        });
      }
      if (pathname === `/api/v1/barberias/${BARBERIA_2}/servicios`) {
        return respuesta(200, {
          datos: [
            {
              id: SERVICIO_2,
              nombre: 'Fade bajo',
              descripcion: null,
              precio: '14.00',
              duracionMinutos: 30,
            },
          ],
        });
      }
      if (pathname.endsWith('/barberos')) {
        return respuesta(200, {
          datos: [
            {
              id: '00000000-0000-4000-8000-0000000000b9',
              nombreVisible: 'Carlos',
              urlFoto: null,
              servicios: [SERVICIO_1, SERVICIO_2],
              calificacionPromedio: '4.90',
              totalResenas: 5,
              totalTrabajos: 0,
              miniaturasPortafolio: [],
            },
          ],
        });
      }
      if (pathname.endsWith('/disponibilidad/dias')) {
        return respuesta(200, {
          datos: [{ fecha: '2026-12-15', disponible: true }],
        });
      }
      if (pathname.endsWith('/disponibilidad')) {
        return respuesta(200, { datos: { fecha: '2026-12-15', horarios: [] } });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
    });

    const router = await renderRouter('./app', { initialUrl: '/asesor' });
    desmontarActual = router.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    // Captura → Recomendaciones → Pruébatelo → Dónde hacértelo.
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    // T10.84: solo la foto de frente; se pasa a la revisión sin perfil y se analiza.
    // «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor/recomendaciones'));
    await fireEvent.press(await screen.findByTestId('boton-ver-como-fade-bajo'));
    await screen.findByTestId('pruebatelo-resultado-fade-bajo');
    await fireEvent.press(screen.getByTestId('boton-donde-hacertelo'));

    await waitFor(() => expect(router.getPathname()).toBe('/asesor/donde-hacertelo'));
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();

    // Elige barbería 1 → entra a reserva/barbero → avanza a reserva/fecha-hora → Cerrar (X).
    await fireEvent.press(await screen.findByTestId(`reservar-estilo-${BARBERIA_1}`));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_1}/reserva/barbero`),
    );
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();

    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_1}/reserva/fecha-hora`),
    );

    // T1: Cerrar (X) desde el paso 3 pide confirmación, vuelve en un solo paso a "Dónde hacértelo"
    // y mantiene viva la foto de Pruébatelo porque Recomendaciones sigue montada.
    const botonesCerrar = await screen.findAllByTestId('boton-cerrar-reserva');
    await fireEvent.press(botonesCerrar.at(-1)!);
    await screen.findByTestId('hoja-salir-reserva');
    await fireEvent.press(screen.getByTestId('boton-confirmar-salir'));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor/donde-hacertelo'));
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();

    // Elige barbería 2 → la foto sigue disponible.
    await fireEvent.press(await screen.findByTestId(`reservar-estilo-${BARBERIA_2}`));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_2}/reserva/barbero`),
    );
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();

    // Vuelve atrás hasta salir de Recomendaciones → se desmonta y descarta la foto.
    const botonesVolver = await screen.findAllByTestId('boton-volver');
    await fireEvent.press(botonesVolver.at(-1)!);
    await waitFor(() => expect(router.getPathname()).toBe('/asesor/donde-hacertelo'));
    await fireEvent.press(await screen.findByTestId('boton-volver-donde-hacertelo'));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor/recomendaciones'));
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();

    await fireEvent.press(await screen.findByTestId('boton-volver-recomendaciones'));
    // D-128: hay una simulación sin guardar, así que pregunta antes de salir.
    expect(router.getPathname()).toBe('/asesor/recomendaciones');
    await fireEvent.press(await screen.findByTestId('hoja-salir-asesor-cancelar'));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor'));
    expect(fotoPruebateloReserva()).toBeNull();
  });
});

describe('T10.152 (D-114, RN-27): salir de Dónde hacértelo a Explorar', () => {
  function comprobarPilaExplorar(app: Awaited<ReturnType<typeof renderRouter>>) {
    const rutas = app.getRouterState()?.routes[0]?.state?.routes[0]?.state?.routes;
    expect(rutas?.map((ruta) => ruta.name)).toEqual(['(pestanas)']);
    expect(testRouter.canGoBack()).toBe(false);
    expect(fotoPruebateloReserva()).toBeNull();
  }

  it('con recomendaciones previas descarta la foto y deja una sola ruta de pestañas', async () => {
    const responder = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/asesor-estilo/pruebatelo') {
        return respuesta(200, {
          datos: {
            imagen: 'U0lNVUxBREE=',
            tipoMime: 'image/jpeg',
            pruebasRestantes: 1,
            renuevaEn: '2026-12-07T05:00:00.000Z',
          },
        });
      }
      if (ruta === '/api/v1/asesor-estilo/barberias' || ruta === '/api/v1/barberias') {
        return respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } });
      }
      return responder(url, opciones);
    });
    const app = await renderRouter('./app', { initialUrl: '/asesor' });
    desmontarActual = app.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    // «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
    await fireEvent.press(await screen.findByTestId('boton-ver-como-fade-bajo'));
    await screen.findByTestId('pruebatelo-resultado-fade-bajo');
    await fireEvent.press(screen.getByTestId('boton-donde-hacertelo'));
    const explorar = await screen.findByTestId('boton-explorar-barberias');
    expect(fotoPruebateloReserva(RESULTADO.consultaId)).not.toBeNull();
    const evento = {
      nativeEvent: {},
      currentTarget: explorar,
      target: explorar,
      stopPropagation() {},
    };
    await act(async () => {
      explorar.props.onClick(evento);
      explorar.props.onClick(evento);
    });
    await waitFor(() => {
      expect(app.getPathname()).toBe('/explorar');
      comprobarPilaExplorar(app);
    });
  });

  it('sin historial ni estilo el botón abre Explorar sin duplicar pestañas', async () => {
    const app = await renderRouter('./app', { initialUrl: '/asesor/donde-hacertelo' });
    desmontarActual = app.unmount;
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    await fireEvent.press(await screen.findByRole('button', { name: 'Explorar barberías' }));
    await waitFor(() => expect(app.getPathname()).toBe('/explorar'));
    comprobarPilaExplorar(app);
  });
});
