// T5.2: consentimiento del asesor de estilo en la app (IA-01, RN-28, HU-IA-01, D-39). Se simula fetch
// para comprobar lo que llega a PUT /usuarios/yo/consentimiento-ia y a GET /barberias.
import { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { MarcoNavFlotante, ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { colores } from '@/tema';

import PestanaAsesor from '../app/(cliente)/(pestanas)/asesor';
import Asesor from '../app/(cliente)/barberias/[id]/asesor';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { renderConConsultas } from './utilidades';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const PERFIL: PerfilUsuario = {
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
  renuevaEn: '2027-01-01T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
let mockPerfil: PerfilUsuario = PERFIL;

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
  useSegments: () => ['(cliente)', 'perfil'],
  useFocusEffect: jest.fn(),
}));
// La cámara, la galería y la compresión se prueban en asesor-captura.prueba.tsx (T5.4).
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('expo-file-system', () => ({
  File: jest.fn(),
  Paths: { cache: { uri: 'file:///cache/' } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, salir: jest.fn() }),
}));

const URBAN: BarberiaListada = {
  id: 'b1',
  nombre: 'Barbería Urdesa',
  direccion: 'Av. Las Monjas 10',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '0.00',
  totalResenas: 0,
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '8.00',
  zonaHoraria: 'America/Guayaquil',
};

function respuesta(status: number, cuerpo: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// Responde como la API: el PUT devuelve la fecha o null según lo enviado.
function api({ errorConsentimiento }: { errorConsentimiento?: string } = {}) {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    if (url.endsWith('/usuarios/yo/consentimiento-ia')) {
      if (errorConsentimiento) {
        return respuesta(503, { error: { codigo: errorConsentimiento, mensaje: 'x' } });
      }
      const { consentimiento } = JSON.parse(String(opciones.body)) as { consentimiento: boolean };
      return respuesta(200, {
        datos: { consentimientoIaEn: consentimiento ? '2026-11-29T15:00:00.000Z' : null },
      });
    }
    // Perfil pide además sus citas y su lista de espera (D-138): aquí van vacías.
    if (url.includes('/citas/mias') || url.endsWith('/lista-espera/mias')) {
      return respuesta(200, { datos: [], meta: { pagina: 1, limite: 20, total: 0 } });
    }
    if (url.includes('/barberias?')) {
      return respuesta(200, { datos: [URBAN], meta: { pagina: 1, limite: 10, total: 1 } });
    }
    return respuesta(200, { datos: { ...URBAN, horarios: [], cierres: [] } });
  });
}

function llamadasConsentimiento() {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.endsWith('/usuarios/yo/consentimiento-ia'))
    .map(([, opciones]) => ({
      metodo: opciones.method,
      cuerpo: JSON.parse(String(opciones.body)),
    }));
}

beforeEach(() => {
  reiniciarCamaraSimulada();
  camara.permiso = { hasPermission: false, canRequestPermission: true };
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  mockPerfil = PERFIL;
});

describe('T5.2: Descubre tu estilo (73:665)', () => {
  it('D-39, D-76: avisa que tus fotos (frente, perfil y nuca) van a Google solo para analizarlas, sin guardarlas ni entrenar', async () => {
    api();
    await renderConConsultas(<Asesor />);

    expect(await screen.findByText('Barbería Urdesa')).toBeTruthy();
    const aviso = screen.getByText(/Google/);
    expect(aviso.props.children).toMatch(/tus fotos \(frente, perfil y nuca\)/);
    expect(aviso.props.children).toMatch(/para analizarlas/);
    // D-102: el consentimiento dice que además se genera sola una imagen simulada con la foto.
    expect(aviso.props.children).toMatch(/generamos automáticamente una imagen simulada/);
    expect(aviso.props.children).toMatch(/No las guardamos/);
    expect(aviso.props.children).toMatch(/no se usan para entrenar/);
  });

  it('IA-07, D-102: bajo el título muestra las simulaciones que quedan este mes (73:694)', async () => {
    mockPerfil = { ...PERFIL, pruebasIaRestantes: 1 };
    api();
    await renderConConsultas(<Asesor />);

    expect(await screen.findByText('Te queda 1 simulación este mes')).toBeTruthy();
    expect(screen.getByTestId('casilla-consentimiento')).toBeTruthy();
  });

  it('D-128: la pantalla de consentimiento dice los límites de la API y que cada análisis usa una simulación', async () => {
    mockPerfil = { ...PERFIL, limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 } };
    api();
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('limites-asesor')).toHaveTextContent(
      '5 análisis al día y 6 simulaciones al mes. Cada análisis usa una simulación para mostrarte la primera opción.',
    );
  });

  it('D-128: sin simulaciones restantes no dice que el análisis usa una', async () => {
    mockPerfil = {
      ...PERFIL,
      pruebasIaRestantes: 0,
      limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 },
    };
    api();
    await renderConConsultas(<Asesor />);

    expect((await screen.findByTestId('limites-asesor')).props.children).toBe(
      '5 análisis al día y 6 simulaciones al mes.',
    );
  });

  it('IA-01: sin marcar la casilla no se puede seguir ni se llama a la API', async () => {
    api();
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('nombre-barberia');

    expect(screen.getByTestId('boton-tomar-selfie').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-tomar-selfie'));

    expect(llamadasConsentimiento()).toHaveLength(0);
  });

  it('RN-28: al aceptar envía PUT con consentimiento true e invalida el perfil', async () => {
    const invalidar = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    api();
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('nombre-barberia');
    // T5.8: al entrar ya se pidió el perfil para el contador; aquí cuenta solo la del consentimiento.
    invalidar.mockClear();

    await fireEvent.press(screen.getByTestId('casilla-consentimiento'));
    expect(screen.getByTestId('casilla-consentimiento').props.accessibilityState.checked).toBe(
      true,
    );
    await fireEvent.press(screen.getByTestId('boton-elegir-galeria'));

    await waitFor(() =>
      expect(llamadasConsentimiento()).toEqual([
        { metodo: 'PUT', cuerpo: { consentimiento: true } },
      ]),
    );
    await waitFor(() => expect(invalidar).toHaveBeenCalledWith({ queryKey: ['perfil'] }));
    invalidar.mockRestore();
  });

  it('un error de la API se muestra con su texto y la persona sigue en la pantalla', async () => {
    api({ errorConsentimiento: 'SIN_CONEXION' });
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('nombre-barberia');

    await fireEvent.press(screen.getByTestId('casilla-consentimiento'));
    await fireEvent.press(screen.getByTestId('boton-tomar-selfie'));

    expect(await screen.findByTestId('aviso-consentimiento')).toBeTruthy();
    expect(screen.getByTestId('casilla-consentimiento')).toBeTruthy();
  });

  it('con el consentimiento dado no lo vuelve a pedir', async () => {
    mockPerfil = { ...PERFIL, consentimientoIaEn: '2026-11-28T10:00:00.000Z' };
    api();
    await renderConConsultas(<Asesor />);
    // T5.4: en lugar del estado provisional queda la cámara (58:135).
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('casilla-consentimiento')).toBeNull();
  });
});

