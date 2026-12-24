// E4D.AA, T10.117 (D-109, D-72): «Mi enlace para reservar» en el Perfil del barbero. QR local,
// copiar, compartir con la hoja nativa y guardar el PNG en la galería (permiso de solo escritura al
// tocar y borrado del temporal). Todo funciona sin conexión salvo el permiso de la galería.
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'qrcode';
import { Share } from 'react-native';

import { clavePerfilBarberoReserva } from '@/api/barberias';
import type { MembresiaUsuario, PerfilBarberoReserva, PerfilUsuario } from '@/api/contrato';
import { origenPublico, urlEnlaceBarbero } from '@/perfil/enlace-barbero';
import { pngDeSvg } from '@/perfil/png-svg';
import { nombreParaImagen, proporcionQr } from '@/perfil/qr-barbero';
import { TarjetaEnlaceBarbero } from '@/perfil/tarjeta-enlace-barbero';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import EnlaceBarbero from '../app/(barbero)/agenda/perfil/enlace';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA = '11111111-1111-4111-8111-111111111111';
const BARBERO = '22222222-2222-4222-8222-222222222222';
const ORIGEN = 'https://reservas.barlis.test';
const ENLACE = `${ORIGEN}/b/${BARBERIA}/barbero/${BARBERO}`;
const PNG_BASE64 = 'UE5HLUJBU0U=';
const t = textos.enlaceBarbero;
// El nombre de la cuenta (el nombre de la sesión) difiere del nombre público que ve el cliente y nunca
// debe aparecer en el QR ni en el mensaje.
const NOMBRE_CUENTA = 'Ricardo Salazar Vega';
const NOMBRE_PUBLICO = 'Mateo';
const PERFIL_PUBLICO: PerfilBarberoReserva = {
  nombreVisible: NOMBRE_PUBLICO,
  urlFoto: null,
  barberia: { id: BARBERIA, nombre: 'Clásica Norte' },
  aceptaReservas: true,
  servicios: [],
};
const mockFetch = jest.fn<Promise<Response>, [string]>();

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const mockEscritos: { uri: string; contenido: string; encoding?: string }[] = [];
const mockBorrados: string[] = [];
const mockPedirPermiso = jest.fn();
const mockCrearAsset = jest.fn();
const mockMostrarAviso = jest.fn();
const mockEmpujar = jest.fn();
let mockSegmentos = ['(barbero)', 'agenda', 'perfil'];
let mockActiva: MembresiaUsuario | null = null;

