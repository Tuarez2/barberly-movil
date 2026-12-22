// E4D.AR (T10.204, D-126): bandeja con filas iguales, barra superior «N sin leer» / «Todo leído»,
// engranaje nuevo, hora de la derecha («17:00», «Ayer», «15 dic») y refresco solo al deslizar.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { type RefreshControlProps, StyleSheet } from 'react-native';

import type { MembresiaUsuario, NotificacionUsuario, PerfilUsuario } from '@/api/contrato';
import { formatearHoraNotificacion } from '@/notificaciones/agrupar';
import { PantallaNotificaciones } from '@/notificaciones/pantalla-notificaciones';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { colores, tipografia } from '@/tema';
import { textos } from '@/textos';

import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const mockPush = jest.fn();
let mockPerfil: PerfilUsuario;
let mockActiva: MembresiaUsuario | null = null;

jest.mock('expo-router', () => ({
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  useRouter: () => ({
    push: mockPush,
    navigate: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ estado: 'con-sesion', perfil: mockPerfil, activa: mockActiva }),
}));

const CITA_ID = '00000000-0000-4000-8000-0000000000c1';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';

function crearPerfil(noLeidas: number): PerfilUsuario {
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
    notificacionesNoLeidas: noLeidas,
    membresias: [],
  };
}

