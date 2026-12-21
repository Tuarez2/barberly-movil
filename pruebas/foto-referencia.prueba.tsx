// T4.11 en la app: foto de referencia opcional de la cita (RES-14, RN-31, CU-07 A6, D-38). Resumen
// (70:410) la sube tras crear la cita. Detalle (72:590) la gestiona con PUT y DELETE, y Cita lista
// (70:556) informa si falló. Se simulan la galería, la compresión y fetch;
// los archivos temporales deben borrarse siempre (la imagen no se guarda en el teléfono).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { claveCita } from '@/api/citas';
import type { Cita, CitaConFoto, DetalleBarberia, ServicioBarberia } from '@/api/contrato';
import { limpiarBorradorReserva } from '@/reserva/borrador-reserva';
import { textos } from '@/textos';

import ReservaExito from '../app/(cliente)/barberias/[id]/reserva/exito';
import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import DetalleCita from '../app/(cliente)/citas/[id]';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const t = textos.fotoReferencia;
const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '66666666-6666-4666-8666-666666666666';
const INICIA_EN = '2026-12-02T18:00:00.000Z';
const FOTO_GALERIA = 'file:///cache/ImagePicker/original.jpg';
const FOTO_COMPRIMIDA = 'file:///cache/ImageManipulator/comprimida.jpg';
const URL_FOTO = 'https://almacen.prueba/citas/66/referencia.jpg?firma=1';
const URL_FOTO_NUEVA = 'https://almacen.prueba/citas/66/referencia.jpg?firma=2';

const mockReemplazar = jest.fn();
const mockEmpujar = jest.fn();
const mockGaleria = jest.fn();
const mockBorrados: string[] = [];
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    dismissTo: jest.fn(),
    canGoBack: () => true,
  }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...argumentos: unknown[]) => mockGaleria(...argumentos),
}));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: () => contexto,
    renderAsync: () =>
      Promise.resolve({
        saveAsync: () =>
          Promise.resolve({ uri: 'file:///cache/ImageManipulator/comprimida.jpg', base64: 'eA==' }),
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
      this.name = uri.split('/').pop() ?? 'referencia.jpg';
    }
    exists = true;
    size = 900_000;
    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff]));
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
};
const DETALLE: DetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'La Navaja',
  descripcion: null,
  direccion: 'Av. Amazonas 123',
  telefono: '0991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '0.00',
  totalResenas: 0,
  cierraA: null,
  esFavorita: false,
  precioDesde: '8.00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};

