// E4D.D (T10.13, D-72, IA-10, RES-14, RN-27):
// - Guardar la simulación de Pruébatelo en la galería (permiso solo escritura, borrado de temporal,
//   aviso corto sin bloquear si se niega el permiso).
// - "Dónde hacerme un <estilo>" → reserva/resumen: foto preseleccionada mediante almacén en memoria
//   (nunca en parámetros de ruta), subir por PUT /citas/:id/foto-referencia, Cambiar, Quitar y
//   limpieza al salir del flujo (donde-hacertelo o LayoutReserva).
import 'react-native-gesture-handler/jestSetup';

import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import {
  claveResultadoAsesor,
  claveResultadoAsesorApp,
  type DatosConsultaEstilo,
  type DatosConsultaEstiloApp,
} from '@/api/asesor';
import type { CitaConFoto, DetalleBarberia, ServicioBarberia } from '@/api/contrato';
import { AMBITO_ASESOR_APP, descartarFotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import {
  olvidarSimulacionesAutomaticas,
  reclamarSimulacionAutomatica,
} from '@/asesor/simulacion-automatica';
import {
  descartarFotoPruebateloReserva,
  fotoPruebateloReserva,
  guardarFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import { textos } from '@/textos';

import DondeHacertelo from '../app/(cliente)/asesor/donde-hacertelo';
import RecomendacionesApp from '../app/(cliente)/asesor/recomendaciones';
import RecomendacionesBarberia from '../app/(cliente)/barberias/[id]/asesor/recomendaciones';
import LayoutReserva from '../app/(cliente)/barberias/[id]/reserva/_layout';
import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const CONSULTA_ID = '55555555-5555-4555-8555-555555555555';
const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const SERVICIO_ID = '11111111-1111-4111-8111-111111111111';
const CITA_ID = '66666666-6666-4666-8666-666666666666';
const INICIA_EN = '2026-12-02T18:00:00.000Z';
const SIMULADA_BASE64 = 'U0lNVUxBREE=';
const SIMULADA_DATA_URI = `data:image/jpeg;base64,${SIMULADA_BASE64}`;
const FOTO_GALERIA = 'file:///cache/ImagePicker/otra.jpg';
const FOTO_COMPRIMIDA = 'file:///cache/ImageManipulator/comprimida-pruebatelo.jpg';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockPedirPermiso = jest.fn();
const mockCrearAsset = jest.fn();
const mockGaleria = jest.fn();
const mockEscritos: { uri: string; contenido: string; encoding?: string }[] = [];
const mockBorrados: string[] = [];
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function Stack({ children }: { children?: React.ReactNode }) {
    return React.createElement(View, { testID: 'stack-reserva' }, children);
  }
  function Screen() {
    return null;
  }
  Stack.Screen = Screen;
  return {
    Stack,
    useLocalSearchParams: () => mockParametros,
    useNavigation: () => ({ getParent: () => undefined }),
    useRouter: () => ({
      push: mockEmpujar,
      back: mockVolver,
      replace: mockReemplazar,
      dismissTo: mockDescartarHasta,
      canGoBack: () => true,
    }),
    useFocusEffect: (efecto: () => void | (() => void)) =>
      jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockPedirPermiso(...args),
  Asset: {
    create: (...args: unknown[]) => mockCrearAsset(...args),
  },
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args: unknown[]) => mockGaleria(...args),
}));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: () => contexto,
    renderAsync: () =>
      Promise.resolve({
        saveAsync: () => Promise.resolve({ uri: FOTO_COMPRIMIDA, base64: 'Q09NUA==' }),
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
    exists = true;
    size = 800_000;
    constructor(...partes: (string | { uri: string })[]) {
      if (partes.length === 1 && typeof partes[0] === 'string') {
        this.uri = partes[0];
      } else {
        const [base, ...resto] = partes;
        const prefijo = typeof base === 'string' ? base : (base?.uri ?? 'file:///cache/');
        const normalizado = prefijo.endsWith('/') ? prefijo : `${prefijo}/`;
        this.uri = `${normalizado}${resto.join('/')}`;
      }
      this.name = this.uri.split('/').pop() ?? 'referencia.jpg';
    }
    write(contenido: string, opciones?: { encoding?: string }) {
      mockEscritos.push({ uri: this.uri, contenido, encoding: opciones?.encoding });
      return Promise.resolve();
    }
    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff]));
    }
    delete() {
      mockBorrados.push(this.uri);
    }
  },
}));

