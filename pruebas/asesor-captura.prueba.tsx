// T5.4: cámara, galería, análisis y estados del asesor de estilo (IA-02, IA-03, RN-27, SEG-13,
// SEG-14, CU-16 A3/A4, D-26). Se simulan la cámara, la galería, la compresión y el sistema de
// archivos para comprobar lo que llega a POST /barberias/:id/asesor-estilo y que los archivos
// temporales se borran siempre.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet, AppState, type AppStateStatus } from 'react-native';

import { claveResultadoAsesor, comprimirFoto, type DatosConsultaEstilo } from '@/api/asesor';
import { descartarFotoAsesor, fotoAsesor } from '@/asesor/foto-asesor';
import type { PerfilUsuario } from '@/api/contrato';
import type { EstadoFoto, FotoRecortada } from '@/asesor/recortar-foto';
import { colores } from '@/tema/colores';

import Asesor from '../app/(cliente)/barberias/[id]/asesor';
import { crearClienteConsultas, renderConConsultas } from './utilidades';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockIrA = jest.fn();
const mockGaleria = jest.fn();
const mockTomarFoto = camara.tomarFoto;
const mockBorrados: string[] = [];
const mockRedimensionar = jest.fn();
const mockGuardar = jest.fn();
// D-133: por defecto la foto pasa tal cual; el recorte tiene sus propias pruebas.
const mockRecortar = jest.fn(
  (uri: string, _intento: { current: string[] }): Promise<FotoRecortada> =>
    Promise.resolve({ uri, estado: null }),
);
let mockEnfocada = true;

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
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string, intento: { current: string[] }) => mockRecortar(uri, intento),
}));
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
        // Una foto grande: la compresión la reduce.
        width: 3000,
        height: 4000,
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
      estilo: null,
      motivo: 'Equilibra el rostro ovalado',
      indicacionBarbero: null,
      semanasMantenimiento: null,
      minutosPeinado: null,
      barberos: [{ id: 'br1', nombreVisible: 'Luis', urlFoto: null }],
    },
  ],
  pruebasRestantes: 4,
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

// T10.84: la captura pide de frente y de lado (recomendada) y termina en «Revisa tus fotos»; la nuca
// es opcional y se agrega desde la revisión. El análisis solo sale de «Analizar mis fotos». Estas
// pruebas envían solo la de frente: se pasa a la revisión sin la de lado y se analiza.
// «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
async function revisarSinFotoDeLado() {
  await screen.findByTestId('guia-perfil');
  await act(async () => camara.alSinAnalisis?.('front'));
  await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
}

async function omitirPerfilYNuca() {
  await revisarSinFotoDeLado();
  await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
}

// Desde la revisión: agrega la nuca con la cámara trasera (manual) y vuelve a la revisión.
async function agregarNucaConCamara() {
  await fireEvent.press(await screen.findByTestId('agregar-nuca'));
  await fireEvent.press(await screen.findByTestId('agregar-con-camara'));
  await screen.findByTestId('guia-nuca');
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
}

