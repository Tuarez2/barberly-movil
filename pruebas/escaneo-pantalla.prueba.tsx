// T10.75: escaneo guiado en la pantalla del asesor (D-103, IA-02, RN-27). La cámara y el detector
// se simulan publicando lecturas en el almacén; la lógica de captura y la guía son las reales.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState } from 'react-native';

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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil }),
}));
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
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
const rostro = (yaw: number) => ({
  yawAngle: yaw,
  pitchAngle: 0,
  rollAngle: 0,
  bounds: { x: 375, y: 250, width: 250, height: 500 },
  frameWidth: 1000,
  frameHeight: 1000,
});

let relojDelta = 0;
let lecturas: ReturnType<typeof setInterval> | null = null;

// Mantiene vigentes las lecturas (el brillo caduca) mientras el escaneo evalúa cada 100 ms.
// La flecha es decorativa (oculta a la accesibilidad): se busca incluyendo los elementos ocultos.
const OCULTOS = { includeHiddenElements: true } as const;

function simular(opciones: { yaw: number | null; brillo: number | null }) {
  if (lecturas) clearInterval(lecturas);
  const publicar = () => {
    const ahora = Date.now();
    publicarRostros(opciones.yaw === null ? [] : [rostro(opciones.yaw)], ahora);
    publicarBrillo(opciones.brillo, ahora);
  };
  publicar();
  lecturas = setInterval(publicar, 200);
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarCamaraSimulada();
  camara.guiaReal = true;
  mockTomarFoto.mockResolvedValue({ uri: FOTO });
  mockBorrados.length = 0;
  limpiarLecturas();
  relojDelta = 0;
});

afterEach(() => {
  if (lecturas) clearInterval(lecturas);
  lecturas = null;
  jest.restoreAllMocks();
  limpiarLecturas();
});

