// T10.75, T10.207 a T10.209: escaneo guiado en la pantalla del asesor (D-103, D-127, IA-02, RN-27).
// La cámara y el detector se simulan publicando lecturas en el almacén; la lógica de captura, las
// guías y el botón son los reales.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';
import { AppState, processColor, StyleSheet } from 'react-native';

import { colores } from '@/tema/colores';

import { CIRCUNFERENCIA_ANILLO, desfaseDelAnillo } from '@/asesor/escaneo/disparador';
import { ajustarUmbral, restaurarUmbrales, SIGNO_YAW_IZQUIERDA } from '@/asesor/escaneo/logica';
import {
  limpiarLecturas,
  publicarBrillo,
  publicarExposicion,
  publicarRostros,
} from '@/asesor/escaneo/lecturas';
import type { PerfilUsuario } from '@/api/contrato';

import Asesor from '../app/(cliente)/barberias/[id]/asesor';
import { haptica } from '@/utilidades/haptica';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';
import { renderConConsultas } from './utilidades';

const mockTomarFoto = camara.tomarFoto;
const mockGaleria = jest.fn();
const mockBorrados: string[] = [];
// El botón de disparo real, del que se guardan la función y el avance del anillo.
let mockDisparar: () => void = () => undefined;
let mockProgreso: SharedValue<number> | null = null;
const FOTO = 'file:///cache/Camera/escaneo.jpg';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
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
jest.mock('@/asesor/escaneo/disparador', () => {
  const real = jest.requireActual<typeof import('@/asesor/escaneo/disparador')>(
    '@/asesor/escaneo/disparador',
  );
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    ...real,
    Disparador: (propiedades: Parameters<typeof real.Disparador>[0]) => {
      mockDisparar = propiedades.alPresionar;
      mockProgreso = propiedades.progreso;
      return React.createElement(real.Disparador, propiedades);
    },
  };
});
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...argumentos: unknown[]) => mockGaleria(...argumentos),
}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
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

const mockPerfil: PerfilUsuario = {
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

// Rostro centrado y de buen tamaño en un cuadro de 1000×1000.
const rostro = (yaw: number, narizX?: number, roll = 0) => ({
  ...(narizX === undefined ? {} : { narizX, narizY: 500 }),
  yawAngle: yaw,
  pitchAngle: 0,
  rollAngle: roll,
  bounds: { x: 375, y: 250, width: 250, height: 500 },
  frameWidth: 1000,
  frameHeight: 1000,
});

let relojDelta = 0;
let lecturas: ReturnType<typeof setInterval> | null = null;

// Mantiene vigentes las lecturas (el brillo caduca) mientras el escaneo evalúa cada 100 ms.
// El dibujo y las barritas están ocultos a la accesibilidad: se buscan incluyéndolos.
const OCULTOS = { includeHiddenElements: true } as const;

interface Caja {
  x: number;
  y: number;
  width: number;
  height: number;
}

function simular(opciones: {
  yaw: number | null;
  brillo: number | null;
  narizX?: number;
  roll?: number;
  caja?: Caja;
  // La frontal entrega el cuadro sin voltear y la vista lo muestra en espejo.
  espejo?: boolean;
}) {
  if (lecturas) clearInterval(lecturas);
  const publicar = () => {
    const ahora = Date.now();
    const cara =
      opciones.yaw === null ? null : rostro(opciones.yaw, opciones.narizX, opciones.roll);
    publicarRostros(
      cara
        ? [{ ...cara, ...(opciones.caja && { bounds: opciones.caja }), espejo: opciones.espejo }]
        : [],
      ahora,
    );
    publicarBrillo(opciones.brillo, ahora);
  };
  publicar();
  lecturas = setInterval(publicar, 200);
}

beforeEach(() => {
  mockReducir = false;
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  restaurarUmbrales();
  mockPerfil.pruebasIaRestantes = 4;
  mockProgreso = null;
  mockTomarFoto.mockResolvedValue({ uri: FOTO });
  mockBorrados.length = 0;
  limpiarLecturas();
  relojDelta = 0;
});

afterEach(() => {
  if (lecturas) clearInterval(lecturas);
  lecturas = null;
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
  limpiarLecturas();
});

const pausa = (milisegundos: number) =>
  act(async () => new Promise((resolver) => setTimeout(resolver, milisegundos)));

const indicacion = () => screen.getByTestId('escaneo-indicacion');
const apoyo = () => screen.getByTestId('linea-apoyo');
const boton = () => screen.getByTestId('boton-capturar');

async function esperarIndicacion(texto: string) {
  await waitFor(() => expect(indicacion()).toHaveTextContent(texto));
}

async function esperarFotos(cantidad: number) {
  await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(cantidad), { timeout: 4000 });
}