async function tomarSelfie() {
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
  await omitirPerfilYNuca();
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  mockBorrados.length = 0;
  mockEnfocada = true;
  mockPerfil = mockPerfilConConsentimiento;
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
    // D-129: la original se borra al abrir los resultados, tras la pausa.
    await waitFor(() => expect(mockBorrados).toEqual([FOTO_COMPRIMIDA, FOTO_CAMARA]));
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

    await waitFor(() => expect(mockBorrados).toEqual([FOTO_COMPRIMIDA, FOTO_CAMARA]));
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
    await waitFor(() => expect(mockBorrados).toEqual([FOTO_COMPRIMIDA, FOTO_GALERIA]));
  });

  it('sin permiso de cámara lo pide y deja elegir de la galería', async () => {
    camara.permiso = { hasPermission: false, canRequestPermission: true };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-permitir-camara'));

    expect(camara.pedirPermiso).toHaveBeenCalled();
    expect(screen.getByTestId('boton-capturar')).toBeDisabled();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
  });

  it('sin permiso, con la foto de frente elegida, «Revisar mis fotos» sale de inmediato', async () => {
    camara.permiso = { hasPermission: false, canRequestPermission: false };
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('boton-galeria');
    expect(screen.queryByTestId('boton-ir-a-revision')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-galeria'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));

    expect(await screen.findByTestId('boton-analizar-fotos')).toBeTruthy();
  });

  it('D-26: mientras la API responde se ve la animación de análisis', async () => {
    fetchSimulado.mockImplementation((url, opciones) =>
      url.endsWith('/asesor-estilo')
        ? // Como el fetch real, al abortar se rechaza: al desmontar no queda nada pendiente.
          new Promise<Response>((_resolver, rechazar) =>
            opciones.signal?.addEventListener('abort', () => rechazar(new Error('AbortError'))),
          )
        : Promise.resolve(respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Urdesa' } })),
    );
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-analizando')).toBeTruthy();
    // D-129: solo el título, sin X, subtítulo ni distintivo.
    expect(screen.getByText('Asesor de estilo')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Analizando tu estilo' })).toBeTruthy();
    expect(screen.queryByText('Análisis')).toBeNull();
    expect(screen.queryByText('IA')).toBeNull();
    expect(screen.queryByTestId('nombre-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-cerrar-asesor')).toBeNull();
  });
});

describe('T5.4: estados del asesor', () => {
  it('CU-16 A3: IMAGEN_NO_VALIDA muestra la foto no válida (73:716) y borra los temporales', async () => {
    api(error('IMAGEN_NO_VALIDA', 422));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-foto-no-valida')).toBeTruthy();
    expect(screen.queryByText('crudo')).toBeNull();
    expect(mockBorrados).toEqual([FOTO_COMPRIMIDA, FOTO_CAMARA]);

    await fireEvent.press(screen.getByTestId('boton-tomar-selfie'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
  });

  it('en «foto no válida», la galería limpia el error y sigue: frente, lado y revisión', async () => {
    api(error('IMAGEN_NO_VALIDA', 422));
    await renderConConsultas(<Asesor />);
    await tomarSelfie();
    await screen.findByTestId('asesor-foto-no-valida');

    // Cancelar la galería deja la pantalla como estaba.
    mockGaleria.mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(screen.getByTestId('boton-elegir-galeria'));
    expect(screen.getByTestId('asesor-foto-no-valida')).toBeTruthy();

    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    await fireEvent.press(screen.getByTestId('boton-elegir-galeria'));
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();
    expect(screen.queryByTestId('asesor-foto-no-valida')).toBeNull();
    expect(screen.queryByTestId('aviso-asesor')).toBeNull();

    mockGaleria.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///cache/ImagePicker/de-lado.jpg' }],
    });
    await fireEvent.press(screen.getByTestId('boton-galeria'));
    expect(await screen.findByTestId('boton-analizar-fotos')).toBeTruthy();
  });

  it('dos toques en «Analizar» en el mismo ciclo envían una vez; si falla, se puede volver a enviar', async () => {
    api(error('IMAGEN_NO_VALIDA', 422));
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();
    const analizar = await screen.findByTestId('boton-analizar-fotos');

    // Los dos dentro del mismo `act`: la pantalla no se vuelve a dibujar entre uno y otro.
    await act(async () => {
      void fireEvent.press(analizar);
      void fireEvent.press(analizar);
    });
    await screen.findByTestId('asesor-foto-no-valida');
    expect(llamadasConsulta()).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('boton-tomar-selfie'));
    await tomarSelfie();
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(2));
  });

  it('D-129: salir en el mismo ciclo que «Analizar» cancela el envío y no deja bloqueado el siguiente', async () => {
    api(error('IMAGEN_NO_VALIDA', 422));
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();
    const analizar = await screen.findByTestId('boton-analizar-fotos');
    const salida = screen.getByTestId('boton-cerrar-asesor');

    await act(async () => {
      void fireEvent.press(analizar);
      void fireEvent.press(salida);
    });
    // Cancelado antes de salir del teléfono: no se envía nada y la foto se borra.
    await waitFor(() => expect(mockBorrados).toContain(FOTO_CAMARA));
    expect(llamadasConsulta()).toHaveLength(0);
    expect(screen.queryByTestId('asesor-foto-no-valida')).toBeNull();

    await tomarSelfie();
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
  });

  it('RN-29, D-128: LIMITE_IA_ALCANZADO dice los análisis de hoy con el número de la API (74:726)', async () => {
    mockPerfil = {
      ...mockPerfilConConsentimiento,
      limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 },
    };
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(screen.getByText('Llegaste a tus 5 análisis de hoy. Vuelve mañana.')).toBeTruthy();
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

  it('CU-16 A4, D-129: IA_NO_DISPONIBLE muestra que el asesor no responde y conserva la foto (74:753)', async () => {
    api(error('IA_NO_DISPONIBLE', 503));
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-error-analisis')).toBeTruthy();
    expect(
      screen.getByText(
        'No pudimos analizar tus fotos. Este intento no cuenta en tu límite de hoy.',
      ),
    ).toBeTruthy();
    expect(mockBorrados).toEqual([FOTO_COMPRIMIDA]);
    await fireEvent.press(screen.getByTestId('boton-otras-fotos'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(mockBorrados).toEqual([FOTO_COMPRIMIDA, FOTO_CAMARA]);
  });

  it('D-129: sin conexión se muestra la pantalla de error, sin decir que no se descontó', async () => {
    fetchSimulado.mockImplementation((url) =>
      url.endsWith('/asesor-estilo')
        ? Promise.reject(new Error('red'))
        : Promise.resolve(respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Urdesa' } })),
    );
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-error-analisis')).toBeTruthy();
    expect(screen.getByText('Revisa tu internet e inténtalo de nuevo.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-asesor')).toBeNull();
    expect(mockBorrados).toEqual([FOTO_COMPRIMIDA]);
  });
});

describe('T10.69: simulaciones del mes (IA-07, D-102, D-127)', () => {
  async function hastaLaRevisionSoloDeFrente() {
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();
  }

  it('D-136: la cámara no las muestra; la revisión no dice los límites y, con 2 o menos, las que quedan', async () => {
    mockPerfil = {
      ...mockPerfilConConsentimiento,
      pruebasIaRestantes: 2,
      limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 },
    };
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('contador-simulaciones')).toBeNull();
    expect(screen.queryByText('Te quedan 2 simulaciones este mes')).toBeNull();

    await hastaLaRevisionSoloDeFrente();
    expect(await screen.findByTestId('simulaciones-revision')).toHaveTextContent(
      'Te quedan 2 simulaciones este mes',
    );
    expect(screen.queryByTestId('limites-asesor')).toBeNull();
    expect(screen.queryByText(/análisis al día/)).toBeNull();
  });

  it('D-136: con más de 2 la revisión no dice nada de simulaciones ni de límites', async () => {
    mockPerfil = {
      ...mockPerfilConConsentimiento,
      pruebasIaRestantes: 3,
      limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 },
    };
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('boton-capturar');
    await hastaLaRevisionSoloDeFrente();

    expect(await screen.findByTestId('boton-analizar-fotos')).toBeTruthy();
    expect(screen.queryByTestId('limites-asesor')).toBeNull();
    expect(screen.queryByTestId('simulaciones-revision')).toBeNull();
  });

  it('D-127: «Tus fotos no se guardan» queda en la zona fija, con el escudo pegado y sin recortar', async () => {
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    const acciones = screen.getByTestId('acciones-asesor');
    const bloque = within(acciones).getByTestId('fotos-no-se-guardan');
    expect(StyleSheet.flatten(bloque.props.style)).toMatchObject({ justifyContent: 'center' });
    expect(
      within(bloque).getByTestId('icono-escudo', { includeHiddenElements: true }),
    ).toBeTruthy();
    const texto = within(bloque).getByTestId('texto-fotos-no-se-guardan');
    expect(texto).toHaveTextContent('Tus fotos no se guardan');
    expect(StyleSheet.flatten(texto.props.style).flex).toBeUndefined();
    // Sin límite de líneas: con letra grande se parte en más líneas en vez de cortarse.
    expect(texto.props.numberOfLines).toBeUndefined();
    expect(texto.props.ellipsizeMode).toBeUndefined();
  });

  it('D-102: sin simulaciones el análisis sigue disponible (no hay límite visible de análisis)', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, pruebasIaRestantes: 0 };
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('asesor-limite')).toBeNull();
    await hastaLaRevisionSoloDeFrente();
    expect(await screen.findByTestId('simulaciones-revision')).toHaveTextContent(
      'Usaste tus simulaciones de este mes. Se renuevan el 1 de enero.',
    );
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
  });

  it('IA-07: tras la consulta el perfil queda con pruebasRestantes y renuevaEn de la respuesta', async () => {
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['perfil'], mockPerfilConConsentimiento);
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    await waitFor(() =>
      expect(cliente.getQueryData<PerfilUsuario>(['perfil'])?.pruebasIaRestantes).toBe(4),
    );
    expect(cliente.getQueryData<PerfilUsuario>(['perfil'])?.renuevaEn).toBe(RESULTADO.renuevaEn);
  });

  it('D-102: LIMITE_IA_ALCANZADO (tope diario) no toca el contador de simulaciones del perfil', async () => {
    api(error('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }));
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['perfil'], mockPerfilConConsentimiento);
    await renderConConsultas(<Asesor />, cliente);

    await tomarSelfie();

    expect(await screen.findByTestId('asesor-limite')).toBeTruthy();
    expect(cliente.getQueryData<PerfilUsuario>(['perfil'])?.pruebasIaRestantes).toBe(2);
  });
});

