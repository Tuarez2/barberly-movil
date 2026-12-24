// T10.283: instrucciones de las fotos (D-136, RN-27): solas la primera vez y desde el «?» de la
// cámara. La marca de vista es la real, sobre un expo-secure-store simulado.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState, type AppStateStatus, BackHandler, processColor } from 'react-native';

import type { PerfilUsuario } from '@/api/contrato';
import { ajustarUmbral, restaurarUmbrales } from '@/asesor/escaneo/logica';
import { limpiarLecturas, publicarBrillo, publicarRostros } from '@/asesor/escaneo/lecturas';
import { TRAZOS_CABEZA } from '@/asesor/dibujo-cabeza';
import { altoDeDibujo, GIRO_DURACION_MS, GIRO_ESPERA_MS } from '@/asesor/instrucciones-fotos';
import { colores } from '@/tema/colores';

import Asesor from '../app/(cliente)/barberias/[id]/asesor';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';
import { renderConConsultas } from './utilidades';

jest.unmock('@/asesor/guia-fotos');

const mockGuardado = new Map<string, string>();
const mockEscribir = jest.fn(async (clave: string, valor: string) => {
  mockGuardado.set(clave, valor);
});
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (clave: string) => mockGuardado.get(clave) ?? null,
  setItemAsync: (clave: string, valor: string) => mockEscribir(clave, valor),
  deleteItemAsync: async (clave: string) => void mockGuardado.delete(clave),
}));
const mockVolver = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: jest.fn(),
    back: mockVolver,
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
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
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
const mockBorrados: string[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    uri: string;
    exists = true;
    constructor(uri: string) {
      this.uri = uri;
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
  pruebasIaRestantes: 4,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
let mockPerfil: PerfilUsuario = PERFIL;
// Una cuenta distinta en cada prueba: la marca también vive en memoria.
let cuenta = 0;

const OCULTOS = { includeHiddenElements: true } as const;
const clave = () => `barberly.guiaFotosVista.${mockPerfil.id}`;
const tarjeta = () => screen.queryByTestId('instrucciones-fotos');
const camaraMontada = () => screen.queryByTestId('camara-asesor');

type OyenteAtras = Parameters<typeof BackHandler.addEventListener>[1];
let oyentes: OyenteAtras[] = [];
const atrasDelTelefono = () =>
  act(async () => void oyentes.at(-1)?.({ timeStamp: 0 } as Parameters<OyenteAtras>[0]));

const pausa = (milisegundos: number) =>
  act(async () => new Promise((resolver) => setTimeout(resolver, milisegundos)));

let lecturas: ReturnType<typeof setInterval> | null = null;
// Una cara de frente, centrada, quieta y con luz: la cámara dispararía sola.
function caraLista() {
  const publicar = () => {
    const ahora = Date.now();
    publicarRostros(
      [
        {
          yawAngle: 0,
          pitchAngle: 0,
          rollAngle: 0,
          bounds: { x: 375, y: 250, width: 250, height: 500 },
          frameWidth: 1000,
          frameHeight: 1000,
        },
      ],
      ahora,
    );
    publicarBrillo(130, ahora);
  };
  publicar();
  lecturas = setInterval(publicar, 200);
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  restaurarUmbrales();
  limpiarLecturas();
  mockGuardado.clear();
  mockBorrados.length = 0;
  mockReducir = false;
  cuenta += 1;
  mockPerfil = { ...PERFIL, id: `u${cuenta}` };
  camara.tomarFoto.mockResolvedValue({ uri: 'file:///cache/Camera/foto.jpg' });
  oyentes = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_tipo, oyente) => {
    oyentes.push(oyente);
    return {
      remove: () => {
        oyentes = oyentes.filter((otro) => otro !== oyente);
      },
    };
  });
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos: { id: 'b1', nombre: 'Barbería Urdesa' } }),
  }) as unknown as typeof fetch;
});

afterEach(() => {
  if (lecturas) clearInterval(lecturas);
  lecturas = null;
  jest.restoreAllMocks();
  limpiarLecturas();
});

