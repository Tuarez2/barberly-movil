// E4B.C (T8.8, D-53, RN-CTA-A): mejoras de Registro, Completa tu perfil (orden estricto
// aceptar-terminos → PATCH /usuarios/yo), Aceptar terminos, enlaces al panel con expo-web-browser
// (y ocultos sin EXPO_PUBLIC_URL_PANEL), "¿Cómo usarás Barlis?" e Invitaciones vacias con correo.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Share } from 'react-native';

import { soltarFrenos } from '@/utilidades/freno';
import { VERSION_TERMINOS_VIGENTE, type PerfilUsuario } from '@/api/contrato';
import { aceptarTerminos, editarPerfil } from '@/api/usuarios';
import { registrarConCorreo } from '@/firebase/acceso';

import Inicio from '../app/index';
import AceptarTerminos from '../app/(autenticacion)/aceptar-terminos';
import ComoUsaras from '../app/(autenticacion)/como-usaras';
import CompletarPerfil from '../app/(autenticacion)/completar-perfil';
import Registro from '../app/(autenticacion)/registro';
import Invitaciones from '../app/(cliente)/perfil/invitaciones';
import { renderConConsultas } from './utilidades';

const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
const mockEmpujar = jest.fn();
const mockRedirigir = jest.fn();
const mockEntrar = jest.fn();
const mockSalir = jest.fn();
const mockAlmacen = new Map<string, string>();
let mockSesion: Record<string, unknown> = {};

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReemplazar,
    back: mockVolver,
    push: mockEmpujar,
    canGoBack: () => true,
  }),
  useSegments: () => ['(cliente)', 'perfil', 'invitaciones'],
  useNavigation: () => undefined,
  Redirect: ({ href }: { href: string }) => {
    mockRedirigir(href);
    return null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  registrarConCorreo: jest.fn(),
  entrarConGoogle: jest.fn(),
  olvidarRegistroPendiente: jest.fn(),
}));
jest.mock('@/api/usuarios', () => ({
  editarPerfil: jest.fn(),
  aceptarTerminos: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    entrar: mockEntrar,
    salir: mockSalir,
    ...mockSesion,
    // D-53: como el proveedor real, guarda la elección de uso en expo-secure-store.
    terminarEleccionUso: (id: string) =>
      jest.requireActual('@/api/almacen-sesion').almacenSesion.marcarBienvenidaUsoVista(id),
  }),
}));