describe('T8.34: captura guiada frente → perfil → nuca (D-76, RN-27)', () => {
  const FOTO_PERFIL = 'file:///cache/Camera/perfil.jpg';
  const FOTO_NUCA = 'file:///cache/Camera/nuca.jpg';

  it('toma frente y perfil, agrega la nuca desde la revisión con la cámara trasera y las envía juntas en una consulta', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL })
      .mockResolvedValueOnce({ uri: FOTO_NUCA });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    // Frente: con la cámara frontal y sin ningún «Omitir».
    expect(await screen.findByTestId('guia-frente')).toBeTruthy();
    expect(screen.getByText('Paso 1 de 2 · De frente')).toBeTruthy();
    expect(screen.queryByTestId('boton-omitir-pose')).toBeNull();
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('front');
    await fireEvent.press(screen.getByTestId('boton-capturar'));

    // De lado: sin «Omitir» y sin tira de miniaturas en la cámara (D-127).
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();
    expect(screen.getByText('Paso 2 de 2 · De lado')).toBeTruthy();
    expect(screen.queryByTestId('boton-omitir-pose')).toBeNull();
    expect(screen.queryByTestId('miniatura-tira-frente')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-capturar'));

    // Al terminar frente y perfil: «Revisa tus fotos». Todavía no se analiza nada.
    expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
    expect(screen.getByTestId('titulo-revision').props.accessibilityLabel).toBe(
      'Revisa tus fotos.',
    );
    expect(llamadasConsulta()).toHaveLength(0);

    // Nuca: opcional, desde la revisión, con la cámara trasera y el texto para quien sostiene el teléfono.
    await fireEvent.press(await screen.findByTestId('agregar-nuca'));
    await fireEvent.press(await screen.findByTestId('agregar-con-camara'));
    expect(await screen.findByTestId('guia-nuca')).toBeTruthy();
    expect(screen.getByTestId('ayuda-nuca')).toHaveTextContent('Encuadra la nuca en la silueta');
    expect(screen.getByTestId('linea-apoyo')).toHaveTextContent(
      'Que la tome otra persona, con el cuello despejado',
    );
    // Con una sola foto no hay «Paso X de 2» ni barritas.
    expect(screen.queryByText(/Paso \d de 2/)).toBeNull();
    expect(screen.queryByTestId('barra-paso-1', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
    expect(screen.queryByTestId('boton-omitir-pose')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back'));
    expect(llamadasConsulta()).toHaveLength(0);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    // De vuelta en la revisión, con las 3 fotos; recién ahora se analiza.
    expect(await screen.findByTestId('revision-nuca')).toBeTruthy();
    expect(llamadasConsulta()).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));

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
        FOTO_COMPRIMIDA,
        FOTO_COMPRIMIDA,
        FOTO_COMPRIMIDA,
        FOTO_CAMARA,
        FOTO_PERFIL,
        FOTO_NUCA,
      ]),
    );
  });

  it('D-76, D-133: cada foto se reduce a 1024 px y se vuelve a codificar a JPEG; la original de la galería (con EXIF o GPS) nunca se sube', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-galeria'));
    await omitirPerfilYNuca();

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    // La galería no entrega los metadatos a la app.
    expect(mockGaleria).toHaveBeenCalledWith(expect.objectContaining({ exif: false }));
    // La imagen se rehace desde los píxeles: reducida a 1024 px y guardada como JPEG nuevo.
    expect(mockRedimensionar).toHaveBeenCalledWith({ width: 1024 });
    expect(mockGuardar).toHaveBeenCalledWith(expect.objectContaining({ compress: 0.9 }));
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
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();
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
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await agregarNucaConCamara();
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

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
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();

    mockEnfocada = false;
    await vista.rerender(conProveedor());

    await waitFor(() => expect(mockBorrados).toEqual([FOTO_CAMARA]));
    mockEnfocada = true;
    await vista.rerender(conProveedor());
    expect(await screen.findByTestId('guia-frente')).toBeTruthy();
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
    expect(await screen.findByTestId('guia-frente')).toBeTruthy();
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('«Analizar mis fotos» no se puede tocar dos veces: una sola consulta', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    const analizar = await screen.findByTestId('boton-analizar-fotos');
    await fireEvent.press(analizar);
    await fireEvent.press(analizar);

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
  });

  it('IA-07: con una sola simulación lo dice en singular', async () => {
    mockPerfil = { ...mockPerfilConConsentimiento, pruebasIaRestantes: 1 };
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();

    expect(await screen.findByTestId('simulaciones-revision')).toHaveTextContent(
      'Te queda 1 simulación este mes',
    );
  });
});

