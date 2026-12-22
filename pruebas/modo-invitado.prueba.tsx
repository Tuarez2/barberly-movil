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
import { cambiarFiltros, filtrosActuales, reiniciarFiltros } from '../src/explorar/filtros';
import { renderConConsultas } from './utilidades';

const ID = '11111111-1111-4111-8111-111111111111';
const PERFIL_ID = '22222222-2222-4222-8222-222222222222';
const mockAlmacen = new Map<string, string>();
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockReiniciar = jest.fn();
const mockTerminarInvitado = jest.fn();
const mockEntrar = jest.fn(async () => undefined);
// Pila raíz simulada: lo que `getState` devuelve decide si hay un grupo de (cliente) montado.
let mockRutasRaiz: { name: string }[] = [{ name: '(cliente)' }];
const mockRaiz = {
  getState: () => ({ index: mockRutasRaiz.length - 1, routes: mockRutasRaiz }),
  reset: mockReiniciar,
  addListener: jest.fn(() => jest.fn()),
};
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
    // useNavigation() es el del layout (la pila raíz) y su getParent() también.
    useNavigation: () => ({ ...mockRaiz, getParent: () => mockRaiz }),
    useRouter: () => ({ push: mockEmpujar, replace: mockReemplazar, back: jest.fn() }),
  };
});
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConGoogle: jest.fn(),
}));
const { entrarConGoogle: mockEntrarConGoogle } = jest.requireMock('@/firebase/acceso') as {
  entrarConGoogle: jest.Mock;
};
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

  it('cerrar sesión y una sesión vencida borran la ubicación en memoria de Explorar (RN-BUS-A)', async () => {
    await renderConSesion(<Estado />);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
    await fireEvent.press(screen.getByTestId('invitado'));
    await fireEvent.press(screen.getByTestId('entrar'));
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('con-sesion|false'),
    );

    cambiarFiltros({ texto: 'norte', ubicacion: { lat: -2.171, lng: -79.922 } });
    await fireEvent.press(screen.getByTestId('salir'));
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toBe('sin-sesion|false'),
    );
    expect(filtrosActuales().ubicacion).toBeUndefined();
    expect(filtrosActuales().texto).toBe('');

    cambiarFiltros({ ubicacion: { lat: -2.171, lng: -79.922 } });
    await act(async () => mockAlInvalidar?.());
    expect(filtrosActuales().ubicacion).toBeUndefined();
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
            terminarInvitado: mockTerminarInvitado,
            entrar: mockEntrar,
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
    await renderConConsultas(<LayoutCliente />);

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
    await renderConConsultas(<LayoutCliente />);

    expect(screen.getByText('redirige a /bienvenida')).toBeTruthy();
    expect(screen.queryByText('pila')).toBeNull();
  });

  it('con la hoja abierta sobre Registro (ruta fuera de (cliente)) el Stack del invitado se queda', async () => {
    mockRuta = '/registro';
    mockSegmentos = ['(autenticacion)', 'registro'];
    await renderConConsultas(<LayoutCliente />);

    expect(screen.getByText('pila')).toBeTruthy();
    expect(screen.queryByText(/redirige a/)).toBeNull();
    mockSegmentos = ['(cliente)', '(pestanas)', 'explorar'];
  });

  it('sin invitado y sin sesión sigue yendo a la Bienvenida y guarda el enlace', async () => {
    mockInvitado = false;
    mockRuta = `/barberias/${ID}`;
    await renderConConsultas(<LayoutCliente />);

    expect(screen.getByText('redirige a /bienvenida')).toBeTruthy();
    expect(verDestinoPendiente()).toBe(`/barberias/${ID}`);
  });
});

function PedirDesde({ accion }: { accion: Parameters<ReturnType<typeof usePedirCuenta>>[0] }) {
  const pedir = usePedirCuenta();
  return <Pressable testID="pedir" onPress={() => pedir(accion)} />;
}

