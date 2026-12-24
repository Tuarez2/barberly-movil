// D-129 (asesor.md, Fase 4; RN-27, RN-IA-B): el analisis se puede cancelar, tiene 45 s de limite en
// la app, ignora las respuestas que ya no valen y borra las fotos temporales en cada salida.
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState, BackHandler, StyleSheet } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { almacenSesion } from '@/api/almacen-sesion';
import { claveResultadoAsesor, claveResultadoAsesorApp } from '@/api/asesor';
import { textoDelFallo } from '@/asesor/error-analisis';
import type { DatosConsultaEstiloApp, PerfilUsuario } from '@/api/contrato';
import { AMBITO_ASESOR_APP, descartarFotoAsesor, fotoAsesor } from '@/asesor/foto-asesor';
import { LIMITE_ANALISIS_MS } from '@/asesor/intento-analisis';
import { PAUSA_RESULTADO_MS, RETENCION_RESULTADOS_MS } from '@/asesor/pantalla-asesor';
import { DURACION_PASO_MS, ESPERA_DETECCION_MS } from '@/asesor/pantalla-analizando';
import { puntosEnOvalo } from '@/asesor/puntos-rostro';

import PestanaAsesor from '../app/(cliente)/(pestanas)/asesor';
import AsesorDeBarberia from '../app/(cliente)/barberias/[id]/asesor';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockNavegar = jest.fn();
const mockBorrados: string[] = [];
const mockDetectar = jest.fn();
let mockReducir = false;
const mockAlmacen = new Map<string, string>();
let mockEnfocada = true;

const FOTO = 'file:///cache/Camera/selfie.jpg';
const COMPRIMIDA = 'file:///cache/ImageManipulator/comprimida.jpg';

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => mockEnfocada,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: jest.fn(),
    navigate: mockNavegar,
    dismissTo: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, salir: jest.fn() }),
}));
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetector: () => ({ detectFaces: () => [] }),
  createImageFaceDetector: () => ({ detectFaces: (uri: string) => mockDetectar(uri) }),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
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
    name = 'rostro.jpg';
    type = 'image/jpeg';
    exists = true;
    size = 900_000;
    constructor(uri: string) {
      this.uri = uri;
    }
    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff]));
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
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
  consentimientoIaEn: '2026-11-28T10:00:00.000Z',
  pruebasIaRestantes: 2,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
let mockPerfil: PerfilUsuario = PERFIL;

