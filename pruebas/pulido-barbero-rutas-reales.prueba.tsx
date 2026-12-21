// Pulido UI/UX de la app del barbero: pruebas de integración con rutas reales (renderRouter de
// expo-router/testing-library) usando el árbol real de `app/` incluido `ProveedorAvisoBreve`:
// 1. Hoy/Día: cita de 30 min (44 px) con servicio + duración en una línea truncada y punto de color
//    por estado (mismos tokens del panel); tocarla abre `/agenda/citas/[id]`.
// 2. Detalle de cita: botones Llamar y WhatsApp (wa.me sin "+") para clientes con cuenta y sin
//    cuenta; Completar principal y Ausente/Cancelar secundarias; completar muestra aviso breve + háptica.
// 3. Bloquear horario: chips cada 15 min dentro de `jornada`, horas con citas deshabilitadas,
//    bloqueo hasta el cierre exacto (21:00), lista de próximos bloqueos y Quitar con HojaInferior.
// 4. Registrar cita: selecciona el próximo día disponible dentro de diasMaxAnticipacion, muestra
//    "Sin horario ese día" en días cerrados y muestra aviso breve + háptica al guardar.
// 5. Tu semana: destaca "Por atender" sobre las otras métricas, sin ingresos.
import { notifyManager, type QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking } from 'react-native';

import type {
  BarberoBarberia,
  Bloqueo,
  CitaAgenda,
  CitaPersonal,
  DetalleBarberia,
  DiaAgenda,
  DiaDisponible,
  MembresiaUsuario,
  PerfilUsuario,
  ServicioBarberia,
} from '@/api/contrato';
import { haptica } from '@/utilidades/haptica';

jest.setTimeout(30_000);

const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const BARBERO_ID = '33333333-3333-4333-8333-333333333333';
const SERVICIO_ID = '11111111-1111-4111-8111-111111111111';
const CITA_ID = '55555555-5555-4555-8555-555555555555';
const CITA_SIN_CUENTA_ID = '55555555-5555-4555-8555-555555555556';
const BLOQUEO_ID = '66666666-6666-4666-8666-666666666666';

// Lunes 30 nov 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-11-30T15:00:00.000Z');
const HORA_LIBRE_REGISTRO = '2026-12-01T15:00:00.000Z';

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

function crearPerfilBarbero(): PerfilUsuario {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Andrés Salazar',
    correo: 'andres@barberly.test',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: null,
    pruebasIaRestantes: 2,
    renuevaEn: '2026-12-02T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias: [MEMBRESIA_BARBERO],
  };
}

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
  precioDesde: '12.00',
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

const SERVICIO: ServicioBarberia = {
  id: SERVICIO_ID,
  nombre: 'Corte clásico',
  descripcion: null,
  precio: '12.00',
  duracionMinutos: 30,
};

const BARBERO: BarberoBarberia = {
  id: BARBERO_ID,
  nombreVisible: 'Andrés',
  urlFoto: null,
  servicios: [SERVICIO_ID],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

// Cita de 30 min en curso (09:45 a 10:15 en Guayaquil = 14:45 a 15:15 UTC).
const CITA_CORTA: CitaAgenda = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: '2026-11-30T14:45:00.000Z',
  terminaEn: '2026-11-30T15:15:00.000Z',
  pendienteDeCierre: false,
  cliente: { nombre: 'Carlos Mendoza', telefono: '+593998887766' },
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
};

// Cita futura de 30 min a las 11:00 (16:00 a 16:30 UTC).
const CITA_FUTURA: CitaAgenda = {
  id: CITA_SIN_CUENTA_ID,
  estado: 'PENDIENTE',
  iniciaEn: '2026-11-30T16:00:00.000Z',
  terminaEn: '2026-11-30T16:30:00.000Z',
  pendienteDeCierre: false,
  cliente: { nombre: 'Invitado Sin Cuenta', telefono: '+593 98-111-2233' },
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
};

