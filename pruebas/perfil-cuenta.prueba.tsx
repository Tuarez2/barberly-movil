// T8.14 (E4B.E, AUT-05, NOT-07, RNF-22, D-55, D-56): Perfil 2.0, foto de perfil privada,
// cambiar contraseña solo con correo, preferencias NOT-07, Ayuda y Eliminar mi cuenta.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, Linking } from 'react-native';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import type { Invitacion, PerfilUsuario, PreferenciasNotificaciones } from '@/api/contrato';
import {
  actualizarPreferenciasNotificaciones,
  consultarPreferenciasNotificaciones,
} from '@/api/notificaciones';
import { editarPerfil, eliminarCuenta, quitarFotoPerfil, subirFotoPerfil } from '@/api/usuarios';
import {
  cambiarClaveConCorreo,
  googleNativoDisponible,
  reautenticarConCorreoParaEliminar,
  reautenticarConGoogleParaEliminar,
  recuperarClave,
  tieneProveedorCorreo,
} from '@/firebase/acceso';
import PantallaAyuda from '@/perfil/pantalla-ayuda';
import PantallaCambiarClave from '@/perfil/pantalla-cambiar-clave';
import PantallaEliminarCuenta from '@/perfil/pantalla-eliminar-cuenta';
import PantallaPreferenciasNotificaciones from '@/perfil/pantalla-preferencias-notificaciones';

import Perfil from '../app/(cliente)/(pestanas)/perfil';
import EditarPerfil from '../app/(cliente)/perfil/editar';
import { renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockSalir = jest.fn(async () => undefined);
let mockSegmentos = ['(cliente)', 'perfil'];
let mockPerfil: PerfilUsuario;
let mockInvitaciones: Invitacion[] = [];

function crearPerfil(parcial: Partial<PerfilUsuario> = {}): PerfilUsuario {
  return {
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
    renuevaEn: '2026-12-05T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias: [],
    ...parcial,
  };
}

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));
jest.mock('@/api/asesor', () => ({
  useCambiarConsentimientoIa: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
  }),
  comprimirFoto: jest.fn(async (uri: string) => ({ uri: `${uri}-comprimida.jpg`, bytes: 1200 })),
  borrarTemporales: jest.fn(),
}));
jest.mock('@/api/invitaciones', () => ({
  useMisInvitaciones: () => ({ data: mockInvitaciones }),
}));
jest.mock('@/api/usuarios', () => {
  const { useMutation } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const editarPerfil = jest.fn();
  const subirFotoPerfil = jest.fn();
  const quitarFotoPerfil = jest.fn();
  const eliminarCuenta = jest.fn();
  return {
    editarPerfil,
    subirFotoPerfil,
    quitarFotoPerfil,
    eliminarCuenta,
    useSubirFotoPerfil: () => useMutation({ mutationFn: subirFotoPerfil }),
    useQuitarFotoPerfil: () => useMutation({ mutationFn: quitarFotoPerfil }),
    useEliminarCuenta: () => useMutation({ mutationFn: eliminarCuenta }),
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
    useActualizarPreferenciasNotificaciones: () => {
      const cliente = useQueryClient();
      return useMutation({
        mutationFn: actualizarPreferenciasNotificaciones,
        onSuccess: (datos: PreferenciasNotificaciones) => {
          cliente.setQueryData(['notificaciones', 'preferencias'], datos);
        },
      });
    },
  };
});
jest.mock('@/firebase/acceso', () => ({
  tieneProveedorCorreo: jest.fn(() => false),
  googleNativoDisponible: jest.fn(() => false),
  cambiarClaveConCorreo: jest.fn(),
  recuperarClave: jest.fn(),
  reautenticarConCorreoParaEliminar: jest.fn(),
  reautenticarConGoogleParaEliminar: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, salir: mockSalir }),
}));

