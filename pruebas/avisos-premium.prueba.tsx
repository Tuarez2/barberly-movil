// T10.147 (E4D.AF, NOT-07, D-30, D-55, D-114): Avisos Premium y hook usar-permiso-avisos.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { AppState, Dimensions, Linking, Platform, StyleSheet } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import type { PreferenciasNotificaciones } from '@/api/contrato';
import {
  actualizarPreferenciasNotificaciones,
  consultarPreferenciasNotificaciones,
} from '@/api/notificaciones';
import { registrarDispositivo } from '@/notificaciones/push';
import PantallaPreferenciasNotificaciones from '@/perfil/pantalla-preferencias-notificaciones';
import { colores, conAlfa, ForzarModo } from '@/tema';
import { textos } from '@/textos';

import { crearClienteConsultas, renderConConsultas } from './utilidades';

const t = textos.preferenciasNotificaciones;

const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockSegmentos = ['(cliente)', 'perfil', 'notificaciones'];
let mockCallbackEnfoque: (() => void) | null = null;
let mockEsDispositivo = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: (cb: () => void) => {
    mockCallbackEnfoque = cb;
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-device', () => ({
  get isDevice() {
    return mockEsDispositivo;
  },
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));

jest.mock('@/notificaciones/push', () => {
  const real = jest.requireActual<typeof import('@/notificaciones/push')>('@/notificaciones/push');
  return {
    ...real,
    registrarDispositivo: jest.fn(async () => undefined),
  };
});

jest.mock('@/api/notificaciones', () => {
  const { useMutation, useQuery, useQueryClient } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const consultarPreferenciasNotificaciones = jest.fn();
  const actualizarPreferenciasNotificaciones = jest.fn();
  return {
    CLAVE_PREFERENCIAS_NOTIFICACIONES: ['notificaciones', 'preferencias'],
    consultarPreferenciasNotificaciones,
    actualizarPreferenciasNotificaciones,
    usePreferenciasNotificaciones: () =>
      useQuery({
        queryKey: ['notificaciones', 'preferencias'],
        queryFn: consultarPreferenciasNotificaciones,
      }),
    usePreferenciasPendientes:
      jest.requireActual<typeof import('@/api/notificaciones')>('@/api/notificaciones')
        .usePreferenciasPendientes,
    useActualizarPreferenciasNotificaciones: () => {
      const cliente = useQueryClient();
      return useMutation({
        mutationKey: ['guardar-preferencias-notificaciones'],
        mutationFn: actualizarPreferenciasNotificaciones,
        onSuccess: (datos: PreferenciasNotificaciones) => {
          cliente.setQueryData(['notificaciones', 'preferencias'], datos);
        },
      });
    },
  };
});

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const PREFERENCIAS_BASE: PreferenciasNotificaciones = {
  recordatorios: true,
  listaEspera: true,
  resenas: true,
  volver: null,
  volverPreguntadoVeces: 0,
  volverPreguntadoCitaId: null,
};

type ListenerAppState = (estado: string) => void;
let listenersAppState: ListenerAppState[] = [];
let spyAppState: jest.SpyInstance;
let spyOpenSettings: jest.SpyInstance;

async function emitirAppState(siguiente: string) {
  await act(async () => {
    for (const listener of [...listenersAppState]) {
      listener(siguiente);
    }
  });
}

function crearPromesaControlada<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

function aplanarEstilos(estilo: unknown): Record<string, unknown> {
  return (StyleSheet.flatten(estilo as never) ?? {}) as Record<string, unknown>;
}

async function conAndroid(version: number, fn: () => Promise<void>): Promise<void> {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  const spyVersion = jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
  try {
    await fn();
  } finally {
    spyVersion.mockRestore();
    os.restore();
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSegmentos = ['(cliente)', 'perfil', 'notificaciones'];
  mockCallbackEnfoque = null;
  mockEsDispositivo = true;
  listenersAppState = [];

  spyAppState = jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, listener) => {
    const fn = listener as ListenerAppState;
    listenersAppState.push(fn);
    return {
      remove: () => {
        listenersAppState = listenersAppState.filter((item) => item !== fn);
      },
    };
  });
  spyOpenSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);

  jest.mocked(Notifications.setNotificationChannelAsync).mockResolvedValue(null);
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted: true, canAskAgain: true } as never);
  jest
    .mocked(Notifications.requestPermissionsAsync)
    .mockResolvedValue({ granted: true, canAskAgain: true } as never);
  jest.mocked(consultarPreferenciasNotificaciones).mockResolvedValue(PREFERENCIAS_BASE);
  jest.mocked(actualizarPreferenciasNotificaciones).mockResolvedValue(PREFERENCIAS_BASE);
});

