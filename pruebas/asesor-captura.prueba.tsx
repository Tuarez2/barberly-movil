// T5.4: cámara, galería, análisis y estados del asesor de estilo (IA-02, IA-03, RN-27, SEG-13,
// SEG-14, CU-16 A3/A4, D-26). Se simulan la cámara, la galería, la compresión y el sistema de
// archivos para comprobar lo que llega a POST /barberias/:id/asesor-estilo y que los archivos
// temporales se borran siempre.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { claveResultadoAsesor, type DatosConsultaEstilo } from '@/api/asesor';
import { descartarFotoAsesor, fotoAsesor } from '@/asesor/foto-asesor';
import type { PerfilUsuario } from '@/api/contrato';

import Asesor from '../app/(cliente)/barberias/[id]/asesor';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockIrA = jest.fn();
const mockTomarFoto = jest.fn();
const mockGaleria = jest.fn();
const mockPedirPermiso = jest.fn();
const mockBorrados: string[] = [];
let mockPermiso: { granted: boolean; canAskAgain: boolean } | null = {
  granted: true,
  canAskAgain: true,
};

const FOTO_CAMARA = 'file:///cache/Camera/selfie.jpg';
const FOTO_GALERIA = 'file:///cache/ImagePicker/elegida.jpg';
const FOTO_COMPRIMIDA = 'file:///cache/ImageManipulator/comprimida.jpg';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    dismissTo: mockIrA,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil }),
}));
jest.mock('expo-camera', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function CameraView(propiedades: {
    ref?: React.Ref<unknown>;
    onCameraReady?: () => void;
    testID?: string;
  }) {
    React.useImperativeHandle(propiedades.ref, () => ({ takePictureAsync: mockTomarFoto }));
    React.useEffect(() => propiedades.onCameraReady?.(), [propiedades]);
    return React.createElement(View, { testID: propiedades.testID });
  }
  return { CameraView, useCameraPermissions: () => [mockPermiso, mockPedirPermiso] };
});
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...argumentos: unknown[]) => mockGaleria(...argumentos),
}));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: () => contexto,
    renderAsync: () =>
      Promise.resolve({
        saveAsync: () =>
          Promise.resolve({
            uri: 'file:///cache/ImageManipulator/comprimida.jpg',
            base64: 'Rk9UTw==',
          }),
        release: () => undefined,
      }),
    release: () => undefined,
  };
  return { ImageManipulator: { manipulate: () => contexto }, SaveFormat: { JPEG: 'jpeg' } };
});
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    uri: string;
    name: string;
    type = 'image/jpeg';
    constructor(uri: string) {
      this.uri = uri;
      this.name = uri.split('/').pop() ?? 'rostro.jpg';
    }
    exists = true;
    size = 1_200_000;
    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff]));
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

const mockPerfilConConsentimiento: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: '2026-11-28T10:00:00.000Z',
  consultasIaRestantes: 5,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
let mockPerfil: PerfilUsuario = mockPerfilConConsentimiento;