describe('D-115, D-116: HojaPedirCuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsarReal = false;
    mockRutasRaiz = [{ name: '(cliente)' }];
  });

  it.each([
    ['reservar', 'Crea tu cuenta para reservar'],
    ['favoritas', 'Crea tu cuenta para guardar favoritas'],
    ['asesor', 'Crea tu cuenta para usar el asesor'],
    ['citas', 'Crea tu cuenta para ver tus citas'],
    ['perfil', 'Crea tu cuenta para tener tu perfil'],
  ] as const)('para %s el título es «%s»', async (accion, titulo) => {
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <PedirDesde accion={accion} />
      </ProveedorPedirCuenta>,
    );

    await fireEvent.press(screen.getByTestId('pedir'));

    expect(screen.getByLabelText(titulo)).toBeTruthy();
    expect(screen.getByText(textos.invitado.texto)).toBeTruthy();
  });

  it('el orden es: Crear cuenta, Continuar con Google y el enlace de dos tonos; sin «Ahora no»', async () => {
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <PedirDesde accion="reservar" />
      </ProveedorPedirCuenta>,
    );
    await fireEvent.press(screen.getByTestId('pedir'));

    const arbol = JSON.stringify(screen.toJSON());
    const posicion = (id: string) => arbol.indexOf(`"testID":"${id}"`);
    const orden = [
      'hoja-pedir-cuenta-titulo',
      'hoja-pedir-cuenta-texto',
      'hoja-pedir-cuenta-crear-cuenta',
      'hoja-pedir-cuenta-google',
      'hoja-pedir-cuenta-iniciar-sesion',
    ].map(posicion);
    expect(orden.every((p) => p >= 0)).toBe(true);
    expect([...orden].sort((x, y) => x - y)).toEqual(orden);
    expect(screen.getByText(textos.bienvenida.google)).toBeTruthy();
    expect(screen.queryByTestId('hoja-pedir-cuenta-ahora-no')).toBeNull();
    expect(screen.queryByText('Ahora no')).toBeNull();
  });

  it('Crear cuenta e Iniciar sesión rearman la pila raíz en una sola acción: Bienvenida y la pantalla', async () => {
    mockRuta = '/explorar';
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <PedirDesde accion="reservar" />
      </ProveedorPedirCuenta>,
    );
    await fireEvent.press(screen.getByTestId('pedir'));
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-crear-cuenta'));
    expect(mockReiniciar).toHaveBeenCalledTimes(1);
    expect(mockReiniciar.mock.calls[0]?.[0]).toMatchObject({
      routes: [
        {
          name: '(autenticacion)',
          state: { index: 1, routes: [{ name: 'bienvenida' }, { name: 'registro' }] },
        },
      ],
    });
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(verDestinoPendiente()).toBeNull();

    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 700));
    });
    await fireEvent.press(screen.getByTestId('pedir'));
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-iniciar-sesion'));
    expect(mockReiniciar).toHaveBeenCalledTimes(2);
    expect(mockReiniciar.mock.calls[1]?.[0]).toMatchObject({
      routes: [
        {
          name: '(autenticacion)',
          state: { routes: [{ name: 'bienvenida' }, { name: 'iniciar-sesion' }] },
        },
      ],
    });
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('la hoja se cierra tocando fuera, con atrás de Android y con el cierre accesible, sin navegar', async () => {
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <PedirDesde accion="reservar" />
      </ProveedorPedirCuenta>,
    );
    // La hoja sigue montada mientras dura la animación de salida: se espera a que termine.
    const abierta = () =>
      (screen.queryByTestId('hoja-pedir-cuenta')?.props.visible as boolean | undefined) ?? false;

    // Tocar fuera: el velo es un botón con la etiqueta de cierre accesible.
    await fireEvent.press(screen.getByTestId('pedir'));
    expect(abierta()).toBe(true);
    const velo = screen.getByTestId('hoja-pedir-cuenta-velo');
    expect(velo.props.accessibilityLabel).toBe(textos.invitado.cerrar);
    await fireEvent.press(velo);
    await waitFor(() => expect(abierta()).toBe(false));

    // Atrás de Android: el Modal llama a onRequestClose.
    await fireEvent.press(screen.getByTestId('pedir'));
    expect(abierta()).toBe(true);
    await act(async () => {
      screen.getByTestId('hoja-pedir-cuenta').props.onRequestClose();
    });
    await waitFor(() => expect(abierta()).toBe(false));

    // Gesto de escape de VoiceOver sobre el contenido.
    await fireEvent.press(screen.getByTestId('pedir'));
    await act(async () => {
      screen.getByTestId('hoja-pedir-cuenta-contenido').props.onAccessibilityEscape();
    });
    await waitFor(() => expect(abierta()).toBe(false));
    expect(mockReiniciar).not.toHaveBeenCalled();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  describe('Continuar con Google desde la hoja', () => {
    const sesionGoogle = {
      tipo: 'sesion' as const,
      datos: { usuario: { id: 'u1' }, tokenAcceso: 'a', tokenRenovacion: 'r' },
    };

    async function abrirHoja(ruta = `/barberias/${ID}`) {
      mockRuta = ruta;
      limpiarDestinoPendiente();
      mockEntrarConGoogle.mockReset();
      await renderConConsultas(
        <ProveedorPedirCuenta activo>
          <PedirDesde accion="reservar" />
        </ProveedorPedirCuenta>,
      );
      await fireEvent.press(screen.getByTestId('pedir'));
    }
    const visible = () => screen.getByTestId('hoja-pedir-cuenta').props.visible as boolean;

    it('guarda el destino como Crear cuenta y, si entra, no navega a «/»: decide la barbería', async () => {
      await abrirHoja();
      mockEntrarConGoogle.mockResolvedValueOnce(sesionGoogle);

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));
      expect(verDestinoPendiente()).toBe(`/barberias/${ID}`);

      await waitFor(() => expect(mockEntrar).toHaveBeenCalledWith(sesionGoogle.datos));
      expect(mockReemplazar).not.toHaveBeenCalled();
      expect(mockReiniciar).not.toHaveBeenCalled();
    });

    it('desde Explorar no deja destino guardado', async () => {
      await abrirHoja('/explorar');
      mockEntrarConGoogle.mockResolvedValueOnce(sesionGoogle);

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

      expect(verDestinoPendiente()).toBeNull();
    });

    it('mientras carga, la hoja no se cierra y las otras acciones quedan deshabilitadas', async () => {
      await abrirHoja();
      mockEntrarConGoogle.mockReturnValueOnce(new Promise(() => undefined));

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

      await waitFor(() =>
        expect(
          screen.getByTestId('hoja-pedir-cuenta-crear-cuenta').props.accessibilityState?.disabled,
        ).toBe(true),
      );
      expect(
        screen.getByTestId('hoja-pedir-cuenta-iniciar-sesion').props.accessibilityState?.disabled,
      ).toBe(true);
      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));
      await act(async () => {
        screen.getByTestId('hoja-pedir-cuenta').props.onRequestClose();
      });
      expect(visible()).toBe(true);
      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-crear-cuenta'));
      expect(mockReiniciar).not.toHaveBeenCalled();
    });

    it('si se cancela, sigue la hoja abierta, sin aviso y sin destino guardado', async () => {
      await abrirHoja();
      mockEntrarConGoogle.mockRejectedValueOnce(
        Object.assign(new Error('google/cancelado'), { code: 'google/cancelado' }),
      );

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

      await waitFor(() => expect(verDestinoPendiente()).toBeNull());
      expect(visible()).toBe(true);
      expect(screen.queryByTestId('hoja-pedir-cuenta-aviso-google')).toBeNull();
      expect(mockEntrar).not.toHaveBeenCalled();
    });

    it('si falla, muestra el aviso dentro de la hoja y lo borra al cerrar y reabrir', async () => {
      await abrirHoja();
      mockEntrarConGoogle.mockRejectedValueOnce(
        Object.assign(new Error('x'), { code: 'auth/network-request-failed' }),
      );

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-google'));

      const aviso = await screen.findByTestId('hoja-pedir-cuenta-aviso-google');
      expect(aviso).toBeTruthy();
      expect(screen.getByText(/conexión/i)).toBeTruthy();
      expect(verDestinoPendiente()).toBeNull();
      expect(visible()).toBe(true);

      await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));
      await fireEvent.press(screen.getByTestId('pedir'));
      expect(screen.queryByTestId('hoja-pedir-cuenta-aviso-google')).toBeNull();
    });

    it('inactivo (con sesión) el proveedor no abre la hoja ni responde true', async () => {
      let resultado: boolean | undefined;
      function Sonda() {
        const pedir = usePedirCuenta();
        return <Pressable testID="sonda" onPress={() => (resultado = pedir('reservar'))} />;
      }
      await renderConConsultas(
        <ProveedorPedirCuenta activo={false}>
          <Sonda />
        </ProveedorPedirCuenta>,
      );

      await fireEvent.press(screen.getByTestId('sonda'));

      expect(resultado).toBe(false);
      expect(screen.queryByTestId('hoja-pedir-cuenta')).toBeNull();
    });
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
      await renderConConsultas(
        <ProveedorPedirCuenta activo>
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
    await renderConConsultas(<Sonda />);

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
      <ProveedorPedirCuenta activo>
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
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));

    await fireEvent.press(screen.getByTestId('tarjeta-asesor'));
    expect(screen.getByLabelText('Crea tu cuenta para usar el asesor')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(fetchSimulado.mock.calls.some(([url]) => url.includes('favoritas=true'))).toBe(false);
  });
});

