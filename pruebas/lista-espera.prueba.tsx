// T4.13: lista de espera en la app (NOT-04, D-52):
// - Botón "Avísame si se libera un horario" en Fecha y hora (solo días sin horarios), confirmación
//   y paso a "Ya estás en la lista de espera" deshabilitado, errores 409 y validación.
// - Parámetro opcional `fecha` (válido, inválido, pasado) y apertura en frío desde push + Volver.
// - T8.27 (D-52, D-73): "Ya estás" desde GET /lista-espera/mias con la clave exacta del POST,
//   consulta solo con sesión y botón deshabilitado sin conexión.
// - Entrada "Mi lista de espera" en Perfil del cliente (no en barbero) y pantalla con GET/DELETE.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type {
  BarberoBarberia,
  DetalleBarberia,
  DiaDisponible,
  InscripcionEspera,
  PerfilUsuario,
  ServicioBarberia,
} from '@/api/contrato';
import { textos } from '@/textos';

import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import MiListaEspera from '../app/(cliente)/perfil/lista-espera';
import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const tFechaHora = textos.reserva.fechaHora;
const tLista = textos.listaEspera;

const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte clásico',
  descripcion: null,
  precio: '12.00',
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
const PERFIL_CLIENTE: PerfilUsuario = {
  id: '00000000-0000-4000-8000-000000000001',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-02T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
const DETALLE_BARBERIA: DetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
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

// Hoy fijo: martes 1 de diciembre de 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-01T15:00:00.000Z');
const HOY = '2026-12-01';

const INSCRIPCION_LUIS: InscripcionEspera = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  fecha: '2026-12-05',
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
  servicio: { id: CORTE.id, nombre: 'Corte clásico' },
  barbero: { id: LUIS.id, nombreVisible: 'Luis' },
  creadoEn: '2026-12-01T15:00:00.000Z',
};
const INSCRIPCION_CUALQUIERA: InscripcionEspera = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  fecha: '2026-12-06',
  barberia: { id: '99999999-9999-4999-8999-999999999999', nombre: 'Barbería Norte' },
  servicio: { id: CORTE.id, nombre: 'Barba' },
  barbero: null,
  creadoEn: '2026-12-01T15:05:00.000Z',
};

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockSetParams = jest.fn();
let mockPuedeVolver = true;
let mockParametros: Record<string, string> = {};
let mockSegmentos = ['(cliente)', 'perfil'];
let mockEstadoSesion = 'con-sesion';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    setParams: mockSetParams,
    canGoBack: () => mockPuedeVolver,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ estado: mockEstadoSesion, perfil: PERFIL_CLIENTE, salir: jest.fn() }),
}));