afterEach(() => {
  spyAppState.mockRestore();
  spyOpenSettings.mockRestore();
});

describe('T10.147: tabla de estados del permiso del teléfono', () => {
  it('mientras consulta (desconocido) no muestra tarjeta y nunca pide el permiso al entrar', async () => {
    const pendiente = crearPromesaControlada<{ granted: boolean; canAskAgain: boolean }>();
    jest.mocked(Notifications.getPermissionsAsync).mockReturnValueOnce(pendiente.promesa as never);

    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();

    await act(async () => {
      pendiente.resolver({ granted: true, canAskAgain: true });
    });
  });

  it('si la consulta inicial falla, queda en desconocido sin mostrar tarjeta', async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockRejectedValueOnce(new Error('fallo nativo'));

    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('en web o en emulador (Device.isDevice = false) no consulta ni muestra tarjeta', async () => {
    const plataformaWeb = jest.replaceProperty(Platform, 'OS', 'web');
    try {
      const vistaWeb = await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
      expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
      expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
      await vistaWeb.unmount();
    } finally {
      plataformaWeb.restore();
    }

    mockEsDispositivo = false;
    expect(Device.isDevice).toBe(false);
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('con permiso concedido no muestra tarjeta ni vuelve a registrar dispositivo', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: true, canAskAgain: true } as never);

    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
    expect(registrarDispositivo).not.toHaveBeenCalled();
  });

  it('sin permiso en Android 33+ con canAskAgain=true muestra «Activar avisos»', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: true } as never);

    await conAndroid(33, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();
      expect(screen.getByText(t.permiso.activar)).toBeTruthy();
      expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    });
  });

  it('sin permiso en Android 32 (aunque canAskAgain=true) muestra «Abrir ajustes del teléfono»', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: true } as never);

    await conAndroid(32, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();
      expect(screen.getByText(t.permiso.abrirAjustes)).toBeTruthy();
      expect(screen.queryByText(t.permiso.activar)).toBeNull();
    });
  });

  it('sin permiso en iOS con canAskAgain=true muestra «Activar avisos»; con canAskAgain=false muestra ajustes', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'ios');
    try {
      jest
        .mocked(Notifications.getPermissionsAsync)
        .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
      const primera = await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByText(t.permiso.activar)).toBeTruthy();
      await primera.unmount();

      jest
        .mocked(Notifications.getPermissionsAsync)
        .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByText(t.permiso.abrirAjustes)).toBeTruthy();
    } finally {
      os.restore();
    }
  });
});