const BLOQUEO_PROPIO: Bloqueo = {
  id: BLOQUEO_ID,
  barberoId: BARBERO_ID,
  iniciaEn: '2026-12-04T18:00:00.000Z',
  terminaEn: '2026-12-04T19:00:00.000Z',
  motivo: 'Almuerzo',
  estado: 'APROBADO',
};

function crearCitaPersonal(id: string, cambios: Partial<CitaPersonal> = {}): CitaPersonal {
  return {
    id,
    estado: 'CONFIRMADA',
    iniciaEn: CITA_CORTA.iniciaEn,
    terminaEn: CITA_CORTA.terminaEn,
    duracionReserva: 30,
    precioReserva: '12.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Centro',
      direccion: 'Av. Amazonas 123',
      telefono: '0991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
    },
    servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: false,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    cliente: { nombre: 'Carlos Mendoza', telefono: '+593998887766' },
    pendienteDeCierre: false,
    montoSugerido: '12.00',
    pago: null,
    ...cambios,
  };
}

function respuestaJson(status: number, cuerpo?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
let citasServidor: Record<string, CitaPersonal>;
let bloqueosServidor: Bloqueo[];
let diasDisponiblesServidor: DiaDisponible[];
let ultimoPostBloqueo: Record<string, unknown> | null;
let ultimoPostCita: Record<string, unknown> | null;
let bloqueosBorrados: string[];

function configurarApi() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const analizada = new URL(url);
    const { pathname } = analizada;
    const metodo = opciones?.method ?? 'GET';

    if (pathname.endsWith('/usuarios/yo')) return respuestaJson(200, { datos: mockPerfil });
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
      return respuestaJson(200, { datos: DETALLE_BARBERIA });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/servicios`)) {
      return respuestaJson(200, { datos: [SERVICIO], meta: { total: 1 } });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/barberos`)) {
      return respuestaJson(200, { datos: [BARBERO], meta: { total: 1 } });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/agenda`)) {
      const fecha = analizada.searchParams.get('fecha');
      const diaLunes: DiaAgenda = {
        fecha: fecha ?? '2026-11-30',
        totalCitas: 2,
        completadas: 0,
        ingresos: '0.00',
        citas: [CITA_CORTA, CITA_FUTURA],
        bloqueos: [],
        huecos: [],
        jornada: { inicio: '09:00', fin: '21:00' },
      };
      if (fecha) {
        return respuestaJson(200, {
          datos: { desde: fecha, hasta: fecha, completadas: 0, ingresos: '0.00', dias: [diaLunes] },
        });
      }
      const desde = analizada.searchParams.get('desde') ?? '2026-11-30';
      const hasta = analizada.searchParams.get('hasta') ?? '2026-12-06';
      const diasSemana: DiaAgenda[] = [
        diaLunes,
        ...['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map(
          (fechaDia): DiaAgenda => ({
            fecha: fechaDia,
            totalCitas: 0,
            completadas: 0,
            ingresos: '0.00',
            citas: [],
            bloqueos: [],
            huecos: [],
            jornada: { inicio: '09:00', fin: '21:00' },
          }),
        ),
        {
          fecha: '2026-12-06',
          totalCitas: 0,
          completadas: 0,
          ingresos: '0.00',
          citas: [],
          bloqueos: [],
          huecos: [],
          jornada: null,
        },
      ];
      return respuestaJson(200, {
        datos: { desde, hasta, completadas: 0, ingresos: '0.00', dias: diasSemana },
      });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/bloqueos`) && metodo === 'GET') {
      return respuestaJson(200, {
        datos: bloqueosServidor,
        meta: { pagina: 1, limite: 50, total: bloqueosServidor.length },
      });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/bloqueos`) && metodo === 'POST') {
      ultimoPostBloqueo = JSON.parse(String(opciones?.body)) as Record<string, unknown>;
      return respuestaJson(201, {
        datos: {
          id: '66666666-6666-4666-8666-666666666669',
          barberoId: BARBERO_ID,
          iniciaEn: ultimoPostBloqueo.iniciaEn,
          terminaEn: ultimoPostBloqueo.terminaEn,
          motivo: ultimoPostBloqueo.motivo ?? null,
          estado: 'APROBADO',
        },
      });
    }
    if (pathname.includes(`/barberias/${BARBERIA_ID}/bloqueos/`) && metodo === 'DELETE') {
      const id = pathname.split('/').pop() ?? '';
      bloqueosBorrados.push(id);
      bloqueosServidor = bloqueosServidor.filter((b) => b.id !== id);
      return respuestaJson(204);
    }
    if (pathname.endsWith('/disponibilidad/dias')) {
      return respuestaJson(200, { datos: diasDisponiblesServidor });
    }
    if (pathname.endsWith('/disponibilidad')) {
      const fecha = analizada.searchParams.get('fecha') ?? '2026-12-01';
      return respuestaJson(200, {
        datos: { fecha, horarios: [{ iniciaEn: HORA_LIBRE_REGISTRO }] },
      });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/clientes`)) {
      return respuestaJson(200, { datos: [] });
    }
    if (pathname.endsWith(`/barberias/${BARBERIA_ID}/citas`) && metodo === 'POST') {
      ultimoPostCita = JSON.parse(String(opciones?.body)) as Record<string, unknown>;
      return respuestaJson(201, {
        datos: { id: '55555555-5555-4555-8555-555555555599', estado: 'CONFIRMADA' },
      });
    }
    if (pathname.endsWith('/ficha-estilo')) {
      const id = pathname.split('/').at(-2) ?? CITA_ID;
      return respuestaJson(200, {
        datos: { citaId: id, notas: null, urlFotoReferencia: null, ultimoServicio: null },
      });
    }
    if (pathname.endsWith('/estado') && metodo === 'PATCH') {
      const id = pathname.split('/').at(-2) ?? CITA_ID;
      const cuerpo = JSON.parse(String(opciones?.body)) as { estado: 'COMPLETADA' | 'AUSENTE' };
      const actual = citasServidor[id] ?? crearCitaPersonal(id);
      citasServidor[id] = {
        ...actual,
        estado: cuerpo.estado,
        puedeCancelar: false,
        montoSugerido: null,
      };
      return respuestaJson(200, { datos: citasServidor[id] });
    }
    const coincidenciaCita = pathname.match(/\/citas\/([^/]+)$/);
    if (coincidenciaCita && metodo === 'GET') {
      const id = coincidenciaCita[1] ?? '';
      const cita = citasServidor[id];
      if (cita) return respuestaJson(200, { datos: cita });
    }
    return respuestaJson(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
  });
}