describe('T10.75: escaneo automático (D-103)', () => {
  it('con la frontal en frente no hay disparador: la guía pide ubicar el rostro', async () => {
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('escaneo-automatico')).toBeTruthy();
    expect(screen.queryByTestId('boton-capturar')).toBeNull();
    expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent(
      'Ubica tu rostro en la pantalla',
    );
    // La cámara recibe el detector solo durante el escaneo.
    expect(camara.renders.at(-1)).toMatchObject({ facing: 'front', escaneo: true });
    // La galería sigue disponible y se conserva lo de la fase 1.
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
    expect(screen.getByTestId('texto-se-analiza')).toBeTruthy();
    expect(screen.getByTestId('contador-simulaciones')).toBeTruthy();
  });

  it('rostro de frente, centrado y con luz: dispara solo tras mantenerse y pasa al perfil', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');

    simular({ yaw: 0, brillo: 130 });

    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    // Una sola foto por pose, aunque las lecturas sigan siendo buenas.
    await act(async () => new Promise((resolver) => setTimeout(resolver, 600)));
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);
  });

  it('con poca luz muestra «Busca más luz» y no dispara aunque el rostro esté perfecto', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');

    simular({ yaw: 0, brillo: 20 });

    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent('Busca más luz'),
    );
    await act(async () => new Promise((resolver) => setTimeout(resolver, 1800)));
    expect(mockTomarFoto).not.toHaveBeenCalled();
    expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent('Busca más luz');
  });

  it('sin brillo medido, con el respaldo de ISO y exposición bajo, tampoco dispara', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');

    simular({ yaw: 0, brillo: null });
    publicarExposicion(3200, 0.08);

    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent('Busca más luz'),
    );
    await act(async () => new Promise((resolver) => setTimeout(resolver, 1500)));
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('de perfil pide girar a un lado, muestra la flecha del giro real y dispara con el giro pedido', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    await screen.findByText('Paso 2 de 3 · Perfil');

    // Sigue de frente: la guía pide girar a un lado, sin flecha todavía.
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent(
        'Gira la cabeza a un lado',
      ),
    );
    expect(screen.queryByTestId('escaneo-flecha', OCULTOS)).toBeNull();
    await act(async () => new Promise((resolver) => setTimeout(resolver, 1000)));
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);

    // Empieza a girar (poco): la flecha aparece hacia donde va (frontal en espejo: yaw + → izquierda).
    const { SIGNO_YAW_IZQUIERDA } = require('@/asesor/escaneo/logica');
    simular({ yaw: 12 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    expect(await screen.findByTestId('escaneo-flecha', OCULTOS)).toHaveTextContent(/←/);
    expect(mockTomarFoto).toHaveBeenCalledTimes(1);

    // Con 30° de giro dispara la segunda foto.
    simular({ yaw: 30 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 4000 });
    // La nuca es opcional y manual: sin escaneo y con el disparador a la vista.
    expect(await screen.findByText('Paso 3 de 3 · Nuca (opcional)')).toBeTruthy();
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.getByTestId('camara-asesor').props.nativeID).toBe('back');
  });

  it('de perfil también vale girar hacia el otro lado, con la flecha al otro lado', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    await screen.findByText('Paso 2 de 3 · Perfil');

    const { SIGNO_YAW_IZQUIERDA } = require('@/asesor/escaneo/logica');
    simular({ yaw: -12 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    expect(await screen.findByTestId('escaneo-flecha', OCULTOS)).toHaveTextContent(/→/);
    simular({ yaw: -30 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(await screen.findByText('Paso 3 de 3 · Nuca (opcional)')).toBeTruthy();
  });

  it('de frente no acepta una cara girada 15° y sí una girada menos de 10°', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 15, brillo: 130 });
    await act(async () => new Promise((resolver) => setTimeout(resolver, 1200)));
    expect(mockTomarFoto).not.toHaveBeenCalled();
    simular({ yaw: 9, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
  });

  it('a los 20 s sin captura ofrece «Tomar las fotos manualmente» y pasa al disparador', async () => {
    const reloj = jest.spyOn(Date, 'now');
    const inicio = Date.now();
    reloj.mockImplementation(() => inicio + relojDelta);
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: null, brillo: 130 });
    expect(screen.queryByTestId('boton-escaneo-manual')).toBeNull();

    relojDelta = 20_500;
    const manual = await screen.findByTestId('boton-escaneo-manual', {}, { timeout: 3000 });
    await fireEvent.press(manual);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('escaneo-automatico')).toBeNull();
    expect(camara.renders.at(-1)).toMatchObject({ escaneo: false });
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
  });

  it('antes de los 20 s no se ofrece el modo manual', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: null, brillo: 130 });
    await act(async () => new Promise((resolver) => setTimeout(resolver, 700)));
    expect(screen.queryByTestId('boton-escaneo-manual')).toBeNull();
  });

  it('si la foto automática falla avisa y el escaneo vuelve a empezar la pose', async () => {
    mockTomarFoto.mockRejectedValueOnce(new Error('falló la cámara')).mockResolvedValue({
      uri: FOTO,
    });
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });

    expect(await screen.findByTestId('aviso-asesor', {}, { timeout: 4000 })).toBeTruthy();
    // Reintenta solo y esta vez avanza al perfil.
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
  });

  it('una foto automática que no trae archivo vuelve a empezar la pose y no se queda en «¡Listo!»', async () => {
    mockTomarFoto.mockResolvedValueOnce(null).mockResolvedValue({ uri: FOTO });
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });

    expect(await screen.findByTestId('aviso-asesor', {}, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
  });

  it('RN-27: una foto automática que llega tras pasar la app a segundo plano se borra y el escaneo sigue', async () => {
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
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });

    // El intento se descarta mientras la foto sigue en camino.
    await act(async () => alCambiarEstado?.('background'));
    await act(async () => entregar({ uri: FOTO }));

    expect(mockBorrados).toContain(FOTO);
    // La guía no queda bloqueada: con lecturas buenas toma otra foto y avanza.
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
  });

  it('T10.77: si la cámara no admite ningún análisis, cae al modo manual con un aviso amable y la captura sigue funcionando', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    expect(screen.queryByTestId('boton-capturar')).toBeNull();

    // La cámara agotó los niveles con análisis (frontal de gama baja).
    await act(async () => camara.alSinAnalisis?.('front'));

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('escaneo-automatico')).toBeNull();
    expect(screen.getByTestId('aviso-escaneo-manual')).toBeTruthy();
    expect(screen.getByText(/Esta cámara no admite el escaneo automático/)).toBeTruthy();
    // Es un aviso informativo, no el error de la captura, y la cámara ya no recibe el escaneo.
    expect(screen.queryByTestId('aviso-asesor')).toBeNull();
    expect(camara.renders.at(-1)).toMatchObject({ escaneo: false });
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();

    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    // En el perfil sigue en manual: no vuelve a intentar el escaneo.
    expect(screen.getByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('escaneo-automatico')).toBeNull();
  });

  it('T10.80: con la trasera el escaneo sigue activo y las instrucciones van a quien sostiene el teléfono', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 20, brillo: 130 });
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent(/Mira al frente/),
    );

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));

    expect(await screen.findByTestId('escaneo-automatico')).toBeTruthy();
    expect(camara.renders.at(-1)).toMatchObject({ facing: 'back', escaneo: true });
    expect(screen.queryByTestId('boton-capturar')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent(
        /Pídele que mire al frente/,
      ),
    );
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('T10.80: con la trasera dispara solo, con háptica y una señal visible, y pide el perfil a quien sostiene el teléfono', async () => {
    const exito = jest.spyOn(haptica, 'exito').mockImplementation(() => undefined);
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    await waitFor(() => expect(camara.renders.at(-1)).toMatchObject({ facing: 'back' }));
    simular({ yaw: 0, brillo: 130 });

    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    expect(exito).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('senal-foto-tomada')).toBeTruthy();
    expect(screen.getByText('Foto tomada')).toBeTruthy();
    // Sigue con la trasera en el perfil: «gire la cabeza» y la flecha va al lado contrario de la frontal.
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent(
        /Pídele que gire la cabeza a un lado/,
      ),
    );
    const { SIGNO_YAW_IZQUIERDA } = require('@/asesor/escaneo/logica');
    simular({ yaw: 12 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    // Con la trasera (sin espejo) el signo se invierte: este yaw es el lado derecho, y la flecha se invierte.
    expect(await screen.findByTestId('escaneo-flecha', OCULTOS)).toHaveTextContent(/←/);
    simular({ yaw: -30 * SIGNO_YAW_IZQUIERDA, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(await screen.findByText('Paso 3 de 3 · Nuca (opcional)')).toBeTruthy();
    // La nuca sigue manual.
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    exito.mockRestore();
  });

  it('T10.80: el disparador manual funciona siempre en la trasera, también tras cambiar de lado', async () => {
    const exito = jest.spyOn(haptica, 'exito').mockImplementation(() => undefined);
    const reloj = jest.spyOn(Date, 'now');
    const inicio = Date.now();
    reloj.mockImplementation(() => inicio + relojDelta);
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    await fireEvent.press(screen.getByTestId('boton-girar-camara'));
    await waitFor(() => expect(camara.renders.at(-1)).toMatchObject({ facing: 'back' }));
    simular({ yaw: null, brillo: 130 });

    relojDelta = 20_500;
    await fireEvent.press(await screen.findByTestId('boton-escaneo-manual', {}, { timeout: 3000 }));

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-capturar'));
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    // También una captura manual da háptica y la señal visible.
    expect(exito).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('senal-foto-tomada')).toBeTruthy();
    exito.mockRestore();
  });

  it('T10.80: sin análisis en la frontal, la trasera todavía intenta el escaneo automático', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    await act(async () => camara.alSinAnalisis?.('front'));
    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.getByTestId('aviso-escaneo-manual')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-girar-camara'));

    expect(await screen.findByTestId('escaneo-automatico')).toBeTruthy();
    expect(screen.queryByTestId('aviso-escaneo-manual')).toBeNull();
    expect(camara.renders.at(-1)).toMatchObject({ facing: 'back', escaneo: true });
  });

  it('T10.80: la señal de foto tomada desaparece sola', async () => {
    const exito = jest.spyOn(haptica, 'exito').mockImplementation(() => undefined);
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(await screen.findByTestId('senal-foto-tomada')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('senal-foto-tomada')).toBeNull(), {
      timeout: 3000,
    });
    exito.mockRestore();
  });

  it('sin permiso de cámara no hay escaneo: se pide el permiso y la galería sigue disponible', async () => {
    camara.permiso = { hasPermission: false, canRequestPermission: true };
    await renderConConsultas(<Asesor />);

    expect(await screen.findByTestId('boton-permitir-camara')).toBeTruthy();
    expect(screen.queryByTestId('escaneo-automatico')).toBeNull();
    expect(screen.getByTestId('boton-galeria')).toBeEnabled();
  });

  it('la galería funciona durante el escaneo y la foto elegida avanza la pose', async () => {
    mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///galeria/a.jpg' }] });
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');

    await fireEvent.press(screen.getByTestId('boton-galeria'));

    expect(await screen.findByText('Paso 2 de 3 · Perfil')).toBeTruthy();
    expect(mockTomarFoto).not.toHaveBeenCalled();
  });

  it('no se guarda nada: la lectura del escaneo son solo números y las fotos son temporales', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: 0, brillo: 130 });
    await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    const { leerLecturas } = require('@/asesor/escaneo/lecturas');
    for (const valor of Object.values(leerLecturas())) {
      expect(
        valor === null ||
          typeof valor === 'number' ||
          typeof valor === 'string' ||
          typeof valor === 'boolean',
      ).toBe(true);
    }
  });
});

