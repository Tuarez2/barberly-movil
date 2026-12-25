// T10.148 (E4D.AF, AUT-05, D-56, D-114): Editar perfil, Contraseña y navegación compartida.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import { comprimirFoto } from '@/api/asesor';
import { cerrarOtrasSesiones } from '@/api/autenticacion';
import { ErrorApi } from '@/api/cliente';
import { esquemaClave, type PerfilUsuario } from '@/api/contrato';
import { editarPerfil, subirFotoPerfil } from '@/api/usuarios';
import { cambiarClaveConCorreo, ErrorAcceso, recuperarClave } from '@/firebase/acceso';
import { registrarDispositivo } from '@/notificaciones/push';
import { revisarClaveNueva } from '@/perfil/clave-nueva';
import PantallaCambiarClave from '@/perfil/pantalla-cambiar-clave';
import { colores, ForzarModo, tipografia } from '@/tema';
import { textos } from '@/textos';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

import EditarPerfil from '../app/(cliente)/perfil/editar';
import { crearClienteConsultas, renderConConsultas } from './utilidades';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { metodos, type MetodosSimulados } from './metodos-falsos';

const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockPuedeVolver = true;
let mockSegmentos = ['(cliente)', 'perfil', 'editar'];
let mockPerfil: PerfilUsuario;

jest.mock('@/api/metodos-acceso', () => ({ useMetodosAcceso: jest.fn() }));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => mockPuedeVolver,
  }),
  useSegments: () => mockSegmentos,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('@/api/asesor', () => ({
  comprimirFoto: jest.fn(async (uri: string) => ({ uri: `${uri}-comp.jpg`, bytes: 1000 })),
  borrarTemporales: jest.fn(),
}));

jest.mock('@/api/usuarios', () => ({
  editarPerfil: jest.fn(),
  subirFotoPerfil: jest.fn(),
  quitarFotoPerfil: jest.fn(),
}));

jest.mock('@/api/autenticacion', () => ({
  cerrarOtrasSesiones: jest.fn(async () => undefined),
}));

jest.mock('@/notificaciones/push', () => ({
  registrarDispositivo: jest.fn(async () => undefined),
}));

