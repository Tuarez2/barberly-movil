// E4B.A (T8.4): pruebas de integración con renderRouter de expo-router/testing-library usando el
// árbol real de app/ (sin simular expo-router):
// - Un cliente que abre su cita ve el detalle en /citas/<id>, no redirige a Explorar.
// - Cada tipo de push (CITA_CREADA, CITA_CANCELADA, RECORDATORIO_CITA, HORARIO_LIBERADO) lleva a
//   una pantalla real del grupo correcto (cliente o barbero).
// - Perfil muestra la barra de pestañas y las pantallas internas se abren encima sin barra.
// - Cambiar de pestaña conserva el estado de Explorar (búsqueda y filtros).
// - Botón atrás en pestañas vuelve a la pestaña inicial (Explorar / Hoy) y desde ella sale.
import { notifyManager, type QueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import * as Notifications from 'expo-notifications';
import { within } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { claveServicios } from '@/api/barberias';
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';

import type {
  BarberiaListada,
  BarberoBarberia,
  CitaConFoto,
  CitaResumida,
  DetalleBarberia,
  DiaDisponible,
  MembresiaUsuario,
  PerfilBarberoReserva,
  PerfilUsuario,
  Resena,
  ServicioBarberia,
} from '@/api/contrato';
import {
  guardarFotoBorrador,
  limpiarBorradorReserva,
  obtenerFotoBorrador,
} from '@/reserva/borrador-reserva';

jest.setTimeout(30_000);

const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '55555555-5555-4555-8555-555555555555';
const SERVICIO_ID = '11111111-1111-4111-8111-111111111111';
const BARBERO_ID = '33333333-3333-4333-8333-333333333333';
const BARBERO_DOS_ID = '44444444-4444-4444-8444-444444444444';

const mockAlmacen = new Map<string, string>();
let mockPerfil: PerfilUsuario;

jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  isLoaded: () => true,
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
}));
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: '' })),
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-device', () => ({ isDevice: false, modelName: 'Test' }));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  renovarSesion: jest.fn(async () => true),
}));
const mockClientesConsultas: QueryClient[] = [];

jest.mock('@/api/cliente-consultas', () => {
  const { QueryClient: ConstructorCliente } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    crearClienteConsultas: () => {
      const cliente = new ConstructorCliente({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
          mutations: { retry: false, gcTime: Infinity },
        },
      });
      mockClientesConsultas.push(cliente);
      return cliente;
    },
  };
});

const MEMBRESIA_BARBERO: MembresiaUsuario = {
  id: 'm-barbero-1',
  rol: 'BARBERO',
  barberoId: BARBERO_ID,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
};

function crearPerfil(membresias: MembresiaUsuario[] = []): PerfilUsuario {
  return {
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
    membresias,
  };
}

const BARBERIA_LISTADA: BarberiaListada = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
  direccion: 'Av. Amazonas 123',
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

const SERVICIO_DOS_ID = '99999999-9999-4999-8999-999999999999';
const SERVICIO: ServicioBarberia = {
  id: SERVICIO_ID,
  nombre: 'Corte clásico',
  descripcion: null,
  precio: '12.00',
  duracionMinutos: 30,
};
const SERVICIO_DOS: ServicioBarberia = {
  id: SERVICIO_DOS_ID,
  nombre: 'Corte y barba',
  descripcion: null,
  precio: '20.00',
  duracionMinutos: 60,
};

