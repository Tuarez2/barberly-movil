// T2.14: token push del dispositivo y apertura de avisos (NOT-02, NOT-03, D-21, D-30).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text } from 'react-native';

import { cerrarSesion, consultarPerfil } from '@/api/autenticacion';
import { obtenerCita, obtenerCitaPersonal } from '@/api/citas';
import { ErrorApi, pedir } from '@/api/cliente';
import type { MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { borrarTokenPush, marcarNotificacionLeida, registrarTokenPush } from '@/api/notificaciones';
import {
  abreElPanel,
  citaDeAviso,
  destinoDeAviso,
  notificacionDeAviso,
  ESPERA_MAXIMA_OLVIDAR_MS,
  mostrarAvisosConAppAbierta,
  obtenerTokenPush,
  olvidarDispositivo,
  registrarDispositivo,
} from '@/notificaciones/push';
import { useAperturaAvisos } from '@/notificaciones/usar-apertura-avisos';
import { ProveedorSesion, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';

const TOKEN = 'ExponentPushToken[abc]';
const PLATAFORMA = Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
const mockAlmacen = new Map<string, string>();
const mockNavegar = jest.fn();
const mockConstantes: { expoConfig: { extra?: { eas?: { projectId?: string } } } } = {
  expoConfig: {},
};

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-device', () => ({ isDevice: true, modelName: 'Pixel' }));
// Getter: el módulo se carga antes de que exista mockConstantes.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockConstantes.expoConfig;
    },
  },
}));
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  renovarSesion: jest.fn(async () => true),
}));
jest.mock('@/api/autenticacion', () => ({ consultarPerfil: jest.fn(), cerrarSesion: jest.fn() }));
jest.mock('@/api/notificaciones', () => ({
  CLAVE_NOTIFICACIONES: ['notificaciones'],
  registrarTokenPush: jest.fn(),
  borrarTokenPush: jest.fn(),
  marcarNotificacionLeida: jest.fn(),
}));
// E4B.L: antes de abrir una cita se comprueba que sigue existiendo.
jest.mock('@/api/citas', () => ({
  ...jest.requireActual('@/api/citas'),
  obtenerCita: jest.fn(),
  obtenerCitaPersonal: jest.fn(),
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavegar }),
  useSegments: () => ['(cliente)', 'explorar'],
}));

const BARBERO: MembresiaUsuario = {
  id: 'm1',
  rol: 'BARBERO',
  barberoId: 'b1',
  puedeEditarHorario: false,
  barberia: { id: 'barberia-1', nombre: 'Barbería Centro' },
};

function perfilCon(membresias: MembresiaUsuario[]): PerfilUsuario {
  return {
    id: 'u1',
    nombre: 'Ana Pérez',
    correo: 'ana@barberly.test',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: null,
    pruebasIaRestantes: 2,
    renuevaEn: '2026-11-30T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias,
  };
}

function conPermiso(granted: boolean, canAskAgain = true) {
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted, canAskAgain } as never);
}

function respuestaCon(datos: Record<string, unknown>, identifier = 'aviso-1') {
  return {
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
    notification: { request: { identifier, content: { data: datos } } },
  } as never;
}

function Sesion() {
  const { estado, activa, salir } = useSesion();
  useAperturaAvisos();
  return (
    <>
      <Text testID="estado">{activa === undefined ? estado : 'lista'}</Text>
      <Pressable testID="salir" onPress={() => void salir()} />
    </>
  );
}

function renderConSesion(elemento: ReactElement) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>{elemento}</ProveedorSesion>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await olvidarDispositivo();
  jest.clearAllMocks();
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'renovacion');
  mockConstantes.expoConfig = { extra: { eas: { projectId: 'proyecto-1' } } };
  conPermiso(true);
  jest.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValue({ type: 'expo', data: TOKEN });
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
  jest.mocked(consultarPerfil).mockResolvedValue(perfilCon([]));
  jest.mocked(cerrarSesion).mockResolvedValue(undefined);
  jest.mocked(registrarTokenPush).mockResolvedValue(undefined);
  jest.mocked(borrarTokenPush).mockResolvedValue(undefined);
  jest.mocked(marcarNotificacionLeida).mockResolvedValue({} as never);
  jest.mocked(obtenerCita).mockResolvedValue({} as never);
  jest.mocked(obtenerCitaPersonal).mockResolvedValue({} as never);
  delete process.env.EXPO_PUBLIC_URL_PANEL;
});