jest.mock('@/firebase/acceso', () => {
  const real = jest.requireActual<typeof import('@/firebase/acceso')>('@/firebase/acceso');
  return {
    ...real,
    cambiarClaveConCorreo: jest.fn(),
    recuperarClave: jest.fn(),
  };
});

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil }),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function crearPerfil(parcial: Partial<PerfilUsuario> = {}): PerfilUsuario {
  return {
    id: 'u1',
    nombre: 'Andrés Molina',
    correo: 'andres@barberly.test',
    telefono: '+593981000101',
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

function crearPromesaControlada<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

function aplanarEstilos(estilo: unknown): Record<string, unknown> {
  return (StyleSheet.flatten(estilo as never) ?? {}) as Record<string, unknown>;
}

let spyAnunciar: jest.SpyInstance;

const conMetodos = (formas: Parameters<typeof metodos>[0]) =>
  jest.mocked(useMetodosAcceso).mockReturnValue(metodos(formas) as unknown as MetodosSimulados);

beforeEach(() => {
  jest.clearAllMocks();
  mockPuedeVolver = true;
  mockSegmentos = ['(cliente)', 'perfil', 'editar'];
  mockPerfil = crearPerfil();
  conMetodos({ correo: true });
  spyAnunciar = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  spyAnunciar.mockRestore();
});

describe('T10.148: navegación compartida volverORespaldo y respaldoPerfilDeGrupo', () => {
  it('vuelve con back() cuando hay historial y usa replace(respaldo) cuando no hay', () => {
    const routerConHistorial = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
    volverORespaldo(routerConHistorial, '/(cliente)/(pestanas)/perfil');
    expect(routerConHistorial.back).toHaveBeenCalledTimes(1);
    expect(routerConHistorial.replace).not.toHaveBeenCalled();

    const routerSinHistorial = { canGoBack: () => false, back: jest.fn(), replace: jest.fn() };
    volverORespaldo(routerSinHistorial, '/(barbero)/agenda/(pestanas)/perfil');
    expect(routerSinHistorial.back).not.toHaveBeenCalled();
    expect(routerSinHistorial.replace).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil');

    expect(respaldoPerfilDeGrupo(['(cliente)', 'perfil', 'editar'])).toBe(
      '/(cliente)/(pestanas)/perfil',
    );
    expect(respaldoPerfilDeGrupo(['(barbero)', 'agenda', 'perfil', 'editar'])).toBe(
      '/(barbero)/agenda/(pestanas)/perfil',
    );
  });
});

describe('T10.148: revisarClaveNueva alineada con esquemaClave del contrato', () => {
  const casos: [string, string, boolean][] = [
    ['7 caracteres', 'Abcde12', false],
    ['8 caracteres válidos', 'Abcde123', true],
    ['72 caracteres válidos', `${'a'.repeat(71)}1`, true],
    ['73 caracteres (supera máximo)', `${'a'.repeat(72)}1`, false],
    ['sin letra', '12345678', false],
    ['sin número', 'abcdefgh', false],
    ['solo ñ y números', 'ññññ1234', true],
    ['solo tildes y números', 'áéíó1234', true],
    ['con emoji dentro de 72 bytes', 'Abcd123😀', true],
    ['con emojis superando 72 bytes UTF-8', `a1${'😀'.repeat(18)}`, false],
    ['ñ superando 72 bytes UTF-8', `${'ñ'.repeat(36)}1`, false],
    ['vacía', '', false],
  ];

  it.each(casos)('%s coincide exactamente con esquemaClave', (_nombre, clave, esperada) => {
    const contrato = esquemaClave.safeParse(clave);
    const revision = revisarClaveNueva(clave, clave);

    expect(contrato.success).toBe(esperada);
    expect(revision.errorNueva === null).toBe(contrato.success);
    expect(revision.valida).toBe(esperada);
  });

  it('coinciden, no coinciden y vacías se reflejan correctamente', () => {
    const vacias = revisarClaveNueva('', '');
    expect(vacias.requisitos).toEqual({
      minimoCaracteres: false,
      letraYNumero: false,
      coinciden: false,
    });
    expect(vacias.errorNueva).toBe(textos.cambiarClave.errores.nuevaCorta);
    expect(vacias.errorConfirmar).toBeNull();
    expect(vacias.valida).toBe(false);

    const distintas = revisarClaveNueva('Abcde123', 'Abcde124');
    expect(distintas.requisitos).toEqual({
      minimoCaracteres: true,
      letraYNumero: true,
      coinciden: false,
    });
    expect(distintas.errorNueva).toBeNull();
    expect(distintas.errorConfirmar).toBe(textos.cambiarClave.errores.noCoincide);
    expect(distintas.valida).toBe(false);

    const iguales = revisarClaveNueva('ññññ1234', 'ññññ1234');
    expect(iguales.requisitos).toEqual({
      minimoCaracteres: true,
      letraYNumero: true,
      coinciden: true,
    });
    expect(iguales.errorNueva).toBeNull();
    expect(iguales.errorConfirmar).toBeNull();
    expect(iguales.valida).toBe(true);

    const larga = revisarClaveNueva(`${'a'.repeat(72)}1`, `${'a'.repeat(72)}1`);
    expect(larga.errorNueva).toBe(textos.cambiarClave.errores.nuevaLarga);
    expect(larga.valida).toBe(false);
  });
});

describe('T10.148: Contraseña Premium', () => {
  beforeEach(() => {
    mockSegmentos = ['(cliente)', 'perfil', 'cambiar-clave'];
  });

  it('actualiza requisitos en vivo con etiquetas accesibles y anuncia solo al cambiar de estado (no por cada tecla ni al vaciar)', async () => {
    jest.mocked(cambiarClaveConCorreo).mockResolvedValueOnce({ idToken: 'id-token-ok' });
    await renderConConsultas(<PantallaCambiarClave />);

    expect(screen.getByTestId('requisito-clave-minimo').props.accessibilityLabel).toBe(
      'Pendiente: 8 caracteres o más',
    );
    expect(screen.getByTestId('requisito-clave-formato').props.accessibilityLabel).toBe(
      'Pendiente: Una letra y un número',
    );
    expect(screen.getByTestId('requisito-clave-coinciden').props.accessibilityLabel).toBe(
      'Pendiente: Las dos coinciden',
    );
    expect(spyAnunciar).not.toHaveBeenCalled();

    // Escribir 'a' no cumple nada aún -> 0 anuncios.
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'a');
    expect(spyAnunciar).not.toHaveBeenCalled();

    // Escribir 'a1' cumple letra y número -> 1 anuncio.
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'a1');
    expect(spyAnunciar).toHaveBeenCalledTimes(1);
    expect(spyAnunciar).toHaveBeenLastCalledWith('Cumplido: Una letra y un número');
    expect(screen.getByTestId('requisito-clave-formato').props.accessibilityLabel).toBe(
      'Cumplido: Una letra y un número',
    );

    // Escribir 'a12' no cambia ningún requisito -> sigue en 1 anuncio.
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'a12');
    expect(spyAnunciar).toHaveBeenCalledTimes(1);

    // Completar 8 caracteres -> 1 anuncio más.
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'a1234567');
    expect(spyAnunciar).toHaveBeenCalledTimes(2);
    expect(spyAnunciar).toHaveBeenLastCalledWith('Cumplido: 8 caracteres o más');

    // Igualar confirmación -> 1 anuncio más.
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'a1234567');
    expect(spyAnunciar).toHaveBeenCalledTimes(3);
    expect(spyAnunciar).toHaveBeenLastCalledWith('Cumplido: Las dos coinciden');

    // Guardar: vacía los campos por código sin anunciar requisitos; solo se oyen el botón en espera
    // (D-140) y el aviso breve.
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
    spyAnunciar.mockClear();
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));

    await waitFor(() => expect(mockVolver).toHaveBeenCalledTimes(1));
    expect(spyAnunciar.mock.calls).toEqual([
      [textos.enCurso.guardando],
      [textos.cambiarClave.actualizada],
    ]);
    expect(screen.getByTestId('campo-clave-actual').props.value).toBe('');
    expect(screen.getByTestId('campo-clave-nueva').props.value).toBe('');
    expect(screen.getByTestId('campo-clave-confirmar').props.value).toBe('');
  });

  it('errores de Firebase: wrong-password / invalid-credential en actual, weak-password en nueva y red en aviso general', async () => {
    jest
      .mocked(cambiarClaveConCorreo)
      .mockRejectedValueOnce(new ErrorAcceso('auth/wrong-password'))
      .mockRejectedValueOnce(new ErrorAcceso('auth/invalid-credential'))
      .mockRejectedValueOnce(new ErrorAcceso('auth/weak-password'))
      .mockRejectedValueOnce(new ErrorAcceso('auth/network-request-failed'));

    await renderConConsultas(<PantallaCambiarClave />);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'MalaClave1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva2');

    // 1. auth/wrong-password -> error en campo actual, sin aviso general
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    expect(await screen.findByText('Esa no es tu contraseña actual.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-error-clave')).toBeNull();

    // Al editar contraseña actual desaparece el error.
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'OtraMala1');
    expect(screen.queryByText('Esa no es tu contraseña actual.')).toBeNull();

    // 2. auth/invalid-credential -> también en campo actual
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    expect(await screen.findByText('Esa no es tu contraseña actual.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-error-clave')).toBeNull();

    // 3. auth/weak-password -> en campo nueva contraseña, sin aviso general
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveBuena1');
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    expect(
      await screen.findByText(
        'Usa una contraseña más segura: mínimo 8 caracteres, con letras y números.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('aviso-error-clave')).toBeNull();

    // 4. auth/network-request-failed -> en aviso general
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva3');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva3');
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    expect(await screen.findByTestId('aviso-error-clave')).toBeTruthy();
  });

  it('al editar cualquiera de los dos campos nuevos borra el error «no coinciden»', async () => {
    await renderConConsultas(<PantallaCambiarClave />);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'OtraClave2');
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));

    expect(await screen.findByText(textos.cambiarClave.errores.noCoincide)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva3');
    expect(screen.queryByText(textos.cambiarClave.errores.noCoincide)).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    expect(await screen.findByText(textos.cambiarClave.errores.noCoincide)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva3');
    expect(screen.queryByText(textos.cambiarClave.errores.noCoincide)).toBeNull();
  });

  it('bloquea campos mientras guarda, evita doble envío desde el teclado, limpia la caché de mutaciones y permite reintentar tras error', async () => {
    const primero = crearPromesaControlada<{ idToken: string | null }>();
    const segundo = crearPromesaControlada<{ idToken: string | null }>();
    jest
      .mocked(cambiarClaveConCorreo)
      .mockReturnValueOnce(primero.promesa)
      .mockReturnValueOnce(segundo.promesa);

    const cliente = crearClienteConsultas();
    mockPuedeVolver = false;
    await renderConConsultas(<PantallaCambiarClave />, cliente);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'SecretaActual1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'SecretaNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'SecretaNueva2');

    // Doble envío desde el teclado: solo 1 llamada.
    await fireEvent(screen.getByTestId('campo-clave-confirmar'), 'submitEditing');
    await fireEvent(screen.getByTestId('campo-clave-confirmar'), 'submitEditing');
    expect(cambiarClaveConCorreo).toHaveBeenCalledTimes(1);

    // Campos no editables mientras guarda.
    expect(screen.getByTestId('campo-clave-actual').props.editable).toBe(false);
    expect(screen.getByTestId('campo-clave-nueva').props.editable).toBe(false);
    expect(screen.getByTestId('campo-clave-confirmar').props.editable).toBe(false);

    // Falla -> se puede reintentar.
    await act(async () => {
      primero.rechazar(new ErrorAcceso('auth/network-request-failed'));
    });
    expect(await screen.findByTestId('aviso-error-clave')).toBeTruthy();
    expect(screen.getByTestId('campo-clave-actual').props.editable).toBe(true);

    // Reintento exitoso sin historial -> replace al respaldo y caché sin contraseñas.
    await fireEvent(screen.getByTestId('campo-clave-confirmar'), 'submitEditing');
    expect(cambiarClaveConCorreo).toHaveBeenCalledTimes(2);
    await act(async () => {
      segundo.resolver({ idToken: 'id-token-2' });
    });

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith('/(cliente)/(pestanas)/perfil'),
    );
    await waitFor(() => {
      const mutaciones = cliente.getMutationCache().getAll();
      const serializado = JSON.stringify(mutaciones.map((m) => m.state.variables));
      expect(serializado).not.toContain('SecretaActual1');
      expect(serializado).not.toContain('SecretaNueva2');
    });
  });

  it('guardar, desmontar y luego resolver: muestra aviso breve y NO llama back ni replace', async () => {
    const pendiente = crearPromesaControlada<{ idToken: string | null }>();
    jest.mocked(cambiarClaveConCorreo).mockReturnValueOnce(pendiente.promesa);

    const vista = await renderConConsultas(<PantallaCambiarClave />);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva2');
    spyAnunciar.mockClear();

    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));
    await waitFor(() => expect(cambiarClaveConCorreo).toHaveBeenCalledTimes(1));

    await vista.unmount();

    await act(async () => {
      pendiente.resolver({ idToken: 'id-token-desmontado' });
    });

    await waitFor(() => expect(spyAnunciar).toHaveBeenCalledWith(textos.cambiarClave.actualizada));
    expect(cerrarOtrasSesiones).toHaveBeenCalledWith('id-token-desmontado');
    expect(registrarDispositivo).toHaveBeenCalled();
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('D-149 (T10.334, ajuste 6): si falla cerrarOtrasSesiones no miente, ofrece Reintentar solo para el cierre y al acertar vuelve a registrar push', async () => {
    jest.mocked(cambiarClaveConCorreo).mockResolvedValueOnce({ idToken: 'id-token-reintento' });
    jest
      .mocked(cerrarOtrasSesiones)
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'))
      .mockResolvedValueOnce(undefined);

    await renderConConsultas(<PantallaCambiarClave />);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva2');
    spyAnunciar.mockClear();

    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));

    expect(await screen.findByText(textos.cambiarClave.cierreFallido)).toBeTruthy();
    expect(screen.getByTestId('boton-reintentar-cierre')).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
    expect(spyAnunciar).not.toHaveBeenCalledWith(textos.cambiarClave.actualizada);
    expect(cambiarClaveConCorreo).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('boton-reintentar-cierre'));

    await waitFor(() => expect(mockVolver).toHaveBeenCalledTimes(1));
    expect(cambiarClaveConCorreo).toHaveBeenCalledTimes(1);
    expect(cerrarOtrasSesiones).toHaveBeenCalledTimes(2);
    expect(cerrarOtrasSesiones).toHaveBeenLastCalledWith('id-token-reintento');
    expect(registrarDispositivo).toHaveBeenCalledTimes(1);
    expect(spyAnunciar).toHaveBeenCalledWith(textos.cambiarClave.actualizada);
  });

  it('D-149 (ajuste 6): si al reintentar el idToken ya no es reciente muestra un texto claro y oculta Reintentar', async () => {
    jest.mocked(cambiarClaveConCorreo).mockResolvedValueOnce({ idToken: 'id-token-exp' });
    jest
      .mocked(cerrarOtrasSesiones)
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'))
      .mockRejectedValueOnce(new ErrorApi('REAUTENTICACION_REQUERIDA', 401, 'Vencido'));

    await renderConConsultas(<PantallaCambiarClave />);
    await fireEvent.changeText(screen.getByTestId('campo-clave-actual'), 'ClaveVieja1');
    await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'ClaveNueva2');
    await fireEvent.changeText(screen.getByTestId('campo-clave-confirmar'), 'ClaveNueva2');
    await fireEvent.press(screen.getByTestId('boton-guardar-clave'));

    await fireEvent.press(await screen.findByTestId('boton-reintentar-cierre'));

    expect(await screen.findByText(textos.cambiarClave.cierreTokenVencido)).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar-cierre')).toBeNull();
  });

  it('«¿Olvidaste tu contraseña?»: éxito, error y freno de doble toque', async () => {
    const primera = crearPromesaControlada<void>();
    const segunda = crearPromesaControlada<void>();
    jest
      .mocked(recuperarClave)
      .mockReturnValueOnce(primera.promesa)
      .mockReturnValueOnce(segunda.promesa);

    await renderConConsultas(<PantallaCambiarClave />);
    const boton = screen.getByTestId('boton-olvide-clave');

    await fireEvent.press(boton);
    await fireEvent.press(boton);
    expect(recuperarClave).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(textos.cambiarClave.enviandoEnlace)).toBeTruthy();
    expect(screen.getByTestId('boton-olvide-clave').props.accessibilityLabel).toBe(
      textos.cambiarClave.enviandoEnlace,
    );
    expect(screen.getByTestId('boton-olvide-clave').props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    expect(aplanarEstilos(screen.getByTestId('boton-olvide-clave').props.style)).toMatchObject({
      alignSelf: 'flex-end',
      minHeight: 44,
      opacity: 0.72,
    });

    await act(async () => {
      primera.resolver(undefined);
    });
    expect(await screen.findByTestId('aviso-enlace-recuperar')).toBeTruthy();
    expect(screen.getByText(textos.cambiarClave.olvide)).toBeTruthy();

    await fireEvent.press(boton);
    await act(async () => {
      segunda.rechazar(new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'));
    });
    expect(await screen.findByTestId('aviso-error-recuperar')).toBeTruthy();
  });
});