describe('T10.147: acciones del permiso, concurrencia, AppState y errores', () => {
  it('«Activar avisos» en Android crea el canal default antes de pedir permiso; al conceder oculta tarjeta y registra una vez', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never)
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      const boton = await screen.findByTestId('boton-permiso-avisos');
      await fireEvent.press(boton);

      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', {
        name: textos.notificaciones.canal,
        importance: AndroidImportance.DEFAULT,
      });
      expect(
        jest.mocked(Notifications.setNotificationChannelAsync).mock.invocationCallOrder[0],
      ).toBeLessThan(
        jest.mocked(Notifications.requestPermissionsAsync).mock.invocationCallOrder[0]!,
      );
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    });
  });

  it('si la persona rechaza el diálogo, reconsulta y pasa a «Abrir ajustes del teléfono» sin abrir ajustes solos', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      await fireEvent.press(await screen.findByTestId('boton-permiso-avisos'));

      expect(await screen.findByText(t.permiso.abrirAjustes)).toBeTruthy();
      expect(spyOpenSettings).not.toHaveBeenCalled();
      expect(registrarDispositivo).not.toHaveBeenCalled();
    });
  });

  it('al volver de ajustes con permiso concedido oculta tarjeta y llama registrarDispositivo una sola vez aunque AppState vuelva varias veces', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never)
      .mockResolvedValue({ granted: true, canAskAgain: true } as never);

    await conAndroid(32, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      await fireEvent.press(await screen.findByTestId('boton-permiso-avisos'));
      expect(spyOpenSettings).toHaveBeenCalledTimes(1);

      await emitirAppState('active');
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);

      await emitirAppState('background');
      await emitirAppState('active');
      await emitirAppState('active');
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    });
  });

  it('AppState pasa a active durante el diálogo: una sola llamada a registrarDispositivo()', async () => {
    const dialogo = crearPromesaControlada<{ granted: boolean; canAskAgain: boolean }>();
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never)
      .mockResolvedValue({ granted: true, canAskAgain: true } as never);
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockReturnValueOnce(dialogo.promesa as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      const boton = await screen.findByTestId('boton-permiso-avisos');

      // Primer toque inicia el diálogo; segundo toque mientras procesa no relanza el diálogo.
      await fireEvent.press(boton);
      await waitFor(() => expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1));
      await fireEvent.press(boton);
      expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);

      // Mientras el diálogo está en curso, AppState y enfoque no disparan consultas paralelas.
      await emitirAppState('inactive');
      await emitirAppState('active');
      await act(async () => {
        mockCallbackEnfoque?.();
        mockCallbackEnfoque?.();
      });
      expect(Notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        dialogo.resolver({ granted: true, canAskAgain: true });
      });

      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      await emitirAppState('active');
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    });
  });

  it('respuesta vieja «sin permiso» que llega después de «concedido» no hace reaparecer la tarjeta', async () => {
    const consultaVieja = crearPromesaControlada<{ granted: boolean; canAskAgain: boolean }>();
    const consultaNueva = crearPromesaControlada<{ granted: boolean; canAskAgain: boolean }>();

    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never)
      .mockReturnValueOnce(consultaVieja.promesa as never)
      .mockReturnValueOnce(consultaNueva.promesa as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();

      // Se disparan dos consultas seguidas; la segunda responde primero «concedido».
      await emitirAppState('active');
      await emitirAppState('active');

      await act(async () => {
        consultaNueva.resolver({ granted: true, canAskAgain: true });
      });
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);

      // La consulta vieja resuelve después con «sin permiso»: debe ignorarse.
      await act(async () => {
        consultaVieja.resolver({ granted: false, canAskAgain: false });
      });
      expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull();
    });
  });

  it('consulta fallida entre «sin permiso» y «concedido» conserva la tarjeta y luego registra una vez', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never)
      .mockRejectedValueOnce(new Error('error temporal'))
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);

    await conAndroid(32, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();

      await emitirAppState('active');
      expect(screen.getByTestId('tarjeta-permiso-avisos')).toBeTruthy();
      expect(registrarDispositivo).not.toHaveBeenCalled();

      await emitirAppState('active');
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    });
  });

  it('si el permiso se quita y se vuelve a dar, muestra la tarjeta y vuelve a registrar el dispositivo', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never)
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never)
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();

      await emitirAppState('active');
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);

      // Usuario apaga los avisos en los ajustes del teléfono.
      await emitirAppState('active');
      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();

      // Usuario los vuelve a encender: debe registrar de nuevo.
      await emitirAppState('active');
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(registrarDispositivo).toHaveBeenCalledTimes(2);
    });
  });

  it('error al crear el canal y error al pedir el permiso muestran aviso y el botón vuelve a funcionar', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never)
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);
    jest
      .mocked(Notifications.setNotificationChannelAsync)
      .mockRejectedValueOnce(new Error('error canal'))
      .mockResolvedValue(null);
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockRejectedValueOnce(new Error('error dialogo'))
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);

    await conAndroid(34, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      const boton = await screen.findByTestId('boton-permiso-avisos');

      // 1. Falla crear canal
      await fireEvent.press(boton);
      expect(await screen.findByTestId('aviso-error-permiso-avisos')).toBeTruthy();
      expect(screen.getByText(t.permiso.errorActivar)).toBeTruthy();
      expect(boton.props.accessibilityState).toMatchObject({ disabled: false, busy: false });

      // 2. Reintenta y falla requestPermissionsAsync
      await fireEvent.press(boton);
      expect(await screen.findByText(t.permiso.errorActivar)).toBeTruthy();
      expect(boton.props.accessibilityState).toMatchObject({ disabled: false, busy: false });

      // 3. Reintenta y concede: limpia el error, oculta tarjeta y registra
      await fireEvent.press(boton);
      await waitFor(() => expect(screen.queryByTestId('tarjeta-permiso-avisos')).toBeNull());
      expect(screen.queryByTestId('aviso-error-permiso-avisos')).toBeNull();
      expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    });
  });

  it('si Linking.openSettings() falla muestra aviso y desbloquea el botón; evita doble toque', async () => {
    const apertura = crearPromesaControlada<void>();
    spyOpenSettings.mockReturnValueOnce(apertura.promesa);
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: false } as never);

    await conAndroid(32, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);
      const boton = await screen.findByTestId('boton-permiso-avisos');

      await fireEvent.press(boton);
      await fireEvent.press(boton);
      expect(spyOpenSettings).toHaveBeenCalledTimes(1);

      await act(async () => {
        apertura.rechazar(new Error('no se pudo abrir'));
      });

      expect(await screen.findByTestId('aviso-error-permiso-avisos')).toBeTruthy();
      expect(screen.getByText(t.permiso.errorAjustes)).toBeTruthy();
      expect(boton.props.accessibilityState).toMatchObject({ disabled: false, busy: false });

      // Al volver a intentar con éxito, el aviso desaparece.
      spyOpenSettings.mockResolvedValueOnce(undefined);
      await fireEvent.press(boton);
      await waitFor(() => expect(screen.queryByTestId('aviso-error-permiso-avisos')).toBeNull());
    });
  });

  it('desmontar quita el listener de AppState', async () => {
    const vista = await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    expect(listenersAppState).toHaveLength(1);
    await vista.unmount();
    expect(listenersAppState).toHaveLength(0);
  });
});