describe('D-136: instrucciones la primera vez', () => {
  it('quien ya había aceptado la IA las ve antes de la cámara, y «Entendido» la abre', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('instrucciones-fotos');

    expect(camaraMontada()).toBeNull();
    expect(screen.getByRole('header', { name: 'Así salen mejor tus fotos' })).toBeTruthy();
    expect(screen.getByText('Mira a la cámara, con todo tu cabello dentro del óvalo')).toBeTruthy();
    expect(screen.getByText('Gira solo un poco: debes seguir viendo la pantalla')).toBeTruthy();
    expect(screen.getByText('Buena luz, sin gorra y solo tú en la foto')).toBeTruthy();
    // Con las mismas guías de la cámara: óvalo de frente y silueta de lado.
    const frente = within(screen.getByTestId('dibujo-frente', OCULTOS));
    expect(frente.getAllByTestId('ovalo-guia', OCULTOS)).toHaveLength(2);
    const lado = within(screen.getByTestId('dibujo-lado', OCULTOS));
    expect(lado.getByTestId('silueta-mira-izquierda', OCULTOS)).toBeTruthy();
    expect(lado.queryByTestId('ovalo-guia', OCULTOS)).toBeNull();
    // Sin subtítulo ni «?»: solo el título y la X.
    expect(screen.queryByTestId('nombre-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-ayuda-fotos')).toBeNull();
    expect(mockEscribir).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-entendido-instrucciones'));

    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    expect(tarjeta()).toBeNull();
    // Solo se guarda que ya se vio.
    expect(mockEscribir.mock.calls).toEqual([[clave(), '1']]);
  });

  it('la segunda vez la cámara se abre directa', async () => {
    mockGuardado.set(clave(), '1');
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('camara-asesor')).toBeTruthy();
    expect(tarjeta()).toBeNull();
  });

  it('otra cuenta del mismo teléfono las ve', async () => {
    mockGuardado.set('barberly.guiaFotosVista.otra-cuenta', '1');
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('instrucciones-fotos')).toBeTruthy();
    expect(camaraMontada()).toBeNull();
  });

  it('salen al aceptar la IA, no antes', async () => {
    mockPerfil = { ...mockPerfil, consentimientoIaEn: null };
    const vista = await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('casilla-consentimiento')).toBeTruthy();
    expect(tarjeta()).toBeNull();
    await vista.unmount();

    mockPerfil = { ...mockPerfil, consentimientoIaEn: '2026-12-23T10:00:00.000Z' };
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('instrucciones-fotos')).toBeTruthy();
  });

  it.each([
    ['el botón atrás de Android', atrasDelTelefono],
    ['la X', () => fireEvent.press(screen.getByTestId('boton-cerrar-asesor'))],
  ] as const)('%s sale del asesor y no cuenta como vista', async (_nombre, salir) => {
    const vista = await renderConConsultas(<Asesor />);
    await screen.findByTestId('instrucciones-fotos');

    await salir();

    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(mockEscribir).not.toHaveBeenCalled();
    await vista.unmount();
    await renderConConsultas(<Asesor />);
    expect(await screen.findByTestId('instrucciones-fotos')).toBeTruthy();
  });

  it('a 360 × 640 los dibujos se encogen; en pantallas altas tienen tope', () => {
    expect(altoDeDibujo(640)).toBe(128);
    expect(altoDeDibujo(400)).toBe(112);
    expect(altoDeDibujo(1200)).toBe(190);
  });
});