describe('T10.148: Editar perfil Premium', () => {
  it('avatar de 112 usa el nombre guardado aunque se edite el campo, es decorativo dentro del botón y tiene insignia de cámara de 40', async () => {
    await renderConConsultas(<EditarPerfil />);

    const botonFoto = screen.getByTestId('boton-cambiar-foto-perfil');
    expect(botonFoto.props.accessibilityLabel).toBe(textos.editarPerfil.cambiarFoto);
    expect(botonFoto.props.accessibilityState).toEqual({ disabled: false, busy: false });

    const avatar = screen.getByTestId('avatar-editar-iniciales');
    expect(aplanarEstilos(avatar.props.style)).toMatchObject({ width: 112, height: 112 });
    expect(avatar.props.accessibilityLabel).toBeUndefined();
    expect(avatar.props.accessibilityRole).toBeUndefined();
    expect(screen.getByText('AM')).toBeTruthy();

    const insignia = screen.getByTestId('insignia-camara-editar');
    expect(aplanarEstilos(insignia.props.style)).toMatchObject({
      width: 40,
      height: 40,
      borderWidth: 3,
    });

    // Cambiar el nombre en el input NO cambia las iniciales del avatar.
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Carlos Paredes');
    expect(screen.getByText('AM')).toBeTruthy();
    expect(screen.queryByText('CP')).toBeNull();
  });

  it('muestra la nota por grupo (cliente vs barbero)', async () => {
    mockSegmentos = ['(cliente)', 'perfil', 'editar'];
    const vistaCliente = await renderConConsultas(<EditarPerfil />);
    expect(screen.getByText(textos.editarPerfil.notaCliente)).toBeTruthy();
    expect(screen.queryByText(textos.editarPerfil.notaBarbero)).toBeNull();
    await vistaCliente.unmount();

    mockSegmentos = ['(barbero)', 'agenda', 'perfil', 'editar'];
    await renderConConsultas(<EditarPerfil />);
    expect(screen.getByText(textos.editarPerfil.notaBarbero)).toBeTruthy();
    expect(screen.queryByText(textos.editarPerfil.notaCliente)).toBeNull();
  });

  it('sin cambios no llama a la API al enviar desde el teclado', async () => {
    await renderConConsultas(<EditarPerfil />);
    await fireEvent(screen.getByTestId('campo-telefono'), 'submitEditing');
    await fireEvent(screen.getByTestId('campo-nombre'), 'submitEditing');
    expect(editarPerfil).not.toHaveBeenCalled();
  });

  it('foto subiendo bloquea guardar (botón y teclado) y muestra el progreso con el mismo estilo que la nota', async () => {
    const subida = crearPromesaControlada<{ urlFoto: string }>();
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///tmp/foto.jpg', width: 400, height: 400 }],
    } as never);
    jest.mocked(subirFotoPerfil).mockReturnValueOnce(subida.promesa);

    await renderConConsultas(<EditarPerfil />);
    const estiloNota = aplanarEstilos(
      screen.getByText(textos.editarPerfil.soloTuVesFoto).props.style,
    );

    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Andrés Nuevo');
    await fireEvent.press(screen.getByTestId('boton-cambiar-foto-perfil'));
    await fireEvent.press(await screen.findByTestId('boton-elegir-foto-perfil'));

    expect(await screen.findByTestId('progreso-foto-perfil')).toBeTruthy();
    const estiloProgreso = aplanarEstilos(
      screen.getByText(textos.editarPerfil.subiendoFoto).props.style,
    );
    expect(estiloProgreso.fontSize).toBe(estiloNota.fontSize);
    expect(estiloProgreso.lineHeight).toBe(estiloNota.lineHeight);
    expect(estiloProgreso.fontFamily).toBe(tipografia.textoChico.fontFamily);

    expect(screen.getByTestId('boton-guardar-perfil')).toBeDisabled();
    expect(screen.getByTestId('boton-cambiar-foto-perfil').props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    await fireEvent(screen.getByTestId('campo-telefono'), 'submitEditing');
    expect(editarPerfil).not.toHaveBeenCalled();
    expect(comprimirFoto).toHaveBeenCalledTimes(1);

    await act(async () => {
      subida.resolver({ urlFoto: 'https://api.barberly.test/foto.jpg' });
    });
    await waitFor(() => expect(screen.queryByTestId('progreso-foto-perfil')).toBeNull());
    expect(screen.getByTestId('boton-guardar-perfil')).not.toBeDisabled();
  });

  it('guardando deshabilita cambiar foto y editar campos, bloquea doble envío por teclado y permite reintentar tras error', async () => {
    const primero = crearPromesaControlada<PerfilUsuario>();
    const segundo = crearPromesaControlada<PerfilUsuario>();
    jest
      .mocked(editarPerfil)
      .mockReturnValueOnce(primero.promesa)
      .mockReturnValueOnce(segundo.promesa);

    mockPuedeVolver = false;
    mockSegmentos = ['(barbero)', 'agenda', 'perfil', 'editar'];
    await renderConConsultas(<EditarPerfil />);
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Andrés Editado');

    await fireEvent(screen.getByTestId('campo-telefono'), 'submitEditing');
    await fireEvent(screen.getByTestId('campo-telefono'), 'submitEditing');
    await waitFor(() => expect(editarPerfil).toHaveBeenCalledTimes(1));

    expect(screen.getByTestId('campo-nombre').props.editable).toBe(false);
    expect(screen.getByTestId('campo-telefono').props.editable).toBe(false);
    expect(screen.getByTestId('boton-cambiar-foto-perfil').props.accessibilityState).toEqual({
      disabled: true,
      busy: false,
    });

    // Falla con DATOS_INVALIDOS -> marca en campo y permite reintentar.
    await act(async () => {
      primero.rechazar(
        new ErrorApi('DATOS_INVALIDOS', 422, 'x', [
          { campo: 'nombre', mensaje: 'Usa entre 2 y 50 caracteres' },
        ]),
      );
    });
    expect(await screen.findByText('Usa entre 2 y 50 caracteres')).toBeTruthy();
    expect(screen.getByTestId('campo-nombre').props.editable).toBe(true);
    expect(screen.getByTestId('boton-cambiar-foto-perfil').props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
    });

    // Reintento exitoso sin historial -> aviso breve + replace al Perfil del barbero.
    await fireEvent(screen.getByTestId('campo-telefono'), 'submitEditing');
    await waitFor(() => expect(editarPerfil).toHaveBeenCalledTimes(2));
    await act(async () => {
      segundo.resolver({ ...mockPerfil, nombre: 'Andrés Editado' });
    });

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil'),
    );
    expect(spyAnunciar).toHaveBeenCalledWith(textos.editarPerfil.guardado);
  });

  it('guardar, desmontar y luego resolver: muestra aviso breve y NO llama back ni replace', async () => {
    const pendiente = crearPromesaControlada<PerfilUsuario>();
    jest.mocked(editarPerfil).mockReturnValueOnce(pendiente.promesa);

    const vista = await renderConConsultas(<EditarPerfil />);
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Andrés Nuevo');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));
    await waitFor(() => expect(editarPerfil).toHaveBeenCalledTimes(1));

    await vista.unmount();

    await act(async () => {
      pendiente.resolver({ ...mockPerfil, nombre: 'Andrés Nuevo' });
    });

    await waitFor(() => expect(spyAnunciar).toHaveBeenCalledWith(textos.editarPerfil.guardado));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('respeta 360 de ancho con letra 1,3, tema claro y tema oscuro en Editar perfil y Contraseña', async () => {
    const spyDim = jest.spyOn(Dimensions, 'get').mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1.3,
    });

    try {
      const editarClaro = await renderConConsultas(
        <ForzarModo modo="claro">
          <EditarPerfil />
        </ForzarModo>,
      );
      expect(
        aplanarEstilos(screen.getByTestId('insignia-camara-editar').props.style),
      ).toMatchObject({
        backgroundColor: colores.claro.colorTinta,
        borderColor: colores.claro.colorFondo,
      });
      await editarClaro.unmount();

      const editarOscuro = await renderConConsultas(
        <ForzarModo modo="oscuro">
          <EditarPerfil />
        </ForzarModo>,
      );
      expect(
        aplanarEstilos(screen.getByTestId('insignia-camara-editar').props.style),
      ).toMatchObject({
        backgroundColor: colores.oscuro.colorTinta,
        borderColor: colores.oscuro.colorFondo,
      });
      await editarOscuro.unmount();

      mockSegmentos = ['(cliente)', 'perfil', 'cambiar-clave'];
      const claveClaro = await renderConConsultas(
        <ForzarModo modo="claro">
          <PantallaCambiarClave />
        </ForzarModo>,
      );
      await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'Abcde123');
      expect(
        aplanarEstilos(
          screen.getByText(textos.cambiarClave.requisitos.minimoCaracteres).props.style,
        ).color,
      ).toBe(colores.claro.colorExito);
      expect(
        aplanarEstilos(screen.getByText(textos.cambiarClave.requisitos.coinciden).props.style)
          .color,
      ).toBe(colores.claro.colorTextoSecundario);
      expect(
        aplanarEstilos(screen.getByText(textos.cambiarClave.requisitos.coinciden).props.style)
          .color,
      ).not.toBe(colores.claro.colorError);
      await claveClaro.unmount();

      await renderConConsultas(
        <ForzarModo modo="oscuro">
          <PantallaCambiarClave />
        </ForzarModo>,
      );
      await fireEvent.changeText(screen.getByTestId('campo-clave-nueva'), 'Abcde123');
      expect(
        aplanarEstilos(
          screen.getByText(textos.cambiarClave.requisitos.minimoCaracteres).props.style,
        ).color,
      ).toBe(colores.oscuro.colorExito);
      expect(
        aplanarEstilos(screen.getByText(textos.cambiarClave.requisitos.coinciden).props.style)
          .color,
      ).toBe(colores.oscuro.colorTextoSecundario);
    } finally {
      spyDim.mockRestore();
    }
  });
});
