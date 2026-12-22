// E4B.F (T8.16): rutas reales (renderRouter) del flujo de reseñas y regresión de /citas/[id]
// tras mover app/(cliente)/citas/[id].tsx → app/(cliente)/citas/[id]/index.tsx:
// 1. Mis citas (Historial) → /citas/[id] → "Califica tu visita" → /citas/[id]/resenar → publicar.
// 2. Push RESENA_SOLICITADA de cita ya reseñada → /citas/[id]/resenar abre en edición (no duplica).
// 3. Push CITA_CREADA → /citas/[id] sigue abriendo el detalle de la cita.
import { notifyManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import type {
  BarberiaListada,
  CitaConFoto,
  CitaResumida,
  DetalleBarberia,
  PerfilUsuario,
  Resena,
} from '@/api/contrato';

jest.setTimeout(30_000);

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const SERVICIO_ID = '00000000-0000-4000-8000-0000000000a1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000e1';
const CITA_ID = '00000000-0000-4000-8000-0000000000c1';
const RESENA_ID = '00000000-0000-4000-8000-0000000000f1';

const AHORA = new Date('2026-12-04T15:00:00.000Z');
const SOLO_FECHA_FALSA: Parameters<typeof jest.useFakeTimers>[0] = {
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

const PERFIL: PerfilUsuario = {
  id: '00000000-0000-4000-8000-000000000001',
  nombre: 'Mateo Vera',
  correo: 'mateo@barberly.test',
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

const BARBERIA_LISTADA: BarberiaListada = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
  direccion: 'Av. Amazonas 123',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '4.50',
  totalResenas: 4,
  esFavorita: false,
  distanciaKm: null,
  proximoHorarioHoy: null,
  abreEn: null,
  precioDesde: '8.00',
  zonaHoraria: 'America/Guayaquil',
};

const CITA_RESUMIDA_COMPLETADA: CitaResumida = {
  id: CITA_ID,
  estado: 'COMPLETADA',
  iniciaEn: '2026-12-02T15:00:00.000Z',
  terminaEn: '2026-12-02T15:30:00.000Z',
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
  barbero: { id: BARBERO_ID, nombreVisible: 'Carlos', urlFoto: null },
  puedeCancelar: false,
  tieneResena: false,
  puedeResenar: true,
};

const RESENA_EXISTENTE: Resena = {
  id: RESENA_ID,
  citaId: CITA_ID,
  calificacion: 5,
  comentario: 'Buenísimo',
  autor: 'Mateo V.',
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Carlos' },
  creadoEn: '2026-12-03T15:00:00.000Z',
  actualizadoEn: '2026-12-03T15:00:00.000Z',
  esPropia: true,
  editableHastaEn: '2026-12-10T15:00:00.000Z',
};

function crearCitaDetalle(cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    ...CITA_RESUMIDA_COMPLETADA,
    notas: null,
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    resena: null,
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
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const fetchOriginal = globalThis.fetch;
const microtaskReal = queueMicrotask;

async function abrirEn(rutaInicial: string) {
  jest.useFakeTimers(SOLO_FECHA_FALSA);
  const resultado = await renderRouter('./app', { initialUrl: rutaInicial });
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
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
});

afterEach(async () => {
  if (desmontarActual) {
    await act(async () => {
      desmontarActual?.();
    });
    desmontarActual = undefined;
  }
  jest.useRealTimers();
});

describe('E4B.F (T8.16): rutas reales de reseñas y /citas/[id]', () => {
  it('desde Mis citas abre /citas/[id] (index.tsx movido) y luego /citas/[id]/resenar para publicar', async () => {
    let citaDetalle = crearCitaDetalle();

    fetchSimulado.mockImplementation(async (url, init) => {
      const u = new URL(url);
      if (u.pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
      if (u.pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (u.pathname === '/api/v1/citas/mias') {
        const estados = u.searchParams.get('estado') ?? '';
        const esHistorial = estados.includes('COMPLETADA');
        return respuesta(200, {
          datos: esHistorial ? [CITA_RESUMIDA_COMPLETADA] : [],
          meta: { pagina: 1, limite: 20, total: esHistorial ? 1 : 0 },
        });
      }
      if (u.pathname === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: citaDetalle });
      }
      if (u.pathname === `/api/v1/citas/${CITA_ID}/resena` && init?.method === 'POST') {
        citaDetalle = crearCitaDetalle({
          tieneResena: true,
          puedeResenar: false,
          resena: RESENA_EXISTENTE,
        });
        return respuesta(201, { datos: RESENA_EXISTENTE });
      }
      if (u.pathname === '/api/v1/barberias') {
        return respuesta(200, {
          datos: [BARBERIA_LISTADA],
          meta: { pagina: 1, limite: 10, total: 1 },
        });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
    });

    await abrirEn('/citas');
    await waitFor(() => expect(screen.getByTestId('pestanas-mis-citas')).toBeTruthy());

    await fireEvent.press(screen.getByRole('tab', { name: 'Historial' }));
    await waitFor(() => expect(screen.getByTestId(`cita-${CITA_ID}`)).toBeTruthy());

    // Abre /citas/[id] (verifica que index.tsx responde al mismo path de siempre).
    await fireEvent.press(screen.getByTestId(`cita-${CITA_ID}`));
    await waitFor(() => expect(screen.getByTestId('detalle-cita')).toBeTruthy());
    expect(screen.getByTestId('boton-calificar-cita')).toBeTruthy();

    // Abre /citas/[id]/resenar y publica la reseña.
    await fireEvent.press(screen.getByTestId('boton-calificar-cita'));
    await waitFor(() => expect(screen.getByTestId('pantalla-resenar')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('estrella-5'));
    await fireEvent.press(screen.getByTestId('boton-guardar-resena'));

    await waitFor(() => expect(screen.getByTestId('detalle-cita')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('boton-ver-resena')).toBeTruthy());
  });

  it('push RESENA_SOLICITADA con cita ya reseñada abre /citas/[id]/resenar en edición (no duplica)', async () => {
    const citaConResena = crearCitaDetalle({
      tieneResena: true,
      puedeResenar: false,
      resena: RESENA_EXISTENTE,
    });

    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        request: {
          content: {
            data: { tipo: 'RESENA_SOLICITADA', citaId: CITA_ID, barberiaId: BARBERIA_ID },
          },
        },
      },
    } as unknown as Notifications.NotificationResponse);

    fetchSimulado.mockImplementation(async (url) => {
      const u = new URL(url);
      if (u.pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
      if (u.pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (u.pathname === '/api/v1/barberias') {
        return respuesta(200, {
          datos: [BARBERIA_LISTADA],
          meta: { pagina: 1, limite: 10, total: 1 },
        });
      }
      if (u.pathname === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: citaConResena });
      }
      return respuesta(404, {});
    });

    await abrirEn('/explorar');
    await waitFor(() => expect(screen.getByTestId('pantalla-resenar')).toBeTruthy());
    expect(screen.getByTestId('campo-comentario').props.value).toBe('Buenísimo');
    expect(screen.getByTestId('boton-borrar-resena')).toBeTruthy();
  });

  it('push CITA_CREADA sigue abriendo /citas/[id] tras mover [id].tsx a [id]/index.tsx', async () => {
    const citaActiva = crearCitaDetalle({
      estado: 'CONFIRMADA',
      puedeCancelar: true,
      puedeResenar: false,
    });

    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        request: {
          content: {
            data: { tipo: 'CITA_CREADA', citaId: CITA_ID },
          },
        },
      },
    } as unknown as Notifications.NotificationResponse);

    fetchSimulado.mockImplementation(async (url) => {
      const u = new URL(url);
      if (u.pathname === '/api/v1/usuarios/yo') return respuesta(200, { datos: PERFIL });
      if (u.pathname === '/api/v1/usuarios/yo/token-push') return respuesta(204);
      if (u.pathname === '/api/v1/barberias') {
        return respuesta(200, {
          datos: [BARBERIA_LISTADA],
          meta: { pagina: 1, limite: 10, total: 1 },
        });
      }
      if (u.pathname === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: citaActiva });
      }
      return respuesta(404, {});
    });

    await abrirEn('/explorar');
    await waitFor(() => expect(screen.getByTestId('detalle-cita')).toBeTruthy());
  });
});