describe('NOT-03: registrar el token push', () => {
  it('con permiso registra el token de Expo con la plataforma', async () => {
    await registrarDispositivo();

    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'proyecto-1' });
    expect(registrarTokenPush).toHaveBeenCalledWith({ token: TOKEN, plataforma: PLATAFORMA });
  });

  it('T10.147: en Android crea el canal default antes de consultar el permiso; en iOS no crea canal', async () => {
    const plataformaAndroid = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await obtenerTokenPush();

      expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', {
        name: textos.notificaciones.canal,
        importance: AndroidImportance.DEFAULT,
      });
      expect(
        jest.mocked(Notifications.setNotificationChannelAsync).mock.invocationCallOrder[0],
      ).toBeLessThan(jest.mocked(Notifications.getPermissionsAsync).mock.invocationCallOrder[0]!);
    } finally {
      plataformaAndroid.restore();
    }

    jest.clearAllMocks();
    conPermiso(true);
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockResolvedValue({ type: 'expo', data: TOKEN });

    const plataformaIos = jest.replaceProperty(Platform, 'OS', 'ios');
    try {
      await obtenerTokenPush();

      expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
      expect(Notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
    } finally {
      plataformaIos.restore();
    }
  });

  it('en web omite la configuración y el registro de push', async () => {
    const plataforma = jest.replaceProperty(Platform, 'OS', 'web');
    try {
      mostrarAvisosConAppAbierta();
      await registrarDispositivo();

      expect(Notifications.setNotificationHandler).not.toHaveBeenCalled();
      expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
      expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
      expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
      expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
      expect(registrarTokenPush).not.toHaveBeenCalled();
    } finally {
      plataforma.restore();
    }
  });

  it('sin decidir pide el permiso con el diálogo del sistema; si lo niega, no registra', async () => {
    conPermiso(false);
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: false } as never);

    await registrarDispositivo();

    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
    expect(registrarTokenPush).not.toHaveBeenCalled();
  });

  it('D-53: ignora 403 TERMINOS_PENDIENTES en silencio, no marca el token y reintenta en la próxima apertura', async () => {
    jest
      .mocked(registrarTokenPush)
      .mockRejectedValueOnce(new ErrorApi('TERMINOS_PENDIENTES', 403, 'Pendiente'))
      .mockResolvedValueOnce(undefined);

    await expect(registrarDispositivo()).resolves.toBeUndefined();
    // Como falló, olvidarDispositivo no intenta borrar un token no registrado.
    await olvidarDispositivo();
    expect(borrarTokenPush).not.toHaveBeenCalled();

    // En la próxima apertura vuelve a intentar y registra el token.
    await registrarDispositivo();
    expect(registrarTokenPush).toHaveBeenCalledTimes(2);
    await olvidarDispositivo();
    expect(borrarTokenPush).toHaveBeenCalledWith(TOKEN);
  });

  it('si ya lo negó y no se puede volver a pedir, no muestra el diálogo', async () => {
    conPermiso(false, false);

    await expect(obtenerTokenPush()).resolves.toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('sin projectId de EAS no pide permiso ni registra', async () => {
    mockConstantes.expoConfig = {};

    await registrarDispositivo();

    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
    expect(registrarTokenPush).not.toHaveBeenCalled();
  });

  it('si Expo no entrega token o la API falla, la app sigue sin error', async () => {
    jest.mocked(Notifications.getExpoPushTokenAsync).mockRejectedValueOnce(new Error('Expo Go'));
    await expect(registrarDispositivo()).resolves.toBeUndefined();
    expect(registrarTokenPush).not.toHaveBeenCalled();

    jest.mocked(registrarTokenPush).mockRejectedValueOnce(new Error('red'));
    await expect(registrarDispositivo()).resolves.toBeUndefined();
  });

  it('al abrir la app con sesión vigente registra el token', async () => {
    await renderConSesion(<Sesion />);

    await waitFor(() =>
      expect(registrarTokenPush).toHaveBeenCalledWith({ token: TOKEN, plataforma: PLATAFORMA }),
    );
  });
});