const MEMBRESIA: MembresiaUsuario = {
  id: 'm1',
  rol: 'BARBERO',
  barberoId: BARBERO,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA, nombre: 'Clásica Norte' },
};
// Función: la fábrica de jest.mock se resuelve antes que las constantes de este archivo.
const crearPerfil = (): PerfilUsuario => ({
  id: 'u1',
  nombre: NOMBRE_CUENTA,
  correo: 'mateo@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [MEMBRESIA],
});

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: crearPerfil(), salir: jest.fn(), activa: mockActiva }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn(), seleccion: jest.fn() },
}));
jest.mock('@/componentes/aviso-breve', () => ({
  useAvisoBreve: () => ({ mostrar: (mensaje: string) => mockMostrarAviso(mensaje) }),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/perfil/png-svg', () => ({ pngDeSvg: jest.fn() }));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockPedirPermiso(...args),
  Asset: { create: (...args: unknown[]) => mockCrearAsset(...args) },
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    uri: string;
    exists = true;
    constructor(...partes: (string | { uri: string })[]) {
      if (partes.length === 1 && typeof partes[0] === 'string') {
        this.uri = partes[0];
      } else {
        const [base, ...resto] = partes;
        const prefijo = typeof base === 'string' ? base : (base?.uri ?? 'file:///cache/');
        this.uri = `${prefijo.endsWith('/') ? prefijo : `${prefijo}/`}${resto.join('/')}`;
      }
    }
    write(contenido: string, opciones?: { encoding?: string }) {
      mockEscritos.push({ uri: this.uri, contenido, encoding: opciones?.encoding });
      return Promise.resolve();
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

// Por defecto el nombre público ya está en la caché (lo dejó la consulta del perfil).
function montarTarjeta(conCache = true) {
  const cliente = crearClienteConsultas();
  if (conCache) cliente.setQueryData(clavePerfilBarberoReserva(BARBERIA, BARBERO), PERFIL_PUBLICO);
  return renderConConsultas(
    <TarjetaEnlaceBarbero barberiaId={BARBERIA} perfilId={BARBERO} />,
    cliente,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEscritos.length = 0;
  mockBorrados.length = 0;
  process.env.EXPO_PUBLIC_URL_BASE_PUBLICA = ORIGEN;
  mockSegmentos = ['(barbero)', 'agenda', 'perfil'];
  mockActiva = MEMBRESIA;
  onlineManager.setOnline(true);
  jest.mocked(pngDeSvg).mockResolvedValue(PNG_BASE64);
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
  mockFetch.mockReset();
  // Perfil del cliente pide además listas (D-138): aquí van vacías.
  mockFetch.mockImplementation(async (url: unknown) =>
    /citas\/mias|lista-espera|barberias\?/.test(String(url))
      ? respuesta(200, { datos: [], meta: { pagina: 1, limite: 20, total: 0 } })
      : respuesta(200, { datos: PERFIL_PUBLICO }),
  );
  globalThis.fetch = mockFetch as unknown as typeof fetch;
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_URL_BASE_PUBLICA;
  jest.restoreAllMocks();
});

describe('T10.117 (D-109): enlace y QR del barbero', () => {
  it('arma el enlace con la base pública y ambos UUID, y descarta bases inválidas', () => {
    expect(urlEnlaceBarbero(BARBERIA, BARBERO)).toBe(ENLACE);
    process.env.EXPO_PUBLIC_URL_BASE_PUBLICA = `  ${ORIGEN}/panel/  `;
    expect(origenPublico()).toBe(ORIGEN);
    for (const invalida of ['', 'reservas.barlis.test', 'ftp://reservas.barlis.test']) {
      process.env.EXPO_PUBLIC_URL_BASE_PUBLICA = invalida;
      expect(urlEnlaceBarbero(BARBERIA, BARBERO)).toBeNull();
    }
    delete process.env.EXPO_PUBLIC_URL_BASE_PUBLICA;
    expect(urlEnlaceBarbero(BARBERIA, BARBERO)).toBeNull();
  });

  it('dibuja el QR del enlace con el nombre del barbero y la marca', async () => {
    await montarTarjeta();

    const qr = screen.getByTestId('qr-enlace-barbero');
    expect(qr).toBeTruthy();
    const arbol = JSON.stringify(screen.toJSON());
    expect(arbol).toContain(NOMBRE_PUBLICO);
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    expect(arbol).toContain('Barlis');
    // Un cuadrado por cada módulo oscuro de la matriz real de qrcode@1.5.4 para ese enlace.
    const { data } = QRCode.create(ENLACE, { errorCorrectionLevel: 'M' }).modules;
    const oscuros = Array.from(data).filter((modulo) => modulo === 1).length;
    const trazo = /"d":"([^"]+)"/.exec(arbol)?.[1] ?? '';
    expect(trazo.split('M').length - 1).toBe(oscuros);
    expect(proporcionQr(ENLACE, true)).toBeGreaterThan(proporcionQr(ENLACE, false));
  });

  it('recorta los nombres largos de la imagen', () => {
    expect(nombreParaImagen('  Mateo   Ríos ')).toBe('Mateo Ríos');
    const largo = nombreParaImagen('Alejandro Sebastián de la Cruz y Montenegro Fernández');
    expect(largo.length).toBeLessThanOrEqual(32);
    expect(largo.endsWith('…')).toBe(true);
  });

  it('copia el enlace al portapapeles y lo avisa', async () => {
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-copiar-enlace'));

    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(ENLACE));
    expect(mockMostrarAviso).toHaveBeenCalledWith(t.copiado);
    expect(haptica.exito).toHaveBeenCalled();
  });

  it('avisa si no se pudo copiar', async () => {
    jest.mocked(Clipboard.setStringAsync).mockRejectedValue(new Error('sin portapapeles'));
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-copiar-enlace'));

    expect(await screen.findByTestId('aviso-enlace-barbero')).toHaveTextContent(t.errorCopiar);
    expect(mockMostrarAviso).not.toHaveBeenCalled();
  });

  it('comparte el enlace con la hoja nativa', async () => {
    const compartir = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));

    await waitFor(() => expect(compartir).toHaveBeenCalledTimes(1));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({
      message: t.mensajeCompartir(NOMBRE_PUBLICO, ENLACE),
    });
    expect(screen.queryByTestId('aviso-enlace-barbero')).toBeNull();
  });

  it('avisa si la hoja de compartir falla', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('sin hoja'));
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));

    expect(await screen.findByTestId('aviso-enlace-barbero')).toHaveTextContent(t.errorCompartir);
  });

  it('guarda el PNG: pide permiso de solo escritura, crea el asset y borra el temporal', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockResolvedValue({ id: 'asset-1' });
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    await waitFor(() => expect(mockMostrarAviso).toHaveBeenCalledWith(t.guardado));
    expect(mockPedirPermiso).toHaveBeenCalledWith(true);
    expect(pngDeSvg).toHaveBeenCalledWith(expect.anything(), proporcionQr(ENLACE, true));
    expect(mockEscritos).toHaveLength(1);
    expect(mockEscritos[0]).toMatchObject({ contenido: PNG_BASE64, encoding: 'base64' });
    const uri = mockEscritos[0]!.uri;
    expect(uri.startsWith('file:///cache/barlis-qr-barbero-')).toBe(true);
    expect(uri.endsWith('.png')).toBe(true);
    expect(mockCrearAsset).toHaveBeenCalledWith(uri);
    expect(mockBorrados).toEqual([uri]);
  });

  it('con el permiso denegado avisa, no genera ni escribe ninguna imagen', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: false });
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    expect(await screen.findByTestId('aviso-enlace-barbero')).toHaveTextContent(t.sinPermiso);
    expect(pngDeSvg).not.toHaveBeenCalled();
    expect(mockEscritos).toHaveLength(0);
    expect(mockCrearAsset).not.toHaveBeenCalled();
    expect(mockMostrarAviso).not.toHaveBeenCalled();
  });

  it('si la galería falla avisa y aun así borra el temporal', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockRejectedValue(new Error('galería llena'));
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    expect(await screen.findByTestId('aviso-enlace-barbero')).toHaveTextContent(t.errorGuardar);
    expect(mockBorrados).toEqual([mockEscritos[0]!.uri]);
  });

  it('si el PNG no se puede generar avisa y no escribe nada', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: true });
    jest.mocked(pngDeSvg).mockRejectedValue(new Error('sin render'));
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    expect(await screen.findByTestId('aviso-enlace-barbero')).toHaveTextContent(t.errorGuardar);
    expect(mockEscritos).toHaveLength(0);
    expect(mockCrearAsset).not.toHaveBeenCalled();
  });

  it('sin conexión copiar, compartir y guardar siguen funcionando', async () => {
    onlineManager.setOnline(false);
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockResolvedValue({ id: 'asset-1' });
    const compartir = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await montarTarjeta();

    await fireEvent.press(screen.getByTestId('boton-copiar-enlace'));
    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));
    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    await waitFor(() => expect(mockCrearAsset).toHaveBeenCalledTimes(1));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(ENLACE);
    expect(compartir).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ausente', undefined],
    ['sin protocolo', 'reservas.barlis.test'],
  ])('con la base %s avisa y no ofrece compartir', async (_caso, valor) => {
    if (valor === undefined) delete process.env.EXPO_PUBLIC_URL_BASE_PUBLICA;
    else process.env.EXPO_PUBLIC_URL_BASE_PUBLICA = valor;
    await montarTarjeta();

    expect(screen.getByTestId('aviso-sin-base-publica')).toHaveTextContent(t.sinConfiguracion);
    expect(screen.queryByTestId('qr-enlace-barbero')).toBeNull();
    expect(screen.queryByTestId('boton-copiar-enlace')).toBeNull();
    expect(screen.queryByTestId('boton-compartir-enlace')).toBeNull();
    expect(screen.queryByTestId('boton-guardar-qr')).toBeNull();
  });
});

