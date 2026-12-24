// T5.12: asesor de la app sin elegir barbería (D-48, D-49, D-50, RN-27):
// - Pestaña Asesor directa: renovación preventiva de token (< 60 s) antes de subir la foto a
//   POST /asesor-estilo, borrado de archivos temporales en finally y salto a recomendaciones.
// - Recomendaciones de estilos: 3 estilos con descripción y motivo, Pruébatelo por estilo con
//   DeslizadorAntesDespues (sin guardar foto en caché) y botón "Dónde hacértelo" con descarte RN-27.
// - "Dónde hacértelo": GET /asesor-estilo/barberias paginado → reserva paso 2 con servicioId y
//   consultaEstiloId, además de estado vacío.
import 'react-native-gesture-handler/jestSetup';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { almacenSesion } from '@/api/almacen-sesion';
import {
  claveResultadoAsesorApp,
  type BarberiaPorEstilo,
  type DatosConsultaEstiloApp,
} from '@/api/asesor';
import type { PerfilUsuario } from '@/api/contrato';
import {
  AMBITO_ASESOR_APP,
  descartarFotoAsesor,
  fotoAsesor,
  guardarFotoAsesor,
} from '@/asesor/foto-asesor';
import {
  olvidarSimulacionesAutomaticas,
  reclamarSimulacionAutomatica,
} from '@/asesor/simulacion-automatica';

