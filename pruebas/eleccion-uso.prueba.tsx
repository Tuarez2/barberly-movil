// D-53, AUT-01: "¿Cómo usarás Barlis?" se retoma al reabrir la app hasta que el usuario elige.
// Con el proveedor de sesión real y expo-secure-store simulado: completar el primer registro,
// cerrar la app en la elección de uso y volver a abrirla.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { consultarPerfil } from '@/api/autenticacion';
import {
  VERSION_TERMINOS_VIGENTE,
  type MembresiaUsuario,
  type PerfilUsuario,
} from '@/api/contrato';
import { ProveedorSesion } from '@/sesion/proveedor-sesion';

import ComoUsaras from '../app/(autenticacion)/como-usaras';
import Inicio from '../app/index';

const mockAlmacen = new Map<string, string>();
const mockReemplazar = jest.fn();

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
jest.mock('@/api/usuarios', () => ({ editarPerfil: jest.fn(), aceptarTerminos: jest.fn() }));
jest.mock('@/notificaciones/push', () => ({
  registrarDispositivo: jest.fn(async () => undefined),
  olvidarDispositivo: jest.fn(async () => undefined),
}));
jest.mock('@/firebase/acceso', () => ({ olvidarRegistroPendiente: jest.fn() }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => {
  const { Text: TextoMock } = jest.requireActual('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <TextoMock>{`redirige a ${href}`}</TextoMock>,
    useRouter: () => ({ replace: mockReemplazar, push: jest.fn(), back: jest.fn() }),
    useSegments: () => [],
    useNavigation: () => undefined,
  };
});

const BARBERO: MembresiaUsuario = {
  id: 'm1',
  rol: 'BARBERO',
  barberoId: 'pb1',
  puedeEditarHorario: false,
  barberia: { id: 'b1', nombre: 'Barbería Centro' },
};

function perfil(cambios: Partial<PerfilUsuario> = {}): PerfilUsuario {
  return {
    id: 'u-google',
    nombre: 'Ana Pérez',
    correo: 'ana@gmail.test',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: VERSION_TERMINOS_VIGENTE,
    consentimientoIaEn: null,
    pruebasIaRestantes: 2,
    renuevaEn: '2026-12-06T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias: [],
    ...cambios,
  };
}

// D-116: un cliente nuevo no tiene teléfono ni membresías (el registro ya no lo pide).
const PERFIL_SIN_TELEFONO = perfil({ telefono: null, perfilCompleto: false });

// Cada llamada es una apertura nueva de la app: otro cliente de consultas y otro proveedor.
async function abrirApp(elemento: ReactElement) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return await render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>{elemento}</ProveedorSesion>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'renovacion');
});

describe('D-53, D-116: retomar ¿Cómo usarás Barlis? tras cerrar la app', () => {
  it('cuenta nueva: si cierra la app en la elección de uso, al volver la retoma las veces que haga falta', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(PERFIL_SIN_TELEFONO);
    const primera = await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();
    expect(screen.queryByText('redirige a /explorar')).toBeNull();
    // Cierra la app sin elegir.
    await primera.unmount();

    const segunda = await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();
    expect(screen.queryByText('redirige a /explorar')).toBeNull();
    await segunda.unmount();

    // Vuelve a cerrar y abrir: sigue pendiente mientras no elija.
    const tercera = await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();
    await tercera.unmount();
  });

  it('al elegir "Quiero reservar", las siguientes aperturas van directo a Explorar', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(PERFIL_SIN_TELEFONO);
    const eleccion = await abrirApp(<ComoUsaras />);
    // D-117: encabezado premium sin flecha (a esta pantalla no se vuelve).
    expect(screen.getByRole('header', { name: '¿Cómo usarás Barlis?' })).toBeTruthy();
    expect(screen.queryByTestId('boton-volver')).toBeNull();
    await fireEvent.press(await screen.findByTestId('opcion-quiero-reservar'));
    // D-115: pasa por la entrada, que abre el destino guardado y deja la pila sin pantallas ajenas.
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    await eleccion.unmount();

    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
  });

  it('tras elegir, volver a / en la misma sesión no muestra otra vez la elección', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(PERFIL_SIN_TELEFONO);
    await abrirApp(
      <>
        <ComoUsaras />
        <Inicio />
      </>,
    );
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('opcion-quiero-reservar'));

    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
  });

  it('una cuenta antigua con teléfono entra directo a su inicio, sin la elección', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
  });

  it('la elección de una cuenta no afecta a otra en el mismo teléfono', async () => {
    mockAlmacen.set('barberly.bienvenidaUso.u-google', '1');
    jest.mocked(consultarPerfil).mockResolvedValue(perfil({ id: 'u-otra', telefono: null }));
    const otra = await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();
    await otra.unmount();

    // La cuenta que ya eligió en ese teléfono entra directo.
    jest.mocked(consultarPerfil).mockResolvedValue(perfil({ telefono: null }));
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
  });

  it('si tiene una membresía (aceptó una invitación) no ve la elección ni vuelve a ella', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfil({ membresias: [BARBERO] }));
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /agenda/hoy')).toBeTruthy();
  });

  it('un cliente sin teléfono que acepta una invitación pasa por Completa tu perfil, sin la elección', async () => {
    jest
      .mocked(consultarPerfil)
      .mockResolvedValue(perfil({ telefono: null, perfilCompleto: false, membresias: [BARBERO] }));
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /completar-perfil')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
  });
});