const RESULTADO: DatosConsultaEstiloApp = {
  consultaId: 'c1',
  rasgos: { formaRostro: 'Ovalado', tipoCabello: 'Ondulado', largoCabello: 'Medio', notas: null },
  sinCoincidencias: false,
  recomendaciones: [
    {
      estilo: { codigo: 'fade-bajo', nombre: 'Fade bajo', descripcion: 'Degradado bajo' },
      motivo: 'Equilibra tu rostro',
      indicacionBarbero: 'Degradado bajo en los lados.',
      semanasMantenimiento: 2,
      minutosPeinado: 3,
    },
  ],
  pruebasRestantes: 4,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  pruebateloDisponible: true,
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

// Cada envio queda pendiente hasta que la prueba responde. No rechaza al abortar: asi se comprueba
// que una respuesta que llega tarde tambien se ignora.
interface EnvioPendiente {
  senal: AbortSignal;
  responder: (status?: number, cuerpo?: unknown) => Promise<void>;
}
let envios: EnvioPendiente[] = [];
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function api() {
  fetchSimulado.mockImplementation((url, opciones) => {
    if (!url.endsWith('/asesor-estilo')) {
      return Promise.resolve(respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Urdesa' } }));
    }
    return new Promise<Response>((resolver) => {
      envios.push({
        senal: opciones.signal as AbortSignal,
        responder: async (status = 200, cuerpo = { datos: RESULTADO }) => {
          await act(async () => resolver(respuesta(status, cuerpo)));
        },
      });
    });
  });
}

type OyenteAtras = Parameters<typeof BackHandler.addEventListener>[1];
type OyenteEstado = (estado: string) => void;
let oyentesAtras: OyenteAtras[] = [];
let oyentesEstado: OyenteEstado[] = [];

const atrasDelTelefono = () =>
  act(async () => void oyentesAtras.at(-1)?.({ timeStamp: 0 } as Parameters<OyenteAtras>[0]));
const cambiarEstado = (estado: string) =>
  act(async () => [...oyentesEstado].forEach((oyente) => oyente(estado)));

const FLUJOS = [
  ['desde la pestaña', PestanaAsesor, claveResultadoAsesorApp, AMBITO_ASESOR_APP],
  ['desde una barbería', AsesorDeBarberia, claveResultadoAsesor('b1'), 'b1'],
] as const;

async function hastaLaRevision() {
  camara.tomarFoto.mockResolvedValueOnce({ uri: FOTO });
  await fireEvent.press(await screen.findByTestId('boton-capturar'));
  await screen.findByTestId('guia-perfil', { includeHiddenElements: true });
  await act(async () => camara.alSinAnalisis?.('front'));
  await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
}

async function analizar() {
  await hastaLaRevision();
  await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
  await waitFor(() => expect(envios).toHaveLength(1));
  return envios[0] as EnvioPendiente;
}

async function montar(Pantalla: () => React.JSX.Element) {
  const cliente = crearClienteConsultas();
  const vista = await renderConConsultas(<Pantalla />, cliente);
  const rerender = () =>
    vista.rerender(
      <QueryClientProvider client={cliente}>
        <Pantalla />
      </QueryClientProvider>,
    );
  return { cliente, vista, rerender };
}

beforeEach(async () => {
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  mockBorrados.length = 0;
  mockAlmacen.clear();
  mockEnfocada = true;
  mockReducir = false;
  mockPerfil = PERFIL;
  mockDetectar.mockReturnValue([]);
  envios = [];
  oyentesAtras = [];
  oyentesEstado = [];
  descartarFotoAsesor();
  await almacenSesion.limpiar();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_tipo, oyente) => {
    oyentesAtras.push(oyente);
    return { remove: () => void (oyentesAtras = oyentesAtras.filter((otro) => otro !== oyente)) };
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
    const escucha = oyente as OyenteEstado;
    oyentesEstado.push(escucha);
    return {
      remove: () => void (oyentesEstado = oyentesEstado.filter((otro) => otro !== escucha)),
    };
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  api();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each(FLUJOS)('D-129: cancelar el análisis %s', (_flujo, Pantalla, clave, ambito) => {
  // La respuesta llega despues de cancelar: no navega, no guarda la foto ni el resultado.
  async function comprobarIgnorada(envio: EnvioPendiente, cliente: QueryClient) {
    await envio.responder();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(fotoAsesor(ambito)).toBeNull();
    expect(cliente.getQueryData(clave)).toBeUndefined();
  }

  it('«atrás» aborta el envío, borra las fotos, vuelve a la cámara e ignora la respuesta', async () => {
    const { cliente } = await montar(Pantalla);
    const envio = await analizar();

    await atrasDelTelefono();

    expect(envio.senal.aborted).toBe(true);
    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO]));
    expect(await screen.findByTestId('guia-frente', { includeHiddenElements: true })).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockNavegar).not.toHaveBeenCalled();
    await comprobarIgnorada(envio, cliente);
    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO, COMPRIMIDA]));
  });

  it('perder el foco cancela, borra las fotos y no abre los resultados', async () => {
    const { cliente, rerender } = await montar(Pantalla);
    const envio = await analizar();

    mockEnfocada = false;
    await rerender();

    expect(envio.senal.aborted).toBe(true);
    expect(mockBorrados).toContain(FOTO);
    await comprobarIgnorada(envio, cliente);
  });

  it('a los 45 s aborta, muestra el error y la respuesta tardía se ignora', async () => {
    jest.useFakeTimers();
    const { cliente } = await montar(Pantalla);
    const envio = await analizar();

    await act(async () => void jest.advanceTimersByTime(LIMITE_ANALISIS_MS - 5_000));
    expect(envio.senal.aborted).toBe(false);
    await act(async () => void jest.advanceTimersByTime(5_000));

    expect(envio.senal.aborted).toBe(true);
    // La foto de frente se conserva para «Intentar de nuevo».
    expect(mockBorrados).not.toContain(FOTO);
    expect(screen.getByTestId('asesor-error-analisis')).toBeTruthy();
    await comprobarIgnorada(envio, cliente);
  });

  it('en segundo plano sigue: la respuesta dentro del plazo abre los resultados', async () => {
    await montar(Pantalla);
    const envio = await analizar();

    await cambiarEstado('background');
    expect(envio.senal.aborted).toBe(false);
    expect(mockBorrados).not.toContain(FOTO);
    await cambiarEstado('active');
    await envio.responder();

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    expect(mockBorrados).toEqual([COMPRIMIDA, FOTO]);
  });

  it('al volver de segundo plano pasados los 45 s del reloj, vence aunque no sonara el temporizador', async () => {
    const { cliente } = await montar(Pantalla);
    const envio = await analizar();

    const ahora = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(ahora + LIMITE_ANALISIS_MS);
    await cambiarEstado('active');

    expect(envio.senal.aborted).toBe(true);
    await comprobarIgnorada(envio, cliente);
  });
});