describe('T8.35: flash y cámara montada solo con foco (D-76)', () => {
  const flashDeCamara = () => screen.getByTestId('camara-asesor').props.accessibilityValue?.text;
  const OCULTOS = { includeHiddenElements: true } as const;

  // D-127: el botón muestra solo el ícono (tachado, rayo, o rayo con «A») y la etiqueta dice el estado.
  function esperarFlash(modo: 'off' | 'on' | 'auto') {
    const nombre = { off: 'apagado', on: 'encendido', auto: 'auto' }[modo];
    const boton = screen.getByTestId('boton-flash');
    expect(boton.props.accessibilityLabel.toLowerCase()).toBe(`flash: ${nombre}`);
    expect(within(boton).getByTestId(`flash-icono-${modo}`, OCULTOS)).toBeTruthy();
    expect(
      within(boton).getByTestId(modo === 'off' ? 'icono-flashApagado' : 'icono-flash', OCULTOS),
    ).toBeTruthy();
    expect(within(boton).queryByTestId('flash-auto', OCULTOS) !== null).toBe(modo === 'auto');
    expect(within(boton).queryByText(/apagado|encendido/i)).toBeNull();
  }

  it('con la cámara frontal el flash es propio: solo alterna apagado ↔ encendido y la cámara siempre recibe "off"', async () => {
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    esperarFlash('off');
    expect(flashDeCamara()).toBe('off');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    esperarFlash('on');
    // T8.66: el flash nativo "screen" ya no se usa; la pantalla se ilumina con un velo al capturar.
    expect(flashDeCamara()).toBe('off');
    expect(screen.getByTestId('boton-flash').props.accessibilityHint).toBe(
      'Al tomar la foto, la pantalla se ilumina para alumbrar tu cara',
    );

    // "Automático" no aplica: no se puede medir la luz con la pantalla.
    await fireEvent.press(screen.getByTestId('boton-flash'));
    esperarFlash('off');
    expect(flashDeCamara()).toBe('off');
  });

  it('con la cámara trasera sigue el flash normal: apagado → encendido → auto', async () => {
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    // El modo elegido con la frontal no pasa a la trasera.
    await fireEvent.press(screen.getByTestId('boton-flash'));

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
    esperarFlash('off');
    expect(flashDeCamara()).toBe('off');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    esperarFlash('on');
    expect(flashDeCamara()).toBe('on');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    esperarFlash('auto');
    expect(flashDeCamara()).toBe('auto');

    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(flashDeCamara()).toBe('off');

    // Al volver a la frontal recupera su propio modo (encendido) y la cámara sigue en "off".
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    esperarFlash('on');
    expect(flashDeCamara()).toBe('off');
  });

  it('T8.66: girar varias veces no vuelve a montar la cámara: misma instancia, solo cambia facing', async () => {
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    const montajesIniciales = camara.montajes;
    expect(montajesIniciales).toBe(1);

    const lados = ['back', 'front', 'back', 'front'];
    for (const esperado of lados) {
      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      expect(screen.getByTestId('camara-asesor').props.nativeID).toBe(esperado);
    }

    expect(camara.montajes).toBe(montajesIniciales);
  });

  it('T8.66: ninguna combinación de lado y flash le pasa flash="screen" a la cámara', async () => {
    camara.renders.length = 0;
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();

    // Recorre frontal (apagado/encendido) y trasera (apagado/encendido/auto), girando entre ellas.
    await fireEvent.press(screen.getByTestId('boton-flash')); // frontal encendido
    for (let vuelta = 0; vuelta < 2; vuelta += 1) {
      await fireEvent.press(screen.getByTestId('boton-girar-camara')); // trasera
      for (let paso = 0; paso < 3; paso += 1) {
        await fireEvent.press(screen.getByTestId('boton-flash'));
      }
      await fireEvent.press(screen.getByTestId('boton-girar-camara')); // frontal
      await fireEvent.press(screen.getByTestId('boton-flash')); // alterna la frontal
    }

    expect(camara.renders.length).toBeGreaterThan(10);
    expect(camara.renders.some((render) => render.flash === 'screen')).toBe(false);
    expect(
      camara.renders.filter((render) => render.facing === 'front').every((r) => r.flash === 'off'),
    ).toBe(true);
    expect(
      camara.renders
        .filter((render) => render.facing === 'back')
        .every((r) => ['off', 'on', 'auto'].includes(r.flash ?? '')),
    ).toBe(true);
  });

  it('T8.66: al girar, camaraLista vuelve a false y onCameraReady la reactiva (no se captura antes)', async () => {
    camara.listaAuto = false;
    try {
      await renderConConsultas(<Asesor />);
      expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
      await act(async () => camara.alIniciar?.());

      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      await fireEvent.press(screen.getByTestId('boton-capturar'));
      expect(mockTomarFoto).not.toHaveBeenCalled();

      await act(async () => camara.alIniciar?.());
      await fireEvent.press(screen.getByTestId('boton-capturar'));
      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    } finally {
      camara.listaAuto = true;
    }
  });

  describe('T8.66: flash de pantalla propio con la frontal (velo blanco)', () => {
    const velo = () => screen.queryByTestId('velo-flash');
    const pausa = (milisegundos: number) =>
      act(async () => {
        await new Promise((resolver) => setTimeout(resolver, milisegundos));
      });
    const mostrarVelo = () => act(async () => velo()?.props.onShow?.());

    it('sin captura el velo no existe, ni siquiera con la frontal encendida', async () => {
      await renderConConsultas(<Asesor />);
      expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
      expect(velo()).toBeNull();

      await fireEvent.press(screen.getByTestId('boton-flash'));
      expect(velo()).toBeNull();
    });

    it('el velo aparece antes de takePictureAsync, la toma espera 150 ms desde onShow y el velo se quita después', async () => {
      let veloAlTomar: boolean | null = null;
      let instanteToma = 0;
      mockTomarFoto.mockImplementationOnce(async () => {
        veloAlTomar = velo() !== null;
        instanteToma = Date.now();
        return { uri: FOTO_CAMARA };
      });
      await renderConConsultas(<Asesor />);
      await fireEvent.press(await screen.findByTestId('boton-flash'));

      await fireEvent.press(screen.getByTestId('boton-capturar'));
      expect(await screen.findByTestId('velo-flash')).toBeTruthy();
      expect(screen.getByTestId('velo-flash').props.navigationBarTranslucent).toBe(true);
      expect(screen.getByTestId('velo-flash').props.statusBarTranslucent).toBe(true);
      // El Modal todavía no se mostró (sin onShow): no se toma la foto aunque pase el tiempo.
      await pausa(250);
      expect(mockTomarFoto).not.toHaveBeenCalled();

      const instanteVelo = Date.now();
      await mostrarVelo();
      expect(mockTomarFoto).not.toHaveBeenCalled();
      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));

      expect(veloAlTomar).toBe(true);
      expect(instanteToma - instanteVelo).toBeGreaterThanOrEqual(140);
      await waitFor(() => expect(velo()).toBeNull());
    });

    it('el velo se quita también si la toma falla', async () => {
      mockTomarFoto.mockRejectedValueOnce(new Error('falló la cámara'));
      await renderConConsultas(<Asesor />);
      await fireEvent.press(await screen.findByTestId('boton-flash'));

      await fireEvent.press(screen.getByTestId('boton-capturar'));
      await screen.findByTestId('velo-flash');
      await mostrarVelo();

      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(velo()).toBeNull());
      expect(await screen.findByTestId('aviso-asesor')).toBeTruthy();
    });

    it('con la frontal apagada no hay velo y la toma es inmediata', async () => {
      await renderConConsultas(<Asesor />);
      await fireEvent.press(await screen.findByTestId('boton-capturar'));
      expect(velo()).toBeNull();
      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    });

    it('con la trasera (flash encendido) usa el flash nativo: no hay velo y la toma es inmediata', async () => {
      await renderConConsultas(<Asesor />);
      await fireEvent.press(await screen.findByTestId('boton-girar-camara'));
      await fireEvent.press(screen.getByTestId('boton-flash'));
      expect(flashDeCamara()).toBe('on');
      await fireEvent.press(screen.getByTestId('boton-capturar'));
      expect(velo()).toBeNull();
      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    });

    it('no deja girar la cámara mientras hay una captura en curso', async () => {
      await renderConConsultas(<Asesor />);
      await fireEvent.press(await screen.findByTestId('boton-flash'));

      await fireEvent.press(screen.getByTestId('boton-capturar'));
      await screen.findByTestId('velo-flash');
      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('front');

      await mostrarVelo();
      await waitFor(() => expect(velo()).toBeNull());
      await fireEvent.press(screen.getByTestId('boton-girar-camara'));
      expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
    });

    it('si pierde el foco durante la espera, el velo se quita y no se toma la foto', async () => {
      const cliente = crearClienteConsultas();
      const vista = await renderConConsultas(<Asesor />, cliente);
      const conProveedor = () => (
        <QueryClientProvider client={cliente}>
          <Asesor />
        </QueryClientProvider>
      );
      await fireEvent.press(await screen.findByTestId('boton-flash'));
      await fireEvent.press(screen.getByTestId('boton-capturar'));
      await screen.findByTestId('velo-flash');

      mockEnfocada = false;
      await vista.rerender(conProveedor());
      expect(velo()).toBeNull();
      mockEnfocada = true;
    });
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

describe('T8.36, D-131: la foto de Pruébatelo depende de la vista del corte (IA-10, RN-IA-B)', () => {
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

  it('con frente y perfil guarda las dos en memoria y cada corte usa la de su vista', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    await renderConConsultas(<Asesor />);

    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    // Edgar se ve de frente; el taper, de lado.
    await waitFor(() =>
      expect(fotoAsesor('b1', 'taper')).toBe(`data:image/jpeg;base64,${BASE64_PERFIL}`),
    );
    expect(fotoAsesor('b1', 'edgar')).toBe('data:image/jpeg;base64,RlJFTlRF');
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([true, true]);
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
    await revisarSinFotoDeLado();
    await agregarNucaConCamara();
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    await waitFor(() => expect(fotoAsesor('b1', 'taper')).toBe('data:image/jpeg;base64,RlJFTlRF'));
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([true, false]);
    await waitFor(() =>
      expect(mockBorrados).toEqual(
        expect.arrayContaining([FOTO_CAMARA, FOTO_NUCA, FOTO_COMPRIMIDA]),
      ),
    );
  });

  it('sin perfil (recomendado, no obligatorio), un corte de lado usa la de frente', async () => {
    mockGuardar.mockImplementation(() => ({ base64: 'RlJFTlRF' }));
    api({ status: 200, cuerpo: { datos: { ...RESULTADO, pruebateloDisponible: true } } });
    await renderConConsultas(<Asesor />);

    await tomarSelfie();

    await waitFor(() => expect(fotoAsesor('b1', 'taper')).toBe('data:image/jpeg;base64,RlJFTlRF'));
    expect(mockGuardar.mock.calls.map(([opciones]) => opciones.base64)).toEqual([true]);
  });
});