describe('T10.117 (D-109): nombre público del QR y del mensaje', () => {
  const usar = async () => {
    await waitFor(() => expect(screen.getByTestId('qr-enlace-barbero')).toBeTruthy());
    return JSON.stringify(screen.toJSON());
  };

  it('usa el nombre público en caché con conexión y no deja ver el de la cuenta', async () => {
    const compartir = jest.spyOn(Share, 'share').mockResolvedValue({
      action: 'sharedAction',
      activityType: undefined,
    });
    await montarTarjeta();

    const arbol = await usar();
    expect(arbol).toContain(NOMBRE_PUBLICO);
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));
    await waitFor(() => expect(compartir).toHaveBeenCalledTimes(1));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({
      message: t.mensajeCompartir(NOMBRE_PUBLICO, ENLACE),
    });
  });

  it('sin caché y con conexión espera a GET /barberias/:id/barberos/:perfilId y usa su nombre', async () => {
    await montarTarjeta(false);

    expect(screen.getByTestId('cargando-enlace-barbero')).toBeTruthy();
    expect(screen.queryByTestId('qr-enlace-barbero')).toBeNull();
    const arbol = await usar();
    expect(arbol).toContain(NOMBRE_PUBLICO);
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    expect(new URL(mockFetch.mock.calls[0]![0]).pathname).toBe(
      `/api/v1/barberias/${BARBERIA}/barberos/${BARBERO}`,
    );
  });

  it('sin conexión y con caché usa el nombre público de la caché', async () => {
    onlineManager.setOnline(false);
    await montarTarjeta();

    const arbol = await usar();
    expect(arbol).toContain(NOMBRE_PUBLICO);
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sin conexión ni caché no usa ningún nombre: solo QR y marca, y el mensaje es genérico', async () => {
    onlineManager.setOnline(false);
    const compartir = jest.spyOn(Share, 'share').mockResolvedValue({
      action: 'sharedAction',
      activityType: undefined,
    });
    await montarTarjeta(false);

    const arbol = await usar();
    expect(screen.queryByTestId('cargando-enlace-barbero')).toBeNull();
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    expect(arbol).not.toContain(NOMBRE_PUBLICO);
    expect(arbol).toContain('Barlis');
    expect(screen.getByTestId('qr-enlace-barbero').props.accessibilityLabel).toBe(t.altQrSinNombre);
    expect(mockFetch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));
    await waitFor(() => expect(compartir).toHaveBeenCalledTimes(1));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({
      message: `Reserva conmigo en Barlis: ${ENLACE}`,
    });
    expect(JSON.stringify(compartir.mock.calls[0]?.[0])).not.toContain(NOMBRE_CUENTA);
  });

  it('si la consulta del perfil público falla no usa ningún nombre y deja todas las acciones', async () => {
    mockFetch.mockResolvedValue(
      respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } }),
    );
    const compartir = jest.spyOn(Share, 'share').mockResolvedValue({
      action: 'sharedAction',
      activityType: undefined,
    });
    await montarTarjeta(false);

    const arbol = await usar();
    expect(arbol).not.toContain(NOMBRE_CUENTA);
    expect(arbol).not.toContain(NOMBRE_PUBLICO);
    expect(screen.getByTestId('boton-copiar-enlace')).toBeTruthy();
    expect(screen.getByTestId('boton-guardar-qr')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-compartir-enlace'));
    await waitFor(() => expect(compartir).toHaveBeenCalledTimes(1));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({
      message: `Reserva conmigo en Barlis: ${ENLACE}`,
    });
  });

  it('sin nombre público el PNG se exporta sin encabezado y con su proporción', async () => {
    onlineManager.setOnline(false);
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockResolvedValue({ id: 'asset-1' });
    await montarTarjeta(false);
    await usar();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    await waitFor(() => expect(mockMostrarAviso).toHaveBeenCalledWith(t.guardado));
    expect(pngDeSvg).toHaveBeenCalledWith(expect.anything(), proporcionQr(ENLACE, false));
    expect(JSON.stringify(screen.toJSON())).not.toContain(NOMBRE_CUENTA);
  });

  it('el PNG guardado lleva el nombre público: el SVG exportado es el mismo que se ve', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockResolvedValue({ id: 'asset-1' });
    await montarTarjeta();
    await usar();

    await fireEvent.press(screen.getByTestId('boton-guardar-qr'));

    await waitFor(() => expect(mockMostrarAviso).toHaveBeenCalledWith(t.guardado));
    expect(JSON.stringify(screen.toJSON())).toContain(NOMBRE_PUBLICO);
  });
});