describe('D-136: el «?» de la cámara', () => {
  async function abrirCamara() {
    mockGuardado.set(clave(), '1');
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('camara-asesor');
  }
  const ayuda = () => screen.getByTestId('boton-ayuda-fotos');

  it('mide 44 y dice para qué sirve', async () => {
    await abrirCamara();
    expect(screen.getByRole('button', { name: 'Ver cómo tomar las fotos' })).toBeTruthy();
    const estilo = Object.assign({}, ...[ayuda().props.style].flat());
    expect(estilo).toMatchObject({ width: 44, height: 44 });
  });

  it('pausa la captura mientras está abierta y al cerrar empieza de cero', async () => {
    ajustarUmbral('estableMs', 6);
    await abrirCamara();
    caraLista();
    await fireEvent.press(ayuda());

    expect(tarjeta()).toBeTruthy();
    // La cámara sigue montada debajo.
    expect(camaraMontada()).toBeTruthy();
    await pausa(1800);
    expect(camara.tomarFoto).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-cerrar-instrucciones'));
    expect(tarjeta()).toBeNull();
    await pausa(400);
    expect(camara.tomarFoto).not.toHaveBeenCalled();
    await waitFor(() => expect(camara.tomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
  });

  it('RN-27: abierta en el paso de lado, pasar a segundo plano borra la foto de frente', async () => {
    const escuchas: ((estado: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, escucha) => {
      escuchas.push(escucha);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    await abrirCamara();
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil', OCULTOS);
    await fireEvent.press(ayuda());
    expect(mockBorrados).toEqual([]);

    await act(async () => escuchas.forEach((escucha) => escucha('background')));

    expect(mockBorrados).toEqual(['file:///cache/Camera/foto.jpg']);
  });

  it('usa el tema de la app, no el oscuro de la cámara', async () => {
    await abrirCamara();
    await fireEvent.press(ayuda());

    expect(screen.getByTestId('titulo-instrucciones')).toHaveStyle({
      color: colores.claro.colorTinta,
    });
  });

  it('«atrás» solo cierra la tarjeta y vuelve a la cámara', async () => {
    await abrirCamara();
    await fireEvent.press(ayuda());

    await fireEvent(screen.getByTestId('modal-instrucciones'), 'requestClose');

    expect(tarjeta()).toBeNull();
    expect(camaraMontada()).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockEscribir).not.toHaveBeenCalled();
  });
});

describe('D-136: el dibujo de lado', () => {
  const trazo = (nombre: string) => TRAZOS_CABEZA.find((otro) => otro.nombre === nombre)!;
  const enDibujo = (testID: string) =>
    within(screen.getByTestId('dibujo-lado', OCULTOS)).getByTestId(testID, OCULTOS);
  // El trazo claro de la silueta del dibujo (encima de la sombra).
  const silueta = () => {
    const trazoClaro = within(enDibujo('silueta-mira-izquierda')).getByTestId(
      'trazo-guia',
      OCULTOS,
    );
    return trazoClaro.children[0] as unknown as {
      props: { stroke: unknown; strokeDasharray?: unknown };
    };
  };
  const verde = { type: 0, payload: processColor(colores.claro.colorExito) };
  const detenerse = () => pausa(GIRO_ESPERA_MS + GIRO_DURACION_MS + 200);

  it('cada trazo de frente y de lado tiene las mismas órdenes, para poder girar', () => {
    const ordenes = (d: string) => d.split(' ').map((f) => (Number.isNaN(Number(f)) ? f : '·'));
    for (const uno of TRAZOS_CABEZA) expect(ordenes(uno.lado)).toEqual(ordenes(uno.frente));
  });

  it('empieza de frente y, al detenerse a medio lado, la guía se pone verde', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('instrucciones-fotos');

    expect(enDibujo('cabeza-nariz').props.d).toBe(trazo('nariz').frente);
    expect(enDibujo('cabeza-oreja-lejana').props.opacity).toBe(1);
    expect(silueta().props.stroke).not.toEqual(verde);

    await detenerse();

    expect(silueta().props.stroke).toEqual(verde);
    expect(silueta().props.strokeDasharray).toBeFalsy();
  });

  it('con «reducir movimiento» sale quieto a medio lado', async () => {
    mockReducir = true;
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('instrucciones-fotos');

    expect(enDibujo('cabeza-nariz').props.d).toBe(trazo('nariz').lado);
    expect(enDibujo('cabeza-contorno').props.d).toBe(trazo('contorno').lado);
    expect(enDibujo('cabeza-oreja-lejana').props.opacity).toBe(0);
    expect(silueta().props.stroke).toEqual(verde);
  });

  it('se anima cada vez que se abre', async () => {
    mockGuardado.set(clave(), '1');
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('camara-asesor');

    for (let vez = 0; vez < 2; vez += 1) {
      await fireEvent.press(screen.getByTestId('boton-ayuda-fotos'));
      expect(enDibujo('cabeza-nariz').props.d).toBe(trazo('nariz').frente);
      expect(silueta().props.stroke).not.toEqual(verde);
      await detenerse();
      expect(silueta().props.stroke).toEqual(verde);
      await fireEvent.press(screen.getByTestId('boton-cerrar-instrucciones'));
    }
  }, 15_000);
});