describe('T8.14 (E4B.E): Perfil 2.0', () => {
  const panelOriginal = process.env.EXPO_PUBLIC_URL_PANEL;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSegmentos = ['(cliente)', 'perfil'];
    mockPerfil = crearPerfil();
    mockInvitaciones = [];
    jest.mocked(tieneProveedorCorreo).mockReturnValue(false);
    jest.mocked(googleNativoDisponible).mockReturnValue(false);
    delete process.env.EXPO_PUBLIC_URL_PANEL;
  });

  afterAll(() => {
    if (panelOriginal === undefined) delete process.env.EXPO_PUBLIC_URL_PANEL;
    else process.env.EXPO_PUBLIC_URL_PANEL = panelOriginal;
  });

  it('muestra iniciales sin foto y la imagen privada en memoria cuando hay urlFoto', async () => {
    await renderConConsultas(<Perfil />);
    expect(screen.getByTestId('avatar-perfil-iniciales')).toBeTruthy();
    expect(screen.queryByTestId('avatar-perfil-imagen')).toBeNull();

    mockPerfil = crearPerfil({
      urlFoto: 'https://api.barberly.test/archivos/usuarios/u1/foto.jpg?firma=1',
    });
    await renderConConsultas(<Perfil />);
    const imagen = screen.getByTestId('avatar-perfil-imagen');
    expect(imagen.props.cachePolicy).toBe('memory');
  });

  it('muestra Cambiar contraseña solo cuando tieneProveedorCorreo() es true y nunca muestra historial IA-08', async () => {
    mockPerfil = crearPerfil({ consentimientoIaEn: '2026-12-01T10:00:00.000Z' });
    jest.mocked(tieneProveedorCorreo).mockReturnValue(true);
    mockInvitaciones = [
      {
        id: 'inv-1',
        rol: 'BARBERO',
        estado: 'INVITADO',
        barberia: { id: 'b1', nombre: 'Barbería Norte' },
      },
    ];
    process.env.EXPO_PUBLIC_URL_PANEL = 'https://panel.barberly.test';

    await renderConConsultas(<Perfil />);

    expect(screen.getByTestId('seccion-cuenta')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-cambiar-clave')).toBeTruthy();
    expect(screen.getByTestId('badge-invitaciones')).toBeTruthy();
    expect(screen.getByTestId('seccion-privacidad')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-retirar-consentimiento')).toBeTruthy();
    expect(screen.getByTestId('tarjeta-tengo-barberia')).toBeTruthy();
    expect(screen.getByTestId('boton-abrir-eliminar-cuenta')).toBeTruthy();
    expect(screen.queryByText(/Historial de recomendaciones/i)).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-abrir-cambiar-clave'));
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/cambiar-clave');
  });

  it('muestra Privacidad dentro de la app siempre y oculta ¿Tienes una barbería? cuando falta EXPO_PUBLIC_URL_PANEL', async () => {
    await renderConConsultas(<Perfil />);
    expect(screen.getByTestId('seccion-privacidad')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-tengo-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-abrir-cambiar-clave')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-abrir-terminos'));
    await fireEvent.press(screen.getByTestId('boton-abrir-privacidad'));
    expect(mockEmpujar).toHaveBeenNthCalledWith(1, '/legal/terminos');
    expect(mockEmpujar).toHaveBeenNthCalledWith(2, '/legal/privacidad');
  });
});