function diasDiciembre(disponibles: string[] = ['2026-12-02', '2026-12-05']): DiaDisponible[] {
  return Array.from({ length: 31 }, (_, indice) => {
    const fecha = `2026-12-${String(indice + 1).padStart(2, '0')}`;
    const disponible = disponibles.includes(fecha);
    return {
      fecha,
      disponible,
      libres: disponible ? 4 : 0,
      cerrado: false,
      primerInicio: disponible ? `${fecha}T14:00:00.000Z` : null,
    };
  });
}

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function errorApi(status: number, codigo: string) {
  return respuesta(status, { error: { codigo, mensaje: 'x' } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

interface OpcionesApi {
  dias?: DiaDisponible[];
  horariosPorFecha?: Record<string, string[]>;
  respuestaPostEspera?: () => Promise<Response>;
  inscripciones?: InscripcionEspera[];
  respuestaGetLista?: () => Promise<Response>;
  respuestaDeleteLista?: () => Promise<Response>;
}

function configurarApi(opciones: OpcionesApi = {}) {
  const dias = opciones.dias ?? diasDiciembre();
  const horariosPorFecha = opciones.horariosPorFecha ?? {
    '2026-12-02': ['2026-12-02T14:00:00.000Z'],
    '2026-12-05': ['2026-12-05T15:00:00.000Z'],
  };
  let listaActual = [...(opciones.inscripciones ?? [INSCRIPCION_LUIS, INSCRIPCION_CUALQUIERA])];

  fetchSimulado.mockImplementation(async (url, init) => {
    const metodo = init.method ?? 'GET';
    const { pathname: ruta, searchParams } = new URL(url);

    if (metodo === 'POST' && ruta === `/api/v1/barberias/${BARBERIA_ID}/lista-espera`) {
      if (opciones.respuestaPostEspera) return opciones.respuestaPostEspera();
      const cuerpo = JSON.parse(String(init.body)) as {
        servicioId: string;
        barberoId?: string;
        fecha: string;
      };
      const creada: InscripcionEspera = {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        fecha: cuerpo.fecha,
        barberia: { id: BARBERIA_ID, nombre: DETALLE_BARBERIA.nombre },
        servicio: { id: cuerpo.servicioId, nombre: CORTE.nombre },
        barbero: cuerpo.barberoId
          ? { id: cuerpo.barberoId, nombreVisible: LUIS.nombreVisible }
          : null,
        creadoEn: AHORA.toISOString(),
      };
      listaActual = [...listaActual, creada];
      return respuesta(201, { datos: creada });
    }

    if (metodo === 'GET' && ruta === '/api/v1/lista-espera/mias') {
      if (opciones.respuestaGetLista) return opciones.respuestaGetLista();
      return respuesta(200, { datos: listaActual });
    }

    if (metodo === 'DELETE' && ruta.startsWith('/api/v1/lista-espera/')) {
      if (opciones.respuestaDeleteLista) return opciones.respuestaDeleteLista();
      const id = ruta.split('/').pop() ?? '';
      listaActual = listaActual.filter((item) => item.id !== id);
      return respuesta(204);
    }

    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS] });
    if (ruta.endsWith('/disponibilidad/dias')) return respuesta(200, { datos: dias });
    if (ruta.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha') ?? '';
      const lista = horariosPorFecha[fecha] ?? [];
      return respuesta(200, {
        datos: { fecha, horarios: lista.map((iniciaEn) => ({ iniciaEn })) },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, { datos: DETALLE_BARBERIA });
    }
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

function llamadas(metodo: string, rutaSufijo: string) {
  return fetchSimulado.mock.calls.filter(([url, init]) => {
    const m = init.method ?? 'GET';
    return m === metodo && new URL(url).pathname.endsWith(rutaSufijo);
  });
}

async function dobleToque(boton: ReturnType<typeof screen.getByTestId>) {
  const { onClick } = boton.props as { onClick: (evento: unknown) => void };
  const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
  await act(async () => {
    onClick(evento);
    onClick(evento);
  });
}

beforeAll(() => {
  jest.useFakeTimers({
    now: AHORA,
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
  mockPuedeVolver = true;
  mockSegmentos = ['(cliente)', 'perfil'];
  mockEstadoSesion = 'con-sesion';
  mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id };
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T4.13: lista de espera en Fecha y hora (NOT-04, D-52)', () => {
  it('el botón solo aparece en un día sin horarios; al apuntarse confirma y queda deshabilitado', async () => {
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id, barberoId: LUIS.id };
    configurarApi();
    await renderConConsultas(<ReservaFechaHora />);

    // Día con horarios (2026-12-02): no aparece el botón de lista de espera.
    expect(await screen.findByText('09:00')).toBeTruthy();
    expect(screen.queryByTestId('boton-lista-espera')).toBeNull();

    // Toca un día lleno (2026-12-03): muestra "Este día está lleno" y el botón.
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
    expect(await screen.findByText(tFechaHora.diaLlenoTitulo)).toBeTruthy();
    const boton = screen.getByRole('button', { name: tFechaHora.avisameSiSeLibera });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(boton);

    expect(await screen.findByTestId('aviso-lista-espera')).toBeTruthy();
    expect(screen.getByText(tFechaHora.confirmacionListaEspera)).toBeTruthy();
    const botonYa = screen.getByRole('button', { name: tFechaHora.yaEnListaEspera });
    expect(botonYa.props.accessibilityState).toMatchObject({ disabled: true });

    const envios = llamadas('POST', '/lista-espera');
    expect(envios).toHaveLength(1);
    expect(JSON.parse(String(envios[0]?.[1].body))).toEqual({
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      fecha: '2026-12-03',
    });

    // Cambiar de día y volver mantiene "Ya estás en la lista de espera" deshabilitado para ese día.
    await fireEvent.press(screen.getByTestId('dia-2026-12-02'));
    expect(await screen.findByText('09:00')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
    expect(
      (await screen.findByRole('button', { name: tFechaHora.yaEnListaEspera })).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('con "Cualquiera disponible" se apunta sin enviar barberoId', async () => {
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id };
    configurarApi();
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');

    await fireEvent.press(screen.getByTestId(`dia-${HOY}`));
    await fireEvent.press(
      await screen.findByRole('button', { name: tFechaHora.avisameSiSeLibera }),
    );

    await screen.findByTestId('aviso-lista-espera');
    const envios = llamadas('POST', '/lista-espera');
    expect(JSON.parse(String(envios[0]?.[1].body))).toEqual({
      servicioId: CORTE.id,
      fecha: HOY,
    });
  });

  it.each([
    {
      status: 409,
      codigo: 'HAY_HORARIOS_DISPONIBLES',
      esperado: 'Ya hay horarios libres este día. Actualiza y elige uno.',
    },
    {
      status: 409,
      codigo: 'LIMITE_LISTA_ESPERA',
      esperado: 'Ya estás en el máximo de 5 listas de espera. Sal de una para apuntarte a otra.',
    },
    {
      status: 422,
      codigo: 'FUERA_DE_HORARIO',
      esperado: 'La barbería no atiende ese día.',
    },
  ])(
    'muestra mensaje claro cuando la API responde $codigo ($status)',
    async ({ status, codigo, esperado }) => {
      configurarApi({ respuestaPostEspera: async () => errorApi(status, codigo) });
      await renderConConsultas(<ReservaFechaHora />);
      await screen.findByText('09:00');
      await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
      await fireEvent.press(
        await screen.findByRole('button', { name: tFechaHora.avisameSiSeLibera }),
      );

      expect(await screen.findByTestId('error-lista-espera')).toBeTruthy();
      expect(screen.getByText(esperado)).toBeTruthy();
      expect(screen.getByRole('button', { name: tFechaHora.avisameSiSeLibera })).toBeTruthy();
    },
  );
});

describe('T8.27: lista de espera desde el servidor (NOT-04, D-52, D-73)', () => {
  const INSCRIPCION_DIA_LLENO: InscripcionEspera = {
    ...INSCRIPCION_LUIS,
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    fecha: '2026-12-03',
  };

  it('una inscripción que ya viene de GET /lista-espera/mias muestra "Ya estás" deshabilitado sin POST', async () => {
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id, barberoId: LUIS.id };
    configurarApi({ inscripciones: [INSCRIPCION_DIA_LLENO] });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');

    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));

    const boton = await screen.findByRole('button', { name: tFechaHora.yaEnListaEspera });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('aviso-lista-espera')).toBeTruthy();
    await fireEvent.press(boton);
    expect(llamadas('POST', '/lista-espera')).toHaveLength(0);
  });

  it('con "Cualquiera disponible" una inscripción con barbero no cuenta (misma clave que el POST)', async () => {
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id };
    configurarApi({ inscripciones: [INSCRIPCION_DIA_LLENO] });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');

    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));

    const boton = await screen.findByRole('button', { name: tFechaHora.avisameSiSeLibera });
    await waitFor(() => expect(llamadas('GET', '/lista-espera/mias')).toHaveLength(1));
    expect(boton.props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.queryByTestId('aviso-lista-espera')).toBeNull();
  });

  it('sin conexión el botón queda deshabilitado y no envía nada (D-73)', async () => {
    mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id, barberoId: LUIS.id };
    configurarApi({ inscripciones: [] });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
    await screen.findByRole('button', { name: tFechaHora.avisameSiSeLibera });

    await act(async () => {
      onlineManager.setOnline(false);
    });

    const boton = screen.getByRole('button', { name: tFechaHora.avisameSiSeLibera });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
    await fireEvent.press(boton);
    expect(llamadas('POST', '/lista-espera')).toHaveLength(0);
  });

  it('sin sesión iniciada no consulta GET /lista-espera/mias', async () => {
    mockEstadoSesion = 'sin-sesion';
    configurarApi();
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('09:00');
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));

    expect(await screen.findByRole('button', { name: tFechaHora.avisameSiSeLibera })).toBeTruthy();
    expect(llamadas('GET', '/lista-espera/mias')).toHaveLength(0);
  });
});

