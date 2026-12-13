// T5.4: cámara, galería, análisis y estados del asesor de estilo (IA-02, IA-03, RN-27, SEG-13,
// SEG-14, CU-16 A3/A4, D-26). Se simulan la cámara, la galería, la compresión y el sistema de
// archivos para comprobar lo que llega a POST /barberias/:id/asesor-estilo y que los archivos
// temporales se borran siempre.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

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
const mockRedimensionar = jest.fn();
const mockGuardar = jest.fn();
let mockEnfocada = true;
let mockCamaraListaAuto = true;
let mockUltimoOnCameraReady: (() => void) | null = null;
const mockRendersCamara: { facing?: string; flash?: string }[] = [];
let mockPermiso: { granted: boolean; canAskAgain: boolean } | null = {
  granted: true,
  canAskAgain: true,
};

const FOTO_CAMARA = 'file:///cache/Camera/selfie.jpg';
const FOTO_GALERIA = 'file:///cache/ImagePicker/elegida.jpg';
const FOTO_COMPRIMIDA = 'file:///cache/ImageManipulator/comprimida.jpg';

jest.mock('expo-router', () => ({
  useIsFocused: () => mockEnfocada,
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
    facing?: string;
    flash?: string;
  }) {
    mockRendersCamara.push({ facing: propiedades.facing, flash: propiedades.flash });
    React.useImperativeHandle(propiedades.ref, () => ({ takePictureAsync: mockTomarFoto }));
    React.useEffect(() => {
      mockUltimoOnCameraReady = propiedades.onCameraReady ?? null;
      if (mockCamaraListaAuto) propiedades.onCameraReady?.();
    }, [propiedades]);
    // nativeID expone qué cámara está activa (frontal o trasera) a las pruebas.
    // accessibilityValue expone el modo del flash que recibe la cámara.
    return React.createElement(View, {
      testID: propiedades.testID,
      nativeID: propiedades.facing,
      accessibilityValue: { text: propiedades.flash },
    });
  }
  return { CameraView, useCameraPermissions: () => [mockPermiso, mockPedirPermiso] };
});
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...argumentos: unknown[]) => mockGaleria(...argumentos),
}));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: (opciones: unknown) => {
      mockRedimensionar(opciones);
      return contexto;
    },
    renderAsync: () =>
      Promise.resolve({
        saveAsync: (opciones: unknown) => {
          // mockGuardar puede cambiar el base64 devuelto (T8.36: saber qué pose se guardó).
          const cambios = mockGuardar(opciones) as { base64?: string } | undefined;
          return Promise.resolve({
            uri: 'file:///cache/ImageManipulator/comprimida.jpg',
            base64: 'Rk9UTw==',
            ...cambios,
          });
        },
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
  renuevaEn: '2027-01-01T05:00:00.000Z',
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
  renuevaEn: '2027-01-01T05:00:00.000Z',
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

// D-76: la captura guiada pide frente, perfil (se puede omitir) y nuca (opcional). Estas pruebas
// envían solo la de frente: se toma y se omiten las otras dos.
async function omitirPerfilYNuca() {
  await fireEvent.press(await screen.findByTestId('boton-omitir-pose'));
  await fireEvent.press(await screen.findByTestId('boton-omitir-pose'));
}

async function tomarSelfie() {
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
  await omitirPerfilYNuca();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBorrados.length = 0;
  mockEnfocada = true;
  mockPerfil = mockPerfilConConsentimiento;
  mockPermiso = { granted: true, canAskAgain: true };
  mockTomarFoto.mockResolvedValue({ uri: FOTO_CAMARA });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T5.4: cámara y envío (58:135, IA-02, SEG-14)', () => {
  it('D-76: la foto de frente se comprime y va como multipart en el campo frente; con recomendaciones abre la pantalla siguiente', async () => {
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
      'frente',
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
    await omitirPerfilYNuca();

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
    expect(screen.getByText('Análisis')).toBeTruthy();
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

  it('RN-29: LIMITE_IA_ALCANZADO dice qué día se renueva (D-76), en hora de Ecuador (74:726)', async () => {
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(
      screen.getByText('Usaste tus consultas de este mes. Se renuevan el 1 de enero.'),
    ).toBeTruthy();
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
      'Te quedan 3 este mes',
    );
  });

  it('RN-29: con 0 consultas muestra el límite (74:726) con la hora del perfil y no deja consultar', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, consultasIaRestantes: 0 };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(
      screen.getByText('Usaste tus consultas de este mes. Se renuevan el 1 de enero.'),
    ).toBeTruthy();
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
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }));
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['perfil'], mockPerfilConConsentimiento);
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(cliente.getQueryData<PerfilUsuario>(['perfil'])).toMatchObject({
      consultasIaRestantes: 0,
      pruebasIaRestantes: 2,
      renuevaEn: '2027-01-01T05:00:00.000Z',
    });
  });
});