describe('T10.147: interruptores optimistas, modo por grupo, carga, error y diseño', () => {
  it('muestra el valor elegido mientras guarda; con éxito lo mantiene y con error regresa al anterior', async () => {
    const mutacionOk = crearPromesaControlada<PreferenciasNotificaciones>();
    const mutacionFallo = crearPromesaControlada<PreferenciasNotificaciones>();

    jest
      .mocked(actualizarPreferenciasNotificaciones)
      .mockReturnValueOnce(mutacionOk.promesa)
      .mockReturnValueOnce(mutacionFallo.promesa);

    await renderConConsultas(<PantallaPreferenciasNotificaciones />);
    const swRecordatorios = await screen.findByTestId('switch-recordatorios');
    expect(swRecordatorios.props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('switch-volver').props.accessibilityState.checked).toBe(false);

    // 1. Mientras guarda: muestra el valor elegido (false) inmediatamente.
    await fireEvent.press(swRecordatorios);
    await waitFor(() =>
      expect(screen.getByTestId('switch-recordatorios').props.accessibilityState.checked).toBe(
        false,
      ),
    );
    // D-141: mientras guarda uno, ninguno se apaga.
    for (const fila of screen.getAllByRole('switch')) {
      expect(fila.props.accessibilityState.disabled).toBeFalsy();
    }

    await act(async () => {
      mutacionOk.resolver({ ...PREFERENCIAS_BASE, recordatorios: false });
    });
    expect(screen.getByTestId('switch-recordatorios').props.accessibilityState.checked).toBe(false);

    // 2. Si falla al encender volver: primero muestra true mientras guarda y al fallar regresa a false.
    await fireEvent.press(screen.getByTestId('switch-volver'));
    await waitFor(() =>
      expect(screen.getByTestId('switch-volver').props.accessibilityState.checked).toBe(true),
    );

    await act(async () => {
      mutacionFallo.rechazar(new ErrorApi('RED', 0, 'Sin conexión'));
    });

    expect(await screen.findByTestId('aviso-error-guardar-preferencias')).toBeTruthy();
    expect(screen.getByTestId('switch-volver').props.accessibilityState.checked).toBe(false);
  });

  it('en modo cliente muestra «Tú decides» antes de «Siempre te llegan» con sus 2 elementos', async () => {
    mockSegmentos = ['(cliente)', 'perfil', 'notificaciones'];
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    const pantalla = screen.getByTestId('pantalla-avisos');
    const hijos = pantalla.children as { props?: { testID?: string } }[];
    const ids = hijos.map((hijo) => hijo.props?.testID).filter(Boolean);
    expect(ids).toEqual(['seccion-avisos-opcionales', 'nota-notificaciones-obligatorias']);

    expect(screen.getByText('Tú decides')).toBeTruthy();
    expect(screen.getByText('Siempre te llegan')).toBeTruthy();
    expect(screen.getByText('Confirmación de tus citas')).toBeTruthy();
    expect(screen.getByText('Citas canceladas')).toBeTruthy();
    expect(screen.queryByText('No cambian los avisos de tu agenda.')).toBeNull();
  });

  it('en modo barbero muestra «Siempre te llegan» antes de «Cuando reservas como cliente» con su nota', async () => {
    mockSegmentos = ['(barbero)', 'agenda', 'perfil', 'notificaciones'];
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    expect(await screen.findByTestId('switch-recordatorios')).toBeTruthy();
    const pantalla = screen.getByTestId('pantalla-avisos');
    const hijos = pantalla.children as { props?: { testID?: string } }[];
    const ids = hijos.map((hijo) => hijo.props?.testID).filter(Boolean);
    expect(ids).toEqual(['nota-notificaciones-obligatorias', 'seccion-avisos-opcionales']);

    expect(screen.getByText('Citas nuevas en tu agenda')).toBeTruthy();
    expect(screen.getByText('Citas canceladas')).toBeTruthy();
    expect(screen.getByText('Bloqueos que no se aprueban')).toBeTruthy();
    expect(screen.getByText('Cuando reservas como cliente')).toBeTruthy();
    expect(screen.getByText('No cambian los avisos de tu agenda.')).toBeTruthy();
  });

  it('durante la carga y ante error de preferencias mantiene visibles la tarjeta del permiso y «Siempre te llegan»', async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: false } as never);
    const pendiente = crearPromesaControlada<PreferenciasNotificaciones>();
    jest.mocked(consultarPreferenciasNotificaciones).mockReturnValueOnce(pendiente.promesa);

    await conAndroid(32, async () => {
      await renderConConsultas(<PantallaPreferenciasNotificaciones />);

      expect(await screen.findByTestId('tarjeta-permiso-avisos')).toBeTruthy();
      expect(screen.getByTestId('preferencias-cargando')).toBeTruthy();
      expect(screen.getByTestId('nota-notificaciones-obligatorias')).toBeTruthy();

      await act(async () => {
        pendiente.rechazar(new ErrorApi('RED', 0, 'Sin conexión'));
      });

      expect(await screen.findByTestId('aviso-error-preferencias')).toBeTruthy();
      expect(screen.getByTestId('boton-reintentar-preferencias')).toBeTruthy();
      expect(screen.getByTestId('tarjeta-permiso-avisos')).toBeTruthy();
      expect(screen.getByTestId('nota-notificaciones-obligatorias')).toBeTruthy();
    });
  });

  it('en 360 de ancho y escala 1,3 el texto fluye sin truncar y el interruptor no se encoge; respeta claro y oscuro', async () => {
    const spyDimensiones = jest.spyOn(Dimensions, 'get').mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1.3,
    });
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: true } as never);

    try {
      const vistaClaro = await renderConConsultas(
        <ForzarModo modo="claro">
          <PantallaPreferenciasNotificaciones />
        </ForzarModo>,
      );
      const tarjetaClaro = await screen.findByTestId('tarjeta-permiso-avisos');
      await screen.findByTestId('switch-recordatorios');

      expect(aplanarEstilos(tarjetaClaro.props.style)).toMatchObject({
        backgroundColor: conAlfa(colores.claro.colorAcento, 0.14),
        borderColor: conAlfa(colores.claro.colorAcento, 0.45),
      });
      expect(
        aplanarEstilos(
          screen.getByTestId('switch-recordatorios-pista', { includeHiddenElements: true }).props
            .style,
        ),
      ).toMatchObject({ backgroundColor: colores.claro.colorTinta });
      expect(screen.getByText(t.recordatoriosTitulo).props.numberOfLines).toBeUndefined();
      expect(screen.getByText(t.recordatoriosTexto).props.numberOfLines).toBeUndefined();

      await vistaClaro.unmount();

      await renderConConsultas(
        <ForzarModo modo="oscuro">
          <PantallaPreferenciasNotificaciones />
        </ForzarModo>,
      );
      const tarjetaOscuro = await screen.findByTestId('tarjeta-permiso-avisos');
      await screen.findByTestId('switch-recordatorios');

      expect(aplanarEstilos(tarjetaOscuro.props.style)).toMatchObject({
        backgroundColor: conAlfa(colores.oscuro.colorAcento, 0.14),
        borderColor: conAlfa(colores.oscuro.colorAcento, 0.45),
      });
      expect(
        aplanarEstilos(
          screen.getByTestId('switch-recordatorios-pista', { includeHiddenElements: true }).props
            .style,
        ),
      ).toMatchObject({ backgroundColor: colores.oscuro.colorTinta });
    } finally {
      spyDimensiones.mockRestore();
    }
  });
});

it('T10.152: Avisos conserva los interruptores cuando falla el refresco', async () => {
  const cliente = crearClienteConsultas();
  await renderConConsultas(<PantallaPreferenciasNotificaciones />, cliente);
  const recordatorios = await screen.findByTestId('switch-recordatorios');
  expect(recordatorios.props.accessibilityState.checked).toBe(true);

  jest
    .mocked(consultarPreferenciasNotificaciones)
    .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'));
  await act(async () => {
    await cliente.invalidateQueries({ queryKey: ['notificaciones', 'preferencias'] });
  });

  expect(await screen.findByTestId('error-refresco-avisos')).toBeTruthy();
  expect(screen.getAllByRole('switch')).toHaveLength(4);
  expect(screen.getByTestId('switch-recordatorios').props.accessibilityState.checked).toBe(true);
});
