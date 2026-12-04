// Diagnóstico y regresión de E5.E con rutas reales (renderRouter de expo-router/testing-library):
// Pestaña Asesor (/asesor) → toma foto → POST /api/v1/asesor-estilo 200 → Recomendaciones
// (/asesor/recomendaciones) con "Tu corte ideal" y los estilos → "Dónde hacértelo".
import 'react-native-gesture-handler/jestSetup';

import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import type { DatosConsultaEstiloApp, PerfilUsuario } from '@/api/contrato';

jest.setTimeout(30_000);

const mockAlmacen = new Map<string, string>();
const mockTomarFoto = jest.fn();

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
jest.mock('expo-camera', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function CameraView(propiedades: {
    ref?: React.Ref<unknown>;
    onCameraReady?: () => void;
    testID?: string;
  }) {
    React.useImperativeHandle(propiedades.ref, () => ({ takePictureAsync: mockTomarFoto }));
    React.useEffect(() => propiedades.onCameraReady?.(), [propiedades]);
    return React.createElement(View, { testID: propiedades.testID });
  }
  return {
    CameraView,
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});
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
  consultasIaRestantes: 5,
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
    },
    {
      estilo: {
        codigo: 'pompadour',
        nombre: 'Pompadour',
        descripcion: 'Volumen alto hacia arriba y atrás',
      },
      motivo: 'Aprovecha tu cabello ondulado',
    },
  ],
  consultasRestantes: 4,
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

    await waitFor(() => expect(router.getPathname()).toBe('/asesor/recomendaciones'));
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

  it('cuando la consulta falla por red, vuelve a la cámara mostrando el aviso visible encima de la cámara', async () => {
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
        throw new TypeError('Network request failed');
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

    expect(await screen.findByTestId('aviso-asesor')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    const orden = screen
      .getAllByTestId(/^(aviso-asesor|camara-asesor)$/)
      .map((nodo) => nodo.props.testID);
    expect(orden).toEqual(['aviso-asesor', 'camara-asesor']);
  });
});