describe('T8.14 (E4B.E): Editar perfil y foto privada', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerfil = crearPerfil();
  });

  it('comprime, sube foto desde galería abriendo hoja inferior, muestra imagen y limpia temporales', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///tmp/elegida.jpg', width: 800, height: 800 }],
    } as never);
    jest.mocked(subirFotoPerfil).mockResolvedValueOnce({
      urlFoto: 'https://api.barberly.test/archivos/usuarios/u1/nueva.jpg?firma=2',
    });

    await renderConConsultas(<EditarPerfil />);
    expect(screen.getByText('Tu barbero ve tu nombre y teléfono en tus citas.')).toBeTruthy();
    expect(screen.getByTestId('icono-candado', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-cambiar-foto-perfil'));
    await fireEvent.press(await screen.findByTestId('boton-elegir-foto-perfil'));

    await waitFor(() => expect(subirFotoPerfil).toHaveBeenCalled());
    expect(jest.mocked(subirFotoPerfil).mock.calls[0]?.[0]).toBe(
      'file:///tmp/elegida.jpg-comprimida.jpg',
    );
    expect(comprimirFoto).toHaveBeenCalled();
    expect(borrarTemporales).toHaveBeenCalled();
    expect(await screen.findByTestId('avatar-editar-imagen')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-cambiar-foto-perfil'));
    expect(await screen.findByTestId('boton-quitar-foto-perfil')).toBeTruthy();
  });

  it('quita la foto existente y llama a DELETE /usuarios/yo/foto', async () => {
    mockPerfil = crearPerfil({
      urlFoto: 'https://api.barberly.test/archivos/usuarios/u1/actual.jpg?firma=1',
    });
    jest.mocked(quitarFotoPerfil).mockResolvedValueOnce(undefined);

    await renderConConsultas(<EditarPerfil />);
    await fireEvent.press(screen.getByTestId('boton-cambiar-foto-perfil'));
    await fireEvent.press(await screen.findByTestId('boton-quitar-foto-perfil'));

    await waitFor(() => expect(quitarFotoPerfil).toHaveBeenCalled());
    expect(await screen.findByTestId('avatar-editar-iniciales')).toBeTruthy();
  });

  it('muestra aviso si el permiso de cámara fue denegado', async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as never);

    await renderConConsultas(<EditarPerfil />);
    await fireEvent.press(screen.getByTestId('boton-cambiar-foto-perfil'));
    await fireEvent.press(await screen.findByTestId('boton-tomar-foto-perfil'));

    expect(await screen.findByTestId('aviso-foto-perfil')).toBeTruthy();
    expect(subirFotoPerfil).not.toHaveBeenCalled();
    expect(editarPerfil).not.toHaveBeenCalled();
  });
});

describe('T8.14 (E4B.E): Cambiar contraseña', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerfil = crearPerfil();
    jest.mocked(tieneProveedorCorreo).mockReturnValue(true);
  });

  it('actualiza la contraseña con Firebase y permite enviar enlace de recuperación', async () => {
    const spyAnunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    jest.mocked(cambiarClaveConCorreo).mockResolvedValueOnce(undefined);
    jest.mocked(recuperarClave).mockResolvedValueOnce(undefined);

    try {
      await renderConConsultas(<PantallaCambiarClave />);

      await fireEvent.press(screen.getByTestId('boton-olvide-clave'));
      await waitFor(() => expect(recuperarClave).toHaveBeenCalled());
      expect(jest.mocked(recuperarClave).mock.calls[0]?.[0]).toBe('ana@barberly.test');
      expect(await screen.findByTestId('aviso-enlace-recuperar')).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
      await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
      await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva2');
      await fireEvent.press(screen.getByTestId('boton-guardar-clave'));

      await waitFor(() => expect(cambiarClaveConCorreo).toHaveBeenCalled());
      expect(jest.mocked(cambiarClaveConCorreo).mock.calls[0]?.[0]).toEqual({
        correo: 'ana@barberly.test',
        claveActual: 'ClaveVieja1',
        claveNueva: 'ClaveNueva2',
      });
      await waitFor(() => expect(mockVolver).toHaveBeenCalledTimes(1));
      expect(spyAnunciar).toHaveBeenCalledWith('Listo. Tu contraseña se actualizó.');
    } finally {
      spyAnunciar.mockRestore();
    }
  });

  it('muestra aviso informativo si la sesión no usa proveedor de correo', async () => {
    jest.mocked(tieneProveedorCorreo).mockReturnValue(false);
    await renderConConsultas(<PantallaCambiarClave />);
    expect(screen.getByTestId('aviso-solo-correo')).toBeTruthy();
    expect(screen.queryByTestId('boton-guardar-clave')).toBeNull();
  });
});