const RESULTADO: DatosConsultaEstilo = {
  consultaId: 'c1',
  rasgos: { formaRostro: 'ovalado', tipoCabello: 'ondulado', largoCabello: 'medio', notas: null },
  sinCoincidencias: false,
  recomendaciones: [
    {
      servicio: {
        id: 's1',
        nombre: 'Textured crop',
        descripcion: null,
        precio: '8.00',
        duracionMinutos: 30,
        etiquetasEstilo: ['texturizado'],
      },
      motivo: 'Equilibra el rostro ovalado',
      barberos: [{ id: 'br1', nombreVisible: 'Luis', urlFoto: null }],
    },
  ],
  consultasRestantes: 4,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  pruebateloDisponible: false,
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// `consulta`: lo que responde POST /barberias/b1/asesor-estilo.
function api(consulta: { status: number; cuerpo: unknown }) {
  fetchSimulado.mockImplementation(async (url) => {
    if (url.endsWith('/barberias/b1/asesor-estilo'))
      return respuesta(consulta.status, consulta.cuerpo);
    return respuesta(200, {
      datos: { id: 'b1', nombre: 'Barbería Urdesa', horarios: [], cierres: [] },
    });
  });
}

const error = (codigo: string, status: number, detalles?: unknown) => ({
  status,
  cuerpo: { error: { codigo, mensaje: 'crudo', detalles } },
});

function llamadasConsulta() {
  return fetchSimulado.mock.calls.filter(([url]) => url.endsWith('/asesor-estilo'));
}

async function tomarSelfie() {
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBorrados.length = 0;
  mockPerfil = mockPerfilConConsentimiento;
  mockPermiso = { granted: true, canAskAgain: true };
  mockTomarFoto.mockResolvedValue({ uri: FOTO_CAMARA });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T5.4: cámara y envío (58:135, IA-02, SEG-14)', () => {
  it('la selfie se comprime y va como multipart en el campo imagen; con recomendaciones abre la pantalla siguiente', async () => {
    // El FormData de Node convierte el objeto de archivo en texto; React Native no. Se mira lo
    // que la app anexa.
    const anexar = jest.spyOn(FormData.prototype, 'append');
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    const cliente = crearClienteConsultas();
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/asesor/recomendaciones',
        params: { id: 'b1' },
      }),
    );
    const [[, opciones]] = llamadasConsulta() as [[string, RequestInit]];
    expect(opciones.method).toBe('POST');
    const cuerpo = opciones.body as FormData;
    expect(cuerpo).toBeInstanceOf(FormData);
    expect(anexar).toHaveBeenCalledWith(
      'imagen',
      expect.objectContaining({
        uri: FOTO_COMPRIMIDA,
        type: 'image/jpeg',
        bytes: expect.any(Function),
      }),
    );
    anexar.mockRestore();
    // El multipart lleva su propio Content-Type; nunca JSON.
    expect((opciones.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    // Resultado para T5.5 en la caché, sin la foto.
    expect(cliente.getQueryData(claveResultadoAsesor('b1'))).toEqual(RESULTADO);
    expect(
      JSON.stringify(
        cliente
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain('file:///');
  });

  it('IA-10, RN-IA-B: con Pruébatelo activo la foto comprimida queda solo en memoria, no en la caché', async () => {
    descartarFotoAsesor();
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    await waitFor(() => expect(fotoAsesor('b1')).toBe('data:image/jpeg;base64,Rk9UTw=='));
    expect(mockBorrados).toEqual([FOTO_CAMARA, FOTO_COMPRIMIDA]);
    const enCache = JSON.stringify([
      cliente
        .getQueryCache()
        .getAll()
        .map((consulta) => consulta.state.data),
      cliente
        .getMutationCache()
        .getAll()
        .map((mutacion) => mutacion.state.data),
    ]);
    expect(enCache).not.toContain('Rk9UTw==');
    // Al salir del asesor se descarta.
    await vista.unmount();
    expect(fotoAsesor('b1')).toBeNull();
  });

  it('D-36: con la bandera apagada la foto no se guarda en memoria', async () => {
    descartarFotoAsesor();
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalled());
    expect(fotoAsesor('b1')).toBeNull();
  });

  it('RN-27: borra la foto de la cámara y la comprimida al terminar', async () => {
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    await waitFor(() => expect(mockBorrados).toEqual([FOTO_CAMARA, FOTO_COMPRIMIDA]));
  });

  it('una foto de la galería sigue el mismo camino; si se cancela no se envía nada', async () => {
    mockGaleria.mockResolvedValueOnce({ canceled: true, assets: null });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-galeria'));
    expect(llamadasConsulta()).toHaveLength(0);

    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    await fireEvent.press(screen.getByTestId('boton-galeria'));

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    await waitFor(() => expect(mockBorrados).toEqual([FOTO_GALERIA, FOTO_COMPRIMIDA]));
  });

  it('sin permiso de cámara lo pide y deja elegir de la galería', async () => {
    mockPermiso = { granted: false, canAskAgain: true };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-permitir-camara'));

    expect(mockPedirPermiso).toHaveBeenCalled();
    expect(screen.getByTestId('boton-capturar')).toBeDisabled();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
  });

  it('D-26: mientras la API responde se ve la animación de análisis', async () => {
    fetchSimulado.mockImplementation((url) =>
      url.endsWith('/asesor-estilo')
        ? new Promise<Response>(() => undefined)
        : Promise.resolve(respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Urdesa' } })),
    );
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-analizando')).toBeTruthy();
    expect(screen.getByText('Paso 2 · Análisis')).toBeTruthy();
  });
});

describe('T5.4: estados del asesor', () => {
  it('CU-16 A3: IMAGEN_NO_VALIDA muestra la foto no válida (73:716) y borra los temporales', async () => {
    api(error('IMAGEN_NO_VALIDA', 422));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-foto-no-valida')).toBeTruthy();
    expect(screen.queryByText('crudo')).toBeNull();
    expect(mockBorrados).toEqual([FOTO_CAMARA, FOTO_COMPRIMIDA]);

    await fireEvent.press(screen.getByTestId('boton-tomar-selfie'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
  });

  it('RN-29: LIMITE_IA_ALCANZADO dice a qué hora se renueva, en hora de Ecuador (74:726)', async () => {
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2026-11-30T05:00:00.000Z' }));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(screen.getByText('Usaste tus consultas de hoy. Se renuevan a las 00:00.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-volver-barberia'));
    expect(mockIrA).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: 'b1' },
    });
  });

  it('RN-30: sin coincidencias no abre las recomendaciones y deja probar otra foto (74:705)', async () => {
    api({
      status: 200,
      cuerpo: { datos: { ...RESULTADO, sinCoincidencias: true, recomendaciones: [] } },
    });
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-sin-coincidencias')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boton-otra-foto'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
  });

  it('CU-16 A4: IA_NO_DISPONIBLE muestra que el asesor no responde y Reintentar vuelve a la cámara (74:753)', async () => {
    api(error('IA_NO_DISPONIBLE', 503));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-no-disponible')).toBeTruthy();
    expect(mockBorrados).toEqual([FOTO_CAMARA, FOTO_COMPRIMIDA]);
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
  });

  it('otro error (sin conexión) se avisa sobre la cámara con su texto', async () => {
    fetchSimulado.mockImplementation((url) =>
      url.endsWith('/asesor-estilo')
        ? Promise.reject(new Error('red'))
        : Promise.resolve(respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Urdesa' } })),
    );
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('aviso-asesor')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(mockBorrados).toEqual([FOTO_CAMARA, FOTO_COMPRIMIDA]);
  });
});

describe('T5.8: contador de consultas del día (IA-07, D-35)', () => {
  it('IA-07: antes de consultar muestra las consultas que quedan, de GET /usuarios/yo', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, consultasIaRestantes: 3 };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.getByTestId('contador-consultas').props.accessibilityLabel).toBe(
      'Te quedan 3 consultas hoy',
    );
  });

  it('RN-29: con 0 consultas muestra el límite (74:726) con la hora del perfil y no deja consultar', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, consultasIaRestantes: 0 };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(screen.getByText('Usaste tus consultas de hoy. Se renuevan a las 00:00.')).toBeTruthy();
    expect(screen.queryByTestId('boton-capturar')).toBeNull();
    expect(screen.queryByTestId('boton-galeria')).toBeNull();
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('RN-29: sin consentimiento y con 0 consultas tampoco ofrece consultar', async () => {
    mockPerfil = {
      ...mockPerfilConConsentimiento,
      consentimientoIaEn: null,
      consultasIaRestantes: 0,
      pruebasIaRestantes: 2,
    };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(screen.queryByTestId('casilla-consentimiento')).toBeNull();
  });

  it('IA-07: tras la consulta el perfil queda con consultasRestantes y renuevaEn de la respuesta', async () => {
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['perfil'], mockPerfilConConsentimiento);
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    await waitFor(() =>
      expect(cliente.getQueryData<PerfilUsuario>(['perfil'])?.consultasIaRestantes).toBe(4),
    );
    expect(cliente.getQueryData<PerfilUsuario>(['perfil'])?.renuevaEn).toBe(RESULTADO.renuevaEn);
  });

  it('LIMITE_IA_ALCANZADO deja el contador del perfil en 0 hasta renuevaEn', async () => {
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2026-11-30T05:00:00.000Z' }));
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['perfil'], mockPerfilConConsentimiento);
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(cliente.getQueryData<PerfilUsuario>(['perfil'])).toMatchObject({
      consultasIaRestantes: 0,
      pruebasIaRestantes: 2,
      renuevaEn: '2026-11-30T05:00:00.000Z',
    });
  });
});