import PestanaAsesor from '../app/(cliente)/(pestanas)/asesor';
import DondeHacertelo from '../app/(cliente)/asesor/donde-hacertelo';
import RecomendacionesApp from '../app/(cliente)/asesor/recomendaciones';
import { crearClienteConsultas, renderConConsultas } from './utilidades';
import { camara, reiniciarCamaraSimulada } from './camara-simulada';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
const mockTomarFoto = camara.tomarFoto;
const mockBorrados: string[] = [];
const mockAlmacen = new Map<string, string>();
let mockParametros: Record<string, string> = {};

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useNavigation: () => undefined,
  useLocalSearchParams: () => mockParametros,
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil }),
}));
jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// D-133: el recorte tiene sus propias pruebas (recortar-foto); aquí la foto pasa tal cual.
jest.mock('@/asesor/recortar-foto', () => ({
  recortarACabeza: (uri: string) => Promise.resolve({ uri, estado: null }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => {
  const contexto = {
    resize: () => contexto,
    renderAsync: () =>
      Promise.resolve({
        saveAsync: () =>
          Promise.resolve({
            uri: 'file:///cache/ImageManipulator/comprimida-app.jpg',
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
    ruta: string;
    constructor(ruta: string) {
      this.ruta = ruta;
    }
    exists = true;
    size = 900_000;
    delete() {
      mockBorrados.push(this.ruta);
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
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-02T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const RESULTADO_APP: DatosConsultaEstiloApp = {
  consultaId: 'c-app-1',
  rasgos: {
    formaRostro: 'Ovalado',
    tipoCabello: 'Ondulado',
    largoCabello: 'Medio',
    notas: 'Buen volumen arriba',
  },
  sinCoincidencias: false,
  recomendaciones: [
    {
      estilo: {
        codigo: 'fade-bajo',
        nombre: 'Fade bajo',
        descripcion: 'Degradado que empieza sobre la oreja',
      },
      motivo: 'Suaviza los laterales y equilibra tu rostro',
      indicacionBarbero: 'Degradado bajo en los lados y arriba corto con textura.',
      semanasMantenimiento: 2,
      minutosPeinado: 3,
    },
    {
      estilo: {
        codigo: 'pompadour',
        nombre: 'Pompadour',
        descripcion: 'Volumen alto hacia arriba y atrás',
      },
      motivo: 'Aprovecha tu cabello ondulado',
      indicacionBarbero: 'Lados cortos a tijera y volumen arriba hacia atrás.',
      semanasMantenimiento: 3,
      minutosPeinado: 10,
    },
  ],
  pruebasRestantes: 4,
  renuevaEn: '2026-12-02T05:00:00.000Z',
  pruebateloDisponible: true,
};

const OPCION_CENTRO: BarberiaPorEstilo = {
  barberia: {
    id: 'b-centro',
    nombre: 'Barbería Centro',
    direccion: 'Av. 9 de Octubre 100',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '0.00',
    totalResenas: 0,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '8.00',
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: {
    id: 's-fade',
    nombre: 'Degradado fade',
    descripcion: 'Con terminación a navaja',
    precio: '10.00',
    duracionMinutos: 30,
  },
  precioDesde: '10.00',
  duracionMinutos: 30,
  fotosPortafolio: [],
};

const FOTO_MEMORIA = 'data:image/jpeg;base64,Rk9UTw==';
const SIMULADA_BASE64 = 'U0lNVUxBREE=';

function aBase64Url(objeto: unknown): string {
  return btoa(JSON.stringify(objeto)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function crearJwt(expSegundos: number): string {
  return `${aBase64Url({ alg: 'HS256', typ: 'JWT' })}.${aBase64Url({ sub: 'u1', exp: expSegundos })}.firma`;
}

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

beforeEach(async () => {
  reiniciarCamaraSimulada();
  jest.clearAllMocks();
  // Estas pruebas cubren el Pruébatelo manual: la simulación automática de 'c-app-1' ya se pidió.
  olvidarSimulacionesAutomaticas();
  reclamarSimulacionAutomatica('c-app-1');
  mockAlmacen.clear();
  mockBorrados.length = 0;
  mockParametros = {};
  descartarFotoAsesor();
  await almacenSesion.limpiar();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T5.12: flujo completo del asesor de la app (D-48 a D-50)', () => {
  it('renueva un token próximo a vencer (< 60 s) antes de subir a POST /asesor-estilo, borra temporales y navega a recomendaciones', async () => {
    const jwtPorVencer = crearJwt(Math.floor(Date.now() / 1000) + 20);
    const jwtFresco = crearJwt(Math.floor(Date.now() / 1000) + 900);
    await almacenSesion.guardar({
      tokenAcceso: jwtPorVencer,
      tokenRenovacion: 'renovacion-1',
    });
    mockTomarFoto.mockResolvedValueOnce({ uri: 'file:///cache/Camera/selfie-app.jpg' });
    fetchSimulado.mockImplementation(async (url) => {
      if (url.endsWith('/autenticacion/renovar')) {
        return respuesta(200, {
          datos: { tokenAcceso: jwtFresco, tokenRenovacion: 'renovacion-2' },
        });
      }
      if (url.endsWith('/asesor-estilo/cortes-disponibles')) {
        return respuesta(200, { datos: { hayCortes: true } });
      }
      if (url.endsWith('/asesor-estilo')) {
        return respuesta(200, { datos: RESULTADO_APP });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
    });

    await renderConConsultas(<PestanaAsesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    // T10.84: solo la foto de frente; se pasa a la revisión sin perfil y se analiza.
    // «Revisar mis fotos» sale a los 20 s o si la cámara no puede escanear (D-127): aquí, lo segundo.
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/asesor/recomendaciones'),
    );
    const urls = fetchSimulado.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      'http://api.prueba/api/v1/asesor-estilo/cortes-disponibles',
      'http://api.prueba/api/v1/autenticacion/renovar',
      'http://api.prueba/api/v1/asesor-estilo',
    ]);
    const opcionesAsesor = fetchSimulado.mock.calls[2]?.[1];
    expect((opcionesAsesor?.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${jwtFresco}`,
    );
    expect(mockBorrados).toEqual([
      'file:///cache/ImageManipulator/comprimida-app.jpg',
      'file:///cache/Camera/selfie-app.jpg',
    ]);
    expect(fotoAsesor(AMBITO_ASESOR_APP)).toBe(FOTO_MEMORIA);
  });

  it('D-128: RecomendacionesApp muestra la foto de referencia, la ficha del corte y el botón fijo que sigue a la opción abierta (RN-27)', async () => {
    guardarFotoAsesor(AMBITO_ASESOR_APP, FOTO_MEMORIA);
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesorApp, RESULTADO_APP);
    fetchSimulado.mockImplementation(async (url) => {
      if (url.includes('/asesor-estilo/barberias')) {
        const esFade = url.includes('estilo=fade-bajo');
        return respuesta(200, {
          datos: esFade
            ? [
                {
                  ...OPCION_CENTRO,
                  fotosPortafolio: [
                    { id: 'fp-1', url: 'https://archivos.prueba/fade-1.jpg', estilo: 'fade-bajo' },
                    { id: 'fp-2', url: 'https://archivos.prueba/fade-2.jpg', estilo: 'fade-bajo' },
                  ],
                },
              ]
            : [],
          meta: { pagina: 1, limite: 3, total: esFade ? 1 : 0 },
        });
      }
      if (url.endsWith('/asesor-estilo/pruebatelo')) {
        return respuesta(200, {
          datos: {
            imagen: SIMULADA_BASE64,
            tipoMime: 'image/png',
            pruebasRestantes: 1,
            renuevaEn: '2026-12-02T05:00:00.000Z',
          },
        });
      }
      return respuesta(404, {});
    });
    // La simulación automática ya se pidió para este análisis: aquí se prueba el botón.
    reclamarSimulacionAutomatica(RESULTADO_APP.consultaId);

    const anexar = jest.spyOn(FormData.prototype, 'append');
    await renderConConsultas(<RecomendacionesApp />, cliente);

    expect(await screen.findByTestId('opcion-abierta-fade-bajo')).toBeTruthy();
    expect(screen.getByTestId('chip-rasgo-rostro')).toHaveTextContent('Rostro ovalado');
    expect(screen.getByTestId('etiqueta-mejor-opcion')).toHaveTextContent('Mejor opción');
    expect(screen.getByText('Suaviza los laterales y equilibra tu rostro')).toBeTruthy();
    expect(screen.getByTestId('mantenimiento-fade-bajo')).toHaveTextContent(/cada 2 semanas/);
    expect(screen.getByTestId('peinado-fade-bajo')).toHaveTextContent(/3 minutos/);
    expect(screen.getByTestId('dile-a-tu-barbero-fade-bajo')).toHaveTextContent(
      /Degradado bajo en los lados/,
    );
    // Una sola foto real de referencia; el estilo sin fotos no deja marco.
    expect(await screen.findByTestId('foto-referencia-fade-bajo')).toBeTruthy();
    expect(screen.getAllByTestId(/^foto-referencia-/)).toHaveLength(1);
    expect(screen.queryByTestId('miniatura-referencia-pompadour')).toBeNull();
    expect(screen.getByTestId('boton-donde-hacertelo')).toHaveTextContent(
      'Dónde hacerme un Fade bajo',
    );

    await fireEvent.press(screen.getByTestId('boton-ver-como-fade-bajo'));
    expect(await screen.findByTestId('pruebatelo-resultado-fade-bajo')).toBeTruthy();
    expect(anexar).toHaveBeenCalledWith('estilo', 'fade-bajo');
    anexar.mockRestore();

    await fireEvent.press(screen.getByTestId('abrir-pompadour'));
    expect(screen.getByTestId('boton-donde-hacertelo')).toHaveTextContent(
      'Dónde hacerme un Pompadour',
    );

    await fireEvent.press(screen.getByTestId('boton-donde-hacertelo'));

    // T10.81: ir a «Dónde hacértelo» no descarta la foto (se puede volver); salir del asesor sí.
    expect(fotoAsesor(AMBITO_ASESOR_APP)).not.toBeNull();
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/asesor/donde-hacertelo',
      params: { estilo: 'pompadour', consultaEstiloId: 'c-app-1' },
    });
  });

  it('DondeHacertelo lista barberías de GET /asesor-estilo/barberias y salta a reserva paso 2 con servicioId y consultaEstiloId', async () => {
    mockParametros = { estilo: 'fade-bajo', consultaEstiloId: 'c-app-1' };
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, { datos: [OPCION_CENTRO], meta: { pagina: 1, limite: 10, total: 1 } }),
    );

    await renderConConsultas(<DondeHacertelo />);

    expect(await screen.findByText('Barbería Centro')).toBeTruthy();
    expect(screen.getByText('Servicio: Degradado fade')).toBeTruthy();
    expect(screen.getByText('$10 · 30 min')).toBeTruthy();
    expect(fetchSimulado.mock.calls[0]?.[0]).toBe(
      'http://api.prueba/api/v1/asesor-estilo/barberias?estilo=fade-bajo&pagina=1&limite=10',
    );

    await fireEvent.press(screen.getByTestId('reservar-estilo-b-centro'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: {
        id: 'b-centro',
        servicioId: 's-fade',
        consultaEstiloId: 'c-app-1',
        estilo: 'fade-bajo',
        sinPasoServicio: '1',
      },
    });
  });

  it('DondeHacertelo muestra estado vacío cuando ninguna barbería ofrece el estilo', async () => {
    mockParametros = { estilo: 'mullet', consultaEstiloId: 'c-app-1' };
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } }),
    );

    await renderConConsultas(<DondeHacertelo />);

    expect(await screen.findByTestId('donde-hacertelo-vacio')).toBeTruthy();
    expect(screen.getByText('Aún no hay barberías con este estilo')).toBeTruthy();
  });
});

describe('D-131: el asesor sin barbería pregunta antes si hay cortes que recomendar', () => {
  const sinSesion = async () => {
    await almacenSesion.guardar({
      tokenAcceso: crearJwt(Math.floor(Date.now() / 1000) + 900),
      tokenRenovacion: 'renovacion-1',
    });
  };

  it('sin cortes lo dice al entrar, sin cámara ni fotos, y lleva a Explorar', async () => {
    await sinSesion();
    fetchSimulado.mockImplementation(async () => respuesta(200, { datos: { hayCortes: false } }));

    await renderConConsultas(<PestanaAsesor />);

    expect(await screen.findByTestId('asesor-sin-cortes')).toBeTruthy();
    expect(screen.queryByTestId('boton-capturar')).toBeNull();
    expect(screen.queryByTestId('casilla-consentimiento')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-explorar-barberias'));
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/(pestanas)/explorar');
  });

  it('si no se puede leer, deja entrar', async () => {
    await sinSesion();
    fetchSimulado.mockImplementation(async () =>
      respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'x' } }),
    );

    await renderConConsultas(<PestanaAsesor />);

    expect(await screen.findByTestId('boton-capturar')).toBeTruthy();
    expect(screen.queryByTestId('asesor-sin-cortes')).toBeNull();
  });

  it('SIN_CORTES_DISPONIBLES al enviar muestra el mismo aviso y borra las fotos (RN-27)', async () => {
    await sinSesion();
    mockTomarFoto.mockResolvedValueOnce({ uri: 'file:///cache/Camera/selfie-app.jpg' });
    fetchSimulado.mockImplementation(async (url) => {
      if (url.endsWith('/asesor-estilo/cortes-disponibles')) {
        return respuesta(200, { datos: { hayCortes: true } });
      }
      return respuesta(409, {
        error: { codigo: 'SIN_CORTES_DISPONIBLES', mensaje: 'Todavía no hay cortes' },
      });
    });

    await renderConConsultas(<PestanaAsesor />);
    await fireEvent.press(await screen.findByTestId('boton-capturar'));
    await screen.findByTestId('guia-perfil');
    await act(async () => camara.alSinAnalisis?.('front'));
    await fireEvent.press(await screen.findByTestId('boton-ir-a-revision'));
    await fireEvent.press(await screen.findByTestId('boton-analizar-fotos'));

    expect(await screen.findByTestId('asesor-sin-cortes')).toBeTruthy();
    expect(mockBorrados).toContain('file:///cache/Camera/selfie-app.jpg');
    expect(fotoAsesor(AMBITO_ASESOR_APP)).toBeNull();
  });
});
