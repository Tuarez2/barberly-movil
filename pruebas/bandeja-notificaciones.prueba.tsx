// E4B.D (T8.10): bandeja de notificaciones, campana, agrupación local, cursor y sincronización
// del contador (D-54, RN-NOT-C).
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import type { ReactElement } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';

import { soltarFrenos } from '@/utilidades/freno';
import type { MembresiaUsuario, NotificacionUsuario, PerfilUsuario } from '@/api/contrato';
import { CLAVE_NOTIFICACIONES } from '@/api/notificaciones';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { agruparNotificaciones, clasificarNotificacion } from '@/notificaciones/agrupar';
import { PantallaNotificaciones } from '@/notificaciones/pantalla-notificaciones';
import {
  useAperturaAvisos,
  useRefrescoBandejaAlVolver,
} from '@/notificaciones/usar-apertura-avisos';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';

import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);

let mockPerfil: PerfilUsuario;
let mockActiva: { barberia: { id: string; nombre: string } } | null = null;
let mockEstadoSesion: 'con-sesion' | 'sin-sesion' = 'con-sesion';

jest.mock('expo-router', () => ({
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  useSegments: () => (mockActiva ? ['(barbero)', 'agenda'] : ['(cliente)', 'explorar']),
  useRouter: () => ({
    push: mockPush,
    navigate: mockNavigate,
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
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
    estado: mockEstadoSesion,
    perfil: mockPerfil,
    activa: mockActiva,
  }),
}));

const CITA_ID = '00000000-0000-4000-8000-0000000000c1';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const SERVICIO_ID = '00000000-0000-4000-8000-000000000051';

function crearPerfil(
  notificacionesNoLeidas = 2,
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
    pruebasIaRestantes: 2,
    renuevaEn: '2026-12-05T05:00:00.000Z',
    notificacionesNoLeidas,
    membresias,
  };
}

