// E4D.AH (D-116): «Tu teléfono» en el Resumen de la primera cita. Sin teléfono se pide al confirmar:
// primero PATCH /usuarios/yo y luego POST /citas; con teléfono el Resumen queda como antes. El perfil
// se lee de la caché (el Resumen nunca espera a que cargue) y la API decide con TELEFONO_REQUERIDO.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type {
  BarberoBarberia,
  Cita,
  DetalleBarberia,
  EntradaCrearCita,
  PerfilUsuario,
  ServicioBarberia,
} from '@/api/contrato';
import { CLAVE_PERFIL } from '@/api/claves-sesion';
import { limpiarBorradorReserva } from '@/reserva/borrador-reserva';

import ReservaResumen from '../app/(cliente)/barberias/[id]/reserva/resumen';
import { crearClienteConsultas, renderConConsultas } from './utilidades';
import { comprobarCampoCelular } from './celulares';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '66666666-6666-4666-8666-666666666666';
const INICIA_EN = '2026-12-02T18:00:00.000Z'; // 13:00 en Guayaquil

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockCambiarParametros = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    dismissTo: mockDescartarHasta,
    setParams: mockCambiarParametros,
    canGoBack: () => true,
  }),
  // Sin navegador real: el efecto corre al montar, como al recibir el foco.
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
};
const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};
const DETALLE: DetalleBarberia = {
  id: ID,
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
const CITA: Cita = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: INICIA_EN,
  terminaEn: '2026-12-02T18:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '25.00',
  notas: null,
  anticipoVenceEn: null,
  barberia: { id: ID, nombre: 'La Navaja', direccion: 'Av. Amazonas 123', telefono: '0991234567' },
  servicio: { id: CORTE.id, nombre: 'Corte' },
  // Con Cualquiera disponible la API asigna un barbero (CU-07 A3).
  barbero: { id: LUIS.id, nombreVisible: 'Luis', urlFoto: null },
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  puedeCancelar: true,
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function errorApi(status: number, codigo: string, detalles?: unknown) {
  return respuesta(status, { error: { codigo, mensaje: 'x', detalles } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// `crear` responde a POST /citas; por defecto, 201 con la cita.
function api(
  crear: () => Promise<Response> = async () => respuesta(201, { datos: CITA }),
  editar: () => Promise<Response> = async () => respuesta(200, { datos: PERFIL_CON_TELEFONO }),
) {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const { pathname: ruta, searchParams } = new URL(url);
    if (ruta === '/api/v1/usuarios/yo' && opciones?.method === 'PATCH') return editar();
    if (ruta === '/api/v1/citas' && opciones?.method === 'POST') return crear();
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
    if (ruta.endsWith('/disponibilidad/dias')) {
      return respuesta(200, {
        datos: [
          {
            fecha: '2026-12-02',
            disponible: true,
            libres: 1,
            cerrado: false,
            primerInicio: INICIA_EN,
          },
        ],
      });
    }
    if (ruta.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha') ?? '';
      return respuesta(200, { datos: { fecha, horarios: [{ iniciaEn: INICIA_EN }] } });
    }
    if (ruta === `/api/v1/barberias/${ID}`) return respuesta(200, { datos: DETALLE });
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

function envios(): EntradaCrearCita[] {
  return fetchSimulado.mock.calls
    .filter(
      ([url, opciones]) => new URL(url).pathname === '/api/v1/citas' && opciones?.method === 'POST',
    )
    .map(([, opciones]) => JSON.parse(String(opciones.body)) as EntradaCrearCita);
}

const PERFIL_CON_TELEFONO: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-05T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
const PERFIL_SIN_TELEFONO: PerfilUsuario = {
  ...PERFIL_CON_TELEFONO,
  telefono: null,
  perfilCompleto: false,
};

function clienteConPerfil(perfil?: PerfilUsuario) {
  const cliente = crearClienteConsultas();
  if (perfil) cliente.setQueryData(CLAVE_PERFIL, perfil);
  return cliente;
}

// Llamadas al fetch simulado, en orden, como «MÉTODO ruta».
function llamadas(): string[] {
  return fetchSimulado.mock.calls
    .map(([url, opciones]) => `${opciones?.method ?? 'GET'} ${new URL(url).pathname}`)
    .filter((llamada) => /^(POST \/api\/v1\/citas|PATCH \/api\/v1\/usuarios\/yo)$/.test(llamada));
}

function cuerposPatch(): unknown[] {
  return fetchSimulado.mock.calls
    .filter(
      ([url, op]) => new URL(url).pathname === '/api/v1/usuarios/yo' && op?.method === 'PATCH',
    )
    .map(([, op]) => JSON.parse(String(op.body)));
}

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date('2026-12-01T15:00:00.000Z'),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  limpiarBorradorReserva();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  mockParametros = { id: ID, servicioId: CORTE.id, iniciaEn: INICIA_EN };
});

async function escribirTelefono(texto: string) {
  await fireEvent.changeText(await screen.findByTestId('campo-telefono-reserva'), texto);
}

describe('D-116: Resumen con teléfono guardado', () => {
  it('queda como antes: sin bloque «Tu teléfono» y confirma sin tocar el perfil', async () => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_CON_TELEFONO));

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('bloque-telefono-reserva')).toBeNull();
    expect(llamadas()).toEqual(['POST /api/v1/citas']);
  });

  it('si el perfil no está en la caché (no cargó o sin conexión) no espera: se ve como hoy y la API decide', async () => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil());

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('bloque-telefono-reserva')).toBeNull();
    expect(llamadas()).toEqual(['POST /api/v1/citas']);
  });
});