let desmontarActual: (() => void) | null = null;

const SOLO_FECHA_FALSA = {
  now: AHORA,
  doNotFake: [
    'nextTick',
    'queueMicrotask',
    'performance',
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
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  const resultado = await renderRouter('./app', { initialUrl });
  desmontarActual = resultado.unmount;
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  jest.useFakeTimers({ ...SOLO_FECHA_FALSA, doNotFake: [...SOLO_FECHA_FALSA.doNotFake] });
  return resultado;
}

const microtaskReal = globalThis.queueMicrotask;

beforeAll(() => {
  notifyManager.setScheduler((cb) => microtaskReal(cb));
});

afterAll(() => {
  notifyManager.setScheduler((cb) => {
    setTimeout(cb, 0);
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAlmacen.clear();
  mockAlmacen.set('barberly.tokenRenovacion', 'token-renovacion');
  mockPerfil = crearPerfilBarbero();
  citasServidor = {
    [CITA_ID]: crearCitaPersonal(CITA_ID),
    [CITA_SIN_CUENTA_ID]: crearCitaPersonal(CITA_SIN_CUENTA_ID, {
      iniciaEn: CITA_FUTURA.iniciaEn,
      terminaEn: CITA_FUTURA.terminaEn,
      puedeCancelar: true,
      cliente: { nombre: 'Invitado Sin Cuenta', telefono: '+593 98-111-2233' },
    }),
  };
  bloqueosServidor = [BLOQUEO_PROPIO];
  diasDisponiblesServidor = [
    { fecha: '2026-11-30', disponible: false, libres: 0, cerrado: true, primerInicio: null },
    {
      fecha: '2026-12-01',
      disponible: true,
      libres: 4,
      cerrado: false,
      primerInicio: '2026-12-01T14:00:00.000Z',
    },
    { fecha: '2026-12-02', disponible: false, libres: 0, cerrado: false, primerInicio: null },
  ];
  ultimoPostBloqueo = null;
  ultimoPostCita = null;
  bloqueosBorrados = [];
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

describe('Pulido UI/UX del barbero con rutas reales (renderRouter)', () => {
  it('Hoy → Detalle → Completar pago: cita de 30 min en la lista, Llamar/WhatsApp y aviso breve', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await montarApp('/agenda/hoy');

      const tarjeta = await screen.findByTestId(`cita-destacada-${CITA_ID}`);
      expect(screen.getByTestId(`servicio-cita-${CITA_ID}`)).toHaveTextContent('Corte clásico');
      expect(screen.getByTestId(`duracion-cita-${CITA_ID}`)).toHaveTextContent('30 min');
      // D-108: sin punto de estado; una cita confirmada no lleva palabra de estado.
      expect(screen.queryByTestId(`punto-estado-${CITA_ID}`)).toBeNull();
      expect(screen.queryByTestId(`estado-cita-${CITA_ID}`)).toBeNull();

      // Tocar la cita abre su detalle real.
      await fireEvent.press(tarjeta);
      expect(await screen.findByTestId('detalle-cita')).toBeTruthy();

      // Botones Llamar y WhatsApp (wa.me sin "+").
      await fireEvent.press(screen.getByTestId('boton-llamar'));
      expect(abrirUrl).toHaveBeenCalledWith('tel:+593998887766');
      await fireEvent.press(screen.getByTestId('boton-whatsapp'));
      expect(abrirUrl).toHaveBeenCalledWith('https://wa.me/593998887766');

      // Completar principal navega a Registrar pago, guarda y muestra aviso breve que sobrevive al volver.
      expect(screen.getByTestId('boton-ausente')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-completar'));
      await fireEvent.press(await screen.findByTestId('boton-completar-cita'));

      expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Cita completada.');
      expect(anunciar).toHaveBeenCalledWith('Cita completada.');
      expect(haptica.exito).toHaveBeenCalled();
    } finally {
      abrirUrl.mockRestore();
      anunciar.mockRestore();
    }
  });

  it('Detalle de cita de cliente sin cuenta: mismos botones Llamar y WhatsApp, Completar deshabilitado antes del inicio y Cancelar secundaria', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    try {
      await montarApp(`/agenda/citas/${CITA_SIN_CUENTA_ID}`);
      expect(await screen.findByTestId('detalle-cita')).toBeTruthy();

      await fireEvent.press(screen.getByTestId('boton-llamar'));
      expect(abrirUrl).toHaveBeenCalledWith('tel:+593981112233');
      await fireEvent.press(screen.getByTestId('boton-whatsapp'));
      expect(abrirUrl).toHaveBeenCalledWith('https://wa.me/593981112233');

      expect(screen.getByTestId('boton-completar').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      expect(screen.getByTestId('boton-cancelar')).toBeTruthy();
    } finally {
      abrirUrl.mockRestore();
    }
  });

  it('Bloquear horario: selector Desde/Hasta en hoja, cierre 21:00 y quitar bloqueo con HojaInferior', async () => {
    await montarApp('/agenda/bloquear');
    await screen.findByTestId('selector-rango');

    // Horas ocupadas por la cita de 11:00-11:30 deshabilitadas en la hoja; sin botón antiguo.
    expect(screen.queryByTestId('boton-ver-bloqueos')).toBeNull();
    await fireEvent.press(screen.getByTestId('campo-desde'));
    await fireEvent.press(screen.getByTestId('hora-base-11'));
    expect(screen.getByTestId('minuto-00').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('minuto-30').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: false,
    });

    // Elegir Desde = 20:00 recalcula Hasta = 21:00 (cierre exacto).
    await fireEvent.press(screen.getByTestId('hora-base-20'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));
    expect(screen.getByTestId('valor-desde')).toHaveTextContent('20:00');
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('21:00');
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityLabel).toBe(
      'Bloquear 20:00 – 21:00',
    );

    // Lista de próximos bloqueos debajo con confirmación en HojaInferior.
    expect(await screen.findByTestId(`bloqueo-${BLOQUEO_ID}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`quitar-${BLOQUEO_ID}`));
    expect(await screen.findByTestId('hoja-quitar-bloqueo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-quitar-bloqueo'));

    await waitFor(() => expect(bloqueosBorrados).toEqual([BLOQUEO_ID]));
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Bloqueo quitado.');

    // Bloquear hasta el cierre exacto (20:00 a 21:00).
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    await waitFor(() => expect(ultimoPostBloqueo).not.toBeNull());
    expect(ultimoPostBloqueo).toMatchObject({
      iniciaEn: '2026-12-01T01:00:00.000Z',
      terminaEn: '2026-12-01T02:00:00.000Z',
    });
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Horario bloqueado.');
  });

  it('Registrar cita: selecciona próximo día disponible, anuncia el día sin horario y avisa al registrar', async () => {
    await montarApp('/agenda/citas/nueva?fecha=2026-11-30');
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    // 2026-11-30 está cerrado -> selecciona 2026-12-01 automáticamente.
    await screen.findByTestId(`hora-${HORA_LIBRE_REGISTRO}`);
    expect(screen.getByTestId('dia-2026-12-01').props.accessibilityState).toMatchObject({
      selected: true,
    });

    // Un día sin horario se anuncia así en el calendario.
    expect(screen.getByTestId('dia-2026-12-02').props.accessibilityLabel).toContain(
      'Sin horario ese día',
    );

    // Con el día libre elegido, completar cliente sin cuenta y registrar.
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_LIBRE_REGISTRO}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.changeText(await screen.findByTestId('campo-telefono'), '0991234567');
    await fireEvent.changeText(await screen.findByTestId('campo-nombre'), 'Sofía Ruiz');
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await fireEvent.press(await screen.findByTestId('boton-registrar-cita'));

    await waitFor(() => expect(ultimoPostCita).not.toBeNull());
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent('Cita registrada');
    expect(haptica.exito).toHaveBeenCalled();
  });

  it('Tu semana: muestra el resumen compartido (anillo, ganado, por atender y ocupación) y al retocar la pestaña activa vuelve a Esta semana', async () => {
    await montarApp('/agenda/semana');

    expect(await screen.findByTestId('resumen-semana')).toBeTruthy();
    expect(screen.getByTestId('progreso-citas-dia')).toBeTruthy();
    expect(screen.getByTestId('resumen-ocupacion')).toBeTruthy();
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Esta semana');

    // Avanzar a la próxima semana, cambiar a Hoy y volver a Semana: conserva "Próxima semana".
    await fireEvent.press(screen.getByTestId('semana-siguiente'));
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Próxima semana');

    await fireEvent.press(screen.getByTestId('pestana-hoy'));
    await screen.findByTestId('agenda-hoy');
    await fireEvent.press(screen.getByTestId('pestana-semana'));
    expect(await screen.findByTestId('etiqueta-semana')).toHaveTextContent('Próxima semana');

    // Volver a tocar la pestaña Semana ya enfocada regresa a "Esta semana".
    await fireEvent.press(screen.getByTestId('pestana-semana'));
    await waitFor(() =>
      expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Esta semana'),
    );
  });
});
