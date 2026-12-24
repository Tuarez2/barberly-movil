// T10.206 (D-127, RN-27): la X y el botón atrás de Android salen del asesor hacia donde estaba el
// cliente, y el menú inferior se oculta en la cámara y en «Revisa tus fotos».
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { BackHandler } from 'react-native';

import type { PerfilUsuario } from '@/api/contrato';
import { MarcoNavFlotante, ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';

import PestanaAsesor from '../app/(cliente)/(pestanas)/asesor';
import AsesorDeBarberia from '../app/(cliente)/barberias/[id]/asesor';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockNavegar = jest.fn();
let mockHayAtras = true;
const mockBorrados: string[] = [];

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: jest.fn(),
    back: mockVolver,
    replace: mockReemplazar,
    navigate: mockNavegar,
    dismissTo: jest.fn(),
    canGoBack: () => mockHayAtras,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    uri: string;
    exists = true;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, salir: jest.fn() }),
}));

const PERFIL: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: '2026-11-28T10:00:00.000Z',
  pruebasIaRestantes: 2,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
let mockPerfil: PerfilUsuario = PERFIL;

const FRENTE = 'file:///cache/Camera/frente.jpg';
const LADO = 'file:///cache/Camera/lado.jpg';
const OTRA = 'file:///cache/Camera/otra.jpg';

const RUTAS = ['explorar', 'citas', 'asesor', 'perfil'];
const barra = (index: number) =>
  ({
    state: { index, routes: RUTAS.map((name) => ({ key: name, name })) },
    emitter: { emit: jest.fn() },
    navigateToTab: jest.fn(),
  }) as unknown as BottomTabBarProps;

// El «atrás» de Android: el último oyente registrado y aún vigente.
type OyenteAtras = Parameters<typeof BackHandler.addEventListener>[1];
let oyentes: OyenteAtras[] = [];
const atrasDelTelefono = () =>
  act(async () => void oyentes.at(-1)?.({ timeStamp: 0 } as Parameters<OyenteAtras>[0]));

const x = () => screen.getByTestId('boton-cerrar-asesor');
const salidas = [
  ['la X', () => fireEvent.press(x())],
  ['el botón atrás de Android', atrasDelTelefono],
] as const;

function menu() {
  return screen.getByTestId('menu-flotante', { includeHiddenElements: true });
}

async function tomar(uri: string) {
  camara.tomarFoto.mockResolvedValueOnce({ uri });
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
}

async function hastaLaRevision() {
  await tomar(FRENTE);
  await screen.findByTestId('guia-perfil', { includeHiddenElements: true });
  await tomar(LADO);
  await screen.findByTestId('revision-perfil');
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  mockBorrados.length = 0;
  mockHayAtras = true;
  mockPerfil = PERFIL;
  oyentes = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_tipo, oyente) => {
    oyentes.push(oyente);
    return {
      remove: () => {
        oyentes = oyentes.filter((otro) => otro !== oyente);
      },
    };
  });
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos: { id: 'b1', nombre: 'Barbería Urdesa' } }),
  }) as unknown as typeof fetch;
});

afterEach(() => jest.restoreAllMocks());

describe('D-127: salir del asesor abierto desde una barbería', () => {
  it.each(salidas)(
    '%s vuelve a la pantalla que ya estaba abierta y borra las fotos sin preguntar',
    async (_nombre, salir) => {
      await renderConConsultas(<AsesorDeBarberia />);
      await tomar(FRENTE);
      await screen.findByTestId('guia-perfil', { includeHiddenElements: true });

      await salir();

      expect(mockVolver).toHaveBeenCalledTimes(1);
      expect(mockReemplazar).not.toHaveBeenCalled();
      expect(mockNavegar).not.toHaveBeenCalled();
      expect(mockBorrados).toEqual([FRENTE]);
    },
  );

  it('sin pantalla anterior abre la barbería en lugar del asesor', async () => {
    mockHayAtras = false;
    await renderConConsultas(<AsesorDeBarberia />);
    await screen.findByTestId('boton-capturar');

    await fireEvent.press(x());

    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: 'b1' },
    });
  });
});