const RESULTADO_APP: DatosConsultaEstiloApp = {
  consultaId: CONSULTA_ID,
  rasgos: {
    formaRostro: 'ovalado',
    tipoCabello: 'ondulado',
    largoCabello: 'medio',
    notas: 'Buen volumen arriba.',
  },
  sinCoincidencias: false,
  recomendaciones: [
    {
      estilo: {
        codigo: 'fade-bajo',
        nombre: 'Fade bajo',
        descripcion: 'Degradado suave sobre la oreja.',
      },
      motivo: 'Equilibra el contorno del rostro.',
      indicacionBarbero: 'Degradado bajo en los lados y arriba con textura.',
      semanasMantenimiento: 2,
      minutosPeinado: 3,
    },
  ],
  pruebasRestantes: 4,
  renuevaEn: '2026-12-07T05:00:00.000Z',
  pruebateloDisponible: true,
};

const SERVICIO: ServicioBarberia = {
  id: SERVICIO_ID,
  nombre: 'Fade bajo',
  descripcion: null,
  precio: '12.00',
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
  calificacionPromedio: '4.90',
  totalResenas: 12,
  cierraA: null,
  esFavorita: false,
  precioDesde: '12.00',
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

const CITA_CREADA: CitaConFoto = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: INICIA_EN,
  terminaEn: '2026-12-02T18:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '12.00',
  notas: null,
  anticipoVenceEn: null,
  barberia: {
    id: BARBERIA_ID,
    nombre: DETALLE.nombre,
    direccion: DETALLE.direccion,
    telefono: DETALLE.telefono,
    urlPortada: null,
    zonaHoraria: DETALLE.zonaHoraria,
    latitud: null,
    longitud: null,
  },
  servicio: { id: SERVICIO_ID, nombre: SERVICIO.nombre },
  barbero: {
    id: '22222222-2222-4222-8222-222222222222',
    nombreVisible: 'Carlos',
    urlFoto: null,
  },
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  puedeCancelar: true,
  cancelableHastaEn: '2026-12-02T16:00:00.000Z',
  anticipoPagado: '0.00',
  urlFotoReferencia: 'https://almacen.prueba/citas/66/referencia.jpg?firma=1',
  tieneResena: false,
  puedeResenar: false,
  resena: null,
};

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function apiReserva() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const ruta = new URL(url).pathname;
    if (opciones?.method === 'POST' && ruta.endsWith('/asesor-estilo/pruebatelo')) {
      return respuesta(200, {
        datos: {
          imagen: SIMULADA_BASE64,
          tipoMime: 'image/jpeg',
          pruebasRestantes: 1,
          renuevaEn: '2026-12-07T05:00:00.000Z',
        },
      });
    }
    if (ruta.endsWith('/asesor-estilo/barberias')) {
      return respuesta(200, {
        datos: [
          {
            barberia: {
              id: BARBERIA_ID,
              nombre: DETALLE.nombre,
              direccion: DETALLE.direccion,
              urlPortada: null,
              abierta: true,
            },
            servicio: { id: SERVICIO_ID, nombre: SERVICIO.nombre },
            precioDesde: '12.00',
            duracionMinutos: 30,
          },
        ],
        meta: { pagina: 1, limite: 10, total: 1 },
      });
    }
    if (ruta.endsWith(`/barberias/${BARBERIA_ID}`)) return respuesta(200, { datos: DETALLE });
    if (ruta.endsWith(`/barberias/${BARBERIA_ID}/servicios`)) {
      return respuesta(200, { datos: [SERVICIO] });
    }
    if (ruta.endsWith(`/barberias/${BARBERIA_ID}/barberos`)) return respuesta(200, { datos: [] });
    if (opciones?.method === 'POST' && ruta.endsWith('/citas')) {
      return respuesta(201, { datos: CITA_CREADA });
    }
    if (opciones?.method === 'PUT' && ruta.endsWith(`/citas/${CITA_ID}/foto-referencia`)) {
      return respuesta(200, { datos: CITA_CREADA });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
  });
}