describe('T8.14 (E4B.E, NOT-07): Preferencias de notificaciones', () => {
  beforeEach(() => jest.clearAllMocks());

  it('carga los 3 switches, muestra la nota de avisos obligatorios y guarda cambios con PATCH', async () => {
    const iniciales: PreferenciasNotificaciones = {
      recordatorios: true,
      listaEspera: true,
      resenas: true,
      volver: null,
      volverPreguntadoVeces: 0,
      volverPreguntadoCitaId: null,
    };
    jest.mocked(consultarPreferenciasNotificaciones).mockResolvedValue(iniciales);
    jest.mocked(actualizarPreferenciasNotificaciones).mockResolvedValueOnce({
      ...iniciales,
      recordatorios: false,
    });

    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    const switchRecordatorios = await screen.findByTestId('switch-recordatorios');
    expect(switchRecordatorios.props.value).toBe(true);
    expect(screen.getByTestId('switch-lista-espera').props.value).toBe(true);
    expect(screen.getByTestId('switch-resenas').props.value).toBe(true);
    expect(screen.getByTestId('nota-notificaciones-obligatorias')).toBeTruthy();

    await fireEvent(switchRecordatorios, 'valueChange', false);
    await waitFor(() => expect(actualizarPreferenciasNotificaciones).toHaveBeenCalled());
    expect(jest.mocked(actualizarPreferenciasNotificaciones).mock.calls[0]?.[0]).toEqual({
      recordatorios: false,
    });
  });
});

describe('T8.14 (E4B.E): Ayuda', () => {
  const correoOriginal = process.env.EXPO_PUBLIC_SOPORTE_CORREO;
  const whatsappOriginal = process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
    delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
  });

  afterAll(() => {
    if (correoOriginal === undefined) delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
    else process.env.EXPO_PUBLIC_SOPORTE_CORREO = correoOriginal;
    if (whatsappOriginal === undefined) delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
    else process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = whatsappOriginal;
  });

  it('oculta contacto cuando faltan variables de entorno y alterna las preguntas frecuentes', async () => {
    await renderConConsultas(<PantallaAyuda />);
    expect(screen.queryByTestId('seccion-contacto-ayuda')).toBeNull();
    expect(screen.getByTestId('faq-respuesta-0')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('faq-pregunta-1'));
    expect(screen.getByTestId('faq-respuesta-1')).toBeTruthy();
    expect(screen.queryByTestId('faq-respuesta-0')).toBeNull();
  });

  it('muestra y abre los canales de contacto cuando las variables están configuradas', async () => {
    const spyOpenUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    process.env.EXPO_PUBLIC_SOPORTE_CORREO = 'soporte@barberly.ec';
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '+593 99 123 4567';

    await renderConConsultas(<PantallaAyuda />);
    expect(screen.getByTestId('seccion-contacto-ayuda')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-soporte-correo'));
    expect(spyOpenUrl).toHaveBeenCalledWith(
      'mailto:soporte%40barberly.ec?subject=Soporte%20Barlis',
    );
    await fireEvent.press(screen.getByTestId('boton-soporte-whatsapp'));
    expect(spyOpenUrl).toHaveBeenCalledWith('https://wa.me/593991234567');
    spyOpenUrl.mockRestore();
  });
});