async function abrirCamara() {
  await renderConConsultas(<Asesor />);
  await screen.findByTestId('boton-capturar');
}

async function irADeLado(trasera = false) {
  await abrirCamara();
  if (trasera) {
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    await waitFor(() => expect(camara.renders.at(-1)).toMatchObject({ facing: 'back' }));
  }
  simular({ yaw: 0, brillo: 130 });
  await esperarFotos(1);
  await screen.findByText('Paso 2 de 2 · De lado');
}

// Trazo claro de la guía (encima de la sombra).
const ovalo = () =>
  within(screen.getByTestId('trazo-guia', OCULTOS)).getByTestId('ovalo-guia', OCULTOS);
// La misma forma en la capa de la sombra o en la del trazo claro.
const ovaloEn = (capa: 'sombra-guia' | 'trazo-guia') =>
  within(screen.getByTestId(capa, OCULTOS)).getByTestId('ovalo-guia', OCULTOS).props;
// Tramo casi nulo con punta redonda (1): puntos, no rayas.
const PUNTOS = [0.01, 1.9];
const tramos = (capa: 'sombra-guia' | 'trazo-guia') => ovaloEn(capa).strokeDasharray?.map(Number);
const colorDe = (token: string) => ({ type: 0, payload: processColor(token) });

// El reloj lo mueve la prueba a partir de ahora.
function moverReloj() {
  const inicio = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => inicio + relojDelta);
}

describe('D-127: estructura de la cámara', () => {
  it('encabezado con X, título, paso y dos barritas; sin insignia IA, sin tira y sin contador', async () => {
    await abrirCamara();

    expect(screen.getByTestId('boton-cerrar-asesor')).toBeTruthy();
    expect(screen.getByText('Asesor de estilo')).toBeTruthy();
    expect(screen.getByText('Paso 1 de 2 · De frente')).toBeTruthy();
    expect(screen.queryByText('Foto de perfil')).toBeNull();
    expect(screen.queryByText('IA')).toBeNull();
    expect(screen.queryByTestId('contador-simulaciones')).toBeNull();
    expect(screen.queryByTestId('tira-poses')).toBeNull();

    const barra = (paso: number) =>
      StyleSheet.flatten(screen.getByTestId(`barra-paso-${paso}`, OCULTOS).props.style);
    expect(barra(1).width).toBeGreaterThan(barra(2).width as number);
    expect(barra(1).backgroundColor).toBe(colores.oscuro.colorAcento);
    expect(barra(2).backgroundColor).toBe(colores.oscuro.colorBorde);
  });

  it('un solo botón blanco, sin botón rojo ni modo manual aparte', async () => {
    await abrirCamara();

    expect(boton()).toBeEnabled();
    expect(screen.queryByTestId('escaneo-automatico')).toBeNull();
    expect(screen.queryByTestId('boton-escaneo-manual')).toBeNull();
    expect(screen.queryByText(/manualmente/)).toBeNull();
    expect(
      StyleSheet.flatten(screen.getByTestId('disparador-centro').props.style).backgroundColor,
    ).toBe(colores.oscuro.colorTinta);
  });

  it('el escudo va pegado a su texto: «Tus fotos no se guardan»', async () => {
    await abrirCamara();
    const bloque = screen.getByTestId('fotos-no-se-guardan');
    expect(within(bloque).getByTestId('icono-escudo', OCULTOS)).toBeTruthy();
    expect(within(bloque).getByText('Tus fotos no se guardan')).toBeTruthy();
  });
});