describe('T10.84: «Revisa tus fotos» antes de analizar (D-103, RN-27)', () => {
  const FOTO_PERFIL = 'file:///cache/Camera/perfil.jpg';
  const FOTO_PERFIL_2 = 'file:///cache/Camera/perfil-2.jpg';
  const FOTO_NUCA = 'file:///cache/Camera/nuca.jpg';

  async function hastaLaRevision() {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('revision-perfil');
  }

  it('no se llama al análisis hasta «Analizar mis fotos»', async () => {
    await hastaLaRevision();
    expect(screen.getByTestId('boton-analizar-fotos')).toHaveTextContent('Analizar mis fotos');
    expect(llamadasConsulta()).toHaveLength(0);
    expect(mockBorrados).toEqual([]);

    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
  });

  it('D-136: sin «Cancelar» ni subtítulo repetido; la X borra las fotos y no consulta', async () => {
    await hastaLaRevision();
    expect(screen.queryByTestId('boton-cancelar-revision')).toBeNull();
    expect(screen.queryByTestId('subtitulo-asesor')).toBeNull();
    expect(screen.queryByTestId('nombre-barberia')).toBeNull();
    expect(screen.queryByText('Revisa tus fotos')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-cerrar-asesor'));

    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO_CAMARA, FOTO_PERFIL]));
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('salir de la pantalla en la revisión descarta las fotos y no consulta', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    const vista = await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('revision-perfil');

    await vista.unmount();
    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO_CAMARA, FOTO_PERFIL]));
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('«Repetir» reemplaza solo esa foto y borra el archivo anterior', async () => {
    await hastaLaRevision();
    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_PERFIL_2 });
    await fireEvent.press(screen.getByTestId('repetir-perfil'));
    // Vuelve a la cámara solo para esa foto: su nombre, sin «Paso X de 2»; la X regresa a la revisión.
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();
    expect(screen.getByText('De lado')).toBeTruthy();
    expect(screen.queryByText(/Paso \d de 2/)).toBeNull();
    expect(screen.queryByTestId('boton-ir-a-revision')).toBeNull();
    expect(screen.getByTestId('boton-cerrar-asesor')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await screen.findByTestId('revision-perfil');
    expect(mockBorrados).toEqual([FOTO_PERFIL]);
    expect(screen.getByTestId('imagen-perfil').props.source).toEqual([{ uri: FOTO_PERFIL_2 }]);
    expect(screen.getByTestId('imagen-frente').props.source).toEqual([{ uri: FOTO_CAMARA }]);
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('el perfil es recomendado: sin él «Analizar mis fotos» envía solo la de frente', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();

    expect(await screen.findByTestId('agregar-perfil')).toHaveTextContent(
      '+ Agregar foto de lado (recomendado)',
    );
    expect(screen.getByTestId('agregar-nuca')).toHaveTextContent('+ Agregar la nuca (opcional)');
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    expect(anexar.mock.calls.map(([campo]) => campo)).toEqual(['frente']);
    anexar.mockRestore();
  });

  it('el perfil que falta se agrega desde la galería sin pasar por la cámara', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();
    await fireEvent.press(await screen.findByTestId('agregar-perfil'));
    await fireEvent.press(await screen.findByTestId('agregar-con-galeria'));

    expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    expect(anexar.mock.calls.map(([campo]) => campo)).toEqual(['frente', 'perfil']);
    anexar.mockRestore();
  });

  it('con frente, perfil y nuca envía los tres campos, y se puede quitar la nuca antes', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_CAMARA }).mockResolvedValueOnce({
      uri: FOTO_PERFIL,
    });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('revision-perfil');

    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_NUCA });
    await agregarNucaConCamara();
    expect(await screen.findByTestId('revision-nuca')).toBeTruthy();
    // Quitar la nuca borra su archivo y deja el botón para volver a agregarla.
    await fireEvent.press(screen.getByTestId('quitar-nuca'));
    expect(screen.queryByTestId('revision-nuca')).toBeNull();
    expect(mockBorrados).toEqual([FOTO_NUCA]);
    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_NUCA });
    await agregarNucaConCamara();
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
    expect(anexar.mock.calls.map(([campo]) => campo)).toEqual(['frente', 'perfil', 'nuca']);
    anexar.mockRestore();
  });

  it('RN-27: las miniaturas y la vista en grande no escriben copias en disco (cachePolicy none)', async () => {
    await hastaLaRevision();
    expect(screen.getByTestId('imagen-frente').props.cachePolicy).toBe('none');
    expect(screen.getByTestId('imagen-perfil').props.cachePolicy).toBe('none');
    await fireEvent.press(screen.getByTestId('miniatura-perfil'));
    const grande = await screen.findByTestId('imagen-grande');
    expect(grande.props.cachePolicy).toBe('none');
    expect(grande.props.source).toEqual([{ uri: FOTO_PERFIL }]);
    await fireEvent.press(screen.getByTestId('cerrar-foto-grande'));
    await waitFor(() => expect(screen.queryByTestId('imagen-grande')).toBeNull());
    // No se llegó a ninguna consulta ni se borró nada por mirar una foto.
    expect(llamadasConsulta()).toHaveLength(0);
    expect(mockBorrados).toEqual([]);
  });

  it('accesibilidad: miniaturas con etiqueta, botones de 48 dp y anuncio de la foto tomada', async () => {
    await hastaLaRevision();
    expect(screen.getByTestId('miniatura-frente').props.accessibilityLabel).toBe(
      'Foto de frente. Toca para verla en grande',
    );
    expect(screen.getByTestId('imagen-frente').props.accessibilityLabel).toBe('Foto de frente');
    expect(screen.getByTestId('imagen-perfil').props.accessibilityLabel).toBe('Foto de lado');
    for (const id of ['repetir-frente', 'repetir-perfil', 'agregar-nuca']) {
      expect(
        StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight,
      ).toBeGreaterThanOrEqual(48);
    }
  });

  it('cada foto tomada se anuncia al lector de pantalla', async () => {
    mockTomarFoto.mockResolvedValueOnce({ uri: FOTO_CAMARA });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    const senal = await screen.findByTestId('senal-foto-tomada');
    expect(senal.props.accessibilityLabel).toBe('Foto de frente tomada');
    expect(senal.props.accessibilityLiveRegion).toBe('assertive');
  });
});

