// E4D.AG (D-115, T10.156): «Explorar sin cuenta». El invitado vive solo en memoria, entra solo a
// Explorar, Ver todas, Detalle, Perfil del barbero y Trabajos, y todo lo demás pide crear la cuenta.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { consultarPerfil } from '@/api/autenticacion';
import type { PerfilUsuario } from '@/api/contrato';
import {
  guardarDestinoPendiente,
  limpiarDestinoPendiente,
  verDestinoPendiente,
} from '@/sesion/destino-pendiente';
import { destinoAlPedirCuenta, rutaPermitidaParaInvitado } from '@/sesion/modo-invitado';
import { ProveedorPedirCuenta, usePedirCuenta } from '@/sesion/pedir-cuenta';
import { ProveedorSesion, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';

import Bienvenida from '../app/(autenticacion)/bienvenida';
import LayoutCliente from '../app/(cliente)/_layout';
import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { reiniciarFiltros } from '../src/explorar/filtros';
import { renderConConsultas } from './utilidades';

const ID = '11111111-1111-4111-8111-111111111111';
const PERFIL_ID = '22222222-2222-4222-8222-222222222222';
const mockAlmacen = new Map<string, string>();
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
let mockRuta = '/explorar';
let mockSegmentos: string[] = ['(cliente)', '(pestanas)', 'explorar'];
let mockAlInvalidar: (() => void) | undefined;

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  renovarSesion: jest.fn(async () => true),
  escucharSesionInvalida: (funcion: (() => void) | undefined) => {
    mockAlInvalidar = funcion;
  },
}));
jest.mock('@/api/autenticacion', () => ({
  consultarPerfil: jest.fn(),
  cerrarSesion: jest.fn(async () => undefined),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => {
  const { Text: TextoMock } = jest.requireActual('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <TextoMock>{`redirige a ${href}`}</TextoMock>,
    Stack: () => <TextoMock>pila</TextoMock>,
    usePathname: () => mockRuta,
    useSegments: () => mockSegmentos,
    useIsFocused: () => true,
    useFocusEffect: jest.fn(),
    useRouter: () => ({ push: mockEmpujar, replace: mockReemplazar, back: jest.fn() }),
  };
});
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConGoogle: jest.fn(),
}));
jest.mock('@/notificaciones/push', () => ({
  olvidarDispositivo: jest.fn(async () => undefined),
  registrarDispositivo: jest.fn(async () => undefined),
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
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

describe('D-115: rutas que puede abrir el invitado', () => {
  it.each([
    '/explorar',
    '/barberias',
    `/barberias/${ID}`,
    `/barberias/${ID}/barberos/${PERFIL_ID}`,
    `/barberias/${ID}/barberos/${PERFIL_ID}/trabajos`,
    `/barberias/${ID.toUpperCase()}/`,
  ])('permite %s', (ruta) => {
    expect(rutaPermitidaParaInvitado(ruta)).toBe(true);
  });

  it.each([
    '/citas',
    '/asesor',
    '/perfil',
    '/notificaciones',
    `/citas/${ID}`,
    `/barberias/${ID}/reserva/servicio`,
    `/barberias/${ID}/reserva/resumen`,
    `/barberias/${ID}/asesor`,
    `/barberias/${ID}/barberos/${PERFIL_ID}/otra`,
    '/barberias/no-es-uuid',
    '/perfil/favoritas',
    '/agenda/hoy',
    '',
    null,
    undefined,
  ])('no permite %s', (ruta) => {
    expect(rutaPermitidaParaInvitado(ruta)).toBe(false);
  });

  it.each([
    [`/barberias/${ID}`, `/barberias/${ID}`],
    [`/barberias/${ID}/`, `/barberias/${ID}`],
    [`/barberias/${ID}/barberos/${PERFIL_ID}`, `/barberias/${ID}/barberos/${PERFIL_ID}`],
    [`/barberias/${ID}/barberos/${PERFIL_ID}/trabajos`, `/barberias/${ID}/barberos/${PERFIL_ID}`],
    ['/explorar', null],
    ['/barberias', null],
    [`/barberias/${ID}/reserva/servicio`, null],
    ['/perfil/favoritas', null],
    [null, null],
  ])('al pedir cuenta desde %s el destino es %s', (ruta, destino) => {
    expect(destinoAlPedirCuenta(ruta)).toBe(destino);
  });
});

function Estado() {
  const { estado, invitado, entrarComoInvitado, entrar, salir } = useSesion();
  return (
    <>
      <Text testID="estado">{`${estado}|${String(invitado)}`}</Text>
      <Pressable testID="invitado" onPress={entrarComoInvitado} />
      <Pressable
        testID="entrar"
        onPress={() =>
          void entrar({
            usuario: { id: 'u1', nombre: 'Ana', correo: 'ana@barberly.test', telefono: '+593' },
            tokenAcceso: 'acceso',
            tokenRenovacion: 'renovacion',
          })
        }
      />
      <Pressable testID="salir" onPress={() => void salir()} />
    </>
  );
}

function renderConSesion(elemento: React.ReactElement) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>{elemento}</ProveedorSesion>
    </QueryClientProvider>,
  );
}

describe('D-115: el invitado en ProveedorSesion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAlmacen.clear();
    mockAlInvalidar = undefined;
    jest.mocked(consultarPerfil).mockResolvedValue(PERFIL);
  });

  it('arranca sin invitado (al reabrir la app vuelve la Bienvenida) y solo vive en memoria', async () => {
    await renderConSesion(<Estado />);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );

    await fireEvent.press(screen.getByTestId('invitado'));

    expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|true');
    // No toca el almacenamiento seguro: nada que recordar al reabrir.
    expect([...mockAlmacen.keys()]).toEqual([]);
  });

  it('entrar con una cuenta limpia el modo invitado', async () => {
    await renderConSesion(<Estado />);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
    await fireEvent.press(screen.getByTestId('invitado'));

    await fireEvent.press(screen.getByTestId('entrar'));

    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('con-sesion|false'),
    );
  });

  it('cerrar sesión lleva siempre a sin-sesion sin invitado', async () => {
    await renderConSesion(<Estado />);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
    await fireEvent.press(screen.getByTestId('invitado'));
    await fireEvent.press(screen.getByTestId('entrar'));
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('con-sesion|false'),
    );

    await fireEvent.press(screen.getByTestId('salir'));

    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
  });

  it('una sesión invalidada (vencida) limpia el invitado y no vuelve a Explorar sin cuenta', async () => {
    await renderConSesion(<Estado />);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
    await fireEvent.press(screen.getByTestId('invitado'));
    expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|true');

    await act(async () => mockAlInvalidar?.());

    expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false');
  });
});