// Monta el Perfil y espera a que terminen sus consultas para no dejar actualizaciones sueltas.
async function montarPerfil() {
  const cliente = crearClienteConsultas();
  await renderConConsultas(<Perfil />, cliente);
  await waitFor(() => expect(cliente.isFetching()).toBe(0));
}

describe('T10.117 (D-109): la fila «Mi enlace para reservar» en el Perfil', () => {
  it('el barbero con perfil la ve en Barberías, antes de «Mis trabajos», y abre su pantalla', async () => {
    await montarPerfil();

    const fila = screen.getByTestId('boton-abrir-mi-enlace');
    expect(screen.getByText(textos.perfil.accesos.enlaceTitulo)).toBeTruthy();
    const ids = screen
      .getAllByTestId(/^boton-abrir-mi-enlace$|^boton-abrir-mis-trabajos$/)
      .map((nodo) => nodo.props.testID);
    expect(ids).toEqual(['boton-abrir-mi-enlace', 'boton-abrir-mis-trabajos']);
    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/perfil/enlace');
  });

  it('la tarjeta ya no aparece dentro del Perfil', async () => {
    await montarPerfil();
    expect(screen.queryByTestId('tarjeta-enlace-barbero')).toBeNull();
    expect(screen.queryByTestId('qr-enlace-barbero')).toBeNull();
    expect(screen.queryByTestId('boton-copiar-enlace')).toBeNull();
  });

  it('el cliente no la ve', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    mockActiva = null;
    await montarPerfil();
    expect(screen.queryByTestId('boton-abrir-mi-enlace')).toBeNull();
    expect(screen.getByTestId('boton-abrir-lista-espera')).toBeTruthy();
  });

  it('un barbero sin perfil de barbero en la membresía activa no la ve y «Mis trabajos» queda primero', async () => {
    mockActiva = { ...MEMBRESIA, barberoId: null };
    await montarPerfil();
    expect(screen.queryByTestId('boton-abrir-mi-enlace')).toBeNull();
    expect(screen.getByTestId('boton-abrir-mis-trabajos')).toBeTruthy();
  });

  it('el propietario sin perfil de barbero (sin membresía de barbero activa) no la ve', async () => {
    mockActiva = null;
    await montarPerfil();
    expect(screen.queryByTestId('boton-abrir-mi-enlace')).toBeNull();
  });
});