describe('T5.12: pestaña Asesor directa sin elegir barbería (D-48)', () => {
  it('abre el asesor directo sin pedir elegir barbería ni consultar GET /barberias', async () => {
    api();
    await renderConConsultas(<PestanaAsesor />);

    expect(await screen.findByTestId('subtitulo-asesor-app')).toBeTruthy();
    expect(screen.getByText('Estilos para ti')).toBeTruthy();
    expect(screen.getByTestId('casilla-consentimiento')).toBeTruthy();
    expect(screen.queryByTestId('boton-cerrar-asesor')).toBeNull();
    expect(fetchSimulado.mock.calls.some(([url]) => url.includes('/barberias'))).toBe(false);
  });
});

describe('T5.2: Retirar consentimiento (hoja 75:894)', () => {
  it('sin consentimiento el Perfil no ofrece retirarlo', async () => {
    api();
    await renderConConsultas(<Perfil />);

    expect(screen.queryByTestId('boton-abrir-retirar-consentimiento')).toBeNull();
  });

  it('RN-28: Retirar consentimiento envía PUT con consentimiento false', async () => {
    mockPerfil = { ...PERFIL, consentimientoIaEn: '2026-11-28T10:00:00.000Z' };
    api();
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-abrir-retirar-consentimiento'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-retirar'));

    await waitFor(() =>
      expect(llamadasConsentimiento()).toEqual([
        { metodo: 'PUT', cuerpo: { consentimiento: false } },
      ]),
    );
  });

  it('Mantener cierra la hoja sin llamar a la API', async () => {
    mockPerfil = { ...PERFIL, consentimientoIaEn: '2026-11-28T10:00:00.000Z' };
    api();
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-abrir-retirar-consentimiento'));
    await fireEvent.press(screen.getByTestId('boton-mantener-consentimiento'));

    expect(llamadasConsentimiento()).toHaveLength(0);
  });
});

describe('T10.62, D-127: en claro, solo la cámara del Asesor va en oscuro y sin menú', () => {
  const barraEnAsesor = {
    state: {
      index: 2,
      routes: ['explorar', 'citas', 'asesor', 'perfil'].map((name) => ({ key: name, name })),
    },
    emitter: { emit: jest.fn() },
    navigateToTab: jest.fn(),
  } as unknown as BottomTabBarProps;

  const pestana = (
    <ProveedorAlturaNav>
      <PestanaAsesor />
      <MarcoNavFlotante {...barraEnAsesor} pestanas={PESTANAS_CLIENTE} />
    </ProveedorAlturaNav>
  );

  it('la cámara va oscura y el menú inferior no se ve ni se puede tocar', async () => {
    mockPerfil = { ...PERFIL, consentimientoIaEn: '2026-11-28T10:00:00.000Z' };
    api();
    await renderConConsultas(pestana);
    await screen.findByTestId('boton-capturar');

    expect(screen.getByTestId('asesor')).toHaveStyle({
      backgroundColor: colores.oscuro.colorFondo,
    });
    // Oculto para la vista, los toques y el lector de pantalla.
    expect(screen.queryByTestId('nav-flotante')).toBeNull();
    const menu = screen.getByTestId('menu-flotante', { includeHiddenElements: true });
    expect(menu).toHaveStyle({ display: 'none' });
    expect(menu.props.pointerEvents).toBe('none');
    expect(menu.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('el inicio con el consentimiento y su menú siguen el tema', async () => {
    api();
    await renderConConsultas(pestana);
    await screen.findByTestId('casilla-consentimiento');

    expect(screen.getByTestId('asesor')).toHaveStyle({ backgroundColor: colores.claro.colorFondo });
    expect(screen.getByTestId('nav-flotante')).toHaveStyle({
      backgroundColor: colores.claro.colorSuperficie,
    });
  });
});