describe('D-116: Resumen sin teléfono', () => {
  it('muestra «Tu teléfono» con el prefijo +593 y la ayuda, entre el ticket y «Para tu barbero»', async () => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));

    expect(await screen.findByTestId('bloque-telefono-reserva')).toBeTruthy();
    expect(screen.getByText('Tu teléfono')).toBeTruthy();
    expect(
      screen.getByText('Para que la barbería pueda contactarte si hay un cambio en tu cita.'),
    ).toBeTruthy();
    expect(screen.queryByText(/recordatorio/i)).toBeNull();
    const arbol = JSON.stringify(screen.toJSON());
    expect(arbol.indexOf('Tu teléfono')).toBeLessThan(arbol.indexOf('campo-notas'));
    expect(arbol.indexOf('"testID":"bloque-telefono-reserva"')).toBeGreaterThan(
      arbol.indexOf('La Navaja'),
    );
  });

  it('D-139: cada forma del celular, pegada o escrita, queda como 09', async () => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));
    await screen.findByTestId('campo-telefono-reserva');

    await comprobarCampoCelular('campo-telefono-reserva');
  }, 30_000);

  it.each([
    ['vacío', ''],
    ['inválido', '12345'],
  ])('con el teléfono %s marca el campo y no envía nada', async (_nombre, valor) => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));
    if (valor) await escribirTelefono(valor);

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(screen.getByTestId('campo-telefono-reserva')).toBeTruthy());
    expect(screen.getByText(/Escribe tu celular/)).toBeTruthy();
    expect(llamadas()).toEqual([]);
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('con un teléfono válido guarda primero el perfil y luego crea la cita', async () => {
    api();
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));
    await escribirTelefono('0991234567');

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(llamadas()).toEqual(['PATCH /api/v1/usuarios/yo', 'POST /api/v1/citas']);
    expect(cuerposPatch()).toEqual([{ telefono: '+593991234567' }]);
  });

  it('si guardar el teléfono falla no se crea la cita y el error queda en el campo', async () => {
    api(undefined, async () => errorApi(500, 'ERROR_INTERNO'));
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));
    await escribirTelefono('0991234567');

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() => expect(llamadas()).toEqual(['PATCH /api/v1/usuarios/yo']));
    expect(mockReemplazar).not.toHaveBeenCalled();
    expect(screen.getByTestId('bloque-telefono-reserva')).toBeTruthy();
    // El campo sigue editable para corregir y reintentar.
    expect(screen.getByTestId('campo-telefono-reserva').props.editable).toBe(true);
  });

  it('si el teléfono se guardó y la cita falla, reintentar no vuelve a guardar y conserva la clave', async () => {
    let intentos = 0;
    api(async () => {
      intentos += 1;
      if (intentos === 1) throw new TypeError('Network request failed');
      return respuesta(201, { datos: CITA });
    });
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_SIN_TELEFONO));
    await escribirTelefono('0991234567');

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    expect(await screen.findByTestId('aviso-resumen')).toBeTruthy();
    expect(mockReemplazar).not.toHaveBeenCalled();
    // El bloque no desaparece a mitad de la confirmación y el teléfono ya guardado queda fijo.
    expect(screen.getByTestId('bloque-telefono-reserva')).toBeTruthy();
    expect(screen.getByTestId('campo-telefono-reserva').props.editable).toBe(false);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(llamadas()).toEqual([
      'PATCH /api/v1/usuarios/yo',
      'POST /api/v1/citas',
      'POST /api/v1/citas',
    ]);
    const [primero, segundo] = envios();
    expect(segundo?.claveIdempotencia).toBe(primero?.claveIdempotencia);
  });
});

describe('D-116: TELEFONO_REQUERIDO desde la API', () => {
  it('con un perfil viejo en caché (con teléfono) muestra el bloque, enfoca el campo y guarda al reintentar', async () => {
    let intentos = 0;
    api(async () => {
      intentos += 1;
      if (intentos === 1) return errorApi(409, 'TELEFONO_REQUERIDO');
      return respuesta(201, { datos: CITA });
    });
    await renderConConsultas(<ReservaResumen />, clienteConPerfil(PERFIL_CON_TELEFONO));
    expect(screen.queryByTestId('bloque-telefono-reserva')).toBeNull();

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    expect(await screen.findByTestId('bloque-telefono-reserva')).toBeTruthy();
    expect(mockReemplazar).not.toHaveBeenCalled();
    expect(screen.queryByTestId('aviso-resumen')).toBeNull();

    await escribirTelefono('0991234567');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() => expect(mockReemplazar).toHaveBeenCalledTimes(1));
    expect(llamadas()).toEqual([
      'POST /api/v1/citas',
      'PATCH /api/v1/usuarios/yo',
      'POST /api/v1/citas',
    ]);
    const [primero, segundo] = envios();
    expect(segundo?.claveIdempotencia).toBe(primero?.claveIdempotencia);
  });
});
