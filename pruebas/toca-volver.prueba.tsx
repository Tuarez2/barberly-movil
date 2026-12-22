// E4D.B, T10.7 (NOT-07, D-59, D-70): apertura de avisos TOCA_VOLVER desde push y desde la bandeja
// reutilizando el flujo de "Reservar de nuevo" (barbería, servicio y barbero preseleccionados).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

import type { NotificacionUsuario, PerfilUsuario } from '@/api/contrato';
import { PantallaNotificaciones } from '@/notificaciones/pantalla-notificaciones';
import { datosTocaVolver, destinoDeAviso } from '@/notificaciones/push';
import { useAperturaAvisos } from '@/notificaciones/usar-apertura-avisos';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

let mockActiva: { barberia: { id: string; nombre: string } } | null = null;
const mockPerfil: PerfilUsuario = {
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
  notificacionesNoLeidas: 1,
  membresias: [],
};

jest.mock('expo-router', () => ({
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  useSegments: () => (mockActiva ? ['(barbero)', 'agenda'] : ['(cliente)', 'explorar']),
  useRouter: () => ({
    push: mockPush,
    navigate: mockNavigate,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    estado: 'con-sesion',
    perfil: mockPerfil,
    activa: mockActiva,
  }),
}));

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const SERVICIO_ID = '22222222-2222-4222-8222-222222222222';
const BARBERO_ID = '33333333-3333-4333-8333-333333333333';

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;

function configurarApiReserva({
  barberiaActiva = true,
  servicioActivo = true,
  barberoConServicio = true,
  notificaciones = [] as NotificacionUsuario[],
} = {}) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const ruta = new URL(url).pathname;
    if (ruta === '/api/v1/notificaciones' && (!init?.method || init.method === 'GET')) {
      return respuesta(200, {
        datos: notificaciones,
        meta: { limite: 20, siguienteCursor: null, noLeidas: notificaciones.length },
      });
    }
    if (ruta.startsWith('/api/v1/notificaciones/') && ruta.endsWith('/leida')) {
      return respuesta(200, {
        datos: { ...notificaciones[0], leidaEn: new Date().toISOString() },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return barberiaActiva
        ? respuesta(200, { datos: { id: BARBERIA_ID, nombre: 'Corte Fino' } })
        : respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe' } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/servicios`) {
      return respuesta(200, {
        datos: servicioActivo ? [{ id: SERVICIO_ID, nombre: 'Corte clásico' }] : [],
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
      return respuesta(200, {
        datos: [
          {
            id: BARBERO_ID,
            nombreVisible: 'Carlos',
            servicios: barberoConServicio ? [SERVICIO_ID] : [],
          },
        ],
      });
    }
    return respuesta(404);
  });
}

function ObservadorAvisos() {
  useAperturaAvisos();
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockActiva = null;
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

describe('E4D.B, T10.7 (D-70): datosTocaVolver y destinoDeAviso', () => {
  it('valida los tres UUIDs de TOCA_VOLVER y respeta modo barbero', () => {
    const valido = {
      tipo: 'TOCA_VOLVER',
      barberiaId: BARBERIA_ID,
      barberoId: BARBERO_ID,
      servicioId: SERVICIO_ID,
    };

    expect(datosTocaVolver(valido)).toEqual({
      barberiaId: BARBERIA_ID,
      barberoId: BARBERO_ID,
      servicioId: SERVICIO_ID,
    });
    expect(destinoDeAviso(valido, false)).toEqual({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: BARBERIA_ID, servicioId: SERVICIO_ID, barberoId: BARBERO_ID },
    });
    expect(destinoDeAviso(valido, true)).toBe('/agenda/hoy');

    expect(datosTocaVolver({ tipo: 'TOCA_VOLVER', barberiaId: BARBERIA_ID })).toBeNull();
    expect(
      datosTocaVolver({
        tipo: 'TOCA_VOLVER',
        barberiaId: 'no-uuid',
        barberoId: BARBERO_ID,
        servicioId: SERVICIO_ID,
      }),
    ).toBeNull();
    expect(destinoDeAviso({ tipo: 'TOCA_VOLVER', barberiaId: BARBERIA_ID }, false)).toBeNull();
  });
});

describe('E4D.B, T10.7 (D-59, D-70): abrir TOCA_VOLVER desde push y bandeja', () => {
  it('al tocar un push TOCA_VOLVER con todo activo abre fecha-hora con servicio y barbero preseleccionados', async () => {
    configurarApiReserva();
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        request: {
          identifier: 'push-volver-1',
          content: {
            data: {
              tipo: 'TOCA_VOLVER',
              barberiaId: BARBERIA_ID,
              barberoId: BARBERO_ID,
              servicioId: SERVICIO_ID,
            },
          },
        },
      },
    } as never);

    const cliente = crearClienteConsultas();
    await renderConConsultas(<ObservadorAvisos />, cliente);

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: BARBERIA_ID,
          servicioId: SERVICIO_ID,
          barberoId: BARBERO_ID,
          sinPasoServicio: '1',
        },
      }),
    );
  });

  it('al tocar un push TOCA_VOLVER cuando el barbero ya no da el servicio cae a paso barbero con aviso (D-59)', async () => {
    configurarApiReserva({ barberoConServicio: false });
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        request: {
          identifier: 'push-volver-2',
          content: {
            data: {
              tipo: 'TOCA_VOLVER',
              barberiaId: BARBERIA_ID,
              barberoId: BARBERO_ID,
              servicioId: SERVICIO_ID,
            },
          },
        },
      },
    } as never);

    const cliente = crearClienteConsultas();
    await renderConConsultas(<ObservadorAvisos />, cliente);

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/barbero',
        params: {
          id: BARBERIA_ID,
          servicioId: SERVICIO_ID,
          sinPasoServicio: '1',
          aviso: 'barbero-no-disponible',
        },
      }),
    );
  });

  it('al tocar una notificación TOCA_VOLVER en la bandeja la marca leída y abre Reservar de nuevo', async () => {
    const aviso: NotificacionUsuario = {
      id: 'n-volver-1',
      tipo: 'TOCA_VOLVER',
      titulo: '¿Ya te toca cortarte?',
      cuerpo: 'Hace 28 días de tu último corte en Corte Fino.',
      datos: {
        tipo: 'TOCA_VOLVER',
        barberiaId: BARBERIA_ID,
        barberoId: BARBERO_ID,
        servicioId: SERVICIO_ID,
      },
      leidaEn: null,
      creadoEn: new Date().toISOString(),
    };
    configurarApiReserva({ notificaciones: [aviso] });

    const cliente = crearClienteConsultas();
    cliente.setQueryData(CLAVE_PERFIL, mockPerfil);
    await renderConConsultas(<PantallaNotificaciones />, cliente);

    const tarjeta = await screen.findByTestId('notificacion-n-volver-1');
    await fireEvent.press(tarjeta);

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: BARBERIA_ID,
          servicioId: SERVICIO_ID,
          barberoId: BARBERO_ID,
          sinPasoServicio: '1',
        },
      }),
    );
    expect(fetchSimulado).toHaveBeenCalledWith(
      expect.stringContaining('/notificaciones/n-volver-1/leida'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
