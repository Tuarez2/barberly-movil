// E4D.C (T10.10, RES-11, D-71): rutas reales (renderRouter) del flujo de reprogramar cita:
// Detalle de cita ("Cambiar hora" cuando puedeCancelar) → Fecha y hora en modo reprogramar
// (barbero actual preseleccionado, cambiar barbero, excluirCitaId) → Confirmación "antes → después"
// (incluyendo aviso cuando la hora nueva cae dentro del plazo de cancelación) → aviso breve y vibración.
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { renderRouter, testRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking } from 'react-native';

import type { CitaConFoto, DetalleBarberia, PerfilUsuario } from '@/api/contrato';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';
import { colores } from '@/tema/colores';

jest.setTimeout(30_000);

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const SERVICIO_ID = '22222222-2222-4222-8222-222222222222';
const SERVICIO_DOS_ID = '66666666-6666-4666-8666-666666666666';
const CARLOS_ID = '33333333-3333-4333-8333-333333333333';
const LUIS_ID = '44444444-4444-4444-8444-444444444444';
const CITA_ID = '55555555-5555-4555-8555-555555555555';

// 2026-12-01 09:00 en America/Guayaquil (UTC-5) = 14:00Z.
const AHORA = new Date('2026-12-01T14:00:00.000Z');
const HOY = '2026-12-01';
const MANANA = '2026-12-02';
const HORA_ORIGINAL = '2026-12-02T15:00:00.000Z'; // Mié 2 dic · 10:00 local
const FIN_ORIGINAL = '2026-12-02T15:30:00.000Z';
const HORA_NUEVA_LEJANA = '2026-12-02T19:00:00.000Z'; // Mié 2 dic · 14:00 local (cancelable)
const FIN_NUEVA_LEJANA = '2026-12-02T19:30:00.000Z';
// Hoy 10:00 local (15:00Z): a 60 min de AHORA (09:00 local), pero minutosMinCancelacion = 120 ->
// 10:00 - 120 min = 08:00 <= 09:00 -> ya no se podrá cancelar ni cambiar desde la app.
const HORA_NUEVA_NO_CANCELABLE = '2026-12-01T15:00:00.000Z';
const FIN_NUEVA_NO_CANCELABLE = '2026-12-01T15:30:00.000Z';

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

const mockAlmacen = new Map<string, string>();
let desmontarActual: (() => void) | undefined;

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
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
jest.mock('@/api/cliente-consultas', () => {
  const { QueryClient } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    crearClienteConsultas: () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
          mutations: { retry: false, gcTime: Infinity },
        },
      }),
  };
});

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
  renuevaEn: '2026-12-05T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const BARBERIA: DetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
  descripcion: 'Cortes clásicos',
  direccion: 'Av. 9 de Octubre 123',
  telefono: '042345678',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  cierraA: '18:00',
  calificacionPromedio: '4.80',
  totalResenas: 12,
  esFavorita: false,
  precioDesde: '10.00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 14,
    maxCitasActivas: 3,
  },
};

