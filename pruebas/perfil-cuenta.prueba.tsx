// T8.14 (E4B.E, AUT-05, NOT-07, RNF-22, D-55, D-56): Perfil 2.0, foto de perfil privada,
// cambiar contraseña solo con correo, preferencias NOT-07, Ayuda y Eliminar mi cuenta.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  Dimensions,
  Linking,
  Platform,
  StyleSheet,
} from 'react-native';

import { soltarFrenos } from '@/utilidades/freno';
import { textos } from '@/textos';
import { cerrarOtrasSesiones, consultarPerfil } from '@/api/autenticacion';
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
} from '@/firebase/acceso';
import PantallaAyuda from '@/perfil/pantalla-ayuda';
import PantallaCambiarClave from '@/perfil/pantalla-cambiar-clave';
import PantallaEliminarCuenta from '@/perfil/pantalla-eliminar-cuenta';
import PantallaPreferenciasNotificaciones from '@/perfil/pantalla-preferencias-notificaciones';

import { colores, ForzarModo } from '@/tema';

import Perfil from '../app/(cliente)/(pestanas)/perfil';
import EditarPerfil from '../app/(cliente)/perfil/editar';
import { renderConConsultas } from './utilidades';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { metodos, type MetodosSimulados } from './metodos-falsos';

const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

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