function notificacion(id: string, cambios: Partial<NotificacionUsuario> = {}): NotificacionUsuario {
  return {
    id,
    tipo: 'CITA_CREADA',
    titulo: 'Nueva cita',
    cuerpo: 'Corte clásico en Barbería Centro, hoy 15:00',
    datos: { tipo: 'CITA_CREADA', citaId: CITA_ID },
    leidaEn: null,
    creadoEn: new Date().toISOString(),
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;

async function renderConCliente(elemento: ReactElement) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(CLAVE_PERFIL, mockPerfil);
  const resultado = await renderConConsultas(elemento, cliente);
  return { ...resultado, cliente };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPerfil = crearPerfil(2);
  mockActiva = null;
  mockEstadoSesion = 'con-sesion';
  mockCanGoBack.mockReturnValue(true);
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

describe('E4B.D (T8.10): agrupación local de notificaciones', () => {
  it('clasifica en Hoy, Esta semana y Anteriores en hora local y omite grupos vacíos', () => {
    const ahora = new Date(2026, 11, 4, 15, 0, 0);
    const deHoy = notificacion('n-hoy', {
      creadoEn: new Date(2026, 11, 4, 8, 30, 0).toISOString(),
    });
    const deAyer = notificacion('n-ayer', {
      creadoEn: new Date(2026, 11, 3, 20, 0, 0).toISOString(),
    });
    const deHace6Dias = notificacion('n-semana', {
      creadoEn: new Date(2026, 10, 28, 0, 0, 0).toISOString(),
    });
    const deHace10Dias = notificacion('n-anterior', {
      creadoEn: new Date(2026, 10, 24, 12, 0, 0).toISOString(),
    });

    expect(clasificarNotificacion(deHoy.creadoEn, ahora)).toBe('hoy');
    expect(clasificarNotificacion(deAyer.creadoEn, ahora)).toBe('estaSemana');
    expect(clasificarNotificacion(deHace6Dias.creadoEn, ahora)).toBe('estaSemana');
    expect(clasificarNotificacion(deHace10Dias.creadoEn, ahora)).toBe('anteriores');

    const grupos = agruparNotificaciones([deHoy, deAyer, deHace6Dias, deHace10Dias], ahora);
    expect(grupos.map((g) => g.clave)).toEqual(['hoy', 'estaSemana', 'anteriores']);
    expect(grupos[0]?.elementos.map((e) => e.id)).toEqual(['n-hoy']);
    expect(grupos[1]?.elementos.map((e) => e.id)).toEqual(['n-ayer', 'n-semana']);
    expect(grupos[2]?.elementos.map((e) => e.id)).toEqual(['n-anterior']);

    const soloHoy = agruparNotificaciones([deHoy], ahora);
    expect(soloHoy.map((g) => g.clave)).toEqual(['hoy']);
  });
});

describe('E4B.D (T8.10): CampanaNotificaciones', () => {
  it('muestra el punto rojo cuando notificacionesNoLeidas > 0 y navega al tocarla', async () => {
    mockPerfil = crearPerfil(3);
    await renderConCliente(<CampanaNotificaciones destino="/(cliente)/notificaciones" />);

    const boton = screen.getByTestId('boton-notificaciones');
    expect(boton.props.accessibilityLabel).toBe('Notificaciones, 3 sin leer');
    expect(screen.getByTestId('punto-notificaciones')).toBeTruthy();

    await fireEvent.press(boton);
    expect(mockPush).toHaveBeenCalledWith('/(cliente)/notificaciones');
  });

  it('oculta el punto rojo cuando notificacionesNoLeidas es 0', async () => {
    mockPerfil = crearPerfil(0);
    await renderConCliente(<CampanaNotificaciones destino="/(barbero)/agenda/notificaciones" />);

    const boton = screen.getByTestId('boton-notificaciones');
    expect(boton.props.accessibilityLabel).toBe('Notificaciones');
    expect(screen.queryByTestId('punto-notificaciones')).toBeNull();
  });
});

describe('E4B.D (T8.10): PantallaNotificaciones', () => {
  it('muestra esqueleto al cargar y estado vacío cuando no hay avisos', async () => {
    fetchSimulado.mockImplementation(async () =>
      respuesta(200, { datos: [], meta: { limite: 20, siguienteCursor: null, noLeidas: 0 } }),
    );
    const liberar = pausarRespuestas(fetchSimulado);
    mockPerfil = crearPerfil(0);
    await renderConCliente(<PantallaNotificaciones />);

    expect(screen.getByTestId('esqueleto-notificaciones')).toBeTruthy();
    await liberar();
    expect(await screen.findByTestId('sin-notificaciones')).toBeTruthy();
    expect(screen.queryByTestId('boton-marcar-todas')).toBeNull();
  });

  it('muestra error con botón Reintentar cuando falla la primera carga', async () => {
    fetchSimulado
      .mockResolvedValueOnce(respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Fallo' } }))
      .mockResolvedValueOnce(
        respuesta(200, { datos: [], meta: { limite: 20, siguienteCursor: null, noLeidas: 0 } }),
      );

    await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByTestId('error-notificaciones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    expect(await screen.findByTestId('sin-notificaciones')).toBeTruthy();
  });

  it('agrupa, marca como leída al tocar y navega a la cita en modo cliente', async () => {
    const ahora = new Date();
    const nHoy = notificacion('n-1', { creadoEn: ahora.toISOString(), leidaEn: null });
    const nSemana = notificacion('n-2', {
      tipo: 'HORARIO_LIBERADO',
      titulo: 'Se liberó un horario',
      cuerpo: 'Hay espacio mañana',
      datos: {
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_ID,
        servicioId: SERVICIO_ID,
        fecha: '2026-12-10',
      },
      creadoEn: new Date(ahora.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      leidaEn: ahora.toISOString(),
    });
    const nAnterior = notificacion('n-3', {
      tipo: 'CITA_CANCELADA',
      titulo: 'Cita cancelada',
      cuerpo: 'Tu barbero canceló la cita',
      creadoEn: new Date(ahora.getTime() - 15 * 24 * 60 * 60 * 1000).toISOString(),
      leidaEn: ahora.toISOString(),
    });

    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones' && (!init?.method || init.method === 'GET')) {
        return respuesta(200, {
          datos: [nHoy, nSemana, nAnterior],
          meta: { limite: 20, siguienteCursor: null, noLeidas: 1 },
        });
      }
      if (ruta === '/api/v1/notificaciones/n-1/leida' && init?.method === 'PATCH') {
        return respuesta(200, { datos: { ...nHoy, leidaEn: ahora.toISOString() } });
      }
      return respuesta(404);
    });

    mockPerfil = crearPerfil(1);
    const { cliente } = await renderConCliente(<PantallaNotificaciones />);

    expect(await screen.findByTestId('grupo-hoy')).toBeTruthy();
    expect(screen.getByTestId('grupo-estaSemana')).toBeTruthy();
    expect(screen.getByTestId('grupo-anteriores')).toBeTruthy();
    expect(screen.getByTestId('punto-sin-leer-n-1')).toBeTruthy();
    expect(screen.queryByTestId('punto-sin-leer-n-2')).toBeNull();

    await fireEvent.press(screen.getByTestId('notificacion-n-1'));
    expect(mockNavigate).toHaveBeenCalledWith(`/citas/${CITA_ID}`);

    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalledWith(
        expect.stringContaining('/notificaciones/n-1/leida'),
        expect.objectContaining({ method: 'PATCH' }),
      );
      expect(cliente.getQueryData<PerfilUsuario>(CLAVE_PERFIL)?.notificacionesNoLeidas).toBe(0);
    });

    const llamadasAntes = fetchSimulado.mock.calls.length;
    soltarFrenos();
    await fireEvent.press(screen.getByTestId('notificacion-n-2'));
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: BARBERIA_ID, servicioId: SERVICIO_ID, fecha: '2026-12-10' },
    });
    expect(fetchSimulado.mock.calls.length).toBe(llamadasAntes);
  });

  it('E4B.L: en modo barbero abre el detalle de la cita en su agenda', async () => {
    mockActiva = { barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' } };
    const nBarbero = notificacion('n-b1');

    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [nBarbero],
          meta: { limite: 20, siguienteCursor: null, noLeidas: 1 },
        });
      }
      if (ruta === '/api/v1/notificaciones/n-b1/leida' && init?.method === 'PATCH') {
        return respuesta(200, { datos: { ...nBarbero, leidaEn: new Date().toISOString() } });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: { id: CITA_ID } });
      }
      return respuesta(404);
    });

    await renderConCliente(<PantallaNotificaciones />);
    await fireEvent.press(await screen.findByTestId('notificacion-n-b1'));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith(`/agenda/citas/${encodeURIComponent(CITA_ID)}`),
    );
  });

  it('E4B.L: si la cita ya no existe, la marca leída, no navega y muestra un aviso corto', async () => {
    const n1 = notificacion('n-1');
    let marcada = false;
    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [n1],
          meta: { limite: 20, siguienteCursor: null, noLeidas: 1 },
        });
      }
      if (ruta === '/api/v1/notificaciones/n-1/leida' && init?.method === 'PATCH') {
        marcada = true;
        return respuesta(200, { datos: { ...n1, leidaEn: new Date().toISOString() } });
      }
      return respuesta(404, {
        error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontramos lo que buscas.' },
      });
    });
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await renderConCliente(<PantallaNotificaciones />);
      await fireEvent.press(await screen.findByTestId('notificacion-n-1'));
      await waitFor(() =>
        expect(anunciar).toHaveBeenCalledWith(textos.notificaciones.destinoNoExiste),
      );
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(marcada).toBe(true);
    } finally {
      anunciar.mockRestore();
    }
  });

  it('marca todas como leídas y actualiza el contador del perfil a 0', async () => {
    const n1 = notificacion('n-1');
    let leidasTodas = false;

    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [leidasTodas ? { ...n1, leidaEn: new Date().toISOString() } : n1],
          meta: { limite: 20, siguienteCursor: null, noLeidas: leidasTodas ? 0 : 1 },
        });
      }
      if (ruta === '/api/v1/notificaciones/leidas' && init?.method === 'PATCH') {
        leidasTodas = true;
        return respuesta(204);
      }
      return respuesta(404);
    });

    mockPerfil = crearPerfil(1);
    const { cliente } = await renderConCliente(<PantallaNotificaciones />);

    const botonTodas = await screen.findByTestId('boton-marcar-todas');
    await fireEvent.press(botonTodas);

    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalledWith(
        expect.stringContaining('/notificaciones/leidas'),
        expect.objectContaining({ method: 'PATCH' }),
      );
      expect(cliente.getQueryData<PerfilUsuario>(CLAVE_PERFIL)?.notificacionesNoLeidas).toBe(0);
      expect(screen.queryByTestId('punto-sin-leer-n-1')).toBeNull();
    });
  });

  it('soporta paginación por cursor antesDe al pedir la siguiente página', async () => {
    const n1 = notificacion('n-1', { titulo: 'Primera' });
    const n2 = notificacion('n-2', { titulo: 'Segunda' });
    const cursor = '2026-12-04T10:00:00.000Z|00000000-0000-4000-8000-000000000001';

    fetchSimulado.mockImplementation(async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname === '/api/v1/notificaciones') {
        if (!parsed.searchParams.get('antesDe')) {
          return respuesta(200, {
            datos: [n1],
            meta: { limite: 20, siguienteCursor: cursor, noLeidas: 2 },
          });
        }
        return respuesta(200, {
          datos: [n2],
          meta: { limite: 20, siguienteCursor: null },
        });
      }
      return respuesta(404);
    });

    await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByText('Primera')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-cargar-mas'));
    expect(await screen.findByText('Segunda')).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledWith(
      expect.stringContaining(`antesDe=${encodeURIComponent(cursor)}`),
      expect.anything(),
    );
  });
});