describe('T8.14 (E4B.E, D-56): Eliminar mi cuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerfil = crearPerfil();
    jest.mocked(tieneProveedorCorreo).mockReturnValue(true);
    jest.mocked(googleNativoDisponible).mockReturnValue(false);
  });

  it('reautentica con correo, llama DELETE /usuarios/yo, elimina en Firebase y cierra sesión', async () => {
    const eliminarEnFirebase = jest.fn(async () => undefined);
    const cerrarSesionFirebase = jest.fn(async () => undefined);
    jest.mocked(reautenticarConCorreoParaEliminar).mockResolvedValueOnce({
      idToken: 'token-fresco',
      eliminarEnFirebase,
      cerrarSesionFirebase,
    });
    jest.mocked(eliminarCuenta).mockResolvedValueOnce(undefined);

    await renderConConsultas(<PantallaEliminarCuenta />);
    await fireEvent.changeText(screen.getByTestId('campo-confirmacion-eliminar'), 'ELIMINAR');
    await fireEvent.changeText(screen.getByTestId('campo-clave-eliminar'), 'MiClave123');
    await fireEvent.press(screen.getByTestId('boton-confirmar-eliminar-correo'));

    await waitFor(() => expect(mockSalir).toHaveBeenCalled());
    expect(jest.mocked(eliminarCuenta).mock.calls[0]?.[0]).toEqual({
      confirmacion: 'ELIMINAR',
      idToken: 'token-fresco',
    });
    expect(eliminarEnFirebase).toHaveBeenCalled();
  });

  it('D-56: si deleteUser de Firebase falla tras el 204 de la API, igual cierra sesión local', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const eliminarEnFirebase = jest.fn(async () => {
      throw new Error('fallo-firebase');
    });
    jest.mocked(reautenticarConCorreoParaEliminar).mockResolvedValueOnce({
      idToken: 'token-fresco',
      eliminarEnFirebase,
      cerrarSesionFirebase: jest.fn(async () => undefined),
    });
    jest.mocked(eliminarCuenta).mockResolvedValueOnce(undefined);

    await renderConConsultas(<PantallaEliminarCuenta />);
    await fireEvent.changeText(screen.getByTestId('campo-confirmacion-eliminar'), 'ELIMINAR');
    await fireEvent.changeText(screen.getByTestId('campo-clave-eliminar'), 'MiClave123');
    await fireEvent.press(screen.getByTestId('boton-confirmar-eliminar-correo'));

    await waitFor(() => expect(mockSalir).toHaveBeenCalled());
    expect(eliminarEnFirebase).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('muestra el bloqueo 409 (barbero con citas) sin cerrar sesión y cierra Firebase', async () => {
    const cerrarSesionFirebase = jest.fn(async () => undefined);
    jest.mocked(reautenticarConCorreoParaEliminar).mockResolvedValueOnce({
      idToken: 'token-fresco',
      eliminarEnFirebase: jest.fn(async () => undefined),
      cerrarSesionFirebase,
    });
    jest
      .mocked(eliminarCuenta)
      .mockRejectedValueOnce(new ErrorApi('CUENTA_BARBERO_CON_CITAS', 409, 'Bloqueado'));

    await renderConConsultas(<PantallaEliminarCuenta />);
    await fireEvent.changeText(screen.getByTestId('campo-confirmacion-eliminar'), 'ELIMINAR');
    await fireEvent.changeText(screen.getByTestId('campo-clave-eliminar'), 'MiClave123');
    await fireEvent.press(screen.getByTestId('boton-confirmar-eliminar-correo'));

    expect(
      await screen.findByText(
        'Tienes citas futuras como barbero. Cancélalas o coordina con tu barbería antes de eliminar tu cuenta.',
      ),
    ).toBeTruthy();
    expect(cerrarSesionFirebase).toHaveBeenCalled();
    expect(mockSalir).not.toHaveBeenCalled();
  });

  it('ofrece reautenticación con Google cuando corresponde y completa la eliminación', async () => {
    jest.mocked(tieneProveedorCorreo).mockReturnValue(false);
    jest.mocked(googleNativoDisponible).mockReturnValue(true);
    const eliminarEnFirebase = jest.fn(async () => undefined);
    jest.mocked(reautenticarConGoogleParaEliminar).mockResolvedValueOnce({
      idToken: 'token-google-fresco',
      eliminarEnFirebase,
      cerrarSesionFirebase: jest.fn(async () => undefined),
    });
    jest.mocked(eliminarCuenta).mockResolvedValueOnce(undefined);

    await renderConConsultas(<PantallaEliminarCuenta />);
    await fireEvent.changeText(screen.getByTestId('campo-confirmacion-eliminar'), 'ELIMINAR');
    await fireEvent.press(screen.getByTestId('boton-confirmar-eliminar-google'));

    await waitFor(() => expect(mockSalir).toHaveBeenCalled());
    expect(jest.mocked(eliminarCuenta).mock.calls[0]?.[0]).toEqual({
      confirmacion: 'ELIMINAR',
      idToken: 'token-google-fresco',
    });
  });
});