describe('D-133: mientras la foto se recorta', () => {
  const RECORTADA = 'file:///cache/ImageManipulator/recortada.jpg';
  const PERFIL = 'file:///cache/Camera/perfil.jpg';
  let terminarRecorte: (uri: string) => Promise<void>;

  // El próximo recorte queda pendiente hasta que la prueba lo termine.
  const recorteEnEspera = () =>
    mockRecortar.mockImplementationOnce(
      () =>
        new Promise<FotoRecortada>((resolver) => {
          terminarRecorte = (uri) => act(async () => resolver({ uri, estado: null }));
        }),
    );

  it('frente y lado se recortan y la nuca no; entra la recortada', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: PERFIL })
      .mockResolvedValueOnce({ uri: 'file:///cache/Camera/nuca.jpg' });
    mockRecortar.mockImplementationOnce(() => Promise.resolve({ uri: RECORTADA, estado: null }));
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await agregarNucaConCamara();

    await screen.findByTestId('revision-nuca');
    expect(mockRecortar.mock.calls.map(([uri]) => uri)).toEqual([FOTO_CAMARA, PERFIL]);
    expect(screen.getByTestId('imagen-frente').props.source).toEqual([{ uri: RECORTADA }]);
  });

  it('no se puede tocar dos veces', async () => {
    recorteEnEspera();
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await waitFor(() => expect(screen.getByTestId('boton-capturar')).toBeDisabled());
    expect(screen.getByTestId('boton-galeria')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await fireEvent.press(screen.getByTestId('boton-galeria'));
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
    expect(mockGaleria).not.toHaveBeenCalled();

    await terminarRecorte(RECORTADA);
    expect(await screen.findByTestId('guia-perfil')).toBeTruthy();
  });

  it('RN-27: si se sale durante el recorte, el resultado se descarta y se borra', async () => {
    recorteEnEspera();
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await waitFor(() => expect(mockRecortar).toHaveBeenCalled());

    await fireEvent.press(screen.getByTestId('boton-cerrar-asesor'));
    await terminarRecorte(RECORTADA);

    expect(mockBorrados).toEqual([RECORTADA]);
    expect(screen.queryByTestId('guia-perfil')).toBeNull();
    expect(llamadasConsulta()).toHaveLength(0);
  });

  it('RN-27: al pasar a segundo plano se borra al momento lo anotado, sin esperar al recorte', async () => {
    const escuchas: ((estado: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, escucha) => {
      escuchas.push(escucha);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    mockRecortar.mockImplementationOnce((uri, intento) => {
      intento.current.push(uri);
      return new Promise<FotoRecortada>((resolver) => {
        terminarRecorte = (recortada) =>
          act(async () => resolver({ uri: recortada, estado: null }));
      });
    });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await waitFor(() => expect(mockRecortar).toHaveBeenCalled());

    await act(async () => escuchas.forEach((escucha) => escucha('background')));
    expect(mockBorrados).toEqual([FOTO_CAMARA]);

    await terminarRecorte(RECORTADA);
    expect(mockBorrados).toEqual([FOTO_CAMARA, RECORTADA]);
    expect(screen.queryByTestId('guia-perfil')).toBeNull();
  });

  it('en la revisión no se analiza mientras entra una foto de la galería', async () => {
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await revisarSinFotoDeLado();
    recorteEnEspera();
    await fireEvent.press(await screen.findByTestId('agregar-perfil'));
    await fireEvent.press(await screen.findByTestId('agregar-con-galeria'));

    await waitFor(() => expect(screen.getByTestId('boton-analizar-fotos')).toBeDisabled());
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));
    expect(llamadasConsulta()).toHaveLength(0);

    await terminarRecorte(RECORTADA);
    expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
    expect(screen.getByTestId('boton-analizar-fotos')).toBeEnabled();
  });

  it('D-133: una foto menor que 1024 px no se agranda al comprimir', async () => {
    const temporales: string[] = [];
    await comprimirFoto(FOTO_CAMARA, temporales);
    expect(mockRedimensionar).toHaveBeenCalledWith({ width: 768 });

    mockRedimensionar.mockClear();
    await comprimirFoto(FOTO_CAMARA, temporales, true, [{ ancho: 4000, calidad: 0.9 }]);
    expect(mockRedimensionar).not.toHaveBeenCalled();
  });
});