describe('D-129: cancelar antes de que salga el envío', () => {
  it('durante la renovación del token: no se envían las fotos', async () => {
    const carga = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 5 }));
    await almacenSesion.guardar({ tokenAcceso: `a.${carga}.b`, tokenRenovacion: 'r1' });
    let renovar: () => void = () => undefined;
    fetchSimulado.mockImplementation((url) => {
      if (url.endsWith('/autenticacion/renovar')) {
        return new Promise<Response>((resolver) => {
          renovar = () =>
            resolver(respuesta(200, { datos: { tokenAcceso: 'nuevo', tokenRenovacion: 'r2' } }));
        });
      }
      return Promise.resolve(respuesta(200, { datos: RESULTADO }));
    });
    await montar(PestanaAsesor);
    await hastaLaRevision();
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
    await waitFor(() =>
      expect(fetchSimulado.mock.calls.some(([url]) => url.endsWith('/renovar'))).toBe(true),
    );

    await atrasDelTelefono();
    await act(async () => renovar());

    expect(fetchSimulado.mock.calls.some(([url]) => url.endsWith('/asesor-estilo'))).toBe(false);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('dos toques seguidos en «Analizar» envían una sola vez', async () => {
    await montar(PestanaAsesor);
    await hastaLaRevision();
    const boton = await screen.findByTestId('boton-analizar-fotos');

    await act(async () => {
      void fireEvent.press(boton);
      void fireEvent.press(boton);
    });

    await waitFor(() => expect(envios).toHaveLength(1));
    // Se responde para no dejar la mutacion pendiente al terminar la prueba.
    await (envios[0] as EnvioPendiente).responder();
  });
});

const texto = () => screen.getByTestId('texto-demora').props.children as string;
const pasoHecho = (nombre: string) => screen.queryByLabelText(`${nombre}, listo`);
const avanzar = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