function crearCitaActual(cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    id: CITA_ID,
    estado: 'CONFIRMADA',
    iniciaEn: HORA_ORIGINAL,
    terminaEn: FIN_ORIGINAL,
    duracionReserva: 30,
    precioReserva: '10.00',
    notas: 'Fade medio',
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Centro',
      direccion: 'Av. 9 de Octubre 123',
      telefono: '042345678',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
    },
    servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
    barbero: { id: CARLOS_ID, nombreVisible: 'Carlos', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    cancelableHastaEn: '2026-12-02T13:00:00.000Z',
    anticipoPagado: null,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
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

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;
const microtaskReal = globalThis.queueMicrotask;

async function montarApp(initialUrl: string) {
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  const resultado = await renderRouter('./app', { initialUrl });
  desmontarActual = resultado.unmount;
  return resultado;
}

beforeAll(() => {
  notifyManager.setScheduler((cb) => microtaskReal(cb));
});

afterAll(() => {
  notifyManager.setScheduler((cb) => {
    setTimeout(cb, 0);
  });
  globalThis.fetch = fetchOriginal;
});

beforeEach(() => {
  jest.clearAllMocks();
  desmontarActual = undefined;
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'tok-renovacion');
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterEach(() => {
  desmontarActual?.();
  jest.useRealTimers();
});

interface CuerpoReprogramar {
  iniciaEn: string;
  barberoId?: string;
  servicioId?: string;
}

function configurarApi({
  citaInicial = crearCitaActual(),
  alReprogramar,
  primerInicioHoy = HORA_NUEVA_NO_CANCELABLE,
  barberosRespuesta,
  alPedirHorarios,
}: {
  citaInicial?: CitaConFoto;
  alReprogramar?: (cuerpo: CuerpoReprogramar) => Response | Promise<Response>;
  primerInicioHoy?: string;
  barberosRespuesta?: () => Response;
  alPedirHorarios?: (
    fecha: string,
    barberoId: string | null,
  ) => { iniciaEn: string; cruzaConTuCita?: boolean }[] | Response;
} = {}) {
  let citaActual = citaInicial;
  const urlsDisponibilidad: string[] = [];
  const cuerposReprogramar: CuerpoReprogramar[] = [];

  fetchSimulado.mockImplementation(async (url, init) => {
    const parsed = new URL(url);
    const ruta = parsed.pathname;
    const metodo = init?.method ?? 'GET';

    if (ruta === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL_CLIENTE });
    if (ruta === '/api/v1/usuarios/yo/preferencias-notificaciones') {
      return respuesta(200, {
        datos: {
          recordatorios: true,
          listaEspera: true,
          resenas: true,
          volver: true,
          volverPreguntadoVeces: 0,
          volverPreguntadoCitaId: null,
        },
      });
    }
    if (ruta === '/api/v1/citas/mias') {
      return respuesta(200, {
        datos: [
          {
            id: citaActual.id,
            estado: citaActual.estado,
            iniciaEn: citaActual.iniciaEn,
            terminaEn: citaActual.terminaEn,
            duracionReserva: citaActual.duracionReserva,
            precioReserva: citaActual.precioReserva,
            anticipoVenceEn: citaActual.anticipoVenceEn,
            barberia: {
              id: citaActual.barberia.id,
              nombre: citaActual.barberia.nombre,
              telefono: citaActual.barberia.telefono,
              urlPortada: citaActual.barberia.urlPortada,
              zonaHoraria: citaActual.barberia.zonaHoraria,
            },
            servicio: citaActual.servicio,
            barbero: citaActual.barbero,
            puedeCancelar: citaActual.puedeCancelar,
            tieneResena: citaActual.tieneResena,
            puedeResenar: citaActual.puedeResenar,
          },
        ],
        meta: { pagina: 1, limite: 20, total: 1 },
      });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}` && metodo === 'GET') {
      return respuesta(200, { datos: citaActual });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}/servicio` && metodo === 'PATCH') {
      const cuerpo = JSON.parse(String(init?.body ?? '{}')) as { servicioId: string };
      if (cuerpo.servicioId === SERVICIO_DOS_ID) {
        citaActual = {
          ...citaActual,
          servicio: { id: SERVICIO_DOS_ID, nombre: 'Corte y barba' },
          duracionReserva: 60,
          precioReserva: '20.00',
          terminaEn: '2026-12-02T16:00:00.000Z',
        };
      }
      return respuesta(200, { datos: citaActual });
    }
    if (ruta === `/api/v1/citas/${CITA_ID}/reprogramar` && metodo === 'PATCH') {
      const cuerpo = JSON.parse(String(init?.body ?? '{}')) as CuerpoReprogramar;
      cuerposReprogramar.push(cuerpo);
      if (alReprogramar) return alReprogramar(cuerpo);

      const nuevoBarbero =
        cuerpo.barberoId === LUIS_ID
          ? { id: LUIS_ID, nombreVisible: 'Luis', urlFoto: null }
          : citaActual.barbero;
      const esNoCancelable = cuerpo.iniciaEn === HORA_NUEVA_NO_CANCELABLE;
      citaActual = {
        ...citaActual,
        iniciaEn: cuerpo.iniciaEn,
        terminaEn: esNoCancelable ? FIN_NUEVA_NO_CANCELABLE : FIN_NUEVA_LEJANA,
        barbero: nuevoBarbero,
        ...(cuerpo.servicioId === SERVICIO_DOS_ID
          ? {
              servicio: { id: SERVICIO_DOS_ID, nombre: 'Corte y barba' },
              duracionReserva: 60,
              precioReserva: '20.00',
            }
          : {}),
        puedeCancelar: !esNoCancelable,
        cancelableHastaEn: esNoCancelable ? '2026-12-01T13:00:00.000Z' : '2026-12-02T17:00:00.000Z',
      };
      return respuesta(200, { datos: citaActual });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
      return respuesta(200, { datos: BARBERIA });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/servicios`) {
      return respuesta(200, {
        datos: [
          {
            id: SERVICIO_ID,
            nombre: 'Corte clásico',
            descripcion: null,
            precio: '10.00',
            duracionMinutos: 30,
          },
          {
            id: SERVICIO_DOS_ID,
            nombre: 'Corte y barba',
            descripcion: null,
            precio: '20.00',
            duracionMinutos: 60,
          },
        ],
        meta: { total: 2 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
      if (barberosRespuesta) return barberosRespuesta();
      return respuesta(200, {
        datos: [
          {
            id: CARLOS_ID,
            nombreVisible: 'Carlos',
            urlFoto: null,
            servicios: [SERVICIO_ID, SERVICIO_DOS_ID],
            calificacionPromedio: '4.90',
            totalResenas: 10,
          },
          {
            id: LUIS_ID,
            nombreVisible: 'Luis',
            urlFoto: null,
            servicios: [SERVICIO_ID, SERVICIO_DOS_ID],
            calificacionPromedio: '4.70',
            totalResenas: 5,
          },
        ],
        meta: { total: 2 },
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad/dias`) {
      urlsDisponibilidad.push(url);
      return respuesta(200, {
        datos: [
          {
            fecha: HOY,
            disponible: true,
            libres: 1,
            cerrado: false,
            primerInicio: primerInicioHoy,
          },
          {
            fecha: MANANA,
            disponible: true,
            libres: 2,
            cerrado: false,
            primerInicio: HORA_ORIGINAL,
          },
        ],
      });
    }
    if (ruta === `/api/v1/barberias/${BARBERIA_ID}/disponibilidad`) {
      urlsDisponibilidad.push(url);
      const fecha = parsed.searchParams.get('fecha') ?? '';
      const barberoId = parsed.searchParams.get('barberoId');
      if (alPedirHorarios) {
        const resultado = alPedirHorarios(fecha, barberoId);
        if (!Array.isArray(resultado)) return resultado;
        return respuesta(200, { datos: { fecha, horarios: resultado } });
      }
      const horarios =
        fecha === HOY
          ? [{ iniciaEn: HORA_NUEVA_NO_CANCELABLE }]
          : [{ iniciaEn: HORA_ORIGINAL }, { iniciaEn: HORA_NUEVA_LEJANA }];
      return respuesta(200, { datos: { fecha, horarios } });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
  });

  return { urlsDisponibilidad, cuerposReprogramar };
}

describe('E4D.C (T10.10, RES-11, D-71): reprogramar cita en rutas reales', () => {
  it('desde Detalle abre Fecha y hora, cambia de barbero, muestra antes → después y confirma con vibración y aviso breve', async () => {
    const { urlsDisponibilidad, cuerposReprogramar } = configurarApi();
    const espiaAnuncio = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));

    // En Fecha y hora modo reprogramar, Carlos viene preseleccionado y se envía excluirCitaId.
    await screen.findByTestId('selector-barbero-reprogramar');
    expect(screen.getByText('Carlos')).toBeTruthy();
    await waitFor(() =>
      expect(
        urlsDisponibilidad.some(
          (u) => u.includes(`excluirCitaId=${CITA_ID}`) && u.includes(`barberoId=${CARLOS_ID}`),
        ),
      ).toBe(true),
    );

    // Cambiar de barbero a Luis.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    const opcionLuis = await screen.findByTestId(`opcion-barbero-${LUIS_ID}`);
    await fireEvent.press(opcionLuis);

    await waitFor(() =>
      expect(urlsDisponibilidad.some((u) => u.includes(`barberoId=${LUIS_ID}`))).toBe(true),
    );

    // Elegir mañana 14:00 (cancelable) y continuar a "antes → después".
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_LEJANA}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    // Pantalla de confirmación "antes → después" sin aviso de no cancelable.
    const bloqueAntes = await screen.findByTestId('reprogramar-antes');
    const bloqueDespues = screen.getByTestId('reprogramar-despues');
    expect(within(bloqueAntes).getByText('Carlos')).toBeTruthy();
    expect(within(bloqueDespues).getByText('Luis')).toBeTruthy();
    expect(screen.queryByTestId('aviso-nueva-hora-no-cancelable')).toBeNull();
    // D-136: «Después» va en tinta; solo la flecha sigue en rojo.
    expect(within(bloqueDespues).getByText(textos.detalleCita.reprogramar.despues)).toHaveStyle({
      color: colores.claro.colorTinta,
    });

    // Confirmar el cambio.
    await fireEvent.press(screen.getByTestId('boton-confirmar-reprogramar'));

    await waitFor(() => {
      expect(cuerposReprogramar).toEqual([{ iniciaEn: HORA_NUEVA_LEJANA, barberoId: LUIS_ID }]);
      expect(haptica.exito).toHaveBeenCalled();
      expect(espiaAnuncio).toHaveBeenCalledWith('Cita reprogramada');
    });

    // Vuelve al detalle con el nuevo barbero y la nueva hora.
    await screen.findByTestId('detalle-cita');
    expect(await screen.findByText(/Luis/)).toBeTruthy();
    espiaAnuncio.mockRestore();
  });

  it('cuando la hora nueva queda dentro del plazo de cancelación muestra el aviso y permite confirmar', async () => {
    const { cuerposReprogramar } = configurarApi();

    await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));

    // Hoy 10:00 (a 1h de ahora, con minutosMinCancelacion = 120 -> no cancelable después).
    await fireEvent.press(await screen.findByTestId(`dia-${HOY}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_NO_CANCELABLE}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    const avisoNoCancelable = await screen.findByTestId('aviso-nueva-hora-no-cancelable');
    expect(
      within(avisoNoCancelable).getByText(
        'Con esta hora ya no podrás cancelar ni cambiarla desde la app',
      ),
    ).toBeTruthy();

    // Permite confirmar igualmente (sin barberoId porque mantuvo a Carlos).
    await fireEvent.press(screen.getByTestId('boton-confirmar-reprogramar'));

    await waitFor(() => {
      expect(cuerposReprogramar).toEqual([{ iniciaEn: HORA_NUEVA_NO_CANCELABLE }]);
      expect(haptica.exito).toHaveBeenCalled();
    });

    // En el detalle actualizado ya está fuera de plazo (no muestra "Cambiar hora").
    await screen.findByTestId('barra-fuera-de-plazo');
    expect(screen.queryByTestId('boton-cambiar-cita')).toBeNull();
  });

  it('D-140: sin respuesta a tiempo pero ya movida, lo confirma y vuelve al detalle', async () => {
    const citaInicial = crearCitaActual();
    configurarApi({
      citaInicial,
      alReprogramar: ({ iniciaEn }) => {
        citaInicial.iniciaEn = iniciaEn;
        return new Promise<Response>(() => undefined);
      },
    });
    await montarApp(
      `/citas/${CITA_ID}/reprogramar?barberoId=${CARLOS_ID}&iniciaEn=${encodeURIComponent(HORA_NUEVA_LEJANA)}`,
    );
    const confirmar = await screen.findByTestId('boton-confirmar-reprogramar');

    jest.useFakeTimers();
    await fireEvent.press(confirmar);
    await act(() => jest.advanceTimersByTimeAsync(25_000));
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    jest.useRealTimers();

    await screen.findByTestId('detalle-cita');
    expect(haptica.exito).toHaveBeenCalled();
    expect(screen.getByText('Cita reprogramada')).toBeTruthy();
  });

  it('oculta Cambiar hora cuando puedeCancelar es false', async () => {
    configurarApi({
      citaInicial: crearCitaActual({ puedeCancelar: false }),
    });
    await montarApp(`/citas/${CITA_ID}`);
    await screen.findByTestId('barra-fuera-de-plazo');
    expect(screen.queryByTestId('boton-cambiar-cita')).toBeNull();
  });

  it('ante HORARIO_OCUPADO al confirmar vuelve a Fecha y hora con el aviso ocupado', async () => {
    configurarApi({
      alReprogramar: () =>
        respuesta(409, {
          error: { codigo: 'HORARIO_OCUPADO', mensaje: 'El horario ya no está disponible' },
        }),
    });
    await montarApp(
      `/citas/${CITA_ID}/reprogramar?barberoId=${CARLOS_ID}&iniciaEn=${encodeURIComponent(HORA_NUEVA_LEJANA)}`,
    );

    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));
    expect(await screen.findByTestId('aviso-ocupado')).toBeTruthy();
  });

  it('D-110: en reprogramar oculta «Lo más pronto» si coincide con la hora actual de la cita y la muestra si difiere', async () => {
    // 1. primerInicio igual a HORA_ORIGINAL de la cita actual → no se muestra «Lo más pronto».
    configurarApi({ primerInicioHoy: HORA_ORIGINAL });
    const primero = await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await screen.findByTestId('selector-barbero-reprogramar');
    await screen.findByTestId(`dia-${HOY}`);
    expect(screen.queryByTestId('lo-mas-pronto')).toBeNull();
    await primero.unmount();

    // 2. primerInicio distinto de HORA_ORIGINAL → se muestra «Lo más pronto».
    configurarApi({ primerInicioHoy: HORA_NUEVA_NO_CANCELABLE });
    await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await screen.findByTestId('selector-barbero-reprogramar');
    expect(await screen.findByTestId('lo-mas-pronto')).toBeTruthy();
  });

  it('T10.123 (a): Mis citas → Detalle → Cambiar hora → confirmar vuelve al Detalle con aviso «Cita reprogramada» y Atrás va a Mis citas', async () => {
    configurarApi();
    const router = await montarApp('/citas');

    // Mis citas → Detalle de cita.
    await fireEvent.press(await screen.findByTestId(`ver-cita-${CITA_ID}`));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );

    // Cambiar de barbero a Luis, elegir 14:00 y confirmar.
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`));
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_LEJANA}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));

    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));

    // El Detalle muestra los datos nuevos y el aviso breve «Cita reprogramada».
    expect(await screen.findByText(/Luis/)).toBeTruthy();
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Cita reprogramada');

    // Atrás vuelve a Mis citas (/citas), NO a Fecha y hora.
    await testRouter.back();
    expect(router.getPathname()).toBe('/citas');
  });

  it('T10.123 (b): HORARIO_OCUPADO al confirmar vuelve a la única Fecha y hora en la pila con aviso-ocupado', async () => {
    configurarApi({
      alReprogramar: () =>
        respuesta(409, {
          error: { codigo: 'HORARIO_OCUPADO', mensaje: 'El horario ya no está disponible' },
        }),
    });
    const router = await montarApp('/citas');

    await fireEvent.press(await screen.findByTestId(`ver-cita-${CITA_ID}`));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_LEJANA}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));

    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-ocupado')).toBeTruthy();

    // Solo hay UNA Fecha y hora en la pila: Atrás vuelve directo al Detalle y luego a Mis citas.
    await testRouter.back();
    expect(router.getPathname()).toBe(`/citas/${CITA_ID}`);
    await testRouter.back();
    expect(router.getPathname()).toBe('/citas');
  });

  it('T10.123 (c): botón Volver a la cita vuelve al Detalle existente sin duplicarlo', async () => {
    configurarApi({
      alReprogramar: () =>
        respuesta(409, {
          error: {
            codigo: 'CANCELACION_TARDIA',
            mensaje: 'x',
            detalles: { telefono: '0991234567' },
          },
        }),
    });
    const router = await montarApp('/citas');

    await fireEvent.press(await screen.findByTestId(`ver-cita-${CITA_ID}`));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_LEJANA}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));

    await fireEvent.press(await screen.findByTestId('boton-volver-cita'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));

    // Atrás vuelve directo a Mis citas (no hay segundo Detalle ni Fecha y hora debajo).
    await testRouter.back();
    expect(router.getPathname()).toBe('/citas');
  });

  it('T10.123 (d): chip Actual deshabilitado con el mismo barbero y elegible al cambiar de barbero', async () => {
    configurarApi();
    const router = await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));

    // Con Carlos (mismo barbero de la cita), 10:00 (HORA_ORIGINAL) es «Actual» y no se puede elegir.
    const chipActual = await screen.findByRole('button', { name: '10:00, tu hora actual' });
    expect(within(chipActual).getByText('Actual')).toBeTruthy();
    expect(chipActual.props.accessibilityState).toEqual({ selected: false, disabled: true });
    await fireEvent.press(chipActual);
    expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Con Luis (otro barbero), esa misma hora 10:00 sí se puede elegir y habilita Continuar.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`));
    const chipLibre = await screen.findByTestId(`hora-${HORA_ORIGINAL}`);
    await waitFor(() =>
      expect(chipLibre.props.accessibilityState).toEqual({ selected: false, disabled: false }),
    );
    expect(within(chipLibre).queryByText('Actual')).toBeNull();
    await fireEvent.press(chipLibre);
    expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
      disabled: false,
    });

    // Atrás desde la confirmación vuelve a Fecha y hora, y la X cierra directo al Detalle.
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));
    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('T10.123 (e): Cambiar servicio actualiza servicio, precio y duración en el Detalle y lo marca Actual al reabrir', async () => {
    configurarApi();
    await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_DOS_ID}`));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cambio-servicio'));

    // El Detalle refleja el nuevo servicio, precio y duración.
    expect(await screen.findByText(/Corte y barba/)).toBeTruthy();
    expect(screen.getByText(/\$20\.00/)).toBeTruthy();
    expect(screen.getByText(/60 min/)).toBeTruthy();

    // Al abrir otra vez Cambiar cita → Cambiar servicio, el nuevo servicio aparece marcado como «Actual».
    await fireEvent.press(screen.getByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    const opcionNueva = await screen.findByTestId(`opcion-servicio-${SERVICIO_DOS_ID}`);
    expect(within(opcionNueva).getByText('Actual')).toBeTruthy();
    expect(opcionNueva.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it.each([
    { telefono: '0991234567', whatsapp: 'https://wa.me/593991234567' },
    { telefono: '042345678', whatsapp: null },
  ])(
    'T8.29: CANCELACION_TARDIA con $telefono ofrece Llamar y WhatsApp solo si es celular',
    async ({ telefono, whatsapp }) => {
      const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
      configurarApi({
        alReprogramar: () =>
          respuesta(409, {
            error: { codigo: 'CANCELACION_TARDIA', mensaje: 'x', detalles: { telefono } },
          }),
      });
      await montarApp(
        `/citas/${CITA_ID}/reprogramar?barberoId=${CARLOS_ID}&iniciaEn=${encodeURIComponent(HORA_NUEVA_LEJANA)}`,
      );

      await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));

      expect(await screen.findByTestId('aviso-fuera-de-plazo')).toBeTruthy();
      expect(screen.getByText(textos.detalleCita.reprogramar.fueraDePlazo(true))).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-llamar'));
      expect(abrirUrl).toHaveBeenLastCalledWith(`tel:${telefono}`);
      if (whatsapp) {
        await fireEvent.press(screen.getByTestId('boton-whatsapp'));
        expect(abrirUrl).toHaveBeenLastCalledWith(whatsapp);
      } else {
        expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
      }
      abrirUrl.mockRestore();
    },
  );

  it('D-112: reprogramar envía considerarMisCitas=true y ante CRUCE_DEL_CLIENTE vuelve sin duplicar Fecha y hora', async () => {
    const { urlsDisponibilidad } = configurarApi({
      alReprogramar: () =>
        respuesta(409, {
          error: { codigo: 'CRUCE_DEL_CLIENTE', mensaje: 'Ya tienes otra cita a esa hora' },
        }),
    });
    const router = await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));
    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_NUEVA_LEJANA}`));

    expect(
      urlsDisponibilidad.every((u) => new URL(u).searchParams.get('considerarMisCitas') === 'true'),
    ).toBe(true);
    expect(
      urlsDisponibilidad.every((u) => new URL(u).searchParams.get('excluirCitaId') === CITA_ID),
    ).toBe(true);

    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));

    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-cruce-cliente')).toBeTruthy();
    expect(screen.getAllByTestId('reserva-fecha-hora')).toHaveLength(1);
  });

  it('T10.133: la hoja muestra en orden Cambiar hora, Cambiar barbero, Cambiar servicio y excluye al barbero actual', async () => {
    configurarApi();
    await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));

    const hoja = await screen.findByTestId('hoja-cambiar-cita');
    const botonBarbero = await within(hoja).findByTestId('boton-cambiar-barbero');
    const botones = within(hoja).getAllByRole('button');
    const etiquetas = botones.map((b) => b.props.accessibilityLabel);
    expect(etiquetas.indexOf('Cambiar hora')).toBeLessThan(etiquetas.indexOf('Cambiar barbero'));
    expect(etiquetas.indexOf('Cambiar barbero')).toBeLessThan(
      etiquetas.indexOf('Cambiar servicio'),
    );

    await fireEvent.press(botonBarbero);
    expect(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`)).toBeTruthy();
    expect(screen.queryByTestId(`opcion-barbero-${CARLOS_ID}`)).toBeNull();
  });

  it.each(['CONFIRMADA', 'PENDIENTE'] as const)(
    'D-141: con la cita %s, «Cambiar de barbero» dice quién está libre y lleva a confirmar',
    async (estado) => {
      configurarApi({
        citaInicial: crearCitaActual({ estado }),
        alPedirHorarios: () => [{ iniciaEn: HORA_ORIGINAL }],
      });
      const router = await montarApp(`/citas/${CITA_ID}`);
      await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
      await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));

      expect(within(screen.getByTestId('barbero-actual')).getByText('Carlos')).toBeTruthy();
      expect(await screen.findByText('Libre a las 10:00')).toBeTruthy();
      await fireEvent.press(screen.getByTestId(`opcion-barbero-${LUIS_ID}`));

      await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));
    },
  );

  it('D-141: si la hora se ocupa entre abrir la hoja y tocar, va a Fecha y hora con el aviso', async () => {
    let horarios = [{ iniciaEn: HORA_ORIGINAL }];
    configurarApi({ alPedirHorarios: () => horarios });
    const router = await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    expect(await screen.findByText('Libre a las 10:00')).toBeTruthy();

    horarios = [{ iniciaEn: HORA_NUEVA_LEJANA }];
    await fireEvent.press(screen.getByTestId(`opcion-barbero-${LUIS_ID}`));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('selector-barbero-reprogramar')).toBeTruthy();

    // En Fecha y hora la hoja sigue siendo una selección, con el actual marcado y desplazable.
    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
    expect(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`)).toBeChecked();
    expect(screen.getByTestId(`opcion-barbero-${CARLOS_ID}`)).not.toBeChecked();
    expect(screen.getAllByRole('radio').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('hoja-cambiar-barbero-desplazable')).toBeTruthy();
  });

  it('T10.133: oculta «Cambiar barbero» si ningún otro barbero ofrece el servicio', async () => {
    configurarApi({
      barberosRespuesta: () =>
        respuesta(200, {
          datos: [
            {
              id: CARLOS_ID,
              nombreVisible: 'Carlos',
              urlFoto: null,
              servicios: [SERVICIO_ID],
              calificacionPromedio: '4.90',
              totalResenas: 10,
            },
            {
              id: LUIS_ID,
              nombreVisible: 'Luis',
              urlFoto: null,
              servicios: [SERVICIO_DOS_ID],
              calificacionPromedio: '4.70',
              totalResenas: 5,
            },
          ],
          meta: { total: 2 },
        }),
    });
    await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    expect(await screen.findByTestId('boton-cambiar-hora')).toBeTruthy();
    expect(screen.getByTestId('boton-cambiar-servicio')).toBeTruthy();
    expect(screen.queryByTestId('boton-cambiar-barbero')).toBeNull();
  });

  it('T10.133: si falla GET /barberos el detalle no se bloquea y la hoja funciona sin «Cambiar barbero»', async () => {
    configurarApi({
      barberosRespuesta: () =>
        respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error de barberos' } }),
    });
    await montarApp(`/citas/${CITA_ID}`);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    expect(await screen.findByTestId('boton-cambiar-hora')).toBeTruthy();
    expect(screen.getByTestId('boton-cambiar-servicio')).toBeTruthy();
    expect(screen.queryByTestId('boton-cambiar-barbero')).toBeNull();
  });

  it('T10.133: fuera de plazo no ofrece Cambiar cita (igual que Cambiar hora)', async () => {
    configurarApi({ citaInicial: crearCitaActual({ puedeCancelar: false }) });
    await montarApp(`/citas/${CITA_ID}`);
    expect(await screen.findByTestId('barra-fuera-de-plazo')).toBeTruthy();
    expect(screen.queryByTestId('boton-cambiar-cita')).toBeNull();
  });

  it('T10.133: «Cambiar barbero» con hora libre va directo a confirmación sin pasos, Atrás vuelve al Detalle y confirmar no duplica', async () => {
    const { urlsDisponibilidad, cuerposReprogramar } = configurarApi();
    const router = await montarApp('/citas');

    await fireEvent.press(await screen.findByTestId(`ver-cita-${CITA_ID}`));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`));

    // Directo a la confirmación de reprogramar, sin indicador «Paso 1 de 1».
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(within(screen.getByTestId('reprogramar-antes')).getByText('Carlos')).toBeTruthy();
    expect(within(screen.getByTestId('reprogramar-despues')).getByText('Luis')).toBeTruthy();

    // La validación usó excluirCitaId y considerarMisCitas=true.
    const urlValidacion = urlsDisponibilidad.find((u) => {
      const parsed = new URL(u);
      return (
        parsed.pathname.endsWith('/disponibilidad') &&
        parsed.searchParams.get('barberoId') === LUIS_ID
      );
    });
    expect(urlValidacion).toBeTruthy();
    expect(new URL(urlValidacion!).searchParams.get('excluirCitaId')).toBe(CITA_ID);
    expect(new URL(urlValidacion!).searchParams.get('considerarMisCitas')).toBe('true');

    // Atrás desde la confirmación vuelve directo al Detalle (sin Fecha y hora).
    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));

    // Volver a elegir Luis y confirmar actualiza el detalle y Atrás va a Mis citas.
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));

    await fireEvent.press(screen.getByTestId('boton-confirmar-reprogramar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));
    expect(cuerposReprogramar).toEqual([{ iniciaEn: HORA_ORIGINAL, barberoId: LUIS_ID }]);
    expect(await screen.findByText(/Luis/)).toBeTruthy();
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Cita reprogramada');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() => expect(router.getPathname()).toBe('/citas'));
  });

  it('T10.133: «Cambiar barbero» con hora no libre (o cruzada) abre Fecha y hora con el mismo día y aviso', async () => {
    configurarApi({
      alPedirHorarios: (fecha, barberoId) => {
        if (fecha === MANANA && barberoId === LUIS_ID) {
          return [
            { iniciaEn: HORA_ORIGINAL, cruzaConTuCita: true },
            { iniciaEn: HORA_NUEVA_LEJANA, cruzaConTuCita: false },
          ];
        }
        return [{ iniciaEn: HORA_NUEVA_LEJANA, cruzaConTuCita: false }];
      },
    });
    const router = await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    await fireEvent.press(await screen.findByTestId(`opcion-barbero-${LUIS_ID}`));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(screen.getByText('Esa hora ya no está libre con Luis. Elige otra.')).toBeTruthy();
    expect(screen.getByTestId(`dia-${MANANA}`).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(
      screen.getByRole('button', { name: 'Continuar, elige una hora primero' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });

    // Volver (Atrás) regresa al Detalle sin duplicados.
    await fireEvent.press(screen.getByTestId('boton-volver'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}`));
  });

  it('T10.133: «Cambiar barbero» ante error de red o servidor abre Fecha y hora con la hora preseleccionada y sin aviso', async () => {
    // D-141: la primera lectura es la de abrir la hoja; la segunda, la del toque.
    let fallos = 0;
    configurarApi({
      alPedirHorarios: (fecha, barberoId) => {
        if (fecha === MANANA && barberoId === LUIS_ID && fallos < 2) {
          fallos += 1;
          return respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error temporal' } });
        }
        return [{ iniciaEn: HORA_ORIGINAL, cruzaConTuCita: false }];
      },
    });
    const router = await montarApp(`/citas/${CITA_ID}`);

    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-barbero'));
    await screen.findByTestId(`opcion-barbero-${LUIS_ID}`);
    await waitFor(() => expect(fallos).toBe(1));
    await waitFor(() =>
      expect(screen.queryByTestId('renglon-esqueleto', { includeHiddenElements: true })).toBeNull(),
    );
    await fireEvent.press(screen.getByTestId(`opcion-barbero-${LUIS_ID}`));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/barberias/${BARBERIA_ID}/reserva/fecha-hora`),
    );
    expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar con miércoles 2 a las 10:00' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
  });
});