describe('T8.34: captura guiada frente → perfil → nuca (D-76, RN-27)', () => {
  const FOTO_PERFIL = 'file:///cache/Camera/perfil.jpg';
  const FOTO_NUCA = 'file:///cache/Camera/nuca.jpg';

  it('toma las 3 poses con su silueta, sugiere la cámara trasera para la nuca y las envía juntas en una consulta', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL })
      .mockResolvedValueOnce({ uri: FOTO_NUCA });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    // Frente: obligatoria, sin "Omitir", con la cámara frontal.
    expect(await screen.findByTestId('silueta-frente')).toBeTruthy();
    expect(screen.getByText('Paso 1 de 3 · Frente')).toBeTruthy();
    expect(screen.queryByTestId('boton-omitir-pose')).toBeNull();
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('front');
    await fireEvent.press(screen.getByTestId('boton-capturar'));

    // Perfil: se puede omitir.
    expect(await screen.findByTestId('silueta-perfil')).toBeTruthy();
    expect(screen.getByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-omitir-pose')).toHaveTextContent('Omitir');
    await fireEvent.press(screen.getByTestId('boton-capturar'));

    // Nuca: opcional, con la cámara trasera y la ayuda para pedirla o usar la galería.
    expect(await screen.findByTestId('silueta-nuca')).toBeTruthy();
    expect(screen.getByText('Pídele a alguien que te la tome')).toBeTruthy();
    expect(screen.getByTestId('ayuda-nuca')).toHaveTextContent(
      'Usa la cámara trasera o elige una foto de la galería.',
    );
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
    expect(screen.getByTestId('boton-omitir-pose')).toHaveTextContent('Omitir y analizar');
    await waitFor(() => expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back'));
    expect(llamadasConsulta()).toHaveLength(0);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalled());
    expect(llamadasConsulta()).toHaveLength(1);
    const campos = anexar.mock.calls.map(([campo]) => campo);
    expect(campos).toEqual(['frente', 'perfil', 'nuca']);
    for (const [, valor] of anexar.mock.calls) {
      expect(valor).toEqual(expect.objectContaining({ uri: FOTO_COMPRIMIDA }));
    }
    anexar.mockRestore();
    // RN-27: se borran las 3 originales y sus versiones comprimidas.
    await waitFor(() =>
      expect(mockBorrados).toEqual([
        FOTO_CAMARA,
        FOTO_PERFIL,
        FOTO_NUCA,
        FOTO_COMPRIMIDA,
        FOTO_COMPRIMIDA,
        FOTO_COMPRIMIDA,
      ]),
    );
  });

  it('D-76: cada foto se reduce a 768 px y se vuelve a codificar a JPEG; la original de la galería (con EXIF o GPS) nunca se sube', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-galeria'));
    await omitirPerfilYNuca();

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    // La galería no entrega los metadatos a la app.
    expect(mockGaleria).toHaveBeenCalledWith(expect.objectContaining({ exif: false }));
    // La imagen se rehace desde los píxeles: reducida a 768 px y guardada como JPEG nuevo.
    expect(mockRedimensionar).toHaveBeenCalledWith({ width: 768 });
    expect(mockGuardar).toHaveBeenCalledWith(expect.objectContaining({ format: 'jpeg' }));
    // Solo se sube la versión recodificada, nunca el archivo original.
    expect(anexar).toHaveBeenCalledTimes(1);
    expect(anexar).toHaveBeenCalledWith(
      'frente',
      expect.objectContaining({ uri: FOTO_COMPRIMIDA }),
    );
    const subido = JSON.stringify(anexar.mock.calls);
    expect(subido).not.toContain(FOTO_GALERIA);
    anexar.mockRestore();
  });

  it('RN-27: si se sale con fotos tomadas y sin enviar, se borran y no se consulta', async () => {
    const vista = await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    expect(await screen.findByTestId('silueta-perfil')).toBeTruthy();
    expect(mockBorrados).toEqual([]);

    await vista.unmount();
    expect(mockBorrados).toEqual([FOTO_CAMARA]);
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it.each([
    ['frente', 0],
    ['perfil', 1],
  ])('RN-27: si falla la compresión de %s, se borran las 3 originales', async (_pose, exitosas) => {
    for (let i = 0; i < exitosas; i += 1) mockGuardar.mockImplementationOnce(() => undefined);
    mockGuardar.mockImplementationOnce(() => {
      throw new Error('sin memoria');
    });
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL })
      .mockResolvedValueOnce({ uri: FOTO_NUCA });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('silueta-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('silueta-nuca');
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await waitFor(() =>
      expect(mockBorrados).toEqual(expect.arrayContaining([FOTO_CAMARA, FOTO_PERFIL, FOTO_NUCA])),
    );
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('RN-27: al perder el foco (otra pestaña) se borra el intento a medias y vuelve a la foto de frente', async () => {
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Asesor />, cliente);
    // Un elemento nuevo en cada rerender: con el mismo objeto React no vuelve a renderizar.
    const conProveedor = () => (
      <QueryClientProvider client={cliente}>
        <Asesor />
      </QueryClientProvider>
    );

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    expect(await screen.findByTestId('silueta-perfil')).toBeTruthy();

    mockEnfocada = false;
    await vista.rerender(conProveedor());

    await waitFor(() => expect(mockBorrados).toEqual([FOTO_CAMARA]));
    mockEnfocada = true;
    await vista.rerender(conProveedor());
    expect(await screen.findByTestId('silueta-frente')).toBeTruthy();
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('RN-27: una foto que llega después de perder el foco se borra y no se registra', async () => {
    let entregar: (foto: { uri: string }) => void = () => undefined;
    mockTomarFoto.mockReturnValueOnce(
      new Promise((resolver) => {
        entregar = resolver;
      }),
    );
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Asesor />, cliente);
    // Un elemento nuevo en cada rerender: con el mismo objeto React no vuelve a renderizar.
    const conProveedor = () => (
      <QueryClientProvider client={cliente}>
        <Asesor />
      </QueryClientProvider>
    );

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    mockEnfocada = false;
    await vista.rerender(conProveedor());
    mockEnfocada = true;
    await vista.rerender(conProveedor());
    await act(async () => entregar({ uri: FOTO_CAMARA }));

    expect(mockBorrados).toEqual([FOTO_CAMARA]);
    expect(await screen.findByTestId('silueta-frente')).toBeTruthy();
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('"Omitir y analizar" no se puede tocar mientras se toma la foto de la nuca: una sola consulta', async () => {
    let entregarNuca: (foto: { uri: string }) => void = () => undefined;
    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_CAMARA }).mockReturnValueOnce(
      new Promise((resolver) => {
        entregarNuca = resolver;
      }),
    );
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await fireEvent.press(await screen.findByTestId('boton-omitir-pose'));
    await screen.findByTestId('silueta-nuca');
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    expect(screen.getByTestId('boton-omitir-pose')).toBeDisabled();
    expect(screen.getByTestId('boton-galeria')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('boton-omitir-pose'));
    expect(llamadasConsulta()).toHaveLength(0);

    await act(async () => entregarNuca({ uri: FOTO_NUCA }));
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
  });

  it('IA-07: el contador dice "Te quedan N este mes" y "Te queda 1 este mes"', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, consultasIaRestantes: 1 };
    await renderConConsultas(<Asesor />);

    expect(await screen.findByText('Te queda 1 este mes')).toBeTruthy();
  });
});