describe('D-129: la pantalla «Analizando tu estilo»', () => {
  it('muestra la foto de frente sin copia en disco y «Cancelar», sin menú ni X', async () => {
    await montar(PestanaAsesor);
    await analizar();

    const foto = screen.getByTestId('foto-analisis', { includeHiddenElements: true });
    expect(foto.props.source).toEqual(expect.arrayContaining([expect.anything()]));
    expect(JSON.stringify(foto.props.source)).toContain(FOTO);
    expect(screen.queryByTestId('boton-cerrar-asesor')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
  });

  it('el botón «Cancelar» hace lo mismo que «atrás»', async () => {
    await montar(AsesorDeBarberia);
    const envio = await analizar();

    await fireEvent.press(screen.getByTestId('boton-cancelar-analisis'));

    expect(envio.senal.aborted).toBe(true);
    expect(mockBorrados).toContain(FOTO);
    expect(await screen.findByTestId('guia-frente', { includeHiddenElements: true })).toBeTruthy();
    await envio.responder();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('cambia el texto a los 8 y 20 s, y el último paso no se marca antes de la respuesta', async () => {
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    await analizar();

    expect(texto()).toBe('Esto toma unos segundos.');
    await avanzar(DURACION_PASO_MS);
    expect(pasoHecho('Forma del rostro')).toBeTruthy();
    await avanzar(8_000 - DURACION_PASO_MS);
    expect(texto()).toBe('Estamos eligiendo tus cortes.');
    await avanzar(12_000);
    expect(texto()).toBe('Está tardando más de lo normal.');
    expect(pasoHecho('Tipo y largo del cabello')).toBeTruthy();
    expect(screen.getByLabelText('Estilos para ti, en curso')).toBeTruthy();
  });

  it('con la respuesta marca los tres pasos, ya no se puede cancelar y abre los resultados', async () => {
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    const envio = await analizar();

    await envio.responder();

    expect(pasoHecho('Estilos para ti')).toBeTruthy();
    expect(screen.getByTestId('boton-cancelar-analisis').props.accessibilityState.disabled).toBe(
      true,
    );
    await atrasDelTelefono();
    expect(envio.senal.aborted).toBe(false);
    expect(mockEmpujar).not.toHaveBeenCalled();

    await avanzar(PAUSA_RESULTADO_MS);
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/asesor/recomendaciones');
  });

  it('si pierde el foco durante la pausa, los resultados se abren al volver', async () => {
    jest.useFakeTimers();
    const { rerender } = await montar(PestanaAsesor);
    const envio = await analizar();
    await envio.responder();

    mockEnfocada = false;
    await rerender();
    await avanzar(PAUSA_RESULTADO_MS);
    expect(mockEmpujar).not.toHaveBeenCalled();

    mockEnfocada = true;
    await rerender();
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
  });

  it('en segundo plano durante la pausa borra la original sin esperar a abrir', async () => {
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    const envio = await analizar();
    await envio.responder();
    expect(mockBorrados).not.toContain(FOTO);

    await cambiarEstado('background');

    expect(mockBorrados).toContain(FOTO);
  });

  it('con movimiento reducido no hay pausa', async () => {
    mockReducir = true;
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    const envio = await analizar();

    await envio.responder();

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
  });
});

describe.each(FLUJOS)('D-129: al abrir los resultados %s', (_flujo, Pantalla) => {
  const sigueElAnalisis = () => {
    expect(screen.getByTestId('asesor-analizando')).toBeTruthy();
    // El último paso, marcado (su nombre cambia según el flujo).
    expect(screen.getByTestId('paso-analisis-2').props.accessibilityLabel).toMatch(/, listo$/);
    expect(screen.queryByTestId('camara-asesor')).toBeNull();
  };

  it.each([
    ['con animaciones', false],
    ['con movimiento reducido', true],
  ])('%s: la cámara no se monta y al volver aparece', async (_nombre, reducir) => {
    mockReducir = reducir;
    jest.useFakeTimers();
    const { rerender } = await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    if (!reducir) await avanzar(PAUSA_RESULTADO_MS);

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    sigueElAnalisis();
    expect(mockBorrados).toContain(FOTO);

    mockEnfocada = false;
    await rerender();
    sigueElAnalisis();

    mockEnfocada = true;
    await rerender();
    expect(screen.getByTestId('camara-asesor')).toBeTruthy();
    expect(screen.queryByTestId('asesor-analizando')).toBeNull();
  });

  it('ya tapada, se suelta pasado un segundo de perder el foco', async () => {
    jest.useFakeTimers();
    const { rerender } = await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    await avanzar(PAUSA_RESULTADO_MS);
    await avanzar(RETENCION_RESULTADOS_MS - 100);

    mockEnfocada = false;
    await rerender();
    await avanzar(RETENCION_RESULTADOS_MS - 100);
    sigueElAnalisis();
    await avanzar(100);

    expect(screen.queryByTestId('asesor-analizando')).toBeNull();
  });

  it('si la navegación no quita el foco, en 1 s vuelve a la cámara', async () => {
    jest.useFakeTimers();
    await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    await avanzar(PAUSA_RESULTADO_MS);

    await avanzar(RETENCION_RESULTADOS_MS - 1);
    sigueElAnalisis();
    await avanzar(1);

    expect(screen.getByTestId('camara-asesor')).toBeTruthy();
    expect(screen.queryByTestId('asesor-analizando')).toBeNull();
  });

  it('si la navegación falla, la pantalla no se queda atascada', async () => {
    jest.useFakeTimers();
    await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    mockEmpujar.mockImplementationOnce(() => {
      throw new Error('sin ruta');
    });

    // El error se atrapa dentro de `act`: si sale de él, React deja de aplicar los cambios.
    await act(async () => {
      expect(() => jest.advanceTimersByTime(PAUSA_RESULTADO_MS)).toThrow('sin ruta');
    });
    await avanzar(RETENCION_RESULTADOS_MS);

    expect(screen.getByTestId('camara-asesor')).toBeTruthy();
  });

  it('al pasar a segundo plano con los resultados abiertos se suelta sin esperar', async () => {
    jest.useFakeTimers();
    await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    await avanzar(PAUSA_RESULTADO_MS);

    await cambiarEstado('background');

    expect(screen.queryByTestId('asesor-analizando')).toBeNull();
  });

  it('si los resultados se abren al recuperar el foco, tampoco se monta la cámara', async () => {
    jest.useFakeTimers();
    const { rerender } = await montar(Pantalla);
    const envio = await analizar();
    await envio.responder();
    mockEnfocada = false;
    await rerender();
    await avanzar(PAUSA_RESULTADO_MS);
    await avanzar(RETENCION_RESULTADOS_MS * 3);
    sigueElAnalisis();
    expect(mockEmpujar).not.toHaveBeenCalled();

    mockEnfocada = true;
    await rerender();
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    sigueElAnalisis();
    // RN-27: la foto no se quedó pintada mientras esperaba sin foco.
    expect(screen.queryByTestId('foto-analisis', { includeHiddenElements: true })).toBeNull();

    mockEnfocada = false;
    await rerender();
    mockEnfocada = true;
    await rerender();
    expect(screen.getByTestId('camara-asesor')).toBeTruthy();
  });
});

// Ojos y nariz al centro de una foto de 768 × 1024, y una oreja que no se pinta.
const ROSTRO = {
  frameWidth: 768,
  frameHeight: 1024,
  landmarks: {
    LEFT_EYE: { x: 300, y: 400 },
    RIGHT_EYE: { x: 470, y: 400 },
    NOSE_BASE: { x: 384, y: 520 },
    LEFT_EAR: { x: 200, y: 450 },
  },
};

describe('D-129: puntos sobre el rostro', () => {
  async function pintarFoto() {
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    const envio = await analizar();
    await fireEvent(
      screen.getByTestId('foto-analisis', { includeHiddenElements: true }),
      'display',
    );
    return envio;
  }

  const puntos = () => screen.queryAllByTestId(/punto-rostro-/, { includeHiddenElements: true });

  it('detecta una sola vez, con el envío ya en camino, sobre la copia comprimida', async () => {
    mockDetectar.mockReturnValue([ROSTRO]);
    await pintarFoto();
    expect(envios).toHaveLength(1);
    expect(mockDetectar).not.toHaveBeenCalled();

    await avanzar(ESPERA_DETECCION_MS);
    await avanzar(10_000);

    expect(mockDetectar.mock.calls).toEqual([[COMPRIMIDA]]);
    expect(puntos()).toHaveLength(3);
  });

  it.each([
    ['sin rostro', () => []],
    ['con dos rostros', () => [ROSTRO, ROSTRO]],
    [
      'si la detección falla',
      () => {
        throw new Error('no se pudo');
      },
    ],
  ])('%s solo queda la línea', async (_caso, resultado) => {
    mockDetectar.mockImplementation(resultado);
    await pintarFoto();

    await avanzar(ESPERA_DETECCION_MS);

    expect(puntos()).toHaveLength(0);
    expect(screen.getByTestId('linea-analisis', { includeHiddenElements: true })).toBeTruthy();
  });

  it('si ya se canceló, no se detecta', async () => {
    await pintarFoto();

    await atrasDelTelefono();
    await avanzar(ESPERA_DETECCION_MS);

    expect(mockDetectar).not.toHaveBeenCalled();
  });

  it('convierte los puntos al recorte centrado y descarta los que quedan fuera del óvalo', () => {
    const rostro = {
      ancho: 100,
      alto: 100,
      puntos: [
        { x: 50, y: 50 },
        { x: 5, y: 5 },
      ],
    };
    // Vista de 100 × 200: la imagen se escala a 200 × 200 y sobran 50 a cada lado.
    expect(puntosEnOvalo(rostro, 100, 200)).toEqual([{ x: 50, y: 100 }]);
  });
});

const errorApi = (codigo: string, detalles?: unknown) => ({
  error: { codigo, mensaje: 'crudo', detalles },
});

describe('D-129: el error del análisis tiene salida', () => {
  const envioNumero = async (numero: number) => {
    await waitFor(() => expect(envios).toHaveLength(numero));
    return envios[numero - 1] as EnvioPendiente;
  };

  async function fallarCon(status: number, cuerpo: unknown, Pantalla = PestanaAsesor) {
    const montada = await montar(Pantalla);
    const envio = await analizar();
    await envio.responder(status, cuerpo);
    await screen.findByTestId('asesor-error-analisis');
    return montada;
  }

  it.each([
    [503, errorApi('IA_NO_DISPONIBLE'), 'El asesor no responde.'],
    [500, errorApi('INTERNO'), 'Algo salió mal.'],
    [502, null, 'Algo salió mal.'],
    [429, errorApi('DEMASIADAS_SOLICITUDES'), 'Un momento.'],
  ])('%s %j: «%s», con las fotos conservadas', async (status, cuerpo, titulo) => {
    await fallarCon(status, cuerpo);

    expect(screen.getByRole('header', { name: titulo })).toBeTruthy();
    expect(screen.queryByText('crudo')).toBeNull();
    expect(mockBorrados).not.toContain(FOTO);
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tomar otras fotos' })).toBeTruthy();
    expect(screen.getByTestId('boton-cerrar-asesor')).toBeTruthy();
  });

  it('a los 45 s muestra «Tardó demasiado.» y permite reintentar', async () => {
    jest.useFakeTimers();
    await montar(PestanaAsesor);
    await analizar();

    await avanzar(LIMITE_ANALISIS_MS);

    expect(screen.getByRole('header', { name: 'Tardó demasiado.' })).toBeTruthy();
    expect(mockBorrados).not.toContain(FOTO);
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    await envioNumero(2);
  });

  it('«Intentar de nuevo» reenvía la misma foto una sola vez y, al tener éxito, la borra', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    await fallarCon(503, errorApi('IA_NO_DISPONIBLE'));
    const boton = screen.getByTestId('boton-reintentar');

    await act(async () => {
      void fireEvent.press(boton);
      void fireEvent.press(boton);
    });
    const segundo = await envioNumero(2);
    expect(anexar).toHaveBeenCalledTimes(2);
    await segundo.responder();

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    expect(envios).toHaveLength(2);
    expect(mockBorrados).toEqual([COMPRIMIDA, COMPRIMIDA, FOTO]);
  });

  it.each([
    ['«Tomar otras fotos»', () => fireEvent.press(screen.getByTestId('boton-otras-fotos'))],
    ['la X', () => fireEvent.press(screen.getByTestId('boton-cerrar-asesor'))],
    ['el botón atrás', atrasDelTelefono],
  ])('%s borra las fotos', async (_salida, salir) => {
    await fallarCon(503, errorApi('IA_NO_DISPONIBLE'));

    await salir();

    expect(mockBorrados).toContain(FOTO);
    expect(screen.queryByTestId('asesor-error-analisis')).toBeNull();
  });

  it('perder el foco en la pantalla de error borra las fotos', async () => {
    const { rerender } = await fallarCon(503, errorApi('IA_NO_DISPONIBLE'));

    mockEnfocada = false;
    await rerender();

    expect(mockBorrados).toContain(FOTO);
    expect(screen.queryByTestId('asesor-error-analisis')).toBeNull();
  });

  it('en segundo plano borra las fotos y solo queda «Tomar otras fotos»', async () => {
    await fallarCon(503, errorApi('IA_NO_DISPONIBLE'));

    await cambiarEstado('background');

    expect(mockBorrados).toContain(FOTO);
    expect(screen.queryByTestId('boton-reintentar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tomar otras fotos' })).toBeTruthy();
  });

  it('con el tope de intentos borra las fotos y solo ofrece «Entendido», que sale', async () => {
    await fallarCon(
      429,
      errorApi('DEMASIADAS_SOLICITUDES', { renuevaEn: '2027-01-01T05:00:00.000Z' }),
      AsesorDeBarberia,
    );

    expect(screen.getByRole('header', { name: 'Muchos intentos seguidos.' })).toBeTruthy();
    expect(mockBorrados).toContain(FOTO);
    expect(screen.queryByTestId('boton-reintentar')).toBeNull();
    expect(screen.queryByTestId('boton-otras-fotos')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Entendido' }));
    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(envios).toHaveLength(1);
  });

  it('dice la hora de Ecuador y, si no es hoy, también el día', () => {
    const ahora = new Date('2026-12-23T19:00:00.000Z');
    const mensaje = (renuevaEn: string) =>
      textoDelFallo({ causa: 'tope', renuevaEn: new Date(renuevaEn) }, ahora).mensaje;

    expect(mensaje('2026-12-23T20:04:30.000Z')).toBe('Podrás volver a intentarlo a las 15:05.');
    expect(mensaje('2026-12-24T05:00:00.000Z')).toBe(
      'Podrás volver a intentarlo el jueves, 24 de diciembre, a las 00:00.',
    );
  });
});

describe('D-136: con foto de lado, el óvalo pasa a ella en el segundo paso', () => {
  const LADO = 'file:///cache/Camera/lado.jpg';
  const OCULTOS = { includeHiddenElements: true } as const;
  const fotoLado = () => screen.queryByTestId('foto-analisis-lado', OCULTOS);
  const capaLado = () => screen.getByTestId('capa-lado', OCULTOS);
  const puntos = () => screen.queryAllByTestId(/punto-rostro-/, OCULTOS);
  // El tipo publicado no declara el argumento ni el estilo que devuelve.
  const estiloAplicado = getAnimatedStyle as unknown as (vista: unknown) => { opacity?: number };
  const opacidadLado = () => estiloAplicado(capaLado()).opacity;
  const marca = (paso: number) =>
    screen.getByTestId(`paso-analisis-${paso}`).children[0] as unknown as {
      props: { style: object[] };
    };
  const borde = (paso: number) =>
    (StyleSheet.flatten(marca(paso).props.style) as { borderStyle?: string }).borderStyle;

  async function analizarConLado(Pantalla: () => React.JSX.Element = PestanaAsesor) {
    jest.useFakeTimers();
    mockDetectar.mockReturnValue([ROSTRO]);
    await montar(Pantalla);
    camara.tomarFoto.mockResolvedValueOnce({ uri: FOTO }).mockResolvedValueOnce({ uri: LADO });
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil', OCULTOS);
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));
    await waitFor(() => expect(envios).toHaveLength(1));
    await fireEvent(screen.getByTestId('foto-analisis', OCULTOS), 'display');
    await avanzar(ESPERA_DETECCION_MS);
    return envios[0] as EnvioPendiente;
  }

  it.each([
    ['desde la pestaña', PestanaAsesor],
    ['desde una barbería', AsesorDeBarberia],
  ] as const)(
    '%s: primero la de frente con puntos; después la de lado, sin ellos',
    async (_n, P) => {
      await analizarConLado(P);
      expect(JSON.stringify(fotoLado()?.props.source)).toContain(LADO);
      expect(opacidadLado()).toBe(0);
      expect(puntos()).toHaveLength(3);
      expect(screen.getByLabelText('Tu cabello y tu corte actual, pendiente')).toBeTruthy();
      expect(screen.queryByText('Tipo y largo del cabello')).toBeNull();

      await avanzar(DURACION_PASO_MS);
      await avanzar(600);

      expect(screen.getByLabelText('Tu cabello y tu corte actual, en curso')).toBeTruthy();
      expect(opacidadLado()).toBe(1);
      expect(puntos()).toHaveLength(0);
    },
  );

  it('con «reducir movimiento» cambia sin fundido', async () => {
    mockReducir = true;
    await analizarConLado();

    await avanzar(DURACION_PASO_MS);
    await avanzar(20);

    expect(opacidadLado()).toBe(1);
  });

  it('las dos fotos se borran como hasta ahora', async () => {
    const envio = await analizarConLado();

    await envio.responder();
    await avanzar(PAUSA_RESULTADO_MS);

    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO, LADO]));
  });

  it('el paso terminado deja el borde continuo', async () => {
    await analizarConLado();
    expect(borde(0)).toBe('dashed');
    expect(borde(1)).toBe('solid');

    await avanzar(DURACION_PASO_MS);

    expect(borde(0)).toBe('solid');
    expect(borde(1)).toBe('dashed');
  });

  it('sin foto de lado sigue la de frente y el paso de siempre', async () => {
    jest.useFakeTimers();
    mockDetectar.mockReturnValue([ROSTRO]);
    await montar(PestanaAsesor);
    await analizar();
    await fireEvent(screen.getByTestId('foto-analisis', OCULTOS), 'display');
    await avanzar(DURACION_PASO_MS);
    await avanzar(600);

    expect(fotoLado()).toBeNull();
    expect(puntos()).toHaveLength(3);
    expect(screen.getByLabelText('Tipo y largo del cabello, en curso')).toBeTruthy();
  });
});