describe('D-127: una sola guía fija por pose', () => {
  it('de frente: óvalo punteado; sin esquinas, diagonal ni flecha', async () => {
    await abrirCamara();

    expect(screen.getByTestId('guia-frente', OCULTOS)).toBeTruthy();
    expect(ovalo().props.strokeDasharray).toBeTruthy();
    expect(ovalo().props.stroke).toEqual(colorDe(colores.oscuro.colorTinta));
    // Debajo, una sombra oscura, punteada igual, para que se vea sobre fondos claros.
    expect(tramos('trazo-guia')).toEqual(PUNTOS);
    expect(tramos('sombra-guia')).toEqual(PUNTOS);
    expect(ovaloEn('trazo-guia').strokeLinecap).toBe(1);
    expect(Number(ovaloEn('sombra-guia').strokeWidth)).toBeCloseTo(1.6);
    for (const retirado of ['escaneo-esquinas', 'escaneo-diagonal', 'escaneo-flecha']) {
      expect(screen.queryByTestId(retirado, OCULTOS)).toBeNull();
    }
    expect(indicacion()).toHaveTextContent('Centra tu rostro en el óvalo');
    expect(apoyo()).toHaveTextContent('Sin gorra, que se vea todo tu cabello');
    expect(camara.renders.at(-1)).toMatchObject({ facing: 'front', escaneo: true });
  });

  it('se vuelve verde y continua cuando todo se cumple', async () => {
    ajustarUmbral('estableMs', 50);
    await abrirCamara();
    simular({ yaw: 15, brillo: 130 });
    await esperarIndicacion('Mira al frente');
    expect(ovalo().props.stroke).toEqual(colorDe(colores.oscuro.colorTinta));

    simular({ yaw: 0, brillo: 130 });
    await esperarIndicacion('Perfecto, no te muevas');
    expect(ovalo().props.stroke).toEqual(colorDe(colores.oscuro.colorExito));
    expect(ovalo().props.strokeDasharray).toBeFalsy();
    expect(ovaloEn('sombra-guia').strokeDasharray).toBeFalsy();
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('de lado con la trasera: la silueta empieza mirando a la izquierda y se voltea', async () => {
    await irADeLado(true);
    expect(screen.getByTestId('guia-perfil', OCULTOS)).toBeTruthy();
    expect(screen.getByTestId('silueta-mira-izquierda', OCULTOS)).toBeTruthy();

    // La nariz a la derecha de la cara: la silueta se voltea (tras varias lecturas seguidas).
    simular({ yaw: 20 * SIGNO_YAW_IZQUIERDA, brillo: 130, narizX: 560 });
    expect(await screen.findByTestId('silueta-mira-derecha', OCULTOS)).toBeTruthy();
    simular({ yaw: 20 * SIGNO_YAW_IZQUIERDA, brillo: 130, narizX: 440 });
    expect(await screen.findByTestId('silueta-mira-izquierda', OCULTOS)).toBeTruthy();
  });

  it('de lado en selfie: la silueta mira hacia la nariz, también vista en espejo', async () => {
    await irADeLado();
    expect(screen.getByTestId('silueta-mira-izquierda', OCULTOS)).toBeTruthy();

    // En el cuadro, la nariz a la izquierda de la cara; en espejo se ve a la derecha.
    simular({ yaw: 20, brillo: 130, narizX: 440, espejo: true });
    expect(await screen.findByTestId('silueta-mira-derecha', OCULTOS)).toBeTruthy();
    simular({ yaw: 20, brillo: 130, narizX: 560, espejo: true });
    expect(await screen.findByTestId('silueta-mira-izquierda', OCULTOS)).toBeTruthy();
  });

  it('la silueta sigue a la nariz también con la trasera', async () => {
    await irADeLado(true);
    simular({ yaw: 20 * SIGNO_YAW_IZQUIERDA, brillo: 130, narizX: 560 });
    expect(await screen.findByTestId('silueta-mira-derecha', OCULTOS)).toBeTruthy();
  });

  it('sin permiso de cámara no se dibuja ninguna guía ni instrucción', async () => {
    camara.permiso = { hasPermission: false, canRequestPermission: true };
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-permitir-camara')).toBeTruthy();
    expect(screen.queryByTestId('guia-frente', OCULTOS)).toBeNull();
    expect(screen.queryByTestId('escaneo-capa', OCULTOS)).toBeNull();
    expect(screen.queryByTestId('escaneo-indicacion')).toBeNull();
    expect(screen.queryByTestId('linea-apoyo')).toBeNull();
    expect(boton()).toBeDisabled();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
  });
});

describe('T10.75, D-127: captura automática', () => {
  it('rostro en el óvalo y con luz: dispara solo tras mantenerse y pasa a la de lado', async () => {
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });

    await esperarFotos(1);
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
    // Una sola foto por pose, aunque las lecturas sigan siendo buenas.
    await pausa(600);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
  });

  it('un rostro algo corrido pero dentro del óvalo también dispara', async () => {
    await abrirCamara();
    simular({ yaw: 0, brillo: 130, caja: { x: 425, y: 280, width: 250, height: 500 } });
    await esperarFotos(1);
  });

  it('pide acercarse, alejarse, centrarse o alejarse por el cabello, según lo que falte', async () => {
    await abrirCamara();
    for (const [caja, texto] of [
      [{ x: 450, y: 450, width: 100, height: 150 }, 'Acércate un poco'],
      [{ x: 325, y: 150, width: 350, height: 700 }, 'Aléjate un poco'],
      [{ x: 700, y: 250, width: 250, height: 500 }, 'Centra tu rostro en el óvalo'],
      [{ x: 375, y: 150, width: 250, height: 550 }, 'Aléjate un poco, que se vea tu cabello'],
    ] as const) {
      simular({ yaw: 0, brillo: 130, caja });
      await esperarIndicacion(texto);
    }
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('de frente no acepta una cara girada 15° ni inclinada 20°, y sí una de 9°', async () => {
    await abrirCamara();
    simular({ yaw: 15, brillo: 130 });
    await pausa(900);
    simular({ yaw: 0, brillo: 130, roll: -20 });
    await esperarIndicacion('Endereza la cabeza');
    await pausa(900);
    expect(mockTomarFoto).not.toHaveBeenCalled();
    simular({ yaw: 9, brillo: 130 });
    await esperarFotos(1);
  });

  it('con poca luz no dispara y, con el flash encendido, propone tocar el botón', async () => {
    await abrirCamara();
    simular({ yaw: 0, brillo: 20 });
    await esperarIndicacion('Busca más luz');
    expect(apoyo()).toHaveTextContent('Sin gorra, que se vea todo tu cabello');
    await pausa(1200);
    expect(mockTomarFoto).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-flash'));
    expect(apoyo()).toHaveTextContent('Toca el botón para tomarla con flash');
  });

  it('sin brillo medido, con el respaldo de ISO y exposición bajo, tampoco dispara', async () => {
    await abrirCamara();
    simular({ yaw: 0, brillo: null });
    publicarExposicion(3200, 0.08);

    await esperarIndicacion('Busca más luz');
    await pausa(1200);
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('de lado en selfie: pide girar un poco, 24° no basta, 61° es de más, 60° dispara y la nuca se toma tocando', async () => {
    await irADeLado();
    await esperarIndicacion('Gira un poco la cabeza, sin dejar de ver la pantalla');
    expect(apoyo()).toHaveTextContent('Vibrará cuando la foto esté lista');

    simular({ yaw: 24 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await esperarIndicacion('Gira un poco más');
    await pausa(900);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);

    simular({ yaw: 61 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await esperarIndicacion('Gira un poco menos');
    await pausa(900);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);

    simular({ yaw: 60 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await esperarFotos(2);
    expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('agregar-nuca'));
    await fireEvent.press(await screen.findByTestId('agregar-con-camara'));
    expect(await screen.findByText('Nuca')).toBeTruthy();
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
    expect(camara.renders.at(-1)).toMatchObject({ escaneo: false });
    await pausa(900);
    expect(mockTomarFoto).toHaveBeenCalledTimes(2);
  });

  it('de lado también vale girar hacia el otro lado', async () => {
    await irADeLado();
    simular({ yaw: -25 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await esperarFotos(2);
    expect(await screen.findByTestId('revision-perfil')).toBeTruthy();
  });

  it('de lado con la trasera: 34° no basta y 35° dispara, con sus textos', async () => {
    await irADeLado(true);
    await esperarIndicacion('Pídele que gire la cabeza de lado');
    expect(apoyo()).toHaveTextContent('Con esta foto verá cómo le quedaría el corte');

    simular({ yaw: 34, brillo: 130 });
    await esperarIndicacion('Pídele que gire un poco más');
    await pausa(900);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);

    simular({ yaw: -35, brillo: 130 });
    await esperarFotos(2);
  });

  it('de lado, la silueta está en las dos cámaras; al cambiar, cambian los textos y la cuenta empieza de cero', async () => {
    ajustarUmbral('selfieEstableMs', 100);
    await irADeLado();
    const silueta = () => screen.queryByTestId('silueta-mira-izquierda', OCULTOS);
    const ovaloDeLado = () =>
      within(screen.getByTestId('guia-perfil', OCULTOS)).queryAllByTestId('ovalo-guia', OCULTOS);
    expect(silueta()).toBeTruthy();
    expect(ovaloDeLado()).toHaveLength(0);
    simular({ yaw: 0, brillo: 130, caja: { x: 750, y: 250, width: 250, height: 500 } });
    await esperarIndicacion('Ubica tu rostro en la silueta, sin dejar de ver la pantalla');
    simular({ yaw: 25, brillo: 130 });
    await esperarIndicacion('Perfecto, no te muevas');

    simular({ yaw: 0, brillo: 130 });
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    expect(mockProgreso?.get()).toBe(0);
    expect(silueta()).toBeTruthy();
    expect(ovaloDeLado()).toHaveLength(0);
    await esperarIndicacion('Pídele que gire la cabeza de lado');
    expect(apoyo()).toHaveTextContent('Con esta foto verá cómo le quedaría el corte');

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    expect(silueta()).toBeTruthy();
    expect(ovaloDeLado()).toHaveLength(0);
    await esperarIndicacion('Gira un poco la cabeza, sin dejar de ver la pantalla');
  });

  it('en selfie de lado vibra suave al estar en posición y distinto con la foto, sin toques de más', async () => {
    const toque = jest.spyOn(haptica, 'toque').mockImplementation(() => undefined);
    const exito = jest.spyOn(haptica, 'exito').mockImplementation(() => undefined);
    await irADeLado();
    toque.mockClear();
    exito.mockClear();

    simular({ yaw: 25 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await esperarFotos(2);
    await screen.findByTestId('revision-perfil');

    expect(toque).toHaveBeenCalledTimes(1);
    expect(exito).toHaveBeenCalledTimes(1);
  });

  it('sin simulaciones, con la trasera la línea de apoyo de lado no promete una imagen', async () => {
    mockPerfil.pruebasIaRestantes = 0;
    await irADeLado(true);
    expect(apoyo()).toHaveTextContent('Así vemos los lados y la nuca');
  });
});

describe('D-127: botón único', () => {
  it('toma la foto al tocarlo aunque no se cumpla ninguna condición', async () => {
    await abrirCamara();
    await fireEvent.press(boton());

    await esperarFotos(1);
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
  });

  it('dos disparos a la vez (toque y automático) producen una sola foto', async () => {
    let entregar: (valor: { uri: string }) => void = () => undefined;
    mockTomarFoto.mockImplementation(
      () =>
        new Promise((resolver) => {
          entregar = resolver;
        }),
    );
    await abrirCamara();

    // Sin esperar un render entre uno y otro: lo frena el bloqueo por referencia.
    await act(async () => {
      mockDisparar();
      mockDisparar();
    });
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
    await act(async () => entregar({ uri: FOTO }));
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
    expect(mockBorrados).toEqual([]);
  });

  it('mientras la automática está en camino, ni el toque ni las lecturas toman otra', async () => {
    mockTomarFoto.mockImplementation(() => new Promise(() => undefined));
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });
    await esperarFotos(1);

    expect(boton()).toBeDisabled();
    await act(async () => mockDisparar());
    await pausa(900);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
  });

  it('el anillo avanza sin volver a renderizar la cámara y vuelve a cero si algo falta', async () => {
    ajustarUmbral('estableMs', 50);
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });
    await esperarIndicacion('Perfecto, no te muevas');
    const renders = camara.renders.length;
    const antes = mockProgreso?.get() ?? 0;

    await pausa(900);
    expect(mockProgreso?.get()).toBeGreaterThan(antes);
    expect(camara.renders).toHaveLength(renders);
    expect(screen.getByTestId('anillo-disparador', OCULTOS)).toBeTruthy();

    simular({ yaw: 15, brillo: 130 });
    await esperarIndicacion('Mira al frente');
    await waitFor(() => expect(mockProgreso?.get()).toBe(0));
  });

  it('con «reducir movimiento» el anillo avanza por pasos, sin animar', async () => {
    mockReducir = true;
    ajustarUmbral('estableMs', 50);
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });
    await esperarIndicacion('Perfecto, no te muevas');

    await waitFor(() => expect(mockProgreso?.get()).toBeGreaterThan(0), { timeout: 3000 });
    expect([0.25, 0.5, 0.75]).toContain(mockProgreso?.get());
  });

  it('el anillo se pinta según el avance', () => {
    expect(desfaseDelAnillo(0)).toBeCloseTo(CIRCUNFERENCIA_ANILLO, 5);
    expect(desfaseDelAnillo(0.5)).toBeCloseTo(CIRCUNFERENCIA_ANILLO / 2, 5);
    expect(desfaseDelAnillo(1)).toBe(0);
    expect(desfaseDelAnillo(2)).toBe(0);
  });

  it('si la foto automática falla avisa y el escaneo vuelve a empezar la pose', async () => {
    mockTomarFoto.mockRejectedValueOnce(new Error('falló la cámara')).mockResolvedValue({
      uri: FOTO,
    });
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });

    expect(await screen.findByTestId('aviso-asesor', {}, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
  });

  it('una foto que no trae archivo vuelve a empezar la pose y no se queda en «Perfecto»', async () => {
    mockTomarFoto.mockResolvedValueOnce(null).mockResolvedValue({ uri: FOTO });
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });

    expect(await screen.findByTestId('aviso-asesor', {}, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
  });

  it('RN-27: una foto que llega tras pasar la app a segundo plano se borra y el escaneo sigue', async () => {
    let entregar: (valor: { uri: string }) => void = () => undefined;
    mockTomarFoto
      .mockImplementationOnce(
        () =>
          new Promise((resolver) => {
            entregar = resolver;
          }),
      )
      .mockResolvedValue({ uri: 'file:///cache/Camera/segunda.jpg' });
    let alCambiarEstado: ((estado: string) => void) | null = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      alCambiarEstado = oyente as (estado: string) => void;
      return { remove: () => undefined };
    });
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });
    await esperarFotos(1);

    // El intento se descarta mientras la foto sigue en camino.
    await act(async () => alCambiarEstado?.('background'));
    await act(async () => entregar({ uri: FOTO }));

    expect(mockBorrados).toContain(FOTO);
    // La guía no queda bloqueada: con lecturas buenas toma otra foto y avanza.
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
  });

  it('cámara sin análisis: guía fija sin escaneo, el botón toma la foto y se puede revisar', async () => {
    await abrirCamara();
    // La cámara agotó los niveles con análisis (frontal de gama baja).
    await act(async () => camara.alSinAnalisis?.('front'));

    expect(screen.queryByTestId('escaneo-capa', OCULTOS)).toBeNull();
    expect(screen.getByTestId('guia-frente', OCULTOS)).toBeTruthy();
    expect(camara.renders.at(-1)).toMatchObject({ escaneo: false });
    expect(apoyo()).toHaveTextContent('Toca el botón para tomar la foto');
    expect(apoyo().props.accessibilityLabel).toMatch(/no admite el escaneo automático/);

    await fireEvent.press(boton());
    await esperarFotos(1);
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
    // De lado sigue sin escaneo y ofrece revisar desde el inicio.
    expect(screen.queryByTestId('escaneo-capa', OCULTOS)).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-ir-a-revision'));
    expect(await screen.findByTestId('agregar-perfil')).toBeTruthy();
  });

  it('«Revisar mis fotos» espera mientras hay una foto en camino', async () => {
    mockTomarFoto
      .mockResolvedValueOnce({ uri: FOTO })
      .mockReturnValue(new Promise(() => undefined));
    await abrirCamara();
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(boton());
    await screen.findByText('Paso 2 de 2 · De lado');
    await fireEvent.press(boton());

    expect(screen.getByTestId('boton-ir-a-revision')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('boton-ir-a-revision'));
    expect(screen.queryByTestId('revision-frente')).toBeNull();
  });

  it('sin conexión se toman y eligen fotos igual, sin aviso en la cámara', async () => {
    mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///galeria/a.jpg' }] });
    onlineManager.setOnline(false);
    await abrirCamara();

    expect(boton()).toBeEnabled();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
    expect(screen.queryByText(/Sin conexión/)).toBeNull();
    await fireEvent.press(boton());
    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-galeria'));
    // La revisión avisa y no deja analizar.
    expect(await screen.findByTestId('boton-analizar-fotos')).toBeDisabled();
  });
});