function pedidosFoto() {
  return fetchSimulado.mock.calls.filter(
    ([url, opciones]) =>
      opciones?.method === 'PUT' && new URL(url).pathname.endsWith('/foto-referencia'),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockEscritos.length = 0;
  mockBorrados.length = 0;
  mockParametros = {};
  // Estas pruebas cubren el Pruébatelo manual: la simulación automática ya se pidió.
  olvidarSimulacionesAutomaticas();
  reclamarSimulacionAutomatica(CONSULTA_ID);
  descartarFotoAsesor();
  descartarFotoPruebateloReserva();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  apiReserva();
});

afterEach(() => {
  descartarFotoAsesor();
  descartarFotoPruebateloReserva();
});

describe('D-72 (T10.11): guardar simulación de Pruébatelo en la galería', () => {
  async function montarConSimulacion() {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesorApp, RESULTADO_APP);
    guardarFotoAsesor(AMBITO_ASESOR_APP, 'data:image/jpeg;base64,Uk9TVFJP');
    await renderConConsultas(<RecomendacionesApp />, cliente);

    await fireEvent.press(screen.getByTestId('boton-ver-como-fade-bajo'));
    await screen.findByTestId('pruebatelo-resultado-fade-bajo');
  }

  it('pide permiso de solo escritura, guarda el asset y borra el archivo temporal en finally', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: true });
    mockCrearAsset.mockResolvedValue({ id: 'asset-1' });
    await montarConSimulacion();

    await fireEvent.press(screen.getByTestId('boton-guardar-galeria'));

    await waitFor(() =>
      expect(screen.getByTestId('boton-guardar-galeria')).toHaveTextContent('Guardada'),
    );
    expect(mockPedirPermiso).toHaveBeenCalledWith(true);
    expect(mockEscritos).toHaveLength(1);
    expect(mockEscritos[0]).toMatchObject({
      contenido: SIMULADA_BASE64,
      encoding: 'base64',
    });
    const uriEscrito = mockEscritos[0]!.uri;
    expect(uriEscrito.startsWith('file:///cache/')).toBe(true);
    expect(mockCrearAsset).toHaveBeenCalledWith(uriEscrito);
    // El archivo temporal se borra siempre al terminar.
    expect(mockBorrados).toContain(uriEscrito);
  });

  it('si el usuario niega el permiso muestra aviso corto y no bloquea el flujo', async () => {
    mockPedirPermiso.mockResolvedValue({ granted: false });
    await montarConSimulacion();

    await fireEvent.press(screen.getByTestId('boton-guardar-galeria'));

    const aviso = await screen.findByTestId('aviso-guardar-galeria');
    expect(aviso).toHaveTextContent(textos.asesor.sinPermisoGaleria);
    expect(mockEscritos).toHaveLength(0);
    expect(mockCrearAsset).not.toHaveBeenCalled();

    // No bloquea nada: sigue pudiendo continuar a "Dónde hacerme un Fade bajo".
    await fireEvent.press(screen.getByTestId('boton-donde-hacertelo'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/asesor/donde-hacertelo',
      params: { estilo: 'fade-bajo', consultaEstiloId: CONSULTA_ID },
    });
  });
});