describe('NOT-03: borrar el token al cerrar sesión', () => {
  it('borra el token antes de POST /autenticacion/cerrar-sesion', async () => {
    await renderConSesion(<Sesion />);
    await waitFor(() => expect(registrarTokenPush).toHaveBeenCalled());

    await fireEvent.press(screen.getByTestId('salir'));

    await waitFor(() => expect(cerrarSesion).toHaveBeenCalledWith('renovacion'));
    expect(borrarTokenPush).toHaveBeenCalledWith(TOKEN);
    expect(jest.mocked(borrarTokenPush).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(cerrarSesion).mock.invocationCallOrder[0]!,
    );
  });

  it('si el borrado falla, cierra la sesión igual', async () => {
    jest.mocked(borrarTokenPush).mockRejectedValueOnce(new Error('red'));
    await renderConSesion(<Sesion />);
    await waitFor(() => expect(registrarTokenPush).toHaveBeenCalled());

    await fireEvent.press(screen.getByTestId('salir'));

    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('sin-sesion'));
    expect(cerrarSesion).toHaveBeenCalled();
  });

  it('si cierra sesión mientras se registra, espera el registro y borra el token', async () => {
    let entregarToken: (valor: { type: 'expo'; data: string }) => void = () => undefined;
    jest.mocked(Notifications.getExpoPushTokenAsync).mockReturnValueOnce(
      new Promise((resolver) => {
        entregarToken = resolver;
      }),
    );

    const registro = registrarDispositivo();
    const olvido = olvidarDispositivo();
    await waitFor(() => expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalled());
    entregarToken({ type: 'expo', data: TOKEN });
    await Promise.all([registro, olvido]);

    expect(borrarTokenPush).toHaveBeenCalledWith(TOKEN);
    expect(jest.mocked(registrarTokenPush).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(borrarTokenPush).mock.invocationCallOrder[0]!,
    );
  });

  it('si el borrado no responde, deja de esperarlo a los 3 s y cierra la sesión', async () => {
    await registrarDispositivo();
    jest.mocked(borrarTokenPush).mockReturnValueOnce(new Promise(() => undefined));
    jest.useFakeTimers();
    try {
      let terminado = false;
      const olvido = olvidarDispositivo().then(() => {
        terminado = true;
      });

      await jest.advanceTimersByTimeAsync(ESPERA_MAXIMA_OLVIDAR_MS - 1);
      expect(borrarTokenPush).toHaveBeenCalledWith(TOKEN);
      expect(terminado).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      await olvido;
      expect(terminado).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('sin token registrado no llama al borrado', async () => {
    await olvidarDispositivo();
    expect(borrarTokenPush).not.toHaveBeenCalled();
  });
});

describe('NOT-01, NOT-02, D-51: abrir el aviso tocado', () => {
  it('el cliente abre el detalle de la cita; el barbero, la cita en su agenda (E4B.L); otros datos, nada', () => {
    const datos = { tipo: 'CITA_CREADA', citaId: 'c1' };
    expect(destinoDeAviso(datos, false)).toBe('/citas/c1');
    expect(destinoDeAviso({ tipo: 'CITA_CANCELADA', citaId: 'c1' }, true)).toBe('/agenda/citas/c1');
    expect(destinoDeAviso({ tipo: 'RECORDATORIO_CITA', citaId: 'c1' }, false)).toBe('/citas/c1');
    expect(destinoDeAviso({ tipo: 'RECORDATORIO_CITA', citaId: 'c1' }, true)).toBe(
      '/agenda/citas/c1',
    );
    expect(
      destinoDeAviso({ tipo: 'RESENA_SOLICITADA', citaId: 'c9', barberiaId: 'b1' }, false),
    ).toBe('/citas/c9/resenar');
    expect(
      destinoDeAviso({ tipo: 'RESENA_SOLICITADA', citaId: 'c9', barberiaId: 'b1' }, true),
    ).toBe('/agenda/hoy');
    expect(destinoDeAviso({ tipo: 'RESENA_SOLICITADA', citaId: 'c9' }, false)).toBeNull();
    expect(destinoDeAviso({ tipo: 'OTRO', citaId: 'c1' }, false)).toBeNull();
    expect(destinoDeAviso({ tipo: 'CITA_CREADA' }, false)).toBeNull();
    expect(destinoDeAviso({ tipo: 'RECORDATORIO_CITA' }, false)).toBeNull();
    expect(destinoDeAviso(undefined, false)).toBeNull();
  });

  it('con sesión de cliente, tocar un aviso CITA_CREADA abre /citas/<citaId>', async () => {
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaCon({ tipo: 'CITA_CREADA', citaId: 'c1' }));
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith('/citas/c1'));
    expect(mockNavegar).toHaveBeenCalledTimes(1);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('NOT-01, D-51: con sesión de cliente, tocar un recordatorio RECORDATORIO_CITA abre /citas/<citaId>', async () => {
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaCon({ tipo: 'RECORDATORIO_CITA', citaId: 'c42' }));
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith('/citas/c42'));
    expect(mockNavegar).toHaveBeenCalledTimes(1);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('E4B.L: con sesión de barbero, tocar un aviso CITA_CANCELADA abre el detalle de la cita en su agenda', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfilCon([BARBERO]));
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaCon({ tipo: 'CITA_CANCELADA', citaId: 'c1' }));
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith('/agenda/citas/c1'));
    expect(obtenerCitaPersonal).toHaveBeenCalledWith('c1');
    expect(obtenerCita).not.toHaveBeenCalled();
  });

  it('ignora un aviso con tipo desconocido aunque traiga citaId', async () => {
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaCon({ tipo: 'PROMOCION', citaId: 'c1' }));
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('lista'));
    expect(mockNavegar).not.toHaveBeenCalled();
  });
});