describe('T10.80: cámara trasera y señales', () => {
  it('las instrucciones van a quien sostiene el teléfono y el escaneo sigue', async () => {
    await abrirCamara();
    simular({ yaw: 20, brillo: 130 });
    await esperarIndicacion('Mira al frente');

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));

    expect(camara.renders.at(-1)).toMatchObject({ facing: 'back', escaneo: true });
    await esperarIndicacion('Pídele que mire al frente');
    expect(apoyo()).toHaveTextContent('Sin gorra, que se vea todo su cabello');
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('dispara sola, con háptica y señal visible, y pide el giro a quien sostiene el teléfono', async () => {
    const exito = jest.spyOn(haptica, 'exito').mockImplementation(() => undefined);
    await irADeLado(true);

    expect(exito).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Foto tomada')).toBeTruthy();
    await esperarIndicacion('Pídele que gire la cabeza de lado');
    expect(apoyo()).toHaveTextContent('Con esta foto verá cómo le quedaría el corte');
    await waitFor(() => expect(screen.queryByTestId('senal-foto-tomada')).toBeNull(), {
      timeout: 3000,
    });
  });

  it('sin análisis en la frontal, la trasera todavía intenta el escaneo', async () => {
    await abrirCamara();
    await act(async () => camara.alSinAnalisis?.('front'));
    expect(screen.queryByTestId('escaneo-capa', OCULTOS)).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));

    expect(await screen.findByTestId('escaneo-capa', OCULTOS)).toBeTruthy();
    expect(camara.renders.at(-1)).toMatchObject({ facing: 'back', escaneo: true });
  });

  it('la galería funciona durante el escaneo y la foto elegida avanza la pose', async () => {
    mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///galeria/a.jpg' }] });
    await abrirCamara();

    await fireEvent.press(screen.getByTestId('boton-galeria'));

    expect(await screen.findByText('Paso 2 de 2 · De lado')).toBeTruthy();
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('RN-27: la lectura del escaneo son solo números', async () => {
    await abrirCamara();
    simular({ yaw: 0, brillo: 130 });
    await esperarFotos(1);
    const { leerLecturas } = require('@/asesor/escaneo/lecturas');
    for (const valor of Object.values(leerLecturas())) {
      expect(valor === null || ['number', 'string', 'boolean'].includes(typeof valor)).toBe(true);
    }
  });

  it('el mensaje se anuncia al lector de pantalla como región en vivo', async () => {
    await abrirCamara();
    const anuncio = await screen.findByTestId('escaneo-anuncio', OCULTOS);
    expect(anuncio.props.accessibilityLiveRegion).toBe('polite');
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-anuncio', OCULTOS)).toHaveTextContent(
        'Centra tu rostro en el óvalo',
      ),
    );
  });
});

