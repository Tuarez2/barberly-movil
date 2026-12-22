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
import { editarPerfil } from '@/api/usuarios';
import { ProveedorSesion } from '@/sesion/proveedor-sesion';

import ComoUsaras from '../app/(autenticacion)/como-usaras';
import CompletarPerfil from '../app/(autenticacion)/completar-perfil';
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
jest.mock('@/firebase/acceso', () => ({
  telefonoPendiente: () => undefined,
  olvidarRegistroPendiente: jest.fn(),
}));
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

describe('D-53: retomar ¿Cómo usarás Barlis? tras cerrar la app', () => {
  it('registro con Google: si cierra la app en la elección de uso, al volver la retoma', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(PERFIL_SIN_TELEFONO);
    jest.mocked(editarPerfil).mockResolvedValue(perfil());
    const primera = await abrirApp(<CompletarPerfil />);

    await fireEvent.changeText(await screen.findByTestId('campo-telefono'), '991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/como-usaras'));
    // Cierra la app sin elegir.
    await primera.unmount();

    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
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
    jest.mocked(editarPerfil).mockResolvedValue(perfil());
    const registro = await abrirApp(<CompletarPerfil />);
    await fireEvent.changeText(await screen.findByTestId('campo-telefono'), '991234567');
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/como-usaras'));
    await registro.unmount();

    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
    const eleccion = await abrirApp(<ComoUsaras />);
    await fireEvent.press(await screen.findByTestId('opcion-quiero-reservar'));
    // D-115: pasa por la entrada, que abre el destino guardado y deja la pila sin pantallas ajenas.
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    await eleccion.unmount();

    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
  });

  it('tras elegir, volver a / en la misma sesión no muestra otra vez la elección', async () => {
    mockAlmacen.set('barberly.eleccionUsoPendiente.u-google', '1');
    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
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

  it('una cuenta que ya existía (sin registro a medias en este teléfono) entra directo', async () => {
    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
  });

  it('la elección pendiente de una cuenta no afecta a otra en el mismo teléfono', async () => {
    mockAlmacen.set('barberly.eleccionUsoPendiente.u-google', '1');
    jest.mocked(consultarPerfil).mockResolvedValue(perfil({ id: 'u-otra' }));
    const otra = await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /explorar')).toBeTruthy();
    expect(screen.queryByText('redirige a /como-usaras')).toBeNull();
    await otra.unmount();

    // La cuenta que dejó el registro a medias sigue retomándolo en ese teléfono.
    jest.mocked(consultarPerfil).mockResolvedValue(perfil());
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /como-usaras')).toBeTruthy();
  });

  it('si ya tiene una membresía (aceptó una invitación) no vuelve a la elección', async () => {
    mockAlmacen.set('barberly.eleccionUsoPendiente.u-google', '1');
    jest.mocked(consultarPerfil).mockResolvedValue(perfil({ membresias: [BARBERO] }));
    await abrirApp(<Inicio />);
    expect(await screen.findByText('redirige a /agenda/hoy')).toBeTruthy();
  });
});