jest.mock('@/api/metodos-acceso', () => ({ useMetodosAcceso: jest.fn() }));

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
jest.mock('@/api/autenticacion', () => ({
  ...jest.requireActual<typeof import('@/api/autenticacion')>('@/api/autenticacion'),
  consultarPerfil: jest.fn(),
  cerrarOtrasSesiones: jest.fn(async () => undefined),
}));
jest.mock('@/notificaciones/push', () => ({
  registrarDispositivo: jest.fn(async () => undefined),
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
    usePreferenciasPendientes:
      jest.requireActual<typeof import('@/api/notificaciones')>('@/api/notificaciones')
        .usePreferenciasPendientes,
    useActualizarPreferenciasNotificaciones: () => {
      const cliente = useQueryClient();
      return useMutation({
        mutationKey: ['guardar-preferencias-notificaciones'],
        mutationFn: actualizarPreferenciasNotificaciones,
        onSuccess: (datos: PreferenciasNotificaciones) => {
          cliente.setQueryData(['notificaciones', 'preferencias'], datos);
        },
      });
    },
  };
});
jest.mock('@/firebase/acceso', () => ({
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

const conMetodos = (formas: Parameters<typeof metodos>[0]) =>
  jest.mocked(useMetodosAcceso).mockReturnValue(metodos(formas) as unknown as MetodosSimulados);

describe('T8.14 (E4B.E): Perfil 2.0', () => {
  const panelOriginal = process.env.EXPO_PUBLIC_URL_PANEL;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSegmentos = ['(cliente)', 'perfil'];
    mockPerfil = crearPerfil();
    mockInvitaciones = [];
    conMetodos({ correo: false });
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

  it('muestra Cambiar contraseña solo si la cuenta entra con correo y nunca muestra historial IA-08', async () => {
    mockPerfil = crearPerfil({ consentimientoIaEn: '2026-12-01T10:00:00.000Z' });
    conMetodos({ correo: true });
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
    expect(screen.getByText('1 pendiente')).toBeTruthy();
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
    soltarFrenos();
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
    conMetodos({ correo: true });
  });

  it('actualiza la contraseña con Firebase y permite enviar enlace de recuperación', async () => {
    const spyAnunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    jest.mocked(cambiarClaveConCorreo).mockResolvedValueOnce({ idToken: 'id-token-clave' });
    jest.mocked(cerrarOtrasSesiones).mockResolvedValueOnce(undefined);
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
      expect(cerrarOtrasSesiones).toHaveBeenCalledWith('id-token-clave');
      expect(spyAnunciar).toHaveBeenCalledWith(
        'Contraseña actualizada. Cerramos tu sesión en los demás dispositivos.',
      );
    } finally {
      spyAnunciar.mockRestore();
    }
  });

  it('muestra aviso informativo si la sesión no usa proveedor de correo', async () => {
    conMetodos({ correo: false });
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
    expect(switchRecordatorios.props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('switch-lista-espera').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('switch-resenas').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('nota-notificaciones-obligatorias')).toBeTruthy();

    await fireEvent.press(switchRecordatorios);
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
    mockSegmentos = ['(cliente)', 'perfil', 'ayuda'];
    delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
    delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
  });

  afterAll(() => {
    if (correoOriginal === undefined) delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
    else process.env.EXPO_PUBLIC_SOPORTE_CORREO = correoOriginal;
    if (whatsappOriginal === undefined) delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
    else process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = whatsappOriginal;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each([
    [
      '(cliente)',
      [
        '¿Cómo cancelo o cambio una cita?',
        '¿Cómo funciona la lista de espera?',
        '¿Quién puede ver mi foto de perfil o mis fotos del asesor?',
        '¿Cómo recibo una invitación para trabajar como barbero?',
        '¿Cómo elimino mi cuenta?',
      ],
    ],
    [
      '(barbero)',
      [
        '¿Cómo bloqueo un horario?',
        '¿Por qué no puedo editar mi horario?',
        '¿Cómo comparto mi enlace para reservar?',
        '¿Cómo reservo una cita para mí?',
        '¿Cómo elimino mi cuenta?',
      ],
    ],
  ] as const)(
    'muestra las preguntas accesibles de %s con una sola respuesta abierta',
    async (grupo, preguntas) => {
      mockSegmentos = [grupo, 'perfil', 'ayuda'];
      const { unmount } = await renderConConsultas(<PantallaAyuda />);
      expect(screen.getByRole('header', { name: '¿En qué te ayudamos?' })).toBeTruthy();
      expect(screen.queryByTestId('seccion-contacto-ayuda')).toBeNull();

      for (const [indice, pregunta] of preguntas.entries()) {
        const boton = screen.getByRole('button', { name: pregunta, expanded: indice === 0 });
        expect(boton).toHaveProp('testID', `faq-pregunta-${indice}`);
      }
      expect(screen.getAllByTestId(/^faq-respuesta-/)).toHaveLength(1);

      await fireEvent.press(screen.getByTestId('faq-pregunta-1'));
      expect(screen.getByRole('button', { name: preguntas[1], expanded: true })).toBeTruthy();
      expect(screen.getByTestId('faq-respuesta-1')).toBeTruthy();
      expect(screen.queryByTestId('faq-respuesta-0')).toBeNull();

      await unmount();
      await renderConConsultas(<PantallaAyuda />);
      expect(screen.getByRole('button', { name: preguntas[0], expanded: true })).toBeTruthy();
      expect(screen.getAllByTestId(/^faq-respuesta-/)).toHaveLength(1);
    },
  );

  it('explica el envío a Google, el descarte de fotos y que no se usan para entrenar', async () => {
    await renderConConsultas(<PantallaAyuda />);
    await fireEvent.press(
      screen.getByRole('button', {
        name: '¿Quién puede ver mi foto de perfil o mis fotos del asesor?',
      }),
    );
    const respuesta = screen.getByTestId('faq-respuesta-2');
    expect(respuesta).toHaveTextContent(/Las fotos del asesor se envían a Google para analizarlas/);
    expect(respuesta).toHaveTextContent(/No las guardamos ni se usan para entrenar a la IA\./);
  });

  it.each([
    [undefined, undefined, false, false],
    ['soporte@example.com', 'inválido', true, false],
    ['inválido', '0991234567', false, true],
    ['soporte@example.com', '+593 99 123 4567', true, true],
  ])(
    'muestra únicamente los canales válidos (%s, %s)',
    async (correo, whatsapp, conCorreo, conWhatsapp) => {
      if (correo) process.env.EXPO_PUBLIC_SOPORTE_CORREO = correo;
      if (whatsapp) process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = whatsapp;
      await renderConConsultas(<PantallaAyuda />);
      expect(Boolean(screen.queryByTestId('seccion-contacto-ayuda'))).toBe(
        conCorreo || conWhatsapp,
      );
      expect(Boolean(screen.queryByTestId('boton-soporte-correo'))).toBe(conCorreo);
      expect(Boolean(screen.queryByTestId('boton-soporte-whatsapp'))).toBe(conWhatsapp);
    },
  );

  it.each(['claro', 'oscuro'] as const)(
    'apila los contactos y deja crecer la pregunta a 360 con letra 1,3 en %s',
    async (modo) => {
      jest
        .spyOn(Dimensions, 'get')
        .mockReturnValue({ width: 360, height: 640, scale: 2, fontScale: 1.3 });
      process.env.EXPO_PUBLIC_SOPORTE_CORREO = 'soporte@example.com';
      process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '0991234567';
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <PantallaAyuda />
        </ForzarModo>,
      );

      expect(
        StyleSheet.flatten(screen.getByTestId('canales-soporte').props.style).flexDirection,
      ).not.toBe('row');
      const pregunta = screen.getByTestId('faq-pregunta-2');
      expect(StyleSheet.flatten(pregunta.props.style).minHeight).toBe(52);
      const texto = screen.getByText('¿Quién puede ver mi foto de perfil o mis fotos del asesor?');
      expect(texto.props.numberOfLines).toBeUndefined();
      expect(StyleSheet.flatten(texto.props.style)).toMatchObject({
        flex: 1,
        color: colores[modo].colorTinta,
      });
    },
  );

  it.each([
    [390, 'row'],
    [280, undefined],
  ])('distribuye los botones según el ancho disponible %s', async (width, direccion) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 700, scale: 2, fontScale: 1 });
    process.env.EXPO_PUBLIC_SOPORTE_CORREO = 'soporte@example.com';
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '0991234567';
    await renderConConsultas(<PantallaAyuda />);
    expect(
      StyleSheet.flatten(screen.getByTestId('canales-soporte').props.style).flexDirection,
    ).toBe(direccion);
  });

  it.each(['correo', 'whatsapp'] as const)(
    'si falla %s conserva su contacto seleccionable y deja reintentar',
    async (canal) => {
      const correo = 'soporte@example.com';
      const whatsapp = 'https://whatsapp.com/contact/' + 'x'.repeat(96);
      process.env.EXPO_PUBLIC_SOPORTE_CORREO = correo;
      process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = whatsapp;
      const abrir = jest
        .spyOn(Linking, 'openURL')
        .mockRejectedValueOnce(new Error('No se puede abrir'))
        .mockResolvedValueOnce(undefined);
      const comprobar = jest.spyOn(Linking, 'canOpenURL');
      await renderConConsultas(<PantallaAyuda />);
      const boton = screen.getByTestId(`boton-soporte-${canal}`);
      await fireEvent.press(boton);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No pudimos abrir este canal de soporte.',
      );
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      const contacto = screen.getByText(canal === 'correo' ? correo : whatsapp);
      expect(contacto.props.selectable).toBe(true);
      expect(contacto.props.numberOfLines).toBeUndefined();
      expect(screen.queryByText(canal === 'correo' ? whatsapp : correo)).toBeNull();
      expect(comprobar).not.toHaveBeenCalled();

      await fireEvent.press(boton);
      expect(screen.queryByTestId('error-soporte')).toBeNull();
      expect(abrir).toHaveBeenCalledTimes(2);
    },
  );

  it('anuncia una vez el error de apertura en VoiceOver', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    process.env.EXPO_PUBLIC_SOPORTE_CORREO = 'soporte@example.com';
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('Sin aplicación'));
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    await renderConConsultas(<PantallaAyuda />);
    await fireEvent.press(screen.getByTestId('boton-soporte-correo'));
    expect(anunciar).toHaveBeenCalledTimes(1);
    expect(anunciar).toHaveBeenCalledWith('No pudimos abrir este canal de soporte.');
  });

  it('bloquea ambos canales desde el primer toque hasta un segundo después de abrir', async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_SOPORTE_CORREO = 'soporte@example.com';
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '0991234567';
    let completar!: () => void;
    const abrir = jest
      .spyOn(Linking, 'openURL')
      .mockReturnValueOnce(
        new Promise<void>((resolver) => {
          completar = resolver;
        }),
      )
      .mockResolvedValueOnce(undefined);
    await renderConConsultas(<PantallaAyuda />);
    const correo = screen.getByTestId('boton-soporte-correo');
    const whatsapp = screen.getByTestId('boton-soporte-whatsapp');

    await act(async () => {
      const evento = { nativeEvent: {}, stopPropagation() {} };
      correo.props.onClick({ ...evento, currentTarget: correo, target: correo });
      whatsapp.props.onClick({ ...evento, currentTarget: whatsapp, target: whatsapp });
    });
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith('mailto:soporte%40example.com?subject=Soporte%20Barlis');
    expect(correo.props.accessibilityState.busy).toBe(true);
    expect(whatsapp).toBeDisabled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(whatsapp).toBeDisabled();

    await act(async () => {
      completar();
    });
    await act(async () => {
      jest.advanceTimersByTime(999);
    });
    expect(whatsapp).toBeDisabled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await fireEvent.press(whatsapp);
    expect(abrir).toHaveBeenLastCalledWith('https://wa.me/593991234567');
  });

  it('libera antes del temporizador al volver a primer plano y limpia el listener al salir', async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '0991234567';
    let cambiarEstado!: (estado: AppStateStatus) => void;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_evento, alCambiar) => {
      cambiarEstado = alCambiar;
      return { remove };
    });
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const { unmount } = await renderConConsultas(<PantallaAyuda />);
    const boton = screen.getByTestId('boton-soporte-whatsapp');
    await fireEvent.press(boton);
    expect(boton).toBeDisabled();
    await act(async () => {
      cambiarEstado('background');
      cambiarEstado('active');
    });
    expect(boton).toBeEnabled();
    await fireEvent.press(boton);
    expect(abrir).toHaveBeenCalledTimes(2);
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
  });
});