describe('T10.83: etapa de cámara fija, sin desplazamiento', () => {
  it('no usa ScrollView y la vista previa ocupa el espacio libre con su proporción', async () => {
    await abrirCamara();
    expect(JSON.stringify(screen.toJSON())).not.toContain('RCTScrollView');
    expect(screen.getByTestId('cuerpo-camara')).toBeTruthy();
    const medir = (height: number) =>
      act(async () => {
        screen.getByTestId('espacio-camara').props.onLayout({
          nativeEvent: { layout: { x: 0, y: 0, width: 312, height } },
        });
      });
    const vista = () => StyleSheet.flatten(screen.getByTestId('vista-camara').props.style);
    // La vista (0,7) se encoge por el ancho: 280×400; más baja, conserva la proporción.
    await medir(400);
    expect(vista().height).toBe(400);
    expect(vista().width).toBeCloseTo(280, 5);
    await medir(200);
    expect(vista().height).toBe(200);
    expect(vista().width).toBeCloseTo(140, 5);
  });

  it('un aviso importante se lee completo en una hoja inferior, fuera de la zona fija', async () => {
    mockTomarFoto.mockRejectedValueOnce(new Error('falló la cámara'));
    await abrirCamara();
    await fireEvent.press(boton());
    const aviso = await screen.findByTestId('aviso-asesor', {}, { timeout: 4000 });
    expect(within(screen.getByTestId('hoja-aviso-asesor')).getByTestId('aviso-asesor')).toBe(aviso);
    expect(within(screen.getByTestId('espacio-camara')).queryByTestId('aviso-asesor')).toBeNull();
    expect(within(screen.getByTestId('acciones-asesor')).queryByTestId('aviso-asesor')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-entendido-aviso'));
    await waitFor(() => expect(screen.queryByTestId('aviso-asesor')).toBeNull());
  });
});

describe('D-127: «Revisar mis fotos» solo en la foto de lado', () => {
  it('de frente, a los 10 s la línea de apoyo no cambia', async () => {
    await abrirCamara();
    moverReloj();
    simular({ yaw: null, brillo: 130 });
    relojDelta = 10_500;
    await pausa(600);

    expect(screen.queryByTestId('boton-ir-a-revision')).toBeNull();
    expect(apoyo()).toHaveTextContent('Sin gorra, que se vea todo tu cabello');
  });

  it('de lado sale a los 10 s en lugar de la línea de apoyo, sin mover los controles', async () => {
    await irADeLado();
    moverReloj();
    simular({ yaw: null, brillo: 130 });
    await pausa(500);
    expect(screen.queryByTestId('boton-ir-a-revision')).toBeNull();
    const alto = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).height;
    const antes = [alto('zona-mensaje'), alto('zona-apoyo')];

    relojDelta = 10_500;
    const revisar = await screen.findByTestId('boton-ir-a-revision', {}, { timeout: 3000 });
    expect(revisar).toHaveTextContent('Revisar mis fotos');
    expect(
      within(screen.getByTestId('zona-apoyo')).getByTestId('boton-ir-a-revision'),
    ).toBeTruthy();
    expect(screen.queryByTestId('linea-apoyo')).toBeNull();
    expect([alto('zona-mensaje'), alto('zona-apoyo')]).toEqual(antes);

    await fireEvent.press(revisar);
    expect(await screen.findByTestId('revision-frente')).toBeTruthy();
    expect(screen.getByTestId('agregar-perfil')).toBeTruthy();
  });
});