describe('T4.13: parámetro fecha y apertura en frío desde push HORARIO_LIBERADO', () => {
  it('preselecciona el día recibido en `fecha` en frío (sin caché) y Volver sin historial lleva a la barbería', async () => {
    mockPuedeVolver = false;
    mockParametros = {
      id: BARBERIA_ID,
      servicioId: CORTE.id,
      barberoId: LUIS.id,
      fecha: '2026-12-05',
    };
    configurarApi();
    const clienteVacio = crearClienteConsultas();
    await renderConConsultas(<ReservaFechaHora />, clienteVacio);

    // 15:00Z = 10:00 en Guayaquil, solo presente el 5 de diciembre.
    expect(await screen.findByText('10:00')).toBeTruthy();
    expect(screen.getByTestId('dia-2026-12-05').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(
      llamadas('GET', '/disponibilidad').some(
        ([url]) => new URL(url).searchParams.get('fecha') === '2026-12-05',
      ),
    ).toBe(true);

    // Volver sin historial de navegación reemplaza hacia el detalle de la barbería.
    await fireEvent.press(screen.getByRole('button', { name: textos.volver }));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: BARBERIA_ID },
    });
  });

  it.each(['2026-02-30', 'no-es-fecha', '2026-11-30'])(
    'ignora `fecha` inválida o pasada (%s) y usa el primer día libre por defecto',
    async (fechaInvalida) => {
      mockParametros = { id: BARBERIA_ID, servicioId: CORTE.id, fecha: fechaInvalida };
      configurarApi();
      await renderConConsultas(<ReservaFechaHora />);

      expect(await screen.findByText('09:00')).toBeTruthy();
      expect(screen.getByTestId('dia-2026-12-02').props.accessibilityState).toMatchObject({
        selected: true,
      });
    },
  );
});