describe('D-72 (T10.12): foto de Pruébatelo preseleccionada en la reserva', () => {
  async function montarResumenConPruebatelo() {
    guardarFotoPruebateloReserva({
      consultaEstiloId: CONSULTA_ID,
      dataUri: SIMULADA_DATA_URI,
      base64: SIMULADA_BASE64,
      tipoMime: 'image/jpeg',
    });
    mockParametros = {
      id: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      iniciaEn: INICIA_EN,
      consultaEstiloId: CONSULTA_ID,
    };
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('ticket-resumen');
  }

  it('pasa la simulación por almacén en memoria (nunca por params), la preselecciona, la sube y borra temporales', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesorApp, RESULTADO_APP);
    guardarFotoAsesor(AMBITO_ASESOR_APP, 'data:image/jpeg;base64,Uk9TVFJP');
    await renderConConsultas(<RecomendacionesApp />, cliente);

    await fireEvent.press(screen.getByTestId('boton-ver-como-fade-bajo'));
    await screen.findByTestId('pruebatelo-resultado-fade-bajo');
    await fireEvent.press(screen.getByTestId('boton-donde-hacertelo'));

    // Ninguna imagen ni base64 viaja en los parámetros de ruta.
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/asesor/donde-hacertelo',
      params: { estilo: 'fade-bajo', consultaEstiloId: CONSULTA_ID },
    });
    expect(fotoPruebateloReserva(CONSULTA_ID)?.dataUri).toBe(SIMULADA_DATA_URI);

    // En el resumen llega preseleccionada como foto de referencia.
    mockParametros = {
      id: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      iniciaEn: INICIA_EN,
      consultaEstiloId: CONSULTA_ID,
    };
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('ticket-resumen');

    expect(screen.getByTestId('foto-referencia-con-foto')).toBeTruthy();
    expect(screen.getByTestId('foto-referencia-miniatura').props.source).toEqual([
      { uri: SIMULADA_DATA_URI },
    ]);

    // Confirmar sube la foto por PUT /citas/:id/foto-referencia, limpia el almacén y borra temporales.
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalled());

    expect(pedidosFoto()).toHaveLength(1);
    expect(fotoPruebateloReserva()).toBeNull();
    expect(mockEscritos).toHaveLength(1);
    expect(mockBorrados).toEqual(expect.arrayContaining([mockEscritos[0]!.uri, FOTO_COMPRIMIDA]));
  });

  it('permite Cambiar la foto preseleccionada por otra de la galería y descarta la de Pruébatelo', async () => {
    mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: FOTO_GALERIA }] });
    await montarResumenConPruebatelo();

    await fireEvent.press(screen.getByTestId('foto-referencia-cambiar'));
    await waitFor(() =>
      expect(screen.getByTestId('foto-referencia-miniatura').props.source).toEqual([
        { uri: FOTO_COMPRIMIDA },
      ]),
    );

    expect(fotoPruebateloReserva()).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalled());

    expect(pedidosFoto()).toHaveLength(1);
    expect(mockEscritos).toHaveLength(0);
    expect(mockBorrados).toEqual(expect.arrayContaining([FOTO_GALERIA, FOTO_COMPRIMIDA]));
  });

  it('permite Quitar la foto preseleccionada sin subir foto al confirmar', async () => {
    await montarResumenConPruebatelo();

    await fireEvent.press(screen.getByTestId('foto-referencia-quitar'));
    expect(screen.queryByTestId('foto-referencia-con-foto')).toBeNull();
    expect(screen.getByTestId('foto-referencia')).toBeTruthy();
    expect(fotoPruebateloReserva()).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() => expect(mockReemplazar).toHaveBeenCalled());
    expect(pedidosFoto()).toHaveLength(0);
  });

  it('reservar, volver atrás (desmontar reserva) y elegir otra barbería conserva la foto en Resumen', async () => {
    const BARBERIA_2_ID = '9c0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f99';
    const SERVICIO_2_ID = '33333333-3333-4333-8333-333333333333';
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith(`/barberias/${BARBERIA_2_ID}`)) {
        return respuesta(200, {
          datos: { ...DETALLE, id: BARBERIA_2_ID, nombre: 'Barbería Sur' },
        });
      }
      if (ruta.endsWith(`/barberias/${BARBERIA_2_ID}/servicios`)) {
        return respuesta(200, { datos: [{ ...SERVICIO, id: SERVICIO_2_ID }] });
      }
      if (ruta.endsWith(`/barberias/${BARBERIA_2_ID}/barberos`)) {
        return respuesta(200, { datos: [] });
      }
      if (ruta.endsWith('/asesor-estilo/barberias')) {
        return respuesta(200, {
          datos: [
            {
              barberia: {
                id: BARBERIA_ID,
                nombre: DETALLE.nombre,
                direccion: DETALLE.direccion,
                urlPortada: null,
                abierta: true,
              },
              servicio: { id: SERVICIO_ID, nombre: SERVICIO.nombre },
              precioDesde: '12.00',
              duracionMinutos: 30,
            },
            {
              barberia: {
                id: BARBERIA_2_ID,
                nombre: 'Barbería Sur',
                direccion: 'Av. 9 de Octubre 200',
                urlPortada: null,
                abierta: true,
              },
              servicio: { id: SERVICIO_2_ID, nombre: SERVICIO.nombre },
              precioDesde: '14.00',
              duracionMinutos: 30,
            },
          ],
          meta: { pagina: 1, limite: 10, total: 2 },
        });
      }
      if (opciones?.method === 'POST' && ruta.endsWith('/citas')) {
        return respuesta(201, { datos: CITA_CREADA });
      }
      if (opciones?.method === 'PUT' && ruta.endsWith(`/citas/${CITA_ID}/foto-referencia`)) {
        return respuesta(200, { datos: CITA_CREADA });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
    });

    guardarFotoPruebateloReserva({
      consultaEstiloId: CONSULTA_ID,
      dataUri: SIMULADA_DATA_URI,
      base64: SIMULADA_BASE64,
      tipoMime: 'image/jpeg',
    });

    // Entra al flujo de reserva de la barbería 1 y vuelve atrás (LayoutReserva se desmonta).
    const reserva1 = await renderConConsultas(<LayoutReserva />);
    await reserva1.unmount();
    expect(fotoPruebateloReserva(CONSULTA_ID)?.dataUri).toBe(SIMULADA_DATA_URI);

    // En Dónde hacértelo elige la barbería 2; también al desmontar Dónde hacértelo la foto sigue viva.
    mockParametros = { estilo: 'fade-bajo', consultaEstiloId: CONSULTA_ID };
    const donde = await renderConConsultas(<DondeHacertelo />);
    await fireEvent.press(await screen.findByTestId(`reservar-estilo-${BARBERIA_2_ID}`));
    await donde.unmount();
    expect(fotoPruebateloReserva(CONSULTA_ID)?.dataUri).toBe(SIMULADA_DATA_URI);

    // Al llegar al Resumen de la barbería 2, la simulación sigue preseleccionada.
    mockParametros = {
      id: BARBERIA_2_ID,
      servicioId: SERVICIO_2_ID,
      iniciaEn: INICIA_EN,
      consultaEstiloId: CONSULTA_ID,
    };
    await renderConConsultas(<ReservaResumen />);
    await screen.findByTestId('ticket-resumen');

    expect(screen.getByTestId('foto-referencia-con-foto')).toBeTruthy();
    expect(screen.getByTestId('foto-referencia-miniatura').props.source).toEqual([
      { uri: SIMULADA_DATA_URI },
    ]);
  });

  it('salir de Recomendaciones (app y barbería) descarta la foto preseleccionada', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesorApp, RESULTADO_APP);
    guardarFotoPruebateloReserva({
      consultaEstiloId: CONSULTA_ID,
      dataUri: SIMULADA_DATA_URI,
      base64: SIMULADA_BASE64,
      tipoMime: 'image/jpeg',
    });

    const vistaApp = await renderConConsultas(<RecomendacionesApp />, cliente);
    expect(fotoPruebateloReserva(CONSULTA_ID)).not.toBeNull();
    await vistaApp.unmount();
    expect(fotoPruebateloReserva()).toBeNull();

    // Lo mismo cuando la consulta nace desde el asesor de una barbería.
    const resultadoBarberia: DatosConsultaEstilo = {
      consultaId: CONSULTA_ID,
      rasgos: RESULTADO_APP.rasgos,
      sinCoincidencias: false,
      recomendaciones: [
        {
          servicio: { ...SERVICIO, etiquetasEstilo: ['fade-bajo'] },
          estilo: null,
          motivo: 'Equilibra el rostro.',
          indicacionBarbero: 'Degradado bajo en los lados y arriba con textura.',
          semanasMantenimiento: 2,
          minutosPeinado: 3,
          barberos: [],
        },
      ],
      pruebasRestantes: 4,
      renuevaEn: RESULTADO_APP.renuevaEn,
      pruebateloDisponible: true,
    };
    cliente.setQueryData(claveResultadoAsesor(BARBERIA_ID), resultadoBarberia);
    guardarFotoPruebateloReserva({
      consultaEstiloId: CONSULTA_ID,
      dataUri: SIMULADA_DATA_URI,
      base64: SIMULADA_BASE64,
      tipoMime: 'image/jpeg',
    });
    mockParametros = { id: BARBERIA_ID };
    const vistaBarberia = await renderConConsultas(<RecomendacionesBarberia />, cliente);
    expect(fotoPruebateloReserva(CONSULTA_ID)).not.toBeNull();
    await vistaBarberia.unmount();
    expect(fotoPruebateloReserva()).toBeNull();
  });
});