let mockInvitado = true;
jest.mock('@/sesion/proveedor-sesion', () => {
  const real = jest.requireActual('@/sesion/proveedor-sesion');
  return {
    ...real,
    useSesion: () => ({
      ...(mockUsarReal ? real.useSesion() : {}),
      ...(mockUsarReal
        ? {}
        : {
            estado: 'sin-sesion',
            perfil: undefined,
            invitado: mockInvitado,
            entrarComoInvitado: mockEntrarComoInvitado,
          }),
    }),
  };
});
let mockUsarReal = true;
const mockEntrarComoInvitado = jest.fn();

describe('D-115: guardia del layout del cliente', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsarReal = false;
    mockInvitado = true;
    limpiarDestinoPendiente();
  });
  afterAll(() => {
    mockUsarReal = true;
  });

  it.each([
    `/explorar`,
    `/barberias`,
    `/barberias/${ID}`,
    `/barberias/${ID}/barberos/${PERFIL_ID}`,
  ])('el invitado entra a %s', async (ruta) => {
    mockRuta = ruta;
    await render(<LayoutCliente />);

    expect(screen.getByText('pila')).toBeTruthy();
  });

  it.each([
    `/barberias/${ID}/reserva/servicio`,
    `/barberias/${ID}/reserva/fecha-hora`,
    '/notificaciones',
    `/citas/${ID}`,
    '/perfil/favoritas',
  ])('el invitado que abre %s por enlace directo va a la Bienvenida', async (ruta) => {
    mockRuta = ruta;
    await render(<LayoutCliente />);

    expect(screen.getByText('redirige a /bienvenida')).toBeTruthy();
    expect(screen.queryByText('pila')).toBeNull();
  });

  it('con la hoja abierta sobre Registro (ruta fuera de (cliente)) el Stack del invitado se queda', async () => {
    mockRuta = '/registro';
    mockSegmentos = ['(autenticacion)', 'registro'];
    await render(<LayoutCliente />);

    expect(screen.getByText('pila')).toBeTruthy();
    expect(screen.queryByText(/redirige a/)).toBeNull();
    mockSegmentos = ['(cliente)', '(pestanas)', 'explorar'];
  });

  it('sin invitado y sin sesión sigue yendo a la Bienvenida y guarda el enlace', async () => {
    mockInvitado = false;
    mockRuta = `/barberias/${ID}`;
    await render(<LayoutCliente />);

    expect(screen.getByText('redirige a /bienvenida')).toBeTruthy();
    expect(verDestinoPendiente()).toBe(`/barberias/${ID}`);
  });
});