describe('NOT-04, D-52: abrir un aviso HORARIO_LIBERADO', () => {
  const BARBERIA_UUID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
  const SERVICIO_UUID = '11111111-1111-4111-8111-111111111111';
  const BARBERO_UUID = '33333333-3333-4333-8333-333333333333';

  it('valida UUIDs y fecha AAAA-MM-DD; abre Fecha y hora con y sin barberoId y respeta el modo barbero', () => {
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
          barberoId: BARBERO_UUID,
        },
        false,
      ),
    ).toEqual({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '2026-12-05',
        barberoId: BARBERO_UUID,
      },
    });

    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
        },
        false,
      ),
    ).toEqual({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '2026-12-05',
      },
    });

    // Modo barbero mantiene la regla de abrir /agenda/hoy.
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
        },
        true,
      ),
    ).toBe('/agenda/hoy');

    // Datos faltantes o mal formados: no navega.
    expect(
      destinoDeAviso(
        { tipo: 'HORARIO_LIBERADO', servicioId: SERVICIO_UUID, fecha: '2026-12-05' },
        false,
      ),
    ).toBeNull();
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: 'no-uuid',
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
        },
        false,
      ),
    ).toBeNull();
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: '123',
          fecha: '2026-12-05',
        },
        false,
      ),
    ).toBeNull();
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-02-30',
        },
        false,
      ),
    ).toBeNull();
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
          barberoId: 'barbero-invalido',
        },
        false,
      ),
    ).toBeNull();
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
          barberoId: null,
        },
        false,
      ),
    ).toBeNull();
  });

  it('con sesión de cliente, tocar HORARIO_LIBERADO con barberoId navega a Fecha y hora con esos parámetros', async () => {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(
      respuestaCon({
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '2026-12-05',
        barberoId: BARBERO_UUID,
      }),
    );
    await renderConSesion(<Sesion />);

    await waitFor(() =>
      expect(mockNavegar).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
          barberoId: BARBERO_UUID,
        },
      }),
    );
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('con sesión de cliente, tocar HORARIO_LIBERADO sin barberoId navega sin barberoId', async () => {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(
      respuestaCon({
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '2026-12-05',
      }),
    );
    await renderConSesion(<Sesion />);

    await waitFor(() =>
      expect(mockNavegar).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: BARBERIA_UUID,
          servicioId: SERVICIO_UUID,
          fecha: '2026-12-05',
        },
      }),
    );
  });

  it('con sesión de barbero, tocar HORARIO_LIBERADO abre /agenda/hoy', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfilCon([BARBERO]));
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(
      respuestaCon({
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '2026-12-05',
      }),
    );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith('/agenda/hoy'));
  });

  it('ignora un aviso HORARIO_LIBERADO con datos mal formados', async () => {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(
      respuestaCon({
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_UUID,
        servicioId: SERVICIO_UUID,
        fecha: '05-12-2026',
      }),
    );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('lista'));
    expect(mockNavegar).not.toHaveBeenCalled();
  });
});