function cita(cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    id: CITA_ID,
    estado: 'CONFIRMADA',
    iniciaEn: INICIA_EN,
    terminaEn: '2026-12-02T18:30:00.000Z',
    duracionReserva: 30,
    precioReserva: '25.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
      nombre: 'La Navaja',
      direccion: 'Av. Amazonas 123',
      telefono: '0991234567',
    },
    servicio: { id: CORTE.id, nombre: 'Corte' },
    barbero: { id: '33333333-3333-4333-8333-333333333333', nombreVisible: 'Luis', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function errorApi(status: number, codigo: string) {
  return respuesta(status, { error: { codigo, mensaje: 'mensaje crudo' } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let citaServidor: CitaConFoto;
let responderSubida: () => Response;

function api() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const ruta = new URL(url).pathname;
    const metodo = opciones?.method ?? 'GET';
    if (ruta === '/api/v1/citas' && metodo === 'POST') {
      return respuesta(201, { datos: sinFoto(citaServidor) });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}/foto-referencia`) {
      if (metodo === 'PUT') return responderSubida();
      if (metodo === 'DELETE') {
        citaServidor = { ...citaServidor, urlFotoReferencia: null };
        return respuesta(204);
      }
    }
    if (ruta === `/api/v1/citas/${CITA_ID}`) return respuesta(200, { datos: citaServidor });
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [] });
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) return respuesta(200, { datos: DETALLE });
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

// POST /citas responde sin urlFotoReferencia: la cita recién creada aún no tiene foto.
function sinFoto<T extends { urlFotoReferencia?: unknown }>(c: T): T {
  const copia = { ...c };
  delete copia.urlFotoReferencia;
  return copia;
}

function pedidos(metodo: string) {
  return fetchSimulado.mock.calls.filter(
    ([url, opciones]) =>
      new URL(url).pathname.endsWith('/foto-referencia') && opciones?.method === metodo,
  );
}

let anexar: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockBorrados.length = 0;
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  citaServidor = cita();
  responderSubida = () => {
    citaServidor = { ...citaServidor, urlFotoReferencia: URL_FOTO_NUEVA };
    return respuesta(200, { datos: citaServidor });
  };
  mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
  // El FormData de Node convierte el objeto de archivo en texto; React Native no. Se mira lo que
  // la app anexa.
  anexar = jest.spyOn(FormData.prototype, 'append');
  api();
});

afterEach(() => anexar.mockRestore());

// expo-image entrega `source` como lista al componente nativo.
function uriMiniatura(): unknown {
  const fuente: unknown = screen.getByTestId('foto-referencia-miniatura').props.source;
  const [primera] = (Array.isArray(fuente) ? fuente : [fuente]) as { uri?: string }[];
  return primera?.uri;
}

function temporalesBorrados() {
  expect(mockBorrados).toEqual(expect.arrayContaining([FOTO_GALERIA, FOTO_COMPRIMIDA]));
}

describe('Detalle (72:590)', () => {
  async function abrirDetalle() {
    mockParametros = { id: CITA_ID };
    await renderConConsultas(<DetalleCita />);
    await screen.findByTestId('detalle-cita');
  }

  it('RES-14: sube la foto como multipart en el campo imagen y muestra la miniatura', async () => {
    await abrirDetalle();

    await fireEvent.press(screen.getByRole('button', { name: t.agregar }));

    expect(await screen.findByTestId('foto-referencia-con-foto')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(t.ayuda)).toBeTruthy());
    const opciones = pedidos('PUT')[0]?.[1];
    expect(opciones?.body).toBeInstanceOf(FormData);
    expect(anexar).toHaveBeenCalledWith(
      'imagen',
      expect.objectContaining({
        uri: FOTO_COMPRIMIDA,
        type: 'image/jpeg',
        bytes: expect.any(Function),
      }),
    );
    expect((opciones?.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    expect(uriMiniatura()).toBe(URL_FOTO_NUEVA);
    temporalesBorrados();
  });

  it('RN-31: Cambiar reemplaza la foto y Quitar hace DELETE y vuelve al recuadro', async () => {
    citaServidor = cita({ urlFotoReferencia: URL_FOTO });
    await abrirDetalle();
    expect(uriMiniatura()).toBe(URL_FOTO);

    await fireEvent.press(screen.getByRole('button', { name: t.cambiar }));
    await waitFor(() => expect(uriMiniatura()).toBe(URL_FOTO_NUEVA));
    await waitFor(() => expect(screen.getByRole('button', { name: t.quitar })).toBeEnabled());

    // T10.98: Quitar se confirma; abrir la hoja y volver no envía nada.
    await fireEvent.press(screen.getByRole('button', { name: t.quitar }));
    await fireEvent.press(screen.getByTestId('hoja-quitar-foto-cancelar'));
    expect(pedidos('DELETE')).toHaveLength(0);
    expect(uriMiniatura()).toBe(URL_FOTO_NUEVA);

    await fireEvent.press(screen.getByRole('button', { name: t.quitar }));
    await fireEvent.press(screen.getByTestId('hoja-quitar-foto-confirmar'));
    expect(await screen.findByRole('button', { name: t.agregar })).toBeTruthy();
    expect(pedidos('DELETE')).toHaveLength(1);
  });

  it('CU-07 A6: si la subida falla, avisa con un texto propio, la cita sigue y no quedan archivos', async () => {
    responderSubida = () => errorApi(409, 'TRANSICION_INVALIDA');
    await abrirDetalle();

    await fireEvent.press(screen.getByRole('button', { name: t.agregar }));

    expect(await screen.findByText(t.errores.TRANSICION_INVALIDA ?? '')).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(screen.getByTestId('boton-cancelar')).toBeTruthy();
    temporalesBorrados();
  });

  it('elegir y cancelar la galería no sube nada', async () => {
    mockGaleria.mockResolvedValue({ canceled: true, assets: null });
    await abrirDetalle();

    await fireEvent.press(screen.getByRole('button', { name: t.agregar }));

    await waitFor(() => expect(mockGaleria).toHaveBeenCalledTimes(1));
    expect(pedidos('PUT')).toHaveLength(0);
    expect(screen.getByRole('button', { name: t.agregar })).toBeTruthy();
  });

  it('RN-31: una cita en estado final no ofrece foto de referencia', async () => {
    citaServidor = cita({ estado: 'COMPLETADA', puedeCancelar: false });
    await abrirDetalle();

    expect(screen.queryByTestId('foto-referencia')).toBeNull();
    expect(screen.queryByTestId('foto-referencia-con-foto')).toBeNull();
  });
});

describe('Resumen (70:410)', () => {
  const botonFotoResumen = `${textos.reserva.resumen.fotoAgregar}. ${textos.reserva.resumen.fotoSubtitulo}`;

  beforeEach(() => {
    limpiarBorradorReserva();
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id, iniciaEn: INICIA_EN };
  });

  it('RES-14: la foto elegida se sube tras crear la cita y luego abre Cita lista', async () => {
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByRole('button', { name: botonFotoResumen }));
    expect(await screen.findByTestId('foto-referencia-miniatura')).toBeTruthy();
    // Aún no hay cita: nada se sube hasta confirmar.
    expect(pedidos('PUT')).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(pedidos('PUT')).toHaveLength(1);
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/exito',
      params: { id: BARBERIA_ID, citaId: CITA_ID },
    });
    temporalesBorrados();
  });

  it('CU-07 A6: si la subida falla, la cita queda creada y Cita lista recibe el aviso', async () => {
    responderSubida = () => errorApi(500, 'INTERNO');
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByRole('button', { name: botonFotoResumen }));
    await screen.findByTestId('foto-referencia-miniatura');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/exito',
        params: { id: BARBERIA_ID, citaId: CITA_ID, foto: 'fallo' },
      }),
    );
    temporalesBorrados();
  });

  it('Quitar descarta la foto elegida y no se sube', async () => {
    await renderConConsultas(<ReservaResumen />);

    await fireEvent.press(await screen.findByRole('button', { name: botonFotoResumen }));
    await fireEvent.press(await screen.findByRole('button', { name: t.quitar }));
    temporalesBorrados();
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(pedidos('PUT')).toHaveLength(0);
  });
});

describe('Cita lista (70:556)', () => {
  function abrirExito(parametros: Record<string, string> = {}) {
    mockParametros = { id: BARBERIA_ID, citaId: CITA_ID, ...parametros };
    const cliente = crearClienteConsultas();
    cliente.setQueryData<Cita>(claveCita(CITA_ID), sinFoto(cita()));
    return renderConConsultas(<ReservaExito />, cliente);
  }

  it('RES-14: muestra el aviso de subida fallida y remite al detalle de la cita', async () => {
    await abrirExito({ foto: 'fallo' });

    expect(await screen.findByText(t.falloAlReservar)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.agregar })).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-ver-mi-cita'));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/citas/[id]',
      params: { id: CITA_ID },
    });
    expect(pedidos('PUT')).toHaveLength(0);
  });
});