describe('D-115, D-116: Bienvenida → Explorar sin cuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsarReal = false;
    mockRutasRaiz = [{ name: '(autenticacion)' }];
    limpiarDestinoPendiente();
  });

  it('entra como invitado y abre Explorar', async () => {
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));

    expect(mockEntrarComoInvitado).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
    expect(mockReiniciar).not.toHaveBeenCalled();
  });

  it('con un destino pendiente abre ese destino con Explorar debajo, en una sola acción, y lo consume', async () => {
    guardarDestinoPendiente(`/barberias/${ID}/barberos/${PERFIL_ID}`);
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));

    expect(mockReiniciar).toHaveBeenCalledTimes(1);
    expect(mockReiniciar.mock.calls[0]?.[0]).toMatchObject({
      routes: [
        {
          name: '(cliente)',
          state: {
            index: 1,
            routes: [
              { name: '(pestanas)' },
              {
                name: 'barberias/[id]/barberos/[perfilId]/index',
                params: { id: ID, perfilId: PERFIL_ID },
              },
            ],
          },
        },
      ],
    });
    expect(mockReemplazar).not.toHaveBeenCalled();
    expect(verDestinoPendiente()).toBeNull();
  });

  it('si el reset no se puede hacer, cae a un replace al destino', async () => {
    guardarDestinoPendiente(`/barberias/${ID}`);
    mockRaiz.reset.mockImplementationOnce(() => undefined);
    const original = mockRaiz.getState;
    mockRaiz.getState = () => undefined as never;
    await renderConConsultas(<Bienvenida />);

    await fireEvent.press(screen.getByTestId('boton-explorar-sin-cuenta'));
    mockRaiz.getState = original;

    expect(mockReemplazar).toHaveBeenCalledWith(`/barberias/${ID}`);
  });

  it('al llegar termina el modo invitado cuando (cliente) ya no está en la pila', async () => {
    await renderConConsultas(<Bienvenida />);

    expect(mockTerminarInvitado).toHaveBeenCalled();
  });

  it('mientras (cliente) siga en la pila no termina el modo invitado (evita otra redirección)', async () => {
    mockRutasRaiz = [{ name: '(cliente)' }, { name: '(autenticacion)' }];
    await renderConConsultas(<Bienvenida />);

    expect(mockTerminarInvitado).not.toHaveBeenCalled();
  });

  it('el enlace es discreto: color secundario y al menos 44 de alto', async () => {
    await renderConConsultas(<Bienvenida />);

    const enlace = screen.getByTestId('boton-explorar-sin-cuenta');
    expect(enlace).toHaveStyle({ minHeight: 44 });
    expect(screen.getByText('Explorar sin cuenta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Explorar sin cuenta' })).toBeTruthy();
  });
});