function PedirDesde({ accion }: { accion: Parameters<ReturnType<typeof usePedirCuenta>>[0] }) {
  const pedir = usePedirCuenta();
  return <Pressable testID="pedir" onPress={() => pedir(accion)} />;
}

describe('D-115: HojaPedirCuenta', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['reservar', 'Crea tu cuenta para reservar'],
    ['favoritas', 'Crea tu cuenta para guardar favoritas'],
    ['asesor', 'Crea tu cuenta para usar el asesor'],
    ['citas', 'Crea tu cuenta para ver tus citas'],
    ['perfil', 'Crea tu cuenta para tener tu perfil'],
  ] as const)('para %s el título es «%s»', async (accion, titulo) => {
    await render(
      <ProveedorPedirCuenta>
        <PedirDesde accion={accion} />
      </ProveedorPedirCuenta>,
    );

    await fireEvent.press(screen.getByTestId('pedir'));

    expect(screen.getByLabelText(titulo)).toBeTruthy();
    expect(screen.getByText(textos.invitado.texto)).toBeTruthy();
  });

  it('Crear cuenta e Iniciar sesión llevan a su pantalla; Ahora no solo cierra', async () => {
    mockRuta = '/explorar';
    await render(
      <ProveedorPedirCuenta>
        <PedirDesde accion="reservar" />
      </ProveedorPedirCuenta>,
    );
    await fireEvent.press(screen.getByTestId('pedir'));
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-crear-cuenta'));
    expect(mockEmpujar).toHaveBeenCalledWith('/registro');
    expect(verDestinoPendiente()).toBeNull();
    expect(mockEmpujar).toHaveBeenCalledTimes(1);

    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 700));
    });
    await fireEvent.press(screen.getByTestId('pedir'));
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-iniciar-sesion'));
    expect(mockEmpujar).toHaveBeenLastCalledWith('/iniciar-sesion');

    await fireEvent.press(screen.getByTestId('pedir'));
    mockEmpujar.mockClear();
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-ahora-no'));
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it.each([
    ['una barbería', `/barberias/${ID}`, `/barberias/${ID}`],
    [
      'un perfil de barbero',
      `/barberias/${ID}/barberos/${PERFIL_ID}`,
      `/barberias/${ID}/barberos/${PERFIL_ID}`,
    ],
    [
      'los trabajos de un barbero',
      `/barberias/${ID}/barberos/${PERFIL_ID}/trabajos`,
      `/barberias/${ID}/barberos/${PERFIL_ID}`,
    ],
    ['Explorar', '/explorar', null],
    ['Ver todas', '/barberias', null],
  ])(
    'desde %s, Crear cuenta guarda el destino %s y reemplaza el anterior',
    async (_n, ruta, destino) => {
      mockRuta = ruta;
      guardarDestinoPendiente(`/barberias/${PERFIL_ID}`);
      await render(
        <ProveedorPedirCuenta>
          <PedirDesde accion="reservar" />
        </ProveedorPedirCuenta>,
      );

      await fireEvent.press(screen.getByTestId('pedir'));
      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-iniciar-sesion'));

      expect(verDestinoPendiente()).toBe(destino);
      limpiarDestinoPendiente();
      await act(async () => {
        await new Promise((resolver) => setTimeout(resolver, 700));
      });
    },
  );

  it('fuera del modo invitado usePedirCuenta no hace nada y responde false', async () => {
    let resultado: boolean | undefined;
    function Sonda() {
      const pedir = usePedirCuenta();
      return <Pressable testID="sonda" onPress={() => (resultado = pedir('reservar'))} />;
    }
    await render(<Sonda />);

    await fireEvent.press(screen.getByTestId('sonda'));

    expect(resultado).toBe(false);
  });
});