describe('D-146: cambiar servicio y hora a la vez', () => {
  const rutaConfirmar = (servicioId: string) =>
    `/citas/${CITA_ID}/reprogramar?barberoId=${CARLOS_ID}&iniciaEn=${encodeURIComponent(HORA_NUEVA_LEJANA)}&servicioId=${servicioId}`;
  const citaLarga = () =>
    crearCitaActual({
      servicio: { id: SERVICIO_DOS_ID, nombre: 'Corte y barba' },
      duracionReserva: 60,
      precioReserva: '20.00',
    });

  const sinRespuesta = async () => {
    const confirmar = await screen.findByTestId('boton-confirmar-reprogramar');
    jest.useFakeTimers();
    await fireEvent.press(confirmar);
    await act(() => jest.advanceTimersByTimeAsync(25_000));
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    jest.useRealTimers();
  };

  it('Fecha y hora usa el servicio nuevo, deja la hora actual libre y volver atrás no cambia nada', async () => {
    const { urlsDisponibilidad, cuerposReprogramar } = configurarApi();
    const router = await montarApp(
      `/barberias/${BARBERIA_ID}/reserva/fecha-hora?servicioId=${SERVICIO_DOS_ID}&barberoId=${CARLOS_ID}&reprogramarCitaId=${CITA_ID}`,
    );

    await fireEvent.press(await screen.findByTestId(`dia-${MANANA}`));
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_ORIGINAL}`));
    expect(screen.queryByText('Actual')).toBeNull();
    expect(screen.getByText('Corte y barba')).toBeTruthy();
    expect(
      urlsDisponibilidad.every(
        (u) => new URL(u).searchParams.get('servicioId') === SERVICIO_DOS_ID,
      ),
    ).toBe(true);

    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await waitFor(() => expect(router.getPathname()).toBe(`/citas/${CITA_ID}/reprogramar`));
    expect(await screen.findByTestId('reprogramar-despues')).toHaveTextContent(/Corte y barba/);
    expect(cuerposReprogramar).toEqual([]);
  });

  it('muestra antes y después de servicio y precio, envía servicioId y avisa «Cita actualizada»', async () => {
    const { cuerposReprogramar } = configurarApi();
    await montarApp(rutaConfirmar(SERVICIO_DOS_ID));

    const antes = await screen.findByTestId('reprogramar-antes');
    const despues = screen.getByTestId('reprogramar-despues');
    expect(antes).toHaveTextContent(/Corte clásico.*30 min.*\$10/);
    expect(despues).toHaveTextContent(/Corte y barba.*\$20/);

    await fireEvent.press(screen.getByTestId('boton-confirmar-reprogramar'));

    await screen.findByTestId('detalle-cita');
    expect(cuerposReprogramar).toEqual([
      { iniciaEn: HORA_NUEVA_LEJANA, servicioId: SERVICIO_DOS_ID },
    ]);
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Cita actualizada');
  });

  it('un servicio nuevo que dura menos también se cambia', async () => {
    const { cuerposReprogramar } = configurarApi({ citaInicial: citaLarga() });
    await montarApp(rutaConfirmar(SERVICIO_ID));

    expect(await screen.findByTestId('reprogramar-despues')).toHaveTextContent(
      /Corte clásico.*30 min.*\$10/,
    );
    await fireEvent.press(screen.getByTestId('boton-confirmar-reprogramar'));

    await screen.findByTestId('detalle-cita');
    expect(cuerposReprogramar).toEqual([{ iniciaEn: HORA_NUEVA_LEJANA, servicioId: SERVICIO_ID }]);
  });

  it('sin respuesta a tiempo con hora y servicio cambiados, lo confirma', async () => {
    const citaInicial = crearCitaActual();
    configurarApi({
      citaInicial,
      alReprogramar: ({ iniciaEn }) => {
        citaInicial.iniciaEn = iniciaEn;
        citaInicial.servicio = { id: SERVICIO_DOS_ID, nombre: 'Corte y barba' };
        return new Promise<Response>(() => undefined);
      },
    });
    await montarApp(rutaConfirmar(SERVICIO_DOS_ID));
    await sinRespuesta();

    await screen.findByTestId('detalle-cita');
    expect(screen.getByText('Cita actualizada')).toBeTruthy();
  });

  it('sin respuesta a tiempo con la hora movida pero el servicio anterior, no dice que cambió', async () => {
    const citaInicial = crearCitaActual();
    configurarApi({
      citaInicial,
      alReprogramar: ({ iniciaEn }) => {
        citaInicial.iniciaEn = iniciaEn;
        return new Promise<Response>(() => undefined);
      },
    });
    await montarApp(rutaConfirmar(SERVICIO_DOS_ID));
    await sinRespuesta();

    expect(await screen.findByTestId('error-reprogramar')).toBeTruthy();
    expect(haptica.exito).not.toHaveBeenCalled();
    expect(screen.queryByText('Cita actualizada')).toBeNull();
  });

  it('si el anticipo supera el precio nuevo, lo explica y solo deja volver a la cita', async () => {
    configurarApi({
      citaInicial: citaLarga(),
      alReprogramar: () =>
        respuesta(409, { error: { codigo: 'ANTICIPO_SUPERA_PRECIO', mensaje: 'x' } }),
    });
    await montarApp(rutaConfirmar(SERVICIO_ID));

    await fireEvent.press(await screen.findByTestId('boton-confirmar-reprogramar'));

    expect(await screen.findByTestId('error-reprogramar')).toHaveTextContent(
      textos.detalleCita.cambiarServicio.mensajes.ANTICIPO_SUPERA_PRECIO!,
    );
    expect(screen.getByTestId('boton-volver-cita')).toBeTruthy();
    expect(screen.queryByTestId('boton-otra-hora')).toBeNull();
  });
});