describe('D-53: ProveedorSesion reacciona a TERMINOS_PENDIENTES', () => {
  it('al recibir TERMINOS_PENDIENTES (403) actualiza terminosVigentes y recarga el perfil sin cerrar sesión', async () => {
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ error: { codigo: 'TERMINOS_PENDIENTES', mensaje: 'Pendiente' } }),
    })) as unknown as typeof fetch;

    jest
      .mocked(consultarPerfil)
      .mockResolvedValueOnce(perfilCon([]))
      .mockResolvedValueOnce({ ...perfilCon([]), terminosVigentes: false });

    function MonitorTerminos() {
      const { estado, perfil } = useSesion();
      return (
        <>
          <Text testID="estado-sesion">{estado}</Text>
          <Text testID="vigentes">{String(perfil?.terminosVigentes)}</Text>
        </>
      );
    }

    try {
      await renderConSesion(<MonitorTerminos />);
      await waitFor(() => expect(screen.getByTestId('vigentes').props.children).toBe('true'));

      await expect(
        pedir('/usuarios/yo', { metodo: 'PATCH', autenticado: true }),
      ).rejects.toMatchObject({ codigo: 'TERMINOS_PENDIENTES' });

      await waitFor(() => expect(screen.getByTestId('vigentes').props.children).toBe('false'));
      expect(screen.getByTestId('estado-sesion').props.children).toBe('con-sesion');
      expect(consultarPerfil).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });
});