describe('T10.82: guía que sigue el rostro (D-103)', () => {
  it('un rostro bien encuadrado pero no concéntrico dispara sin pedir centrar', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    // Cara a la derecha y arriba, dentro de la zona central de la vista previa.
    const descentrado = () => ({
      ...rostro(0),
      bounds: { x: 540, y: 200, width: 250, height: 500 },
    });
    const publicar = () => {
      publicarRostros([descentrado()], Date.now());
      publicarBrillo(130, Date.now());
    };
    publicar();
    const intervalo = setInterval(publicar, 200);
    try {
      await waitFor(() => expect(mockTomarFoto).toHaveBeenCalledTimes(1), { timeout: 4000 });
    } finally {
      clearInterval(intervalo);
    }
  });

  it('muestra el anillo que sigue al rostro y la silueta fija no está durante el escaneo', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    expect(await screen.findByTestId('escaneo-anillo')).toBeTruthy();
    expect(screen.queryByTestId('silueta-frente')).toBeNull();
  });

  it('con el rostro muy lejos pide «Acércate» y con la cara descentrada «Muévete al centro»', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    const publicarCaja = (bounds: { x: number; y: number; width: number; height: number }) => {
      if (lecturas) clearInterval(lecturas);
      const publicar = () => {
        publicarRostros([{ ...rostro(0), bounds }], Date.now());
        publicarBrillo(130, Date.now());
      };
      publicar();
      lecturas = setInterval(publicar, 200);
    };
    publicarCaja({ x: 450, y: 450, width: 100, height: 150 });
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent('Acércate'),
    );
    publicarCaja({ x: 800, y: 250, width: 190, height: 500 });
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-indicacion')).toHaveTextContent('Muévete al centro'),
    );
  });

  it('el mensaje se anuncia al lector de pantalla como región en vivo, sin repetirse', async () => {
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    const anuncio = await screen.findByTestId('escaneo-anuncio', OCULTOS);
    expect(anuncio.props.accessibilityLiveRegion).toBe('polite');
    simular({ yaw: null, brillo: 130 });
    await waitFor(() =>
      expect(screen.getByTestId('escaneo-anuncio', OCULTOS)).toHaveTextContent(
        'Ubica tu rostro en la pantalla',
      ),
    );
  });

  it('«Tomar las fotos manualmente» queda fuera de la vista previa, no sobre la cara', async () => {
    const reloj = jest.spyOn(Date, 'now');
    const inicio = Date.now();
    reloj.mockImplementation(() => inicio + relojDelta);
    await renderConConsultas(<Asesor />);
    await screen.findByTestId('escaneo-automatico');
    simular({ yaw: null, brillo: 130 });
    relojDelta = 20_500;
    const manual = await screen.findByTestId('boton-escaneo-manual', {}, { timeout: 3000 });
    expect(manual).toBeTruthy();
    expect(
      within(screen.getByTestId('escaneo-capa')).queryByTestId('boton-escaneo-manual'),
    ).toBeNull();
  });
});