describe('T8.35: flash y cámara montada solo con foco (D-76)', () => {
  const flashDeCamara = () => screen.getByTestId('camara-asesor').props.accessibilityValue?.text;

  it('con la cámara frontal el flash es de pantalla y solo alterna apagado ↔ encendido', async () => {
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    const boton = screen.getByTestId('boton-flash');
    expect(boton).toHaveTextContent('Apagado');
    expect(flashDeCamara()).toBe('off');

    await fireEvent.press(boton);
    expect(screen.getByTestId('boton-flash')).toHaveTextContent('Encendido');
    expect(screen.getByLabelText('Flash: encendido')).toBeTruthy();
    // expo-camera ilumina la pantalla y sube el brillo solo durante la captura.
    expect(flashDeCamara()).toBe('screen');

    // "Automático" no aplica: no se puede medir la luz con la pantalla.
    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(screen.getByTestId('boton-flash')).toHaveTextContent('Apagado');
    expect(flashDeCamara()).toBe('off');
  });

  it('con la cámara trasera sigue el flash normal: apagado → encendido → auto', async () => {
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    // El modo elegido con la frontal no pasa a la trasera.
    await fireEvent.press(screen.getByTestId('boton-flash'));

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
    const boton = screen.getByTestId('boton-flash');
    expect(boton).toHaveTextContent('Apagado');
    expect(flashDeCamara()).toBe('off');

    await fireEvent.press(boton);
    expect(screen.getByTestId('boton-flash')).toHaveTextContent('Encendido');
    expect(flashDeCamara()).toBe('on');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(screen.getByTestId('boton-flash')).toHaveTextContent('Auto');
    expect(flashDeCamara()).toBe('auto');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(flashDeCamara()).toBe('off');

    // Al volver a la frontal recupera su propio modo (encendido → pantalla).
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    expect(screen.getByTestId('boton-flash')).toHaveTextContent('Encendido');
    expect(flashDeCamara()).toBe('screen');
  });

  it('T8.66: con flash frontal encendido, al girar a trasera y volver a frontal el render inmediato va con flash="off" hasta onCameraReady y trasera nunca recibe "screen"', async () => {
    mockRendersCamara.length = 0;
    mockCamaraListaAuto = true;
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();

    // Enciende flash frontal ('screen') con cámara frontal ya lista.
    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(flashDeCamara()).toBe('screen');

    // Control manual de onCameraReady para verificar el primer render inmediato tras girar.
    mockCamaraListaAuto = false;
    mockRendersCamara.length = 0;

    try {
      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      // Primer render inmediato de la cámara trasera: nunca recibe 'screen'.
      expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
      expect(flashDeCamara()).toBe('off');
      expect(mockRendersCamara.some((r) => r.facing === 'back' && r.flash === 'screen')).toBe(
        false,
      );

      // Tras onCameraReady en trasera sigue sin 'screen'.
      await act(async () => mockUltimoOnCameraReady?.());
      expect(flashDeCamara()).toBe('off');

      // Al volver a frontal con flash frontal en 'on', el render inmediato sale con 'off' antes de onCameraReady.
      mockRendersCamara.length = 0;
      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('front');
      expect(flashDeCamara()).toBe('off');
      expect(mockRendersCamara[0]).toEqual({ facing: 'front', flash: 'off' });

      // Solo cuando onCameraReady confirma la cámara frontal aplica 'screen'.
      await act(async () => mockUltimoOnCameraReady?.());
      expect(flashDeCamara()).toBe('screen');
    } finally {
      mockCamaraListaAuto = true;
    }
  });

  it('la cámara se desmonta al perder el foco y se vuelve a montar al regresar, lista para capturar', async () => {
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Asesor />, cliente);
    // Un elemento nuevo en cada rerender: con el mismo objeto React no vuelve a renderizar.
    const conProveedor = () => (
      <QueryClientProvider client={cliente}>
        <Asesor />
      </QueryClientProvider>
    );
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();

    mockEnfocada = false;
    await vista.rerender(conProveedor());
    expect(screen.queryByTestId('camara-asesor')).toBeNull();

    mockEnfocada = true;
    await vista.rerender(conProveedor());
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();

    await tomarSelfie();
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
  });

  it('si la captura se rechaza porque la cámara se desmontó al perder el foco, no avisa de un error', async () => {
    let rechazar: (error: Error) => void = () => undefined;
    mockTomarFoto.mockReturnValueOnce(
      new Promise((_resolver, rechazo) => {
        rechazar = rechazo;
      }),
    );
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Asesor />, cliente);
    const conProveedor = () => (
      <QueryClientProvider client={cliente}>
        <Asesor />
      </QueryClientProvider>
    );

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    mockEnfocada = false;
    await vista.rerender(conProveedor());
    await act(async () => rechazar(new Error('Camera unmounted during taking photo process')));
    mockEnfocada = true;
    await vista.rerender(conProveedor());

    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    expect(screen.queryByTestId('aviso-asesor')).toBeNull();
  });
});