describe('T8.14 (E4B.E, D-56): Eliminar mi cuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerfil = crearPerfil();
    conMetodos({ correo: true });
    jest.mocked(googleNativoDisponible).mockReturnValue(false);
  });

  it('con doble toque reautentica una vez, llama un solo DELETE /usuarios/yo y cierra sesión', async () => {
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
    const boton = screen.getByTestId('boton-confirmar-eliminar-correo');
    const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
    await act(async () => {
      boton.props.onClick(evento);
      boton.props.onClick(evento);
    });

    await waitFor(() => expect(mockSalir).toHaveBeenCalled());
    await waitFor(() =>
      expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.cuentaEliminada),
    );
    expect(jest.mocked(eliminarCuenta).mock.calls[0]?.[0]).toEqual({
      confirmacion: 'ELIMINAR',
      idToken: 'token-fresco',
    });
    expect(eliminarEnFirebase).toHaveBeenCalled();
    expect(reautenticarConCorreoParaEliminar).toHaveBeenCalledTimes(1);
    expect(eliminarCuenta).toHaveBeenCalledTimes(1);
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

  it.each([
    ['ya se eliminó', true],
    ['sigue viva', false],
  ])('D-140: sin respuesta a tiempo y la cuenta %s', async (_, eliminada) => {
    const eliminarEnFirebase = jest.fn(async () => undefined);
    jest.mocked(reautenticarConCorreoParaEliminar).mockResolvedValueOnce({
      idToken: 'token-fresco',
      eliminarEnFirebase,
      cerrarSesionFirebase: jest.fn(async () => undefined),
    });
    jest
      .mocked(eliminarCuenta)
      .mockRejectedValueOnce(new ErrorApi('SIN_CONFIRMACION', 0, 'Sin respuesta'));
    if (eliminada) {
      jest
        .mocked(consultarPerfil)
        .mockRejectedValueOnce(new ErrorApi('AUTENTICACION_REQUERIDA', 401, 'Sin sesión'));
    } else {
      jest.mocked(consultarPerfil).mockResolvedValueOnce(mockPerfil);
    }

    await renderConConsultas(<PantallaEliminarCuenta />);
    await fireEvent.changeText(screen.getByTestId('campo-confirmacion-eliminar'), 'ELIMINAR');
    await fireEvent.changeText(screen.getByTestId('campo-clave-eliminar'), 'MiClave123');
    await fireEvent.press(screen.getByTestId('boton-confirmar-eliminar-correo'));

    if (eliminada) {
      await waitFor(() => expect(mockSalir).toHaveBeenCalled());
      expect(eliminarEnFirebase).toHaveBeenCalled();
    } else {
      expect(
        await screen.findByText('No pudimos confirmarlo; puede que sí se haya guardado.'),
      ).toBeTruthy();
      expect(mockSalir).not.toHaveBeenCalled();
      expect(eliminarEnFirebase).not.toHaveBeenCalled();
    }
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
    conMetodos({ google: true });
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

describe('D-116: cuenta sin teléfono', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerfil = crearPerfil({ telefono: null, perfilCompleto: false });
  });

  it('Editar perfil: sin teléfono puede guardar solo el nombre, sin escribir el teléfono', async () => {
    jest.mocked(editarPerfil).mockResolvedValueOnce(mockPerfil as never);
    await renderConConsultas(<EditarPerfil />);

    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Ana María Pérez');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    await waitFor(() => expect(editarPerfil).toHaveBeenCalledTimes(1));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({ nombre: 'Ana María Pérez' });
  });

  it('Editar perfil: sin teléfono puede guardar uno válido', async () => {
    jest.mocked(editarPerfil).mockResolvedValueOnce(mockPerfil as never);
    await renderConConsultas(<EditarPerfil />);

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    await waitFor(() => expect(editarPerfil).toHaveBeenCalledTimes(1));
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toMatchObject({
      telefono: '+593991234567',
    });
  });

  it('Editar perfil: con teléfono guardado no se puede dejar vacío', async () => {
    mockPerfil = crearPerfil();
    await renderConConsultas(<EditarPerfil />);

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    expect(await screen.findByText(/Escribe tu celular/)).toBeTruthy();
    expect(editarPerfil).not.toHaveBeenCalled();
  });

  it('Perfil no muestra «null» ni «undefined» si no hay teléfono', async () => {
    await renderConConsultas(<Perfil />);

    expect(screen.queryByText(/null|undefined/)).toBeNull();
  });
});