describe('E4B.L, D-80: el aviso tocado se marca leído y abre su destino', () => {
  const NOTIFICACION = '00000000-0000-4000-8000-0000000000a1';
  const BARBERIA = '00000000-0000-4000-8000-0000000000b1';
  const BLOQUEO = '00000000-0000-4000-8000-0000000000c1';
  const CITA = '00000000-0000-4000-8000-0000000000d1';

  it('valida los datos: id de la bandeja, avisos de bloqueo y la cita que abren', () => {
    expect(
      notificacionDeAviso({ tipo: 'CITA_CREADA', citaId: CITA, notificacionId: NOTIFICACION }),
    ).toBe(NOTIFICACION);
    expect(
      notificacionDeAviso({ tipo: 'CITA_CREADA', citaId: CITA, notificacionId: 'x' }),
    ).toBeNull();
    expect(notificacionDeAviso(undefined)).toBeNull();

    const porAprobar = { tipo: 'BLOQUEO_POR_APROBAR', barberiaId: BARBERIA, bloqueoId: BLOQUEO };
    const rechazado = { tipo: 'BLOQUEO_RECHAZADO', barberiaId: BARBERIA, bloqueoId: BLOQUEO };
    expect(abreElPanel(porAprobar)).toBe(true);
    expect(abreElPanel({ ...porAprobar, tipo: 'BLOQUEO_CREADO' })).toBe(true);
    expect(abreElPanel(rechazado)).toBe(false);
    expect(abreElPanel({ ...porAprobar, bloqueoId: 'b1' })).toBe(false);
    expect(destinoDeAviso(porAprobar, true)).toBeNull();
    // El barbero cuyo bloqueo no se aprobó vuelve a su agenda: el panel no es para él (D-10).
    expect(destinoDeAviso(rechazado, true)).toBe('/agenda/hoy');
    expect(destinoDeAviso(rechazado, false)).toBeNull();

    expect(citaDeAviso({ tipo: 'CITA_CREADA', citaId: CITA }, false)).toBe(CITA);
    expect(
      citaDeAviso({ tipo: 'RESENA_SOLICITADA', citaId: CITA, barberiaId: BARBERIA }, true),
    ).toBeNull();
    expect(citaDeAviso(porAprobar, true)).toBeNull();
  });

  it('push con notificacionId: lo marca leído y abre la cita', async () => {
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(
        respuestaCon({ tipo: 'CITA_CREADA', citaId: CITA, notificacionId: NOTIFICACION }),
      );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith(`/citas/${CITA}`));
    expect(marcarNotificacionLeida).toHaveBeenCalledWith(NOTIFICACION);
    expect(obtenerCita).toHaveBeenCalledWith(CITA);
  });

  it('D-126: un push cuyo aviso ya fue reemplazado (404) abre la cita sin error', async () => {
    jest
      .mocked(marcarNotificacionLeida)
      .mockRejectedValue(new ErrorApi('NO_ENCONTRADO', 404, 'No encontramos lo que buscas.'));
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(
        respuestaCon({ tipo: 'CITA_CREADA', citaId: CITA, notificacionId: NOTIFICACION }),
      );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith(`/citas/${CITA}`));
    expect(marcarNotificacionLeida).toHaveBeenCalledWith(NOTIFICACION);
    expect(screen.queryByText(/No encontramos lo que buscas/)).toBeNull();
  });

  it('si marcar leído falla, abre el destino igual', async () => {
    jest.mocked(marcarNotificacionLeida).mockRejectedValue(new Error('sin conexión'));
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(
        respuestaCon({ tipo: 'CITA_CREADA', citaId: CITA, notificacionId: NOTIFICACION }),
      );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith(`/citas/${CITA}`));
  });

  it('si la cita ya no existe (NO_ENCONTRADO), no navega y muestra un aviso corto', async () => {
    jest
      .mocked(obtenerCita)
      .mockRejectedValue(new ErrorApi('NO_ENCONTRADO', 404, 'No encontramos lo que buscas.'));
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      jest
        .mocked(Notifications.useLastNotificationResponse)
        .mockReturnValue(
          respuestaCon({ tipo: 'CITA_CANCELADA', citaId: CITA, notificacionId: NOTIFICACION }),
        );
      await renderConSesion(<Sesion />);

      await waitFor(() =>
        expect(anunciar).toHaveBeenCalledWith(textos.notificaciones.destinoNoExiste),
      );
      expect(mockNavegar).not.toHaveBeenCalled();
      expect(marcarNotificacionLeida).toHaveBeenCalledWith(NOTIFICACION);
    } finally {
      anunciar.mockRestore();
    }
  });

  it('sin conexión al comprobar la cita, navega igual: la pantalla muestra el reintento', async () => {
    jest.mocked(obtenerCita).mockRejectedValue(new Error('Network request failed'));
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaCon({ tipo: 'CITA_CREADA', citaId: CITA }));
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith(`/citas/${CITA}`));
  });

  // D-84: el push de BLOQUEO_POR_APROBAR no lleva notificacionId (su fila es de la bandeja del
  // panel y se marca allí); la app no intenta marcarla.
  it('BLOQUEO_POR_APROBAR abre el panel en Feriados y cierres con EXPO_PUBLIC_URL_PANEL', async () => {
    process.env.EXPO_PUBLIC_URL_PANEL = 'https://panel.barberly.test/';
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(
        respuestaCon({ tipo: 'BLOQUEO_POR_APROBAR', barberiaId: BARBERIA, bloqueoId: BLOQUEO }),
      );
    await renderConSesion(<Sesion />);

    await waitFor(() =>
      expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
        'https://panel.barberly.test/horarios/cierres',
      ),
    );
    expect(marcarNotificacionLeida).not.toHaveBeenCalled();
    expect(mockNavegar).not.toHaveBeenCalled();
  });

  it('T10.48 (D-84): push BLOQUEO_POR_APROBAR sin EXPO_PUBLIC_URL_PANEL muestra el aviso del panel web', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      jest
        .mocked(Notifications.useLastNotificationResponse)
        .mockReturnValue(
          respuestaCon({ tipo: 'BLOQUEO_POR_APROBAR', barberiaId: BARBERIA, bloqueoId: BLOQUEO }),
        );
      await renderConSesion(<Sesion />);

      await waitFor(() => expect(anunciar).toHaveBeenCalledWith(textos.avisoPanel));
      expect(marcarNotificacionLeida).not.toHaveBeenCalled();
      expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
      expect(mockNavegar).not.toHaveBeenCalled();
    } finally {
      anunciar.mockRestore();
    }
  });

  it('T10.48 (D-84): si el navegador no abre el panel, muestra el aviso del panel web', async () => {
    process.env.EXPO_PUBLIC_URL_PANEL = 'https://panel.barberly.test';
    jest.mocked(WebBrowser.openBrowserAsync).mockRejectedValueOnce(new Error('sin navegador'));
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      jest
        .mocked(Notifications.useLastNotificationResponse)
        .mockReturnValue(
          respuestaCon({ tipo: 'BLOQUEO_POR_APROBAR', barberiaId: BARBERIA, bloqueoId: BLOQUEO }),
        );
      await renderConSesion(<Sesion />);

      await waitFor(() => expect(anunciar).toHaveBeenCalledWith(textos.avisoPanel));
      expect(mockNavegar).not.toHaveBeenCalled();
    } finally {
      anunciar.mockRestore();
    }
  });

  it('BLOQUEO_RECHAZADO con sesión de barbero abre su agenda', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfilCon([BARBERO]));
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(
        respuestaCon({ tipo: 'BLOQUEO_RECHAZADO', barberiaId: BARBERIA, bloqueoId: BLOQUEO }),
      );
    await renderConSesion(<Sesion />);

    await waitFor(() => expect(mockNavegar).toHaveBeenCalledWith('/agenda/hoy'));
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });
});