describe('D-136: cómo salió cada foto, en la revisión', () => {
  const FOTO_PERFIL = 'file:///cache/Camera/perfil.jpg';
  const TEXTOS: Record<EstadoFoto, string> = {
    bien: 'Se ve bien',
    caraCortada: 'Tu cara sale cortada',
    cabelloCortado: 'Tu cabello sale cortado',
    variasPersonas: 'Se ve más de una persona',
    sinRostro: 'No vemos bien tu cara',
  };
  const ESTADOS = Object.keys(TEXTOS) as EstadoFoto[];
  const conEstado = (estado: EstadoFoto | null) =>
    mockRecortar.mockImplementationOnce((uri) => Promise.resolve({ uri, estado }));

  // Toma frente y lado, cada una con su estado, y llega a la revisión.
  async function revisar(frente: EstadoFoto | null, lado: EstadoFoto | null) {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO_CAMARA })
      .mockResolvedValueOnce({ uri: FOTO_PERFIL });
    conEstado(frente);
    conEstado(lado);
    api({ status: 200, cuerpo: { datos: RESULTADO } });
    await renderConConsultas(<Asesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('revision-perfil');
  }

  it.each(ESTADOS)('de frente, «%s»: lo dice y no bloquea', async (estado) => {
    await revisar(estado, null);

    expect(screen.getByTestId('estado-frente')).toHaveTextContent(TEXTOS[estado]);
    const icono = estado === 'bien' ? 'icono-check' : 'icono-alerta';
    expect(
      within(screen.getByTestId('estado-frente')).getByTestId(icono, {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId('estado-perfil')).toBeNull();
    expect(screen.getByTestId('boton-analizar-fotos')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(llamadasConsulta()).toHaveLength(1));
  });

  it.each(ESTADOS.filter((estado) => estado !== 'sinRostro' && estado !== 'variasPersonas'))(
    'de lado, «%s»: lo dice y no bloquea',
    async (estado) => {
      await revisar(null, estado);

      expect(screen.getByTestId('estado-perfil')).toHaveTextContent(TEXTOS[estado]);
      expect(screen.queryByTestId('estado-frente')).toBeNull();
      expect(screen.getByTestId('boton-analizar-fotos')).toBeEnabled();
    },
  );

  it('de lado sin rostro detectado no dice nada', async () => {
    await revisar('bien', 'sinRostro');

    expect(screen.queryByTestId('estado-perfil')).toBeNull();
    expect(screen.queryByText('No vemos bien tu cara')).toBeNull();
    expect(screen.getByTestId('estado-frente')).toHaveTextContent('Se ve bien');
  });

  it('D-141: de lado con varios rostros no dice nada, y de frente sigue avisando', async () => {
    await revisar('variasPersonas', 'variasPersonas');

    expect(screen.queryByTestId('estado-perfil')).toBeNull();
    expect(screen.getByTestId('estado-frente')).toHaveTextContent('Se ve más de una persona');
    expect(screen.getByTestId('boton-analizar-fotos')).toBeEnabled();
  });

  it('repetir una foto actualiza su estado y deja el de las demás', async () => {
    await revisar('bien', 'caraCortada');
    mockTomarFoto.mockResolvedValueOnce({ uri: 'file:///cache/Camera/perfil-2.jpg' });
    conEstado('cabelloCortado');

    await fireEvent.press(screen.getByTestId('repetir-perfil'));
    await fireEvent.press(await screen.findByTestId('boton-capturar'));

    await screen.findByTestId('revision-perfil');
    expect(screen.getByTestId('estado-perfil')).toHaveTextContent('Tu cabello sale cortado');
    expect(screen.getByTestId('estado-frente')).toHaveTextContent('Se ve bien');
  });

  it('una foto de galería también trae su estado', async () => {
    await revisar('bien', 'bien');
    mockGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    conEstado('variasPersonas');

    await fireEvent.press(screen.getByTestId('repetir-frente'));
    await fireEvent.press(await screen.findByTestId('boton-galeria'));

    await waitFor(() =>
      expect(screen.getByTestId('estado-frente')).toHaveTextContent('Se ve más de una persona'),
    );
  });

  it('la nuca no lleva estado: dice para qué sirve; «Repetir» va en tinta', async () => {
    await revisar('bien', 'bien');
    mockTomarFoto.mockResolvedValueOnce({ uri: 'file:///cache/Camera/nuca.jpg' });
    await agregarNucaConCamara();

    await screen.findByTestId('revision-nuca');
    expect(screen.queryByTestId('estado-nuca')).toBeNull();
    expect(screen.getByTestId('ayuda-nuca')).toHaveTextContent('Ayuda a elegir el degradado');
    expect(within(screen.getByTestId('repetir-frente')).getByText('Repetir')).toHaveStyle({
      color: colores.claro.colorTinta,
    });
  });
});