const PERFIL_BASE: PerfilUsuario = {
  id: 'u-e4bc',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: VERSION_TERMINOS_VIGENTE,
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-05T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const urlPanelOriginal = process.env.EXPO_PUBLIC_URL_PANEL;

beforeEach(() => {
  jest.clearAllMocks();
  mockAlmacen.clear();
  mockSesion = { estado: 'con-sesion', perfil: PERFIL_BASE, activa: null };
  process.env.EXPO_PUBLIC_URL_PANEL = 'http://192.168.1.50:5173';
});

afterAll(() => {
  if (urlPanelOriginal === undefined) {
    delete process.env.EXPO_PUBLIC_URL_PANEL;
  } else {
    process.env.EXPO_PUBLIC_URL_PANEL = urlPanelOriginal;
  }
});

describe('T8.8: Registro 2.0 (D-53)', () => {
  it('filtra nombre, alterna ojo y exige casilla de términos (sin teléfono, D-116)', async () => {
    await renderConConsultas(<Registro />);

    // Iconos dentro de los campos; el teléfono ya no se pide al crear la cuenta.
    expect(screen.getByTestId('icono-usuario', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('icono-correo', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('icono-candado', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('icono-ojo', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('campo-telefono')).toBeNull();
    expect(screen.queryByTestId('campo-telefono-prefijo')).toBeNull();

    // Filtro de nombre (D-75): normaliza NFD a NFC, convierte ’ a ', conserva letras, tildes, ñ,
    // espacios (reducidos a uno), apóstrofo y guion.
    await fireEvent.changeText(
      screen.getByTestId('campo-nombre'),
      'Jose\u0301 123   O\u2019Connor-Ñáñez!',
    );
    expect(screen.getByTestId('campo-nombre').props.value).toBe("José O'Connor-Ñáñez");

    // Botón ojo alterna visibilidad de contraseña.
    expect(screen.getByTestId('campo-clave').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByTestId('campo-clave-ojo'));
    expect(screen.getByTestId('campo-clave').props.secureTextEntry).toBe(false);
    expect(screen.getByTestId('icono-ojoCerrado', { includeHiddenElements: true })).toBeTruthy();

    // Sin marcar la casilla no envía el registro.
    await fireEvent.changeText(screen.getByTestId('campo-correo'), 'ana@barberly.test');
    await fireEvent.changeText(screen.getByTestId('campo-clave'), 'Barberly2026');
    await fireEvent.press(screen.getByTestId('boton-registro'));

    expect(
      await screen.findByText(
        'Debes aceptar los Términos de uso y la Política de privacidad para continuar.',
      ),
    ).toBeTruthy();
    expect(registrarConCorreo).not.toHaveBeenCalled();
  });

  it('D-75: rechaza palabra de más de 20 caracteres en Registro y recorta a 50 caracteres', async () => {
    await renderConConsultas(<Registro />);

    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'A'.repeat(21));
    await fireEvent.changeText(screen.getByTestId('campo-correo'), 'ana@barberly.test');
    await fireEvent.changeText(screen.getByTestId('campo-clave'), 'Barberly2026');
    await fireEvent.press(screen.getByTestId('casilla-terminos'));
    await fireEvent.press(screen.getByTestId('boton-registro'));

    expect(await screen.findByText('Cada palabra puede tener hasta 20 caracteres')).toBeTruthy();
    expect(registrarConCorreo).not.toHaveBeenCalled();

    const nombreLargo = `${'a'.repeat(18)} ${'b'.repeat(18)} ${'c'.repeat(18)}`;
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), nombreLargo);
    expect(screen.getByTestId('campo-nombre').props.value.length).toBe(50);
  });

  it('T5: los enlaces de Términos y privacidad abren pantallas dentro de la app sin usar navegador externo', async () => {
    await renderConConsultas(<Registro />);

    await fireEvent.press(screen.getByTestId('enlace-terminos'));
    soltarFrenos();
    await fireEvent.press(screen.getByTestId('enlace-privacidad'));

    expect(mockEmpujar).toHaveBeenNthCalledWith(1, '/legal/terminos');
    expect(mockEmpujar).toHaveBeenNthCalledWith(2, '/legal/privacidad');
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  it('T5: mantiene visibles los enlaces legales internos incluso si falta EXPO_PUBLIC_URL_PANEL', async () => {
    delete process.env.EXPO_PUBLIC_URL_PANEL;
    await renderConConsultas(<Registro />);

    expect(screen.getByTestId('frase-terminos')).toBeTruthy();
    expect(screen.getByTestId('enlace-terminos')).toBeTruthy();
    expect(screen.getByTestId('enlace-privacidad')).toBeTruthy();
    expect(screen.getByTestId('casilla-terminos')).toBeTruthy();
  });
});

describe('T8.8: Completa tu perfil con términos pendientes (orden estricto)', () => {
  it('llama primero a POST /usuarios/yo/aceptar-terminos y después a PATCH /usuarios/yo', async () => {
    const orden: string[] = [];
    jest.mocked(aceptarTerminos).mockImplementationOnce(async (version) => {
      orden.push(`aceptar-terminos:${version}`);
      return {
        terminosAceptadosEn: '2026-12-03T20:00:00.000Z',
        versionTerminos: version,
        terminosVigentes: true,
      };
    });
    jest.mocked(editarPerfil).mockImplementationOnce(async (datos) => {
      orden.push('editar-perfil');
      return { ...PERFIL_BASE, ...datos };
    });

    // D-116: con una membresía y sin teléfono, Completa tu perfil pide el teléfono.
    mockSesion = {
      estado: 'con-sesion',
      perfil: {
        ...PERFIL_BASE,
        telefono: null,
        urlFoto: null,
        perfilCompleto: false,
        terminosVigentes: false,
        membresias: [
          {
            id: 'm1',
            rol: 'BARBERO',
            barberoId: 'b1',
            puedeEditarHorario: false,
            barberia: { id: 'bar1', nombre: 'La Navaja' },
          },
        ],
      },
    };
    await renderConConsultas(<CompletarPerfil />);

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0987654321');
    // Sin marcar términos no envía nada.
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));
    expect(
      await screen.findByText(
        'Debes aceptar los Términos de uso y la Política de privacidad para continuar.',
      ),
    ).toBeTruthy();
    expect(aceptarTerminos).not.toHaveBeenCalled();
    expect(editarPerfil).not.toHaveBeenCalled();

    // Al marcar términos y enviar: aceptar-terminos PRIMERO, PATCH /usuarios/yo DESPUÉS.
    await fireEvent.press(screen.getByTestId('casilla-terminos'));
    await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(orden).toEqual([`aceptar-terminos:${VERSION_TERMINOS_VIGENTE}`, 'editar-perfil']);
    expect(editarPerfil).toHaveBeenCalledWith({ telefono: '+593987654321' });
  });
});

describe('T8.31: Completa tu perfil con nombre por defecto (AUT-05, D-40)', () => {
  const incompleto = { ...PERFIL_BASE, telefono: null, perfilCompleto: false };

  it.each([' cliente ', 'USUARIO'])(
    'el nombre "%s" no se precarga y el nombre es obligatorio',
    async (nombrePorDefecto) => {
      mockSesion = { estado: 'con-sesion', perfil: { ...incompleto, nombre: nombrePorDefecto } };
      await renderConConsultas(<CompletarPerfil />);

      expect(screen.getByTestId('campo-nombre').props.value).toBe('');
      expect(screen.queryByTestId('campo-telefono')).toBeNull();
      await fireEvent.press(screen.getByTestId('boton-completar-perfil'));

      expect(await screen.findByText('Escribe tu nombre')).toBeTruthy();
      expect(editarPerfil).not.toHaveBeenCalled();
    },
  );

  it('un nombre real no se vuelve a pedir (D-116: solo lo que falta)', async () => {
    mockSesion = {
      estado: 'con-sesion',
      perfil: {
        ...incompleto,
        nombre: 'Clientela Ruiz',
        membresias: [
          {
            id: 'm1',
            rol: 'BARBERO',
            barberoId: 'b1',
            puedeEditarHorario: false,
            barberia: { id: 'bar1', nombre: 'La Navaja' },
          },
        ],
      },
    };
    await renderConConsultas(<CompletarPerfil />);

    expect(screen.queryByTestId('campo-nombre')).toBeNull();
    expect(screen.getByTestId('campo-telefono')).toBeTruthy();
  });
});

describe('T8.8: Aceptar términos vigentes (reaceptación)', () => {
  it('Inicio redirige a /aceptar-terminos si el perfil está completo pero terminosVigentes es falso', async () => {
    mockSesion = {
      estado: 'con-sesion',
      perfil: { ...PERFIL_BASE, terminosVigentes: false },
      activa: null,
    };
    await render(<Inicio />);

    expect(mockRedirigir).toHaveBeenCalledWith('/aceptar-terminos');
  });

  it('AceptarTerminos exige casilla, llama aceptarTerminos y redirige a /', async () => {
    mockSesion = {
      estado: 'con-sesion',
      perfil: { ...PERFIL_BASE, terminosVigentes: false },
    };
    jest.mocked(aceptarTerminos).mockResolvedValueOnce({
      terminosAceptadosEn: '2026-12-03T20:00:00.000Z',
      versionTerminos: VERSION_TERMINOS_VIGENTE,
      terminosVigentes: true,
    });
    await renderConConsultas(<AceptarTerminos />);

    // D-117: encabezado premium sin flecha (a esta pantalla no se vuelve).
    expect(screen.getByRole('header', { name: 'Actualizamos nuestros términos' })).toBeTruthy();
    expect(screen.queryByTestId('boton-volver')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-aceptar-terminos'));
    expect(aceptarTerminos).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('casilla-terminos'));
    await fireEvent.press(screen.getByTestId('boton-aceptar-terminos'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(aceptarTerminos).toHaveBeenCalledWith(VERSION_TERMINOS_VIGENTE);
  });
});

describe('T8.8: ¿Cómo usarás Barlis? e Invitaciones vacías (D-53)', () => {
  it('"Quiero reservar" marca la pantalla como vista y pasa por la entrada, que abre Explorar', async () => {
    await renderConConsultas(<ComoUsaras />);

    await fireEvent.press(screen.getByTestId('opcion-quiero-reservar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(mockAlmacen.get('barberly.bienvenidaUso.u-e4bc')).toBe('1');
  });

  it('"Soy barbero" marca vista y lleva a Invitaciones', async () => {
    await renderConConsultas(<ComoUsaras />);

    await fireEvent.press(screen.getByTestId('opcion-soy-barbero'));

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith('/(cliente)/perfil/invitaciones'),
    );
    expect(mockAlmacen.get('barberly.bienvenidaUso.u-e4bc')).toBe('1');
  });

  it('"Tengo una barbería" explica el panel, lo abre con expo-web-browser y permite reservar como cliente', async () => {
    await renderConConsultas(<ComoUsaras />);

    await fireEvent.press(screen.getByTestId('opcion-tengo-barberia'));
    expect(screen.getByTestId('detalle-tengo-barberia')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-abrir-panel'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('http://192.168.1.50:5173');

    await fireEvent.press(screen.getByTestId('boton-reservar-como-cliente'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/'));
    expect(mockAlmacen.get('barberly.bienvenidaUso.u-e4bc')).toBe('1');
  });

  it('"Tengo una barbería" oculta el enlace del panel si falta EXPO_PUBLIC_URL_PANEL', async () => {
    delete process.env.EXPO_PUBLIC_URL_PANEL;
    await renderConConsultas(<ComoUsaras />);

    await fireEvent.press(screen.getByTestId('opcion-tengo-barberia'));
    expect(screen.queryByTestId('boton-abrir-panel')).toBeNull();
    expect(screen.getByTestId('boton-reservar-como-cliente')).toBeTruthy();
  });

  it('Invitaciones vacío muestra el mensaje de pedir invitación, el correo y el botón copiar', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValueOnce({ action: 'sharedAction', activityType: undefined });
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ datos: [] }),
    })) as unknown as typeof fetch;

    await renderConConsultas(<Invitaciones />);

    expect(
      await screen.findByText('Para que una barbería te sume a su equipo, dale este correo:'),
    ).toBeTruthy();
    expect(screen.getByText('ana@barberly.test')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-copiar-correo'));

    await waitFor(() => expect(shareSpy).toHaveBeenCalledWith({ message: 'ana@barberly.test' }));
    expect(screen.queryByText('Copiado')).toBeNull();
    shareSpy.mockRestore();
  });
});