describe('T8.36: Pruébatelo usa la foto de perfil cuando existe (IA-10, D-76, RN-IA-B)', () => {
  const FOTO_PERFIL = 'file:///cache/Camera/perfil.jpg';
  const BASE64_PERFIL = 'UEVSRklM';

  beforeEach(() => {
    descartarFotoAsesor();
    // Cada pose devuelve un base64 distinto según su orden de compresión.
    let orden = 0;
    const base64PorOrden = ['RlJFTlRF', BASE64_PERFIL];
    mockGuardar.mockImplementation(() => ({ base64: base64PorOrden[orden++] }));
  });

  afterEach(() => mockGuardar.mockReset());

  it('con frente y perfil guarda en memoria la de perfil y solo pide base64 para ella', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('silueta-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('silueta-nuca');
    await fireEvent.press(screen.getByTestId('boton-omitir-pose'));

    await waitFor(() => expect(fotoAsesor('b1')).toBe(`data:image/jpeg;base64,${BASE64_PERFIL}`));
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([false, true]);
  });

  it('con frente y nuca, sin perfil, usa la de frente y la nuca no se pide en base64', async () => {
    const FOTO_NUCA = 'file:///cache/Camera/nuca.jpg';
    mockGuardar.mockImplementation(() => ({ base64: 'RlJFTlRF' }));
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_NUCA });
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('silueta-perfil');
    await fireEvent.press(screen.getByTestId('boton-omitir-pose'));
    await screen.findByTestId('silueta-nuca');
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await waitFor(() => expect(fotoAsesor('b1')).toBe('data:image/jpeg;base64,RlJFTlRF'));
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([true, false]);
    await waitFor(() =>
      expect(mockBorrados).toEqual(
        expect.arrayContaining([FOTO_CAMARA, FOTO_NUCA, FOTO_COMPRIMIDA]),
      ),
    );
  });

  it('sin perfil (omitida) usa la de frente', async () => {
    mockGuardar.mockImplementation(() => ({ base64: 'RlJFTlRF' }));
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    await waitFor(() => expect(fotoAsesor('b1')).toBe('data:image/jpeg;base64,RlJFTlRF'));
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([true]);
  });
});