describe('T4.13: Perfil y pantalla Mi lista de espera (NOT-04, D-52)', () => {
  it('el perfil del cliente enlaza a Mi lista de espera', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    await renderConConsultas(<Perfil />);
    await fireEvent.press(screen.getByTestId('boton-abrir-lista-espera'));
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/lista-espera');
  });

  it('el perfil del barbero no muestra Mi lista de espera', async () => {
    mockSegmentos = ['(barbero)', 'perfil'];
    await renderConConsultas(<Perfil />);
    expect(screen.queryByTestId('boton-abrir-lista-espera')).toBeNull();
  });

  it('lista las inscripciones vigentes y permite salir con DELETE actualizando la lista', async () => {
    const spyAnunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    configurarApi();
    const responder = pausarRespuestas(fetchSimulado);
    try {
      await renderConConsultas(<MiListaEspera />);

      expect(screen.getByTestId('esqueleto-lista-espera')).toBeTruthy();
      await responder();

      expect(await screen.findByTestId(`inscripcion-${INSCRIPCION_LUIS.id}`)).toBeTruthy();
      expect(screen.getByText('Barbería Centro')).toBeTruthy();
      expect(screen.getByText('Corte clásico')).toBeTruthy();
      expect(screen.getByText('con Luis')).toBeTruthy();
      expect(screen.getByText('Barbería Norte')).toBeTruthy();
      expect(screen.getByText('Barba')).toBeTruthy();
      expect(screen.getByText('con cualquiera disponible')).toBeTruthy();

      await fireEvent.press(screen.getByTestId(`boton-salir-${INSCRIPCION_LUIS.id}`));
      // T10.98: salir de la lista se confirma; abrirla y volver no envía nada.
      expect(screen.getByTestId('hoja-salir-lista-espera-texto')).toHaveTextContent(
        /Barbería Centro/,
      );
      await fireEvent.press(screen.getByTestId('hoja-salir-lista-espera-cancelar'));
      expect(llamadas('DELETE', `/${INSCRIPCION_LUIS.id}`)).toHaveLength(0);
      expect(screen.getByTestId(`inscripcion-${INSCRIPCION_LUIS.id}`)).toBeTruthy();

      await fireEvent.press(screen.getByTestId(`boton-salir-${INSCRIPCION_LUIS.id}`));
      await fireEvent.press(screen.getByTestId('hoja-salir-lista-espera-confirmar'));

      await waitFor(() =>
        expect(screen.queryByTestId(`inscripcion-${INSCRIPCION_LUIS.id}`)).toBeNull(),
      );
      expect(spyAnunciar).toHaveBeenCalledWith(tLista.salio('Barbería Centro'));
      expect(screen.getByTestId(`inscripcion-${INSCRIPCION_CUALQUIERA.id}`)).toBeTruthy();
      expect(llamadas('DELETE', `/${INSCRIPCION_LUIS.id}`)).toHaveLength(1);
    } finally {
      spyAnunciar.mockRestore();
    }
  });

  it('evita doble envío de DELETE al tocar dos veces seguidas en Salir', async () => {
    configurarApi();
    await renderConConsultas(<MiListaEspera />);
    await fireEvent.press(await screen.findByTestId(`boton-salir-${INSCRIPCION_LUIS.id}`));
    const botonConfirmar = screen.getByTestId('hoja-salir-lista-espera-confirmar');

    const responderDelete = pausarRespuestas(fetchSimulado);
    await dobleToque(botonConfirmar);
    await responderDelete();

    await waitFor(() =>
      expect(screen.queryByTestId(`inscripcion-${INSCRIPCION_LUIS.id}`)).toBeNull(),
    );
    expect(llamadas('DELETE', `/${INSCRIPCION_LUIS.id}`)).toHaveLength(1);
  });

  it('muestra estado vacío cuando no hay inscripciones vigentes', async () => {
    configurarApi({ inscripciones: [] });
    await renderConConsultas(<MiListaEspera />);

    expect(await screen.findByTestId('sin-lista-espera')).toBeTruthy();
    expect(screen.getByText(tLista.vacioTitulo)).toBeTruthy();
  });

  it('muestra error con Reintentar si falla GET y aviso si falla DELETE', async () => {
    configurarApi({
      respuestaGetLista: async () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderConConsultas(<MiListaEspera />);

    expect(await screen.findByTestId('error-lista-espera')).toBeTruthy();

    configurarApi({ respuestaDeleteLista: async () => errorApi(404, 'NO_ENCONTRADO') });
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    await fireEvent.press(await screen.findByTestId(`boton-salir-${INSCRIPCION_LUIS.id}`));
    await fireEvent.press(screen.getByTestId('hoja-salir-lista-espera-confirmar'));

    // T10.98 / T10.149: ante NO_ENCONTRADO el error se ve dentro de la hoja y la lista se refresca.
    expect(await screen.findByTestId('hoja-salir-lista-espera-error')).toBeTruthy();
    expect(screen.getByText(tLista.mensajes.NO_ENCONTRADO)).toBeTruthy();
    await waitFor(() =>
      expect(llamadas('GET', '/lista-espera/mias').length).toBeGreaterThanOrEqual(3),
    );
  });
});