describe('T10.87: reservar desde una reseña (BUS-10, RES-02, RN-23)', () => {
  const OTRA_RESENA: Resena = {
    ...RESENA_EXISTENTE,
    id: '00000000-0000-4000-8000-0000000000f2',
    autor: 'Sofía R.',
    calificacion: 4,
    comentario: 'Volveré.',
    servicio: { id: '00000000-0000-4000-8000-0000000000a2', nombre: 'Barba larga a tijera' },
    barbero: { id: '00000000-0000-4000-8000-0000000000e2', nombreVisible: 'Daniela' },
  };
  const ETIQUETA_RESENA =
    'Reseña de Mateo V., 5 estrellas, Corte clásico con Carlos. Toca para elegir este corte';
  const ETIQUETA_OTRA =
    'Reseña de Sofía R., 4 estrellas, Barba larga a tijera con Daniela. Toca para elegir este corte';
  const GUIA = 'Toca una reseña para reservar el mismo corte';

  async function abrirResenas(
    servicioActivo: boolean,
    situacionBarbero: 'disponible' | 'sin servicio' | 'ausente',
    conOtraResena = false,
  ) {
    const rutaBarberia = `/api/v1/barberias/${BARBERIA_ID}`;
    const detalle: DetalleBarberia = {
      ...BARBERIA_LISTADA,
      descripcion: null,
      telefono: '0991234567',
      cierraA: null,
      latitud: null,
      longitud: null,
      horarios: [],
      cierres: [],
      reglas: {
        minutosMinCancelacion: 120,
        minutosMinAnticipacion: 30,
        diasMaxAnticipacion: 30,
        maxCitasActivas: 3,
      },
    };
    const servicio = {
      ...RESENA_EXISTENTE.servicio,
      descripcion: null,
      precio: '12.00',
      duracionMinutos: 30,
    };
    const barbero = {
      ...RESENA_EXISTENTE.barbero,
      urlFoto: null,
      servicios: situacionBarbero === 'disponible' ? [SERVICIO_ID] : [],
      calificacionPromedio: '0.00',
      totalResenas: 0,
      totalTrabajos: 0,
      miniaturasPortafolio: [],
    };
    const servicios = servicioActivo ? [servicio] : [];
    const resenas = [RESENA_EXISTENTE];
    if (conOtraResena) {
      servicios.push({ ...servicio, ...OTRA_RESENA.servicio, precio: '16.50' });
      resenas.push(OTRA_RESENA);
    }
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      switch (ruta) {
        case '/api/v1/usuarios/yo':
          return respuesta(200, { datos: PERFIL });
        case '/api/v1/usuarios/yo/token-push':
          return respuesta(204);
        case rutaBarberia:
          return respuesta(200, { datos: detalle });
        case `${rutaBarberia}/servicios`:
          return respuesta(200, {
            datos: servicios,
            meta: { total: servicios.length },
          });
        case `${rutaBarberia}/barberos`:
          return respuesta(200, { datos: situacionBarbero === 'ausente' ? [] : [barbero] });
        case `${rutaBarberia}/resenas`:
          return respuesta(200, {
            datos: resenas,
            meta: {
              pagina: 1,
              limite: 10,
              total: resenas.length,
              promedio: '5.00',
              totalResenas: resenas.length,
            },
          });
        case `${rutaBarberia}/disponibilidad/dias`:
          return respuesta(200, { datos: [] });
        default:
          return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
      }
    });

    await abrirEn(`/barberias/${BARBERIA_ID}`);
    await fireEvent.press(await screen.findByRole('tab', { name: 'Reseñas' }));
    await screen.findByText('Buenísimo');
  }

  function consultasDisponibilidad() {
    return fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .filter((url) => url.pathname.endsWith('/disponibilidad/dias'))
      .map((url) => Object.fromEntries(url.searchParams));
  }

  function comprobarBarraNormal() {
    const barra = within(screen.getByTestId('barra-reserva-barberia'));
    expect(barra.getByText('Desde')).toBeTruthy();
    expect(barra.getByText('$8.00')).toBeTruthy();
    expect(barra.getByRole('button', { name: 'Reservar' })).toBeTruthy();
    expect(barra.queryByText('Reservar este corte')).toBeNull();
  }

  it('selecciona una reseña, cambia a otra y vuelve a la barra normal al deseleccionar', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await abrirResenas(true, 'disponible', true);
      comprobarBarraNormal();
      expect(screen.getByText(GUIA)).toBeTruthy();
      expect(screen.queryByText(/Quiero este corte/)).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA, selected: false }));
      expect(screen.getByRole('button', { name: ETIQUETA_RESENA, selected: true })).toBeTruthy();
      const barra = within(screen.getByTestId('barra-reserva-barberia'));
      expect(barra.getByLabelText('Corte clásico con Carlos, $12.00')).toBeTruthy();
      expect(barra.getByRole('button', { name: 'Reservar este corte' })).toBeTruthy();
      expect(anunciar).toHaveBeenLastCalledWith(
        'Corte clásico con Carlos, $12.00. Reservar este corte.',
      );

      await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_OTRA, selected: false }));
      expect(screen.getByRole('button', { name: ETIQUETA_RESENA, selected: false })).toBeTruthy();
      expect(barra.getByText('Barba larga a tijera con Daniela').props.numberOfLines).toBe(2);
      expect(barra.getByLabelText('Barba larga a tijera con Daniela, $16.50')).toBeTruthy();
      expect(barra.queryByText('Corte clásico con Carlos')).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_OTRA, selected: true }));
      expect(screen.getByRole('button', { name: ETIQUETA_OTRA, selected: false })).toBeTruthy();
      comprobarBarraNormal();
      expect(anunciar).toHaveBeenLastCalledWith('Desde $8.00. Reservar.');
    } finally {
      anunciar.mockRestore();
    }
  });

  it('limpia la selección y vuelve a la barra normal al cambiar de pestaña', async () => {
    await abrirResenas(true, 'disponible');
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));
    comprobarBarraNormal();

    await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
    expect(screen.getByRole('button', { name: ETIQUETA_RESENA, selected: false })).toBeTruthy();
    comprobarBarraNormal();
  });

  it('abre Fecha y hora con los dos IDs y limpia la selección al volver al detalle', async () => {
    await abrirResenas(true, 'disponible');
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reservar este corte' }));

    expect(await screen.findByTestId('reserva-fecha-hora')).toBeTruthy();
    expect(screen.getByText('Corte clásico · 30 min')).toBeTruthy();
    expect(screen.getByText('con Carlos · Barbería Centro')).toBeTruthy();
    await waitFor(() =>
      expect(consultasDisponibilidad()).toEqual([
        expect.objectContaining({ servicioId: SERVICIO_ID, barberoId: BARBERO_ID }),
      ]),
    );

    await act(async () => router.back());
    expect(
      await screen.findByRole('button', { name: ETIQUETA_RESENA, selected: false }),
    ).toBeTruthy();
    comprobarBarraNormal();
  });

  it.each(['ausente', 'sin servicio'] as const)(
    'continúa con Cualquiera disponible y el mismo servicio si el barbero está %s',
    async (situacion) => {
      await abrirResenas(true, situacion);
      await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA }));
      await fireEvent.press(screen.getByRole('button', { name: 'Reservar este corte' }));

      expect(await screen.findByTestId('aviso-barbero-no-disponible')).toBeTruthy();
      expect(screen.getByText('Corte clásico · 30 min')).toBeTruthy();
      expect(screen.getByText('con quien esté disponible · Barbería Centro')).toBeTruthy();
      await waitFor(() =>
        expect(consultasDisponibilidad()).toEqual([
          {
            servicioId: SERVICIO_ID,
            considerarMisCitas: 'true',
            desde: '2026-12-04',
            hasta: '2027-01-03',
          },
        ]),
      );
    },
  );

  it('conserva la reseña con servicio inactivo y omite la selección y la guía', async () => {
    await abrirResenas(false, 'disponible');
    expect(screen.getByText('Buenísimo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: ETIQUETA_RESENA })).toBeNull();
    expect(screen.queryByText(GUIA)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reservar' })).toBeTruthy();
  });
});