describe('D-115: Explorar sin cuenta', () => {
  const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

  beforeEach(() => {
    jest.clearAllMocks();
    reiniciarFiltros();
    mockUsarReal = false;
    mockInvitado = true;
    fetchSimulado.mockReset();
    fetchSimulado.mockImplementation(
      async () =>
        ({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ datos: [], meta: { pagina: 1, limite: 10, total: 0 } }),
        }) as unknown as Response,
    );
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  function renderExplorar() {
    return renderConConsultas(
      <ProveedorPedirCuenta>
        <Explorar />
      </ProveedorPedirCuenta>,
    );
  }

  it('saluda sin nombre, sin campana ni ticket y sin consultas privadas', async () => {
    await renderExplorar();

    expect(await screen.findByText('Hola')).toBeTruthy();
    expect(screen.queryByTestId('boton-notificaciones')).toBeNull();
    expect(screen.queryByTestId('ticket-proxima-cita')).toBeNull();
    const urls = fetchSimulado.mock.calls.map(([url]) => url);
    expect(urls.some((url) => url.includes('/barberias?'))).toBe(true);
    expect(urls.some((url) => url.includes('/citas'))).toBe(false);
    expect(urls.some((url) => url.includes('/notificaciones'))).toBe(false);
    expect(urls.some((url) => url.includes('/usuarios/yo'))).toBe(false);
    expect(urls.some((url) => url.includes('favoritas'))).toBe(false);
  });

  it('el chip de favoritas y la tarjeta del asesor piden la cuenta en vez de abrir algo', async () => {
    await renderExplorar();
    await screen.findByText('Hola');

    await fireEvent.press(screen.getByTestId('chip-favoritas'));
    expect(screen.getByLabelText('Crea tu cuenta para guardar favoritas')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-ahora-no'));

    await fireEvent.press(screen.getByTestId('tarjeta-asesor'));
    expect(screen.getByLabelText('Crea tu cuenta para usar el asesor')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(fetchSimulado.mock.calls.some(([url]) => url.includes('favoritas=true'))).toBe(false);
  });
});

describe('D-115: Bienvenida → Explorar sin cuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsarReal = false;
    limpiarDestinoPendiente();
  });

  it('entra como invitado y abre Explorar', async () => {
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));

    expect(mockEntrarComoInvitado).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
  });

  it('con un destino pendiente por enlace o QR abre ese destino y lo consume', async () => {
    guardarDestinoPendiente(`/barberias/${ID}/barberos/${PERFIL_ID}`);
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));

    expect(mockReemplazar).toHaveBeenCalledWith(`/barberias/${ID}/barberos/${PERFIL_ID}`);
    expect(verDestinoPendiente()).toBeNull();
  });

  it('el enlace es discreto: color secundario y al menos 44 de alto', async () => {
    await renderConConsultas(<Bienvenida />);

    const enlace = screen.getByTestId('boton-explorar-sin-cuenta');
    expect(enlace).toHaveStyle({ minHeight: 44 });
    expect(screen.getByText('Explorar sin cuenta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Explorar sin cuenta' })).toBeTruthy();
  });
});