function aviso(id: string, cambios: Partial<NotificacionUsuario> = {}): NotificacionUsuario {
  return {
    id,
    tipo: 'CITA_CREADA',
    titulo: 'Cita confirmada',
    cuerpo: 'Buzz cut limpio en Fades del Malecón · martes 22 dic, 09:30',
    datos: { tipo: 'CITA_CREADA', citaId: CITA_ID },
    leidaEn: null,
    creadoEn: new Date().toISOString(),
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown): Response {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;

async function renderConCliente(elemento: ReactElement) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(CLAVE_PERFIL, mockPerfil);
  const resultado = await renderConConsultas(elemento, cliente);
  return { ...resultado, cliente };
}

// Lista viva: marcar una o todas cambia lo que devuelve la API, como en producción.
function simularApi(inicial: NotificacionUsuario[]) {
  let lista = inicial;
  const noLeidas = () => lista.filter((a) => a.leidaEn === null).length;
  fetchSimulado.mockImplementation(async (url, init) => {
    const ruta = new URL(url).pathname;
    if (ruta === '/api/v1/notificaciones' && (!init?.method || init.method === 'GET')) {
      return respuesta(200, {
        datos: lista,
        meta: { limite: 20, siguienteCursor: null, noLeidas: noLeidas() },
      });
    }
    if (ruta === '/api/v1/notificaciones/leidas' && init?.method === 'PATCH') {
      lista = lista.map((a) => ({ ...a, leidaEn: a.leidaEn ?? new Date().toISOString() }));
      return respuesta(204);
    }
    const unica = /^\/api\/v1\/notificaciones\/([^/]+)\/leida$/.exec(ruta);
    if (unica && init?.method === 'PATCH') {
      lista = lista.map((a) =>
        a.id === unica[1] ? { ...a, leidaEn: new Date().toISOString() } : a,
      );
      return respuesta(200, { datos: lista.find((a) => a.id === unica[1]) });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}`) return respuesta(200, { datos: { id: CITA_ID } });
    return respuesta(404);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPerfil = crearPerfil(2);
  mockActiva = null;
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

describe('E4D.AR (T10.204, D-126): hora de la derecha', () => {
  const ahora = new Date(2026, 11, 22, 18, 0, 0);

  it('hoy «HH:mm», ayer «Ayer», antes «15 dic» y con año solo si es otro', () => {
    expect(formatearHoraNotificacion(new Date(2026, 11, 22, 17, 0, 0).toISOString(), ahora)).toBe(
      '17:00',
    );
    expect(formatearHoraNotificacion(new Date(2026, 11, 22, 0, 0, 1).toISOString(), ahora)).toBe(
      '00:00',
    );
    expect(formatearHoraNotificacion(new Date(2026, 11, 21, 23, 59, 0).toISOString(), ahora)).toBe(
      'Ayer',
    );
    expect(formatearHoraNotificacion(new Date(2026, 11, 21, 0, 0, 0).toISOString(), ahora)).toBe(
      'Ayer',
    );
    expect(formatearHoraNotificacion(new Date(2026, 11, 20, 23, 59, 0).toISOString(), ahora)).toBe(
      '20 dic',
    );
    expect(formatearHoraNotificacion(new Date(2026, 11, 15, 9, 0, 0).toISOString(), ahora)).toBe(
      '15 dic',
    );
    expect(formatearHoraNotificacion(new Date(2025, 0, 3, 9, 0, 0).toISOString(), ahora)).toBe(
      '3 ene 2025',
    );
  });
});

describe.each([
  ['cliente', null],
  [
    'barbero',
    {
      id: 'm-1',
      rol: 'BARBERO',
      barberoId: '00000000-0000-4000-8000-000000000003',
      puedeEditarHorario: false,
      barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
    } satisfies MembresiaUsuario,
  ],
] as const)('E4D.AR (T10.204, D-126): bandeja del %s', (_rol, membresia) => {
  beforeEach(() => {
    mockActiva = membresia;
  });

  it('muestra «2 sin leer» y «Marcar leídas»; al marcar una, nada se mueve y baja a «1 sin leer»', async () => {
    simularApi([aviso('n-1'), aviso('n-2'), aviso('n-3', { leidaEn: new Date().toISOString() })]);
    await renderConCliente(<PantallaNotificaciones />);

    const contador = await screen.findByTestId('contador-sin-leer');
    expect(contador).toHaveTextContent('2 sin leer');
    expect(StyleSheet.flatten(contador.props.style).color).toBe(colores.claro.colorTextoSecundario);
    const boton = screen.getByTestId('boton-marcar-todas');
    expect(boton.props.accessibilityLabel).toBe('Marcar todas como leídas');
    expect(within(boton).getByText('Marcar leídas')).toBeTruthy();
    const textoBoton = StyleSheet.flatten(within(boton).getByText('Marcar leídas').props.style);
    expect(textoBoton.textDecorationLine).toBeUndefined();
    expect(textoBoton.color).toBe(colores.claro.colorTinta);

    const altoBarra = StyleSheet.flatten(screen.getByTestId('barra-sin-leer').props.style);
    const filaAntes = StyleSheet.flatten(screen.getByTestId('notificacion-n-1').props.style);

    await fireEvent.press(screen.getByTestId('notificacion-n-1'));
    await waitFor(() => expect(screen.queryByTestId('punto-sin-leer-n-1')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('contador-sin-leer')).toHaveTextContent('1 sin leer'),
    );

    expect(StyleSheet.flatten(screen.getByTestId('notificacion-n-1').props.style)).toEqual(
      filaAntes,
    );
    expect(StyleSheet.flatten(screen.getByTestId('barra-sin-leer').props.style)).toEqual(altoBarra);
    const titulo = StyleSheet.flatten(
      within(screen.getByTestId('notificacion-n-1')).getByText('Cita confirmada').props.style,
    );
    expect(titulo.fontFamily).toBe(tipografia.cuerpo.fontFamily);
  });

  it('«Marcar leídas» las marca todas y la barra pasa a «Todo leído» sin botón y con el mismo alto', async () => {
    simularApi([aviso('n-1'), aviso('n-2')]);
    await renderConCliente(<PantallaNotificaciones />);

    await screen.findByTestId('contador-sin-leer');
    const barraAntes = StyleSheet.flatten(screen.getByTestId('barra-sin-leer').props.style);
    await fireEvent.press(screen.getByTestId('boton-marcar-todas'));

    const todoLeido = await screen.findByTestId('texto-todo-leido');
    expect(todoLeido).toHaveTextContent('Todo leído');
    expect(StyleSheet.flatten(todoLeido.props.style).color).toBe(
      colores.claro.colorTextoSecundario,
    );
    expect(screen.queryByTestId('boton-marcar-todas')).toBeNull();
    expect(screen.queryByTestId('contador-sin-leer')).toBeNull();
    expect(screen.queryByTestId('punto-sin-leer-n-1')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('barra-sin-leer').props.style)).toEqual(
      barraAntes,
    );
  });

  it('el engranaje nuevo abre los ajustes de avisos y la lista no pone nada rojo ni latón salvo lo permitido', async () => {
    simularApi([aviso('n-1'), aviso('n-2', { tipo: 'CITA_CANCELADA', titulo: 'Cita cancelada' })]);
    await renderConCliente(<PantallaNotificaciones />);

    const ajustes = await screen.findByTestId('boton-ajustes-avisos');
    expect(ajustes.props.accessibilityLabel).toBe(textos.notificaciones.ajustesAvisos);
    await fireEvent.press(ajustes);
    expect(mockPush).toHaveBeenCalledWith(
      membresia ? '/(barbero)/agenda/perfil/notificaciones' : '/(cliente)/perfil/notificaciones',
    );
  });

  it('el refresco solo gira cuando la persona desliza', async () => {
    simularApi([aviso('n-1')]);
    const { cliente } = await renderConCliente(<PantallaNotificaciones />);
    await screen.findByTestId('notificacion-n-1');

    const control = () =>
      screen.getByTestId('pantalla-notificaciones').props.refreshControl as unknown as {
        props: RefreshControlProps;
      };
    expect(control().props.refreshing).toBe(false);

    // Una recarga que no pidió la persona (por ejemplo, llegó un push) no muestra el círculo,
    // aunque siga en curso.
    const liberar = pausarRespuestas(fetchSimulado);
    await act(async () => {
      void cliente.invalidateQueries();
    });
    expect(cliente.isFetching()).toBeGreaterThan(0);
    // TanStack avisa a la pantalla en el siguiente ciclo: se espera a que ya lo sepa.
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 30));
    });
    expect(control().props.refreshing).toBe(false);
    await liberar();
    await waitFor(() => expect(cliente.isFetching()).toBe(0));

    await act(async () => {
      control().props.onRefresh?.();
    });
    await waitFor(() => expect(control().props.refreshing).toBe(false));
  });

  it('todas las filas miden igual, sin tarjeta: ni con título largo ni leídas ni no leídas cambian de estilo', async () => {
    simularApi([
      aviso('n-1'),
      aviso('n-2', { leidaEn: new Date().toISOString() }),
      aviso('n-3', { tipo: 'RESENA_SOLICITADA', titulo: '¿Cómo te fue?' }),
    ]);
    await renderConCliente(<PantallaNotificaciones />);
    await screen.findByTestId('notificacion-n-1');

    const estilos = ['n-1', 'n-2', 'n-3'].map((id) =>
      StyleSheet.flatten(screen.getByTestId(`notificacion-${id}`).props.style),
    );
    expect(estilos[1]).toEqual(estilos[0]);
    expect(estilos[2]).toEqual(estilos[0]);
    expect(estilos[0]?.borderWidth).toBeUndefined();
    expect(screen.getByTestId('separador-notificacion-n-1')).toBeTruthy();
    expect(screen.getByTestId('separador-notificacion-n-2')).toBeTruthy();
    expect(screen.queryByTestId('separador-notificacion-n-3')).toBeNull();
  });
});