describe('T10.117 (D-109): pantalla «Mi enlace para reservar»', () => {
  const montarPantalla = async (conCache = true) => {
    const cliente = crearClienteConsultas();
    if (conCache)
      cliente.setQueryData(clavePerfilBarberoReserva(BARBERIA, BARBERO), PERFIL_PUBLICO);
    await renderConConsultas(<EnlaceBarbero />, cliente);
    await waitFor(() => expect(cliente.isFetching()).toBe(0));
  };

  it('muestra el encabezado, el volver, la tarjeta con QR, nombre público y las tres acciones', async () => {
    await montarPantalla();

    expect(screen.getByRole('header', { name: 'Mi enlace.' })).toBeTruthy();
    expect(screen.getByText(t.descripcion)).toBeTruthy();
    expect(screen.getByTestId('boton-volver')).toBeTruthy();
    expect(screen.getByTestId('tarjeta-enlace-barbero')).toBeTruthy();
    expect(screen.getByTestId('qr-enlace-barbero').props.accessibilityLabel).toBe(
      t.altQr(NOMBRE_PUBLICO),
    );
    for (const id of ['boton-copiar-enlace', 'boton-compartir-enlace', 'boton-guardar-qr']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it('usa el enlace de la membresía activa', async () => {
    await montarPantalla();
    await fireEvent.press(screen.getByTestId('boton-copiar-enlace'));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(ENLACE));
  });

  it('sin base pública muestra el aviso de configuración y ninguna acción', async () => {
    delete process.env.EXPO_PUBLIC_URL_BASE_PUBLICA;
    await montarPantalla(false);

    expect(screen.getByTestId('aviso-sin-base-publica')).toBeTruthy();
    expect(screen.queryByTestId('boton-copiar-enlace')).toBeNull();
    expect(screen.queryByTestId('qr-enlace-barbero')).toBeNull();
  });

  it('sin perfil de barbero en la membresía activa no muestra la tarjeta', async () => {
    mockActiva = { ...MEMBRESIA, barberoId: null };
    await montarPantalla(false);

    expect(screen.getByTestId('aviso-sin-perfil-barbero')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-enlace-barbero')).toBeNull();
  });
});