describe('E4B.D (T8.10): sincronización de contador con push en primer plano y AppState', () => {
  function ObservadorAvisos() {
    useAperturaAvisos();
    useRefrescoBandejaAlVolver();
    return null;
  }

  it('invalida perfil y notificaciones al llegar un push y al volver a active', async () => {
    let listenerPush: ((n: unknown) => void) | undefined;
    let listenerEstado: ((estado: AppStateStatus) => void) | undefined;

    jest.mocked(Notifications.addNotificationReceivedListener).mockImplementation((cb) => {
      listenerPush = cb as (n: unknown) => void;
      return { remove: jest.fn() } as never;
    });
    const espiaAppState = jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
      listenerEstado = cb;
      return { remove: jest.fn() };
    });

    const { cliente } = await renderConCliente(<ObservadorAvisos />);
    const espiaInvalidar = jest.spyOn(cliente, 'invalidateQueries');

    await act(async () => {
      listenerPush?.({});
    });
    expect(espiaInvalidar).toHaveBeenCalledWith({ queryKey: CLAVE_PERFIL });
    expect(espiaInvalidar).toHaveBeenCalledWith({ queryKey: CLAVE_NOTIFICACIONES });

    espiaInvalidar.mockClear();
    await act(async () => {
      listenerEstado?.('background');
    });
    expect(espiaInvalidar).not.toHaveBeenCalled();

    await act(async () => {
      listenerEstado?.('active');
    });
    expect(espiaInvalidar).toHaveBeenCalledWith({ queryKey: CLAVE_PERFIL });
    expect(espiaInvalidar).toHaveBeenCalledWith({ queryKey: CLAVE_NOTIFICACIONES });

    espiaAppState.mockRestore();
  });
});