const BARBERO: BarberoBarberia = {
  id: BARBERO_ID,
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [SERVICIO_ID, SERVICIO_DOS_ID],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

const BARBERO_DOS: BarberoBarberia = {
  id: BARBERO_DOS_ID,
  nombreVisible: 'Mario',
  urlFoto: null,
  servicios: [SERVICIO_ID, SERVICIO_DOS_ID],
  calificacionPromedio: '4.70',
  totalResenas: 6,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

const PERFIL_BARBERO_RESERVA: PerfilBarberoReserva = {
  nombreVisible: BARBERO.nombreVisible,
  urlFoto: null,
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
  servicios: [{ id: SERVICIO_ID, nombre: SERVICIO.nombre }],
  aceptaReservas: true,
};

const RESENA_CORTE: Resena = {
  id: '88888888-8888-4888-8888-888888888888',
  citaId: CITA_ID,
  calificacion: 5,
  comentario: 'Excelente corte clásico',
  autor: 'Carlos',
  barbero: { id: BARBERO_ID, nombreVisible: BARBERO.nombreVisible },
  servicio: { id: SERVICIO_ID, nombre: SERVICIO.nombre },
  esPropia: false,
  editableHastaEn: null,
  creadoEn: '2026-11-28T15:00:00.000Z',
  actualizadoEn: '2026-11-28T15:00:00.000Z',
};

const CITA_RESUMIDA: CitaResumida = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: '2026-12-05T15:00:00.000Z',
  terminaEn: '2026-12-05T15:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '12.00',
  anticipoVenceEn: null,
  barberia: {
    id: BARBERIA_ID,
    nombre: 'Barbería Centro',
    telefono: '+593991234567',
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Luis', urlFoto: null },
  puedeCancelar: true,
  tieneResena: false,
  puedeResenar: false,
};

const CITA_DETALLE: CitaConFoto = {
  ...CITA_RESUMIDA,
  resena: null,
  notas: 'Degradado medio',
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  urlFotoReferencia: null,
  cancelableHastaEn: null,
  anticipoPagado: null,
  barberia: {
    id: BARBERIA_ID,
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
    latitud: null,
    longitud: null,
    nombre: 'Barbería Centro',
    direccion: 'Av. Amazonas 123',
    telefono: '+593991234567',
  },
};

// E4B.L: el barbero asignado recibe <cita> con cliente (GET /citas/:id para el personal).
const CITA_PERSONAL = {
  ...CITA_DETALLE,
  cliente: { nombre: 'Mateo Andrade', telefono: null },
  pendienteDeCierre: false,
  montoSugerido: null,
  pago: null,
};

const DIAS_DISPONIBLES: DiaDisponible[] = Array.from({ length: 31 }, (_, indice) => {
  const fecha = `2026-12-${String(indice + 1).padStart(2, '0')}`;
  const disponible = fecha === '2026-12-02' || fecha === '2026-12-05';
  return {
    fecha,
    disponible,
    libres: disponible ? 4 : 0,
    cerrado: false,
    primerInicio: disponible ? `${fecha}T14:00:00.000Z` : null,
  };
});

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

function configurarApi(
  detalle: CitaConFoto = CITA_DETALLE,
  alCrearCita?: (cuerpo: Record<string, unknown>) => Response,
  alPedirHorarios?: (
    fecha: string,
    barberoId: string | null,
    servicioId: string | null,
  ) => { iniciaEn: string; cruzaConTuCita?: boolean }[] | Response,
  serviciosLista: ServicioBarberia[] = [SERVICIO],
) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const { pathname: ruta, searchParams } = new URL(url);
    const metodo = init?.method ?? 'GET';
    if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: mockPerfil });
    if (ruta === '/api/v1/usuarios/yo/token-push') return respuesta(204);
    if (ruta === '/api/v1/citas' && metodo === 'POST') {
      const cuerpo = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (alCrearCita) return alCrearCita(cuerpo);
      return respuesta(201, {
        datos: {
          ...CITA_DETALLE,
          iniciaEn: String(cuerpo.iniciaEn ?? CITA_DETALLE.iniciaEn),
          notas: (cuerpo.notas as string | undefined) ?? null,
          barbero:
            cuerpo.barberoId === BARBERO_DOS_ID
              ? { id: BARBERO_DOS_ID, nombreVisible: BARBERO_DOS.nombreVisible, urlFoto: null }
              : CITA_DETALLE.barbero,
        },
      });
    }
    if (ruta === '/api/v1/barberias') {
      const q = (searchParams.get('q') ?? '').toLowerCase();
      const datos =
        !q || BARBERIA_LISTADA.nombre.toLowerCase().includes(q) ? [BARBERIA_LISTADA] : [];
      return respuesta(200, { datos, meta: { pagina: 1, limite: 12, total: datos.length } });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, { datos: DETALLE_BARBERIA });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/servicios`) {
      return respuesta(200, { datos: serviciosLista });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
      return respuesta(200, { datos: [BARBERO, BARBERO_DOS] });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos/${BARBERO_ID}`) {
      return respuesta(200, { datos: PERFIL_BARBERO_RESERVA });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/resenas`) {
      return respuesta(200, {
        datos: [RESENA_CORTE],
        meta: {
          pagina: 1,
          limite: 10,
          total: 1,
          promedio: '5.00',
          distribucion: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 },
        },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad/dias`) {
      return respuesta(200, { datos: DIAS_DISPONIBLES });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad`) {
      const fecha = searchParams.get('fecha') ?? '2026-12-05';
      const barberoId = searchParams.get('barberoId');
      const servicioId = searchParams.get('servicioId');
      if (alPedirHorarios) {
        const resultado = alPedirHorarios(fecha, barberoId, servicioId);
        if (!Array.isArray(resultado)) return resultado;
        return respuesta(200, { datos: { fecha, horarios: resultado } });
      }
      const horarios =
        fecha !== '2026-12-05'
          ? []
          : barberoId === BARBERO_DOS_ID
            ? [{ iniciaEn: '2026-12-05T21:00:00.000Z' }]
            : [{ iniciaEn: '2026-12-05T15:00:00.000Z' }, { iniciaEn: '2026-12-05T21:00:00.000Z' }];
      return respuesta(200, {
        datos: {
          fecha,
          horarios,
        },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/agenda`) {
      const fecha = searchParams.get('fecha') ?? '2026-12-01';
      return respuesta(200, {
        datos: {
          zonaHoraria: 'America/Guayaquil',
          dias: [{ fecha, totalCitas: 0, citas: [], bloqueos: [], huecos: [], jornada: null }],
        },
      });
    }
    if (ruta === '/api/v1/citas/mias') {
      return respuesta(200, {
        datos: [CITA_RESUMIDA],
        meta: { pagina: 1, limite: 20, total: 1 },
      });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}/anticipo`)
      return respuesta(201, {
        datos: { url: process.env.EXPO_PUBLIC_URL_API + '/pagos/prueba?firma=prueba' },
      });
    if (ruta === `/api/v1/citas/${CITA_ID}`) {
      const personal = mockPerfil.membresias.some((membresia) => membresia.rol === 'BARBERO');
      return respuesta(200, { datos: personal ? CITA_PERSONAL : detalle });
    }
    if (ruta === '/api/v1/lista-espera/mias') {
      return respuesta(200, { datos: [] });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
  });
}

function respuestaPush(datos: Record<string, unknown>, identifier = 'aviso-1') {
  return {
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
    notification: { request: { identifier, content: { data: datos } } },
  } as never;
}

// Fecha fija para que 2026-12-05 sea siempre futura en Fecha y hora.
const AHORA = new Date('2026-12-01T15:00:00.000Z');
let desmontarActual: (() => void) | null = null;

const SOLO_FECHA_FALSA = {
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
  ] as const,
};

async function montarApp(initialUrl: string) {
  // Fijar Date antes de renderRouter: así toma AHORA como reloj del sistema al iniciar.
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  const resultado = await renderRouter('./app', { initialUrl });
  desmontarActual = resultado.unmount;
  // renderRouter activa fake timers completos internamente: vaciamos los pendientes y volvemos
  // a timers reales con solo Date fijo para que waitFor y TanStack Query respondan normal.
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  return resultado;
}

const microtaskReal = globalThis.queueMicrotask;

beforeAll(() => {
  // renderRouter activa fake timers completos (incluido queueMicrotask); usar la referencia real
  // evita que las notificaciones de TanStack Query se pierdan al restaurar los timers.
  notifyManager.setScheduler((cb) => microtaskReal(cb));
});

afterAll(() => {
  notifyManager.setScheduler((cb) => {
    setTimeout(cb, 0);
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  limpiarBorradorReserva();
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'token-renovacion');
  mockPerfil = crearPerfil([]);
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  configurarApi();
});

afterEach(() => {
  desmontarActual?.();
  desmontarActual = null;
  for (const cliente of mockClientesConsultas.splice(0)) {
    cliente.clear();
  }
  jest.useRealTimers();
});

describe('E4B.A (T8.4): navegación con rutas reales (renderRouter)', () => {
  it('P8 solo abre el navegador del sistema tras aceptar la política guardada', async () => {
    const apertura = Promise.withResolvers<WebBrowser.WebBrowserResult>();
    const navegador = jest.spyOn(WebBrowser, 'openBrowserAsync').mockReturnValue(apertura.promise);
    const venceEn = '2026-12-01T15:15:00.000Z';
    configurarApi({
      ...CITA_DETALLE,
      estado: 'PENDIENTE',
      anticipoVenceEn: venceEn,
      politicaAnticipo: {
        monto: '4.00',
        venceEn,
        zonaHoraria: 'America/Guayaquil',
        minutosMinCancelacion: 120,
        devolucionHastaEn: '2026-12-02T13:00:00.000Z',
        condiciones: 'Si no llegas pierdes el anticipo.',
      },
    });
    try {
      await montarApp('/citas');
      await fireEvent.press(await screen.findByTestId(`ver-cita-${CITA_ID}`));
      expect(await screen.findByText('Anticipo de $4.00')).toBeTruthy();
      expect(screen.getByText(/Pagas \$4.00 ahora/)).toBeTruthy();
      expect(screen.getByText(/Devolución completa si cancelas hasta/)).toBeTruthy();
      expect(screen.queryByText('Si no llegas pierdes el anticipo.')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Ver condiciones' }));
      expect(screen.getByText('Si no llegas pierdes el anticipo.')).toBeTruthy();
      const pagar = screen.getByRole('button', { name: 'Pagar $4.00 de anticipo' });
      // D-143: el botón no nace apagado; sin aceptar no paga y lo señala en la casilla.
      expect(pagar).toBeEnabled();
      await fireEvent.press(pagar);
      expect(screen.getByText('Acepta la política para continuar')).toBeTruthy();
      expect(navegador).not.toHaveBeenCalled();
      await fireEvent.press(
        screen.getByRole('checkbox', { name: 'Acepto la política de devolución' }),
      );
      expect(screen.queryByText('Acepta la política para continuar')).toBeNull();
      await fireEvent.press(pagar);
      await waitFor(() =>
        expect(navegador).toHaveBeenCalledWith(
          process.env.EXPO_PUBLIC_URL_API + '/pagos/prueba?firma=prueba',
          expect.objectContaining({ showTitle: true }),
        ),
      );
      expect(screen.getByRole('button', { name: 'Abriendo el pago…' })).toBeDisabled();
      await act(async () => apertura.resolve({ type: WebBrowser.WebBrowserResultType.OPENED }));
      expect(fetchSimulado).toHaveBeenCalledWith(
        expect.stringMatching(/anticipo$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ acepto: true }) }),
      );
    } finally {
      navegador.mockRestore();
    }
  });

  it('un cliente que abre su cita desde Mis citas ve el detalle en /citas/<id>, no Explorar', async () => {
    const router = await montarApp('/citas');

    const botonVer = await screen.findByTestId(`ver-cita-${CITA_ID}`);
    await fireEvent.press(botonVer);

    expect(await screen.findByText('Degradado medio')).toBeTruthy();
    expect(router.getPathname()).toBe(`/citas/${CITA_ID}`);
    expect(router.getSegments()[0]).toBe('(cliente)');
    expect(screen.queryByTestId('explorar')).toBeNull();
    // Detalle de cita se abre encima del grupo (pestanas), sin NavFlotante.
    expect(screen.queryByTestId('nav-flotante')).toBeNull();
  });

  it.each(['CITA_CREADA', 'CITA_CANCELADA', 'RECORDATORIO_CITA'] as const)(
    'el push %s en cliente abre el detalle real de la cita en (cliente)',
    async (tipo) => {
      jest
        .mocked(Notifications.useLastNotificationResponse)
        .mockReturnValue(respuestaPush({ tipo, citaId: CITA_ID }, `aviso-${tipo}`));

      const router = await montarApp('/explorar');

      expect(await screen.findByText('Degradado medio')).toBeTruthy();
      expect(router.getPathname()).toBe(`/citas/${CITA_ID}`);
      expect(router.getSegments()[0]).toBe('(cliente)');
    },
  );

  it('el push HORARIO_LIBERADO en cliente abre Fecha y hora con la fecha preseleccionada', async () => {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(
      respuestaPush(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_ID,
          servicioId: SERVICIO_ID,
          barberoId: BARBERO_ID,
          fecha: '2026-12-05',
        },
        'aviso-espera',
      ),
    );

    const router = await montarApp('/explorar');

    expect(await screen.findByText('10:00')).toBeTruthy();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`);
    expect(router.getSegments()[0]).toBe('(cliente)');
    expect(screen.getByTestId('dia-2026-12-05').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it.each([
    { tipo: 'CITA_CREADA', citaId: CITA_ID },
    { tipo: 'CITA_CANCELADA', citaId: CITA_ID },
    { tipo: 'RECORDATORIO_CITA', citaId: CITA_ID },
  ])(
    'E4B.L: el push $tipo en modo barbero abre el detalle de la cita en su agenda',
    async (datos) => {
      mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
      jest
        .mocked(Notifications.useLastNotificationResponse)
        .mockReturnValue(respuestaPush(datos, `aviso-barbero-${datos.tipo}`));

      const router = await montarApp('/agenda/semana');

      await waitFor(() => expect(router.getPathname()).toBe(`/agenda/citas/${CITA_ID}`));
      expect(router.getSegments()[0]).toBe('(barbero)');
      expect(await screen.findByText('Mateo Andrade')).toBeTruthy();
    },
  );

  it.each([
    {
      tipo: 'HORARIO_LIBERADO',
      barberiaId: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      fecha: '2026-12-05',
    },
  ])('el push $tipo en modo barbero abre /agenda/hoy del grupo (barbero)', async (datos) => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(respuestaPush(datos, `aviso-barbero-${datos.tipo}`));

    const router = await montarApp('/agenda/semana');

    await waitFor(() => expect(router.getPathname()).toBe('/agenda/hoy'));
    expect(router.getSegments()[0]).toBe('(barbero)');
    expect(await screen.findByTestId('agenda-hoy')).toBeTruthy();
    expect(screen.getByTestId('nav-flotante')).toBeTruthy();
  });

  it('Perfil muestra la barra de pestañas y las pantallas internas se abren encima sin barra', async () => {
    const router = await montarApp('/explorar');
    await screen.findByTestId('explorar');

    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));

    await waitFor(() => expect(router.getPathname()).toBe('/perfil'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('nav-flotante')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Perfil' }).props.accessibilityState).toEqual({
      selected: true,
    });

    // Abrir una pantalla interna desde Perfil la monta encima en el Stack, sin NavFlotante.
    await fireEvent.press(screen.getByTestId('boton-abrir-lista-espera'));
    await waitFor(() => expect(router.getPathname()).toBe('/perfil/lista-espera'));
    expect(await screen.findByTestId('pantalla-lista-espera')).toBeTruthy();
    expect(screen.queryByTestId('nav-flotante')).toBeNull();
  });

  it('Perfil del barbero muestra NavBarbero y Bloquear abre encima sin barra', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    const router = await montarApp('/agenda/hoy');
    await screen.findByTestId('agenda-hoy');

    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    await waitFor(() => expect(router.getPathname()).toBe('/agenda/perfil'));
    expect(await screen.findByTestId('pantalla-perfil')).toBeTruthy();
    expect(screen.getByTestId('nav-flotante')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('pestana-agregar'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Bloquear horario' }));
    await waitFor(() => expect(router.getPathname()).toBe('/agenda/bloquear'));
    expect(screen.queryByTestId('nav-flotante')).toBeNull();
  });

  it('cambiar de pestaña conserva el estado de Explorar (búsqueda y filtros)', async () => {
    const router = await montarApp('/explorar');
    const buscador = await screen.findByTestId('campo-buscar');

    await fireEvent.changeText(buscador, 'Centro');
    await fireEvent.press(screen.getByTestId('chip-abierta'));
    expect(screen.getByTestId('chip-abierta').props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByRole('tab', { name: 'Mis citas' }));
    await waitFor(() => expect(router.getPathname()).toBe('/citas'));

    await fireEvent.press(screen.getByRole('tab', { name: 'Asesor' }));
    await waitFor(() => expect(router.getPathname()).toBe('/asesor'));

    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    await waitFor(() => expect(router.getPathname()).toBe('/perfil'));

    await fireEvent.press(screen.getByRole('tab', { name: 'Explorar' }));
    await waitFor(() => expect(router.getPathname()).toBe('/explorar'));

    expect(screen.getByTestId('campo-buscar').props.value).toBe('Centro');
    expect(screen.getByTestId('chip-abierta').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('T10.57: el detalle abre encima de Explorar y atrás conserva el carrusel filtrado', async () => {
    const router = await montarApp('/explorar');
    await fireEvent.changeText(await screen.findByTestId('campo-buscar'), 'Centro');
    await fireEvent.press(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_ID}`));
    await waitFor(() => expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
    expect(await screen.findByTestId('barra-reserva-barberia')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Explorar' })).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() => expect(router.getPathname()).toBe('/explorar'));
    expect(screen.getByTestId('campo-buscar').props.value).toBe('Centro');
    expect(screen.getByTestId('lista-barberias')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Explorar' }).props.accessibilityState.selected).toBe(
      true,
    );
  });

  it('botón atrás en pestañas del cliente vuelve a Explorar (pestaña inicial) y desde ella no retrocede más', async () => {
    const router = await montarApp('/explorar');
    await screen.findByTestId('explorar');

    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    await waitFor(() => expect(router.getPathname()).toBe('/perfil'));
    expect(testRouter.canGoBack()).toBe(true);

    await testRouter.back('/explorar');
    expect(router.getPathname()).toBe('/explorar');
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('botón atrás en pestañas del barbero vuelve a /agenda/hoy y desde ella no retrocede más', async () => {
    mockPerfil = crearPerfil([MEMBRESIA_BARBERO]);
    const router = await montarApp('/agenda/hoy');
    await screen.findByTestId('agenda-hoy');

    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    await waitFor(() => expect(router.getPathname()).toBe('/agenda/perfil'));
    expect(screen.getByTestId('nav-flotante')).toBeTruthy();
    expect(testRouter.canGoBack()).toBe(true);

    await testRouter.back('/agenda/hoy');
    expect(router.getPathname()).toBe('/agenda/hoy');
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('D-110: Cambiar hora desde Resumen vuelve con dismissTo sin duplicar Fecha y hora ni Resumen en la pila', async () => {
    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);

    // Paso 1: Servicio → Continuar
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`),
    );

    // Paso 2: Barbero (Cualquiera) → Continuar
    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    // Paso 3: Fecha y hora (5 dic, 10:00) → Continuar
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    // Paso 4: Resumen → escribir nota y tocar Cambiar hora (dismissTo a fecha-hora existente)
    const campoNotas = await screen.findByTestId('campo-notas');
    await fireEvent.changeText(campoNotas, 'Sin rebajar arriba');
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    // La hora sigue preseleccionada; Continuar vuelve al Resumen conservando la nota.
    await waitFor(() =>
      expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
        disabled: false,
      }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect((await screen.findByTestId('campo-notas')).props.value).toBe('Sin rebajar arriba');

    // Atrás sigue el orden exacto de la pila sin duplicar Fecha y hora ni Resumen.
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`);
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`);
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('D-110: Cambiar servicio cuando se entró eligiendo servicio en el detalle deja Atrás saliendo al detalle sin duplicar', async () => {
    const router = await montarApp(`/barberias/${BARBERIA_ID}`);

    // Desde el detalle de la barbería, marcar el servicio y tocar «Reservar» salta el paso 1
    // (sinPasoServicio, D-122).
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`),
    );

    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Solo puntas');
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`),
    );

    // T10.132: como la hora sigue libre, Continuar vuelve directo al Resumen conservando la nota
    // y rearmando la pila en orden (Servicio → Barbero → Fecha y hora con hora → Resumen).
    await fireEvent.press(await screen.findByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect((await screen.findByTestId('campo-notas')).props.value).toBe('Solo puntas');

    // Atrás recorre Resumen → Fecha y hora (con hora preseleccionada) → Barbero → Servicio → detalle.
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con sábado 5 a las 10:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`);
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}`);
  });

  it('D-110: Cambiar servicio desde «Reservar este corte» deja Atrás saliendo al detalle sin volver a Fecha y hora', async () => {
    const router = await montarApp(`/barberias/${BARBERIA_ID}`);

    // Pestaña Reseñas → «Reservar este corte» de la reseña salta Servicio y Barbero (D-125).
    await fireEvent.press(await screen.findByText('Reseñas'));
    await fireEvent.press(await screen.findByTestId(`reservar-resena-${RESENA_CORTE.id}`));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.press(await screen.findByTestId('boton-cambiar-servicio'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`),
    );

    // Desde Servicio, Atrás sale directo al detalle de la barbería (nunca vuelve a Fecha y hora).
    await testRouter.back();
    expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}`);
  });

  it('D-110, D-109: Cambiar servicio desde el enlace del barbero (barberoFijo) vuelve a Servicio y Atrás sale al detalle', async () => {
    const router = await montarApp(
      `/barberias/${BARBERIA_ID}/reserva/servicio?barberoId=${BARBERO_ID}&barberoFijo=1`,
    );

    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect(screen.queryByTestId('boton-cambiar-barbero')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`),
    );
    expect(testRouter.canGoBack()).toBe(false);

    // El botón Atrás del encabezado sale al detalle de la barbería sin volver a Fecha y hora.
    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() => expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));
  });

  it('D-110: Cambiar barbero hacia uno sin esa hora libre borra la hora, muestra Elige una hora y deshabilita Continuar', async () => {
    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);

    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`),
    );

    // Elige a Luis (tiene libre 10:00 = 15:00 UTC el 5 dic).
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    // Cambiar barbero hacia Mario, que solo tiene libre 16:00 (21:00 UTC) ese día.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`),
    );
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_DOS_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    // Al cargar los horarios de Mario, la hora 10:00 ya no está libre, se muestra el aviso y se suelta.
    await screen.findByTestId('hora-2026-12-05T21:00:00.000Z');
    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(screen.getByText('Esa hora ya no está libre con Mario. Elige otra.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Elige una hora')).toBeTruthy());
    const botonContinuar = screen.getByRole('button', {
      name: 'Continuar, elige una hora primero',
    });
    expect(botonContinuar.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('D-110: regresión HORARIO_OCUPADO vuelve a Fecha y hora con aviso, despeja la hora y conserva la nota al reintentar', async () => {
    let intentos = 0;
    const enviados: Record<string, unknown>[] = [];
    configurarApi(CITA_DETALLE, (cuerpo) => {
      intentos += 1;
      enviados.push(cuerpo);
      if (intentos === 1) {
        return respuesta(409, {
          error: { codigo: 'HORARIO_OCUPADO', mensaje: 'Ese horario ya fue reservado' },
        });
      }
      return respuesta(201, {
        datos: {
          ...CITA_DETALLE,
          iniciaEn: String(cuerpo.iniciaEn),
          notas: (cuerpo.notas as string | undefined) ?? null,
        },
      });
    });

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Degradado suave');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-ocupado')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });

    // Basta UN toque en otra hora libre para habilitar Continuar con esa hora y conservar la nota.
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T21:00:00.000Z'));
    await waitFor(() => {
      const botonHabilitado = screen.getByRole('button', {
        name: 'Continuar con sábado 5 a las 16:00',
      });
      expect(botonHabilitado.props.accessibilityState).toMatchObject({ disabled: false });
    });
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect((await screen.findByTestId('campo-notas')).props.value).toBe('Degradado suave');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({
      iniciaEn: '2026-12-05T21:00:00.000Z',
      notas: 'Degradado suave',
    });
  });

  it('D-110, D-109: reserva completa desde el enlace del barbero (barberoFijo) confirma con ese barbero', async () => {
    const enviados: Record<string, unknown>[] = [];
    configurarApi(CITA_DETALLE, (cuerpo) => {
      enviados.push(cuerpo);
      return respuesta(201, { datos: CITA_DETALLE });
    });

    const router = await montarApp(
      `/barberias/${BARBERIA_ID}/reserva/servicio?barberoId=${BARBERO_ID}&barberoFijo=1`,
    );
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('tarjeta-tu-reserva')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect(screen.queryByTestId('boton-cambiar-barbero')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ servicioId: SERVICIO_ID, barberoId: BARBERO_ID });
  });

  it('D-110: reserva completa desde «Reservar este corte» confirma con el servicio y barbero de la reseña', async () => {
    const enviados: Record<string, unknown>[] = [];
    configurarApi(CITA_DETALLE, (cuerpo) => {
      enviados.push(cuerpo);
      return respuesta(201, { datos: CITA_DETALLE });
    });

    const router = await montarApp(`/barberias/${BARBERIA_ID}`);
    await fireEvent.press(await screen.findByText('Reseñas'));
    await fireEvent.press(await screen.findByTestId(`reservar-resena-${RESENA_CORTE.id}`));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ servicioId: SERVICIO_ID, barberoId: BARBERO_ID });
  });

  it('D-112: Cambiar barbero hacia uno cuya hora preseleccionada cruza con tu cita la suelta y muestra Tu cita', async () => {
    configurarApi(CITA_DETALLE, undefined, (fecha, barberoId) => {
      if (fecha !== '2026-12-05') return [];
      if (barberoId === BARBERO_DOS_ID) {
        return [
          { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: true },
          { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
        ];
      }
      return [
        { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false },
        { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
      ];
    });

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    // Cambia a Mario, donde 10:00 (15:00 UTC) viene marcada con cruzaConTuCita: true.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_DOS_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    const chipCruce = await screen.findByRole('button', {
      name: '10:00, ya tienes una cita a esa hora',
    });
    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(screen.getByText('Esa hora ya no está libre con Mario. Elige otra.')).toBeTruthy();
    expect(within(chipCruce).getByText('Tu cita')).toBeTruthy();
    expect(chipCruce.props.accessibilityState).toEqual({ selected: false, disabled: true });
    await waitFor(() => expect(screen.getByText('Elige una hora')).toBeTruthy());
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('D-112: CRUCE_DEL_CLIENTE vuelve con dismissTo a la misma Fecha y hora con aviso y conserva notas', async () => {
    let intentos = 0;
    const enviados: Record<string, unknown>[] = [];
    configurarApi(CITA_DETALLE, (cuerpo) => {
      intentos += 1;
      enviados.push(cuerpo);
      if (intentos === 1) {
        return respuesta(409, {
          error: { codigo: 'CRUCE_DEL_CLIENTE', mensaje: 'Ya tienes una cita a esa hora' },
        });
      }
      return respuesta(201, {
        datos: {
          ...CITA_DETALLE,
          iniciaEn: String(cuerpo.iniciaEn),
          notas: (cuerpo.notas as string | undefined) ?? null,
        },
      });
    });

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Con navaja atrás');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-cruce-cliente')).toBeTruthy();
    expect(screen.getAllByTestId('reserva-fecha-hora')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });

    // Elige otra hora con UN toque, vuelve al Resumen conservando la nota y confirma.
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T21:00:00.000Z'));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con sábado 5 a las 16:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect((await screen.findByTestId('campo-notas')).props.value).toBe('Con navaja atrás');
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({
      iniciaEn: '2026-12-05T21:00:00.000Z',
      notas: 'Con navaja atrás',
    });
  });

  it('T10.131: «Ver mi cita» en Cita lista permanece en el detalle tras varios segundos y Atrás vuelve a Explorar sin remontarlo', async () => {
    configurarApi(CITA_DETALLE);
    const router = await montarApp('/explorar');

    // Deja estado propio en Explorar (búsqueda) para comprobar que no se remonta al volver.
    await fireEvent.changeText(await screen.findByTestId('campo-buscar'), 'Centro');
    await fireEvent.press(await screen.findByText(BARBERIA_LISTADA.nombre));
    await waitFor(() => expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}`));

    await fireEvent.press(await screen.findByTestId('boton-reservar'));
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('fila-cualquiera'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );

    // Toca «Ver mi cita»: debe pasar al detalle de la cita en una sola transición atómica.
    await fireEvent.press(await screen.findByTestId('boton-ver-mi-cita'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));
    expect(await screen.findByTestId('detalle-cita')).toBeTruthy();

    // Avanza varios segundos (5 s en pasos de 1 s) comprobando que NO vuelve solo a Explorar.
    jest.useFakeTimers({
      now: AHORA,
      doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'],
    });
    for (let segundo = 0; segundo < 5; segundo += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(router.getPathname()).toBe(`/citas/${CITA_ID}`);
    }
    jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });

    // Atrás desde el detalle vuelve directo a Explorar (no a Cita lista ni al Resumen) y conserva el texto.
    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(router.getPathname()).toBe('/explorar'));
    expect(screen.getByTestId('campo-buscar').props.value).toBe('Centro');
  });

  it('T10.131: «Ver mi cita» sin (pestanas) previo en el stack usa respaldo, permanece en el detalle y Atrás va a Explorar', async () => {
    configurarApi(CITA_DETALLE);
    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/exito?citaId=${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-ver-mi-cita'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));
    expect(await screen.findByTestId('detalle-cita')).toBeTruthy();

    jest.useFakeTimers({
      now: AHORA,
      doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'],
    });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(router.getPathname()).toBe(`/citas/${CITA_ID}`);
    jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });

    await act(async () => {
      testRouter.back();
    });
    await waitFor(() => expect(router.getPathname()).toBe('/explorar'));
  });

  it('T10.132 (1): Cambiar servicio con hora conservada va directo al Resumen, renueva D2, conserva notas y foto y Atrás va a Fecha y hora', async () => {
    const enviados: Record<string, unknown>[] = [];
    configurarApi(
      CITA_DETALLE,
      (cuerpo) => {
        enviados.push(cuerpo);
        if (enviados.length === 1) {
          return respuesta(409, {
            error: { codigo: 'FUERA_DE_HORARIO', mensaje: 'Reintenta' },
          });
        }
        return respuesta(201, { datos: CITA_DETALLE });
      },
      (fecha) =>
        fecha === '2026-12-05'
          ? [
              { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false },
              { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
            ]
          : [],
      [SERVICIO, SERVICIO_DOS],
    );

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    // Escribe nota, adjunta foto y dispara un intento para capturar la clave D2 del servicio 1.
    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Fade limpio');
    guardarFotoBorrador(BARBERIA_ID, { uri: 'file:///tmp/ref-servicio.jpg', temporales: [] });
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await screen.findByTestId('aviso-resumen');

    // Cambia a SERVICIO_DOS (60 min) cuya hora 10:00 sigue libre y sin cruce.
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/servicio`),
    );
    await fireEvent.press(await screen.findByText(SERVICIO_DOS.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    // Vuelve directo al Resumen con el servicio nuevo, la misma hora, notas y foto conservadas.
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect(await screen.findByLabelText('Servicio: Corte y barba, 60 minutos')).toBeTruthy();
    expect(screen.getByLabelText('Sábado 5 de diciembre, de 10:00 a 11:00')).toBeTruthy();
    expect(screen.getByTestId('campo-notas').props.value).toBe('Fade limpio');
    expect(obtenerFotoBorrador(BARBERIA_ID)?.uri).toBe('file:///tmp/ref-servicio.jpg');

    // Atrás desde el Resumen vuelve a Fecha y hora con la hora 10:00 preseleccionada (pila en orden).
    await act(async () => {
      testRouter.back();
    });
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con sábado 5 a las 10:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    // Al confirmar con el servicio nuevo, la clave D2 es distinta a la del servicio anterior.
    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({
      servicioId: SERVICIO_DOS_ID,
      iniciaEn: '2026-12-05T15:00:00.000Z',
      notas: 'Fade limpio',
    });
    expect(enviados[1]?.claveIdempotencia).not.toBe(enviados[0]?.claveIdempotencia);
  });

  it('T10.132 (2): Cambiar servicio cuando la hora ya no está libre o cruza con otra cita abre Fecha y hora con aviso', async () => {
    configurarApi(
      CITA_DETALLE,
      undefined,
      (fecha, _barberoId, servicioId) => {
        if (fecha !== '2026-12-05') return [];
        if (servicioId === SERVICIO_DOS_ID) {
          // Con 60 min la hora 10:00 ahora cruza con otra cita del cliente.
          return [
            { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: true },
            { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
          ];
        }
        return [
          { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false },
          { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
        ];
      },
      [SERVICIO, SERVICIO_DOS],
    );

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await fireEvent.press(await screen.findByText(SERVICIO_DOS.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(
      screen.getByText('Esa hora ya no está libre para este servicio. Elige otra.'),
    ).toBeTruthy();
    expect(screen.getByTestId('dia-2026-12-05').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('T10.132 (3): Cambiar barbero con hora conservada va directo al Resumen, renueva D2, conserva notas y foto y Atrás va a Fecha y hora', async () => {
    const enviados: Record<string, unknown>[] = [];
    configurarApi(
      CITA_DETALLE,
      (cuerpo) => {
        enviados.push(cuerpo);
        if (enviados.length === 1) {
          return respuesta(409, {
            error: { codigo: 'FUERA_DE_HORARIO', mensaje: 'Reintenta' },
          });
        }
        return respuesta(201, { datos: CITA_DETALLE });
      },
      (fecha) =>
        fecha === '2026-12-05'
          ? [
              { iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false },
              { iniciaEn: '2026-12-05T21:00:00.000Z', cruzaConTuCita: false },
            ]
          : [],
    );

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Tijera arriba');
    guardarFotoBorrador(BARBERIA_ID, { uri: 'file:///tmp/ref-barbero.jpg', temporales: [] });
    await fireEvent.press(screen.getByTestId('boton-confirmar'));
    await screen.findByTestId('aviso-resumen');

    // Cambia a Mario, que sí tiene libre 10:00 sin cruce.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/barbero`),
    );
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_DOS_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    // Vuelve directo al Resumen con Mario y la misma hora, conservando notas y foto.
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );
    expect(
      await screen.findByLabelText('Te atiende: Mario, 4,7 estrellas, 6 reseñas'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Sábado 5 de diciembre, de 10:00 a 10:30')).toBeTruthy();
    expect(screen.getByTestId('campo-notas').props.value).toBe('Tijera arriba');
    expect(obtenerFotoBorrador(BARBERIA_ID)?.uri).toBe('file:///tmp/ref-barbero.jpg');

    // Atrás desde el Resumen vuelve a Fecha y hora con 10:00 preseleccionada, luego Barbero → Servicio.
    await act(async () => {
      testRouter.back();
    });
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con sábado 5 a las 10:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.press(await screen.findByTestId('boton-confirmar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/exito`),
    );
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({
      barberoId: BARBERO_DOS_ID,
      iniciaEn: '2026-12-05T15:00:00.000Z',
      notas: 'Tijera arriba',
    });
    expect(enviados[1]?.claveIdempotencia).not.toBe(enviados[0]?.claveIdempotencia);
  });

  it('T10.132 (error de servidor): si falla la comprobación al cambiar barbero abre Fecha y hora con la hora preseleccionada y sin aviso', async () => {
    let falloUnaVez = false;
    configurarApi(CITA_DETALLE, undefined, (fecha, barberoId) => {
      if (fecha !== '2026-12-05') return [];
      if (barberoId === BARBERO_DOS_ID && !falloUnaVez) {
        falloUnaVez = true;
        return respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error temporal' } });
      }
      return [{ iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false }];
    });

    const router = await montarApp(`/barberias/${BARBERIA_ID}/reserva/servicio`);
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/resumen`),
    );

    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_DOS_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    // No muestra aviso de hora no disponible y llega a Fecha y hora con 10:00 preseleccionada.
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con sábado 5 a las 10:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
  });
});

// Atrás de Android como lo despacha el sistema: del último manejador registrado al primero.
type ManejadorAtras = Parameters<typeof BackHandler.addEventListener>[1];
const manejadoresAtras: ManejadorAtras[] = [];
function atrasDeAndroid(): boolean {
  for (let i = manejadoresAtras.length - 1; i >= 0; i -= 1) {
    if (manejadoresAtras[i]?.({ type: 'hardwareBackPress', timeStamp: 0 })) return true;
  }
  return false;
}

describe('D-140: quien regresa durante una comprobación no es llevado a otra pantalla', () => {
  beforeEach(() => {
    manejadoresAtras.length = 0;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((evento, manejador) => {
      if (evento === 'hardwareBackPress') manejadoresAtras.push(manejador);
      return {
        remove: () => {
          const indice = manejadoresAtras.indexOf(manejador);
          if (indice >= 0) manejadoresAtras.splice(indice, 1);
        },
      };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  type AppMontada = Awaited<ReturnType<typeof montarApp>>;
  type Regreso = 'la flecha' | 'el atrás de Android';

  // La respuesta de las rutas que terminan así queda retenida hasta soltarla.
  function retener(final: string) {
    const base = fetchSimulado.getMockImplementation()!;
    let soltar = () => {};
    const retenida = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    fetchSimulado.mockImplementation(async (url, init) => {
      if (new URL(url).pathname.endsWith(final)) await retenida;
      return base(url, init);
    });
    return () =>
      act(async () => {
        soltar();
        await new Promise((resolver) => setImmediate(resolver));
      });
  }

  async function regresar(app: AppMontada, como: Regreso) {
    const desde = app.getPathname();
    if (como === 'la flecha') {
      await fireEvent.press(screen.getAllByTestId('boton-volver').at(-1)!);
    } else {
      await act(async () => {
        expect(atrasDeAndroid()).toBe(true);
      });
    }
    await waitFor(() => expect(app.getPathname()).not.toBe(desde));
    return app.getPathname();
  }

  // Del Resumen se toca «Cambiar», se elige otra opción y «Continuar» queda comprobando la hora.
  async function cambiarDesdeElResumen(paso: 'servicio' | 'barbero', libre: boolean) {
    const ruta = `/barberias/${BARBERIA_ID}/reserva`;
    let comprobando = false;
    configurarApi(
      CITA_DETALLE,
      undefined,
      (fecha) =>
        fecha === '2026-12-05' && (libre || !comprobando)
          ? [{ iniciaEn: '2026-12-05T15:00:00.000Z', cruzaConTuCita: false }]
          : [],
      [SERVICIO, SERVICIO_DOS],
    );
    // La reserva se abre encima del detalle, como en el teléfono: «Cambiar» deja un solo paso y el
    // atrás cierra la reserva.
    const app = await montarApp(`/barberias/${BARBERIA_ID}`);
    await act(async () => {
      testRouter.push(`${ruta}/servicio`);
    });
    await fireEvent.press(await screen.findByText(SERVICIO.nombre));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('dia-2026-12-05'));
    await fireEvent.press(await screen.findByTestId('hora-2026-12-05T15:00:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(app.getPathname()).toBe(`${ruta}/resumen`));

    await fireEvent.press(await screen.findByTestId(`boton-cambiar-${paso}`));
    await waitFor(() => expect(app.getPathname()).toBe(`${ruta}/${paso}`));
    if (paso === 'servicio') {
      await fireEvent.press(await screen.findByText(SERVICIO_DOS.nombre));
    } else {
      await fireEvent.press(await screen.findByTestId(`fila-barbero-${BARBERO_DOS_ID}`));
    }
    comprobando = true;
    const soltar = retener('/disponibilidad');
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    return { app, soltar };
  }

  it.each(
    (['servicio', 'barbero'] as const).flatMap((paso) =>
      (['la flecha', 'el atrás de Android'] as const).flatMap((como) =>
        [true, false].map((libre) => [paso, como, libre] as const),
      ),
    ),
  )('paso %s, regreso con %s y hora libre=%s', async (paso, como, libre) => {
    const { app, soltar } = await cambiarDesdeElResumen(paso, libre);
    const destino = await regresar(app, como);

    await soltar();

    expect(app.getPathname()).toBe(destino);
  });

  it.each(['la flecha', 'el atrás de Android'] as const)(
    '«Reservar de nuevo» en el detalle, regreso con %s',
    async (como) => {
      configurarApi({ ...CITA_DETALLE, estado: 'COMPLETADA', puedeCancelar: false });
      const app = await montarApp('/citas');
      await act(async () => {
        testRouter.push(`/citas/${CITA_ID}`);
      });
      const boton = await screen.findByTestId('boton-reservar-de-nuevo');
      // El detalle ya trajo los servicios: se olvidan para que «Reservar de nuevo» tenga que esperar.
      await act(async () => {
        mockClientesConsultas.at(-1)!.removeQueries({ queryKey: claveServicios(BARBERIA_ID) });
      });
      const soltar = retener('/servicios');
      await fireEvent.press(boton);
      const destino = await regresar(app, como);

      await soltar();

      expect(app.getPathname()).toBe(destino);
    },
  );
});