describe('D-127: salir del asesor abierto desde la pestaña', () => {
  const arbol = (index: number) => (
    <ProveedorAlturaNav>
      {index === 2 ? <PestanaAsesor /> : null}
      <MarcoNavFlotante {...barra(index)} pestanas={PESTANAS_CLIENTE} />
    </ProveedorAlturaNav>
  );

  async function entrarDesde(index: number) {
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(arbol(index), cliente);
    await vista.rerender(<QueryClientProvider client={cliente}>{arbol(2)}</QueryClientProvider>);
    await screen.findByTestId('boton-capturar');
  }

  it.each([
    [0, '/(cliente)/(pestanas)/explorar'],
    [1, '/(cliente)/(pestanas)/citas'],
    [3, '/(cliente)/(pestanas)/perfil'],
  ] as const)('la X y «atrás» vuelven a la pestaña anterior (%s)', async (index, ruta) => {
    await entrarDesde(index);
    await tomar(FRENTE);

    await fireEvent.press(x());
    expect(mockNavegar).toHaveBeenLastCalledWith(ruta);
    expect(mockBorrados).toEqual([FRENTE]);

    await atrasDelTelefono();
    expect(mockNavegar).toHaveBeenCalledTimes(2);
    expect(mockNavegar).toHaveBeenLastCalledWith(ruta);
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('si no se sabe de dónde vino, vuelve a Explorar', async () => {
    await renderConConsultas(<PestanaAsesor />);
    await screen.findByTestId('boton-capturar');

    await fireEvent.press(x());

    expect(mockNavegar).toHaveBeenCalledWith('/(cliente)/(pestanas)/explorar');
  });
});

describe('D-127: salir al repetir o agregar una foto desde la revisión', () => {
  it.each(salidas)(
    '%s vuelve a «Revisa tus fotos» sin perder las demás ni borrar nada',
    async (_nombre, salir) => {
      await renderConConsultas(<AsesorDeBarberia />);
      await hastaLaRevision();
      await fireEvent.press(screen.getByTestId('repetir-perfil'));
      expect(await screen.findByText('De lado')).toBeTruthy();

      await salir();

      expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
      expect(screen.getByTestId('revision-frente')).toBeTruthy();
      expect(mockBorrados).toEqual([]);
      expect(mockVolver).not.toHaveBeenCalled();
    },
  );

  it('una foto que seguía en curso al volver a la revisión se borra y no entra', async () => {
    await renderConConsultas(<AsesorDeBarberia />);
    await hastaLaRevision();
    await fireEvent.press(screen.getByTestId('repetir-perfil'));
    let entregar: (valor: { uri: string }) => void = () => undefined;
    camara.tomarFoto.mockReturnValueOnce(
      new Promise((resolver) => {
        entregar = resolver;
      }),
    );
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await fireEvent.press(x());
    await act(async () => entregar({ uri: OTRA }));

    expect(mockBorrados).toEqual([OTRA]);
    expect(screen.getByTestId('imagen-perfil').props.source).toEqual([{ uri: LADO }]);
  });

  it('una foto sin archivo que llega tras volver a la revisión no deja un aviso de error', async () => {
    await renderConConsultas(<AsesorDeBarberia />);
    await hastaLaRevision();
    await fireEvent.press(screen.getByTestId('repetir-perfil'));
    let entregar: (valor: null) => void = () => undefined;
    camara.tomarFoto.mockReturnValueOnce(
      new Promise((resolver) => {
        entregar = resolver;
      }),
    );
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await fireEvent.press(x());
    await act(async () => entregar(null));
    await fireEvent.press(screen.getByTestId('repetir-perfil'));

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('aviso-asesor')).toBeNull();
  });

  it('desde la revisión, la X sale del todo y borra las dos fotos', async () => {
    await renderConConsultas(<AsesorDeBarberia />);
    await hastaLaRevision();

    await fireEvent.press(x());

    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(mockBorrados).toEqual(expect.arrayContaining([FRENTE, LADO]));
  });
});

describe('D-127: con una hoja abierta, se cierra primero', () => {
  it('el «atrás» lo recibe la hoja: se cierra y no se sale ni se borra nada', async () => {
    await renderConConsultas(<AsesorDeBarberia />);
    await hastaLaRevision();
    await fireEvent.press(screen.getByTestId('agregar-nuca'));
    // Con un Modal abierto, Android entrega el «atrás» al Modal (onRequestClose), no a la pantalla.
    let modal = await screen.findByTestId('hoja-agregar-foto');
    while (!modal.props.onRequestClose) modal = modal.parent!;
    await act(async () => modal.props.onRequestClose());

    await waitFor(() => expect(screen.queryByTestId('agregar-con-camara')).toBeNull());
    expect(screen.getByTestId('revision-perfil')).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockBorrados).toEqual([]);
  });
});

describe('D-127: el menú inferior', () => {
  const conMenu = (
    <ProveedorAlturaNav>
      <PestanaAsesor />
      <MarcoNavFlotante {...barra(2)} pestanas={PESTANAS_CLIENTE} />
    </ProveedorAlturaNav>
  );

  const oculto = () => menu().props.accessibilityElementsHidden;

  it('no se ve en la cámara ni en la revisión', async () => {
    await renderConConsultas(conMenu);
    await screen.findByTestId('boton-capturar');
    expect(oculto()).toBe(true);

    await hastaLaRevision();
    expect(oculto()).toBe(true);
    expect(screen.queryByTestId('nav-flotante')).toBeNull();
  });

  it('se ve en el consentimiento', async () => {
    mockPerfil = { ...PERFIL, consentimientoIaEn: null };
    await renderConConsultas(conMenu);
    await screen.findByTestId('casilla-consentimiento');

    expect(oculto()).toBe(false);
    expect(screen.getByTestId('nav-flotante')).toBeTruthy();
    expect(screen.queryByTestId('boton-cerrar-asesor')).toBeNull();
    expect(oyentes).toHaveLength(0);
  });
});
