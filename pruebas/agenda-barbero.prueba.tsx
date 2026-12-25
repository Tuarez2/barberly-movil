// T4.6: Hoy (con citas, sin citas y otro día) y Semana del barbero (AGE-01, AGE-02, AGE-03, AGE-06,
// AGE-11, HU-AGE-01). Se simula fetch para usar la consulta real a GET /barberias/:id/agenda.
import { notifyManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { act as actSincrono } from 'react';
import { AppState, type AppStateStatus, ScrollView, StyleSheet } from 'react-native';

import type { CitaAgenda, DiaAgenda, EstadoCita } from '@/api/contrato';
import { claveAgenda } from '@/agenda/agenda';
import { AgendaLista } from '@/agenda/agenda-lista';
import { colores } from '@/tema';
import { textos } from '@/textos';

import Hoy from '../app/(barbero)/agenda/(pestanas)/hoy';
import Semana from '../app/(barbero)/agenda/(pestanas)/semana';
import { capaVisual, crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockFijarParametros = jest.fn();
let mockParametros: Record<string, string> = {};
let mockReducir = false;
let mockEnfocada = true;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

jest.mock('expo-router', () => ({
  useIsFocused: () => mockEnfocada,
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    setParams: mockFijarParametros,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: { nombre: 'Andrés Salazar', notificacionesNoLeidas: 0 },
    activa: {
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    },
  }),
}));

// Lunes 30 nov 2026, 10:00 en Guayaquil (UTC-5). Solo se fija Date.
const AHORA = new Date('2026-11-30T15:00:00.000Z');

function cita(n: number, estado: EstadoCita, inicio: string, cambios: Partial<CitaAgenda> = {}) {
  const iniciaEn = new Date(inicio);
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    estado,
    iniciaEn: iniciaEn.toISOString(),
    terminaEn: new Date(iniciaEn.getTime() + 45 * 60_000).toISOString(),
    pendienteDeCierre: false,
    cliente: { nombre: `Cliente${n} Pérez`, telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Degradado' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Andrés' },
    ...cambios,
  } satisfies CitaAgenda;
}

// 08:00 hecha, 09:45 en curso, 11:00 pendiente y 12:00 cancelada (no se dibuja).
const HECHA = cita(1, 'COMPLETADA', '2026-11-30T13:00:00Z');
const EN_CURSO = cita(2, 'CONFIRMADA', '2026-11-30T14:45:00Z');
const PENDIENTE = cita(3, 'PENDIENTE', '2026-11-30T16:00:00Z', { pendienteDeCierre: true });
const CANCELADA = cita(4, 'CANCELADA', '2026-11-30T17:00:00Z');

function dia(fecha: string, cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [{ iniciaEn: `${fecha}T14:00:00.000Z`, terminaEn: `${fecha}T22:00:00.000Z` }],
    jornada: { inicio: '09:00', fin: '17:00' },
    ...cambios,
  };
}

const HOY_CON_CITAS = dia('2026-11-30', {
  totalCitas: 3,
  citas: [HECHA, EN_CURSO, PENDIENTE, CANCELADA],
  bloqueos: [
    {
      id: '00000000-0000-4000-8000-0000000000c1',
      barberoId: null,
      iniciaEn: '2026-11-30T18:00:00.000Z',
      terminaEn: '2026-11-30T19:00:00.000Z',
      motivo: 'Almuerzo',
      estado: 'APROBADO',
    },
  ],
  // 12:00 a 13:00 libre (tras la cita de las 11:00).
  huecos: [{ iniciaEn: '2026-11-30T17:00:00.000Z', terminaEn: '2026-11-30T18:00:00.000Z' }],
});

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// Responde con los días pedidos (`fecha` o `desde`/`hasta`) tomados de `dias`.
function api(dias: DiaAgenda[]) {
  fetchSimulado.mockImplementation(async (url) => {
    if (new URL(url).pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: { zonaHoraria: 'America/Guayaquil' } }),
      } as unknown as Response;
    }
    const parametros = new URL(url).searchParams;
    const desde = parametros.get('fecha') ?? parametros.get('desde') ?? '';
    const hasta = parametros.get('fecha') ?? parametros.get('hasta') ?? '';
    const filtrados = dias.filter((d) => d.fecha >= desde && d.fecha <= hasta);
    const completadas = filtrados.reduce((total, d) => total + (d.completadas ?? 0), 0);
    const centavos = filtrados.reduce(
      (total, d) => total + Math.round(Number(d.ingresos ?? '0') * 100),
      0,
    );
    const datos = {
      desde,
      hasta,
      completadas,
      ingresos: (centavos / 100).toFixed(2),
      dias: filtrados,
    };
    return { ok: true, status: 200, json: () => Promise.resolve({ datos }) } as unknown as Response;
  });
}

// Pasado el cierre Hoy muestra el día contraído (T10.92): se abre con «Ver el día completo».
async function abrirDiaCompleto() {
  await fireEvent.press(await screen.findByTestId('boton-ver-dia-completo'));
}

function pedidos(): URL[] {
  // Solo la agenda: Hoy también pide la barbería para conocer su zona horaria.
  return fetchSimulado.mock.calls
    .map(([url]) => new URL(url))
    .filter((url) => url.pathname.endsWith('/agenda'));
}

// Dos fuentes actualizan estado fuera del test: el requestAnimationFrame de las cifras de Hoy
// (resumen-cifras.tsx) y los avisos de TanStack Query. Ambas se ejecutan dentro de act para que
// React las dé por observadas, sin quitar la animación.
function dentroDeAct(accion: () => void) {
  // RNTL apaga el entorno de act fuera de sus propias llamadas: se enciende solo aquí.
  const entorno = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previo = entorno.IS_REACT_ACT_ENVIRONMENT;
  entorno.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    actSincrono(accion);
  } finally {
    entorno.IS_REACT_ACT_ENVIRONMENT = previo;
  }
}

const cuadroOriginal = globalThis.requestAnimationFrame;

beforeEach(() => {
  globalThis.requestAnimationFrame = (retorno) =>
    cuadroOriginal((instante) => dentroDeAct(() => retorno(instante)));
  notifyManager.setBatchNotifyFunction(dentroDeAct);
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
  mockReducir = false;
  mockEnfocada = true;
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'hrtime',
    ],
  });
});

afterEach(() => {
  notifyManager.setBatchNotifyFunction((retorno) => retorno());
  jest.useRealTimers();
  globalThis.requestAnimationFrame = cuadroOriginal;
});

describe('T4.6: Hoy del barbero', () => {
  it('T10.88: conserva las cifras al perder el foco y volver a Hoy', async () => {
    api([dia('2026-11-30', { totalCitas: 1, citas: [HECHA], ingresos: '15.00' })]);
    const cliente = crearClienteConsultas();
    const { rerender } = await renderConConsultas(<Hoy />, cliente);
    // Es la primera prueba del archivo: con el módulo en frío, 1 s no alcanza en CI ni a veces en local.
    expect(await screen.findByText('$15.00', undefined, { timeout: 5000 })).toBeTruthy();

    mockEnfocada = false;
    await rerender(
      <QueryClientProvider client={cliente}>
        <Hoy />
      </QueryClientProvider>,
    );
    mockEnfocada = true;
    await rerender(
      <QueryClientProvider client={cliente}>
        <Hoy />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText(/^1(?:\s*\/\s*1)?$/)).not.toHaveLength(0);
    expect(screen.getByText('$15.00')).toBeTruthy();
  });

  it('T10.88: un refresco actualiza las citas hechas y el importe visible', async () => {
    api([dia('2026-11-30', { totalCitas: 1, citas: [HECHA], ingresos: '15.00' })]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByText('$15.00')).toBeTruthy();

    api([
      dia('2026-11-30', {
        totalCitas: 2,
        citas: [HECHA, { ...EN_CURSO, estado: 'COMPLETADA' }],
        ingresos: '30.00',
      }),
    ]);
    await act(async () => {
      const refresco = screen.getByTestId('agenda-hoy').props.refreshControl;
      refresco.props.onRefresh();
    });
    expect(await screen.findByText('$30.00')).toBeTruthy();
    expect(screen.getAllByText(/^2(?:\s*\/\s*2)?$/)).not.toHaveLength(0);
  });

  it('AGE-01, AGE-06: resumen, línea de tiempo y la cita en curso destacada', async () => {
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');

    const [pedido] = pedidos();
    expect(pedido?.pathname).toMatch(new RegExp(`/barberias/${BARBERIA_ID}/agenda$`));
    expect(pedido?.searchParams.get('fecha')).toBe('2026-11-30');
    expect(pedido?.searchParams.get('barberoId')).toBe(BARBERO_ID);

    expect(screen.getByTestId('titulo-agenda').props.accessibilityLabel).toBe('Hoy, Andrés');
    expect(screen.getByTestId('boton-notificaciones')).toBeTruthy();
    expect(screen.queryByTestId('boton-perfil')).toBeNull();
    expect(screen.getByLabelText('1 de 3 citas completadas')).toBeTruthy();
    expect(screen.getByLabelText('2 citas por atender')).toBeTruthy();
    expect(screen.getAllByTestId('resumen-dia')).toHaveLength(1);
    expect(screen.getByLabelText('$0.00 ganado')).toBeTruthy();
    expect(screen.queryByTestId('ganancias-dia')).toBeNull();

    // AGE-06 + T8.61: la de las 09:45 está en curso sobre superficie con borde izquierdo rojo.
    const destacada = screen.getByTestId(`cita-destacada-${EN_CURSO.id}`);
    expect(destacada.props.accessibilityLabel).toContain('en curso');
    expect(StyleSheet.flatten(destacada.props.style)).toMatchObject({
      backgroundColor: colores.claro.colorSuperficie,
      borderLeftColor: colores.claro.colorPrimario,
      borderLeftWidth: 4,
    });
    // T10.110: lo que ya terminó va plegado en «Antes · 08:00 – 10:00 · 1 cita».
    expect(screen.queryByTestId(`cita-${HECHA.id}`)).toBeNull();
    expect(screen.getByTestId('grupo-pasado')).toHaveTextContent('Antes · 08:00 – 10:00 · 1 cita');
    await fireEvent.press(screen.getByTestId('grupo-pasado'));
    expect(screen.getByTestId(`cita-${HECHA.id}`)).toBeTruthy();
    expect(screen.getByTestId(`cita-${PENDIENTE.id}`).props.accessibilityLabel).toContain(
      'pendiente',
    );
    expect(screen.queryByTestId(`cita-${CANCELADA.id}`)).toBeNull();
    expect(screen.getByText('Bloqueado · Almuerzo')).toBeTruthy();
    expect(screen.getByTestId('linea-ahora').props.accessibilityLabel).toBe('Ahora, 10:00');

    await fireEvent(destacada, 'accessibilityAction', { nativeEvent: { actionName: 'completar' } });
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]/pago',
      params: { id: EN_CURSO.id },
    });

    // D-107, T10.106: el hueco libre ofrece registrar una cita ahí o bloquear el rango.
    await fireEvent.press(screen.getByTestId('libre-12:00'));
    expect(await screen.findByTestId('titulo-tramo-libre')).toHaveTextContent(
      'Libre de 12:00 a 13:00',
    );
    await fireEvent.press(screen.getByTestId('tramo-registrar-cita'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/citas/nueva',
      params: { fecha: '2026-11-30', hora: '12:00' },
    });

    // T4.8: Bloquear horario se abre ya lleno con su fecha y sus horas.
    await fireEvent.press(screen.getByTestId('libre-12:00'));
    await fireEvent.press(await screen.findByTestId('tramo-bloquear'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/bloquear',
      params: { fecha: '2026-11-30', desde: '12:00', hasta: '13:00' },
    });
    await waitFor(() => expect(screen.queryByTestId('hoja-tramo-libre')).toBeNull());
  });

  it('D-107: sin conexión, el tramo libre no abre la hoja y, si ya estaba abierta, sus entradas no hacen nada', async () => {
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    const tramo = await screen.findByTestId('libre-12:00');
    await fireEvent.press(tramo);
    await screen.findByTestId('hoja-tramo-libre');
    await act(async () => {
      onlineManager.setOnline(false);
    });
    try {
      mockEmpujar.mockClear();
      await fireEvent.press(screen.getByTestId('tramo-registrar-cita'));
      await fireEvent.press(screen.getByTestId('tramo-bloquear'));
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        onlineManager.setOnline(true);
      });
    }
  });

  it('se vuelve a pedir la agenda al volver la app al primer plano', async () => {
    const oyentes: ((estado: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, oyente) => {
      oyentes.push(oyente);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');
    const delDia = () =>
      pedidos().filter((pedido) => pedido.searchParams.get('fecha') === '2026-11-30');
    expect(delDia()).toHaveLength(1);

    await act(async () => {
      oyentes.forEach((oyente) => oyente('background'));
      oyentes.forEach((oyente) => oyente('active'));
    });
    expect(delDia().length).toBeGreaterThanOrEqual(2);
  });

  it('D-73 (T10.17): cuando Hoy carga con conexión precarga la agenda de mañana en la caché', async () => {
    const manana = dia('2026-12-01', { totalCitas: 1 });
    api([HOY_CON_CITAS, manana]);
    const cliente = crearClienteConsultas();
    await renderConConsultas(<Hoy />, cliente);
    await screen.findByTestId('agenda-lista');

    await waitFor(() =>
      expect(pedidos().some((pedido) => pedido.searchParams.get('fecha') === '2026-12-01')).toBe(
        true,
      ),
    );
    await waitFor(() =>
      expect(
        cliente.getQueryData([
          'barberias',
          BARBERIA_ID,
          'agenda',
          { fecha: '2026-12-01', barberoId: BARBERO_ID },
        ]),
      ).toBeDefined(),
    );
  });

  it('AGE-11, RN-20 y T8.61: con citas sin cerrar de los últimos 31 días abre la primera cita sin cerrar', async () => {
    const vieja = cita(6, 'CONFIRMADA', '2026-11-20T15:00:00Z', { pendienteDeCierre: true });
    api([dia('2026-11-20', { totalCitas: 1, citas: [vieja] }), dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);

    const acceso = await screen.findByTestId('tarjeta-cita-sin-cerrar');
    expect(acceso.props.accessibilityLabel).toContain('Cliente6 Pérez');
    const rango = pedidos().find((pedido) => pedido.searchParams.has('desde'));
    expect(rango?.searchParams.get('desde')).toBe('2026-10-31');
    expect(rango?.searchParams.get('hasta')).toBe('2026-11-30');

    await fireEvent.press(acceso);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: vieja.id },
    });
  });

  it('sin citas: muestra el estado vacío y el botón para bloquear', async () => {
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);

    expect(await screen.findByText(textos.agenda.vacioTitulo)).toBeTruthy();
    expect(screen.getByTestId('boton-bloquear')).toBeTruthy();
    expect(screen.queryByTestId('agenda-lista')).toBeNull();
    expect(screen.queryByTestId('resumen-dia')).toBeNull();
    expect(screen.queryByTestId('tarjeta-cita-sin-cerrar')).toBeNull();
  });

  it('otro día abierto desde Semana: su título, sin línea de "ahora" y Volver a hoy', async () => {
    mockParametros = { fecha: '2026-12-02' };
    api([
      dia('2026-12-02', { totalCitas: 1, citas: [cita(5, 'CONFIRMADA', '2026-12-02T15:00Z')] }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');

    expect(pedidos()[0]?.searchParams.get('fecha')).toBe('2026-12-02');
    expect(screen.getByTestId('titulo-agenda').props.accessibilityLabel).toBe('Miércoles 2');
    expect(screen.queryByTestId('linea-ahora')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-volver-hoy'));
    expect(mockReemplazar).toHaveBeenCalledWith('/agenda/hoy');
  });

  it('E4D.A, T10.3 y T8.61: muestra ganado en la fila única de cifras sin tarjeta duplicada', async () => {
    api([dia('2026-11-30', { totalCitas: 6, completadas: 6, ingresos: '30.00', citas: [HECHA] })]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByLabelText('$30.00 ganado')).toBeTruthy();
    expect(screen.queryByTestId('ganancias-dia')).toBeNull();
  });

  it('E4D.A, T10.3 y T8.61: muestra "$10.00" ganado para un corte completado', async () => {
    api([dia('2026-11-30', { totalCitas: 1, completadas: 1, ingresos: '10.00', citas: [HECHA] })]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByLabelText('$10.00 ganado')).toBeTruthy();
  });
});

describe('T4.6: Semana del barbero', () => {
  // Lunes con 2 citas de 45 min y 6 h libres (20 %), martes a sábado libres y domingo cerrado.
  const SEMANA = [
    dia('2026-11-30', {
      totalCitas: 2,
      completadas: 1,
      ingresos: '12.50',
      citas: [HECHA, PENDIENTE],
      huecos: [{ iniciaEn: '2026-11-30T17:00:00.000Z', terminaEn: '2026-11-30T23:00:00.000Z' }],
    }),
    dia('2026-12-01', { completadas: 2, ingresos: '17.50' }),
    ...['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map((f) => dia(f)),
    dia('2026-12-06', { huecos: [], jornada: null }),
  ];

  it('AGE-02, AGE-11: resumen compartido con anillo, días con FranjaDia, No trabajas y citas sin cerrar', async () => {
    api(SEMANA);
    await renderConConsultas(<Semana />);
    await screen.findByTestId('dia-2026-11-30');

    const [pedido] = pedidos();
    expect(pedido?.searchParams.get('desde')).toBe('2026-11-30');
    expect(pedido?.searchParams.get('hasta')).toBe('2026-12-06');

    expect(screen.getByText('30 de noviembre al 6 de diciembre')).toBeTruthy();
    expect(screen.getByTestId('titulo-semana').props.accessibilityLabel).toBe('Tu semana.');
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Esta semana');
    expect(screen.getByTestId('resumen-semana')).toBeTruthy();
    expect(screen.getByTestId('progreso-citas-dia').props.accessibilityLabel).toBe(
      '1 de 2 citas completadas',
    );
    expect(screen.getByLabelText('$30.00 ganado')).toBeTruthy();
    expect(screen.getByTestId('resumen-ocupacion')).toBeTruthy();
    // El horario del día sigue en la etiqueta accesible aunque no se muestre en texto visible (D-113).
    expect(screen.getByTestId('dia-2026-11-30').props.accessibilityLabel).toBe(
      'lunes, 30 de noviembre, 09:00–17:00, 2 citas, 1 sin cerrar',
    );
    expect(screen.getByTestId('dia-2026-12-01').props.accessibilityLabel).toContain('Sin citas');
    expect(screen.getByTestId('dia-2026-12-06').props.accessibilityLabel).toBe(
      'domingo, 6 de diciembre, No trabajas',
    );
    // Coherencia D-113: aviso, fila ("1 sin cerrar") y destino usan pendienteDeCierre.
    const avisoSinCerrar = screen.getByTestId('acceso-sin-cerrar-semana');
    expect(avisoSinCerrar.props.accessibilityLabel).toBe(textos.agenda.semana.sinCerrar(1));
    await fireEvent.press(avisoSinCerrar);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: PENDIENTE.id },
    });
  });

  it('Panel, zona horaria: con el teléfono en Asia/Tokyo, la cita de las 23:50 de la barbería cae en su día de la semana', async () => {
    // Domingo 6 dic, 23:50 en Guayaquil: en Tokio ya es lunes 7, otra semana.
    jest.setSystemTime(new Date('2026-12-07T04:50:00.000Z'));
    const original = Intl.DateTimeFormat;
    const espia = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        ((lugar?: string | string[], opciones?: Intl.DateTimeFormatOptions) =>
          new original(lugar, { timeZone: 'Asia/Tokyo', ...opciones })) as never,
      );
    try {
      const tarde = cita(5, 'CONFIRMADA', '2026-12-07T04:50:00Z');
      api([
        ...SEMANA.slice(0, 6),
        dia('2026-12-06', { totalCitas: 1, citas: [tarde], huecos: [] }),
      ]);
      await renderConConsultas(<Semana />);
      await screen.findByTestId('dia-2026-12-06');

      expect(pedidos()[0]?.searchParams.get('desde')).toBe('2026-11-30');
      expect(pedidos()[0]?.searchParams.get('hasta')).toBe('2026-12-06');
      expect(screen.getByTestId('dia-2026-12-06').props.accessibilityLabel).toContain('1 cita');
    } finally {
      espia.mockRestore();
    }
  });

  it('sin la zona de la barbería no dibuja la semana: error con reintento', async () => {
    api(SEMANA);
    const base = fetchSimulado.getMockImplementation() as (
      url: string,
      opciones: RequestInit,
    ) => Promise<Response>;
    fetchSimulado.mockImplementation(async (url, opciones) =>
      new URL(url).pathname.endsWith(`/barberias/${BARBERIA_ID}`)
        ? ({
            ok: false,
            status: 500,
            json: () => Promise.resolve({ error: { codigo: 'INTERNO', mensaje: '' } }),
          } as unknown as Response)
        : base(url, opciones),
    );
    await renderConConsultas(<Semana />);
    expect(await screen.findByTestId('error-zona')).toBeTruthy();
    expect(screen.queryByTestId('agenda-semana')).toBeNull();
    expect(pedidos()).toHaveLength(0);
  });

  it('tocar un día abre su agenda', async () => {
    api(SEMANA);
    await renderConConsultas(<Semana />);
    await fireEvent.press(await screen.findByTestId('dia-2026-12-02'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/agenda/hoy',
      params: { fecha: '2026-12-02' },
    });
  });

  it('domingo con jornada 09:00–21:00 conserva su horario en etiqueta accesible (sin texto visible) y nunca dice No trabajas aunque no queden huecos', async () => {
    const domingo = dia('2026-12-06', {
      totalCitas: 0,
      citas: [],
      huecos: [],
      jornada: { inicio: '09:00', fin: '21:00' },
    });
    const sabadoConCitaSinJornada = dia('2026-12-05', {
      totalCitas: 1,
      citas: [cita(7, 'CONFIRMADA', '2026-12-05T15:00:00Z')],
      huecos: [],
      jornada: null,
    });
    const viernesSinTrabajo = dia('2026-12-04', { totalCitas: 0, huecos: [], jornada: null });
    api([...SEMANA.slice(0, 4), viernesSinTrabajo, sabadoConCitaSinJornada, domingo]);

    await renderConConsultas(<Semana />);
    const filaDomingo = await screen.findByTestId('dia-2026-12-06');

    expect(screen.queryByText('09:00–21:00')).toBeNull();
    expect(filaDomingo.props.accessibilityLabel).toContain('09:00–21:00');
    expect(filaDomingo.props.accessibilityLabel).not.toContain('No trabajas');

    const filaSabado = screen.getByTestId('dia-2026-12-05');
    expect(filaSabado.props.accessibilityLabel).toContain('1 cita');
    expect(filaSabado.props.accessibilityLabel).not.toContain('No trabajas');

    const filaViernes = screen.getByTestId('dia-2026-12-04');
    expect(filaViernes.props.accessibilityLabel).toContain('No trabajas');
  });
});

describe('Vista Día: huecos libres sin solapamiento', () => {
  const ordenDeFilas = () =>
    screen.getAllByTestId(/^fila-/).map((fila) => String(fila.props.testID));

  it('nunca muestra un hueco libre donde empieza o hay una cita en el mismo bloque', async () => {
    // Cita 09:00-09:45 (UTC 14:00-14:45) y hueco que cubre 09:00-09:15 (mismo bloque inicial)
    // más otro tramo que llega hasta 10:15: solo debe aparecer el remanente 09:45-10:15.
    const citaNueve = cita(1, 'COMPLETADA', '2026-11-30T14:00:00Z');
    await renderConConsultas(
      <AgendaLista
        zona="America/Guayaquil"
        fecha="2026-11-30"
        citas={[citaNueve]}
        bloqueos={[]}
        libres={[
          { inicio: 9 * 60, fin: 9 * 60 + 15 },
          { inicio: 9 * 60, fin: 10 * 60 + 15 },
        ]}
        destacada={null}
        ahora={null}
        alPresionarLibre={jest.fn()}
      />,
    );

    expect(screen.queryByTestId('libre-09:00')).toBeNull();
    expect(screen.getByTestId('libre-09:45')).toBeTruthy();
    expect(ordenDeFilas()).toEqual([`fila-cita-${citaNueve.id}`, 'fila-libre-585']);
  });

  it('une huecos libres consecutivos en un solo renglón', async () => {
    const alPresionar = jest.fn();
    await renderConConsultas(
      <AgendaLista
        zona="America/Guayaquil"
        fecha="2026-11-30"
        citas={[cita(3, 'CONFIRMADA', '2026-11-30T14:00:00Z')]}
        bloqueos={[]}
        libres={[
          { inicio: 9 * 60 + 45, fin: 10 * 60 + 30 },
          { inicio: 10 * 60 + 30, fin: 12 * 60 },
        ]}
        destacada={null}
        ahora={null}
        alPresionarLibre={alPresionar}
      />,
    );

    expect(screen.getByTestId('libre-09:45')).toBeTruthy();
    expect(screen.queryByTestId('libre-10:30')).toBeNull();
    expect(screen.getByText('Libre · 09:45 – 12:00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('libre-09:45'));
    expect(alPresionar).toHaveBeenCalledWith({ inicio: 9 * 60 + 45, fin: 12 * 60 });
  });
});

describe('T10.110: Hoy en lista, lo pasado plegado y el desplazamiento', () => {
  // Posición de una fila ancla medida dentro de la lista, y de la lista dentro de Hoy.
  async function medir(idFila: string, y: number, yLinea = 100) {
    const linea = await screen.findByTestId('contenedor-linea-tiempo');
    await fireEvent(linea, 'layout', { nativeEvent: { layout: { y: yLinea } } });
    await fireEvent(await screen.findByTestId(idFila), 'layout', {
      nativeEvent: { layout: { y } },
    });
  }
  const sinOpacidad = (testID: string) =>
    (StyleSheet.flatten(screen.getByTestId(testID).props.style) as { opacity?: number }).opacity;

  it('sin eje de horas: ni «hora-09:00» ni velo, y sin pasado no hay grupo «Antes»', async () => {
    // Ahora = 11:00 (UTC 16:00), jornada = 09:00-21:00, primera cita a las 14:00 (UTC 19:00).
    jest.setSystemTime(new Date('2026-11-30T16:00:00.000Z'));
    api([
      dia('2026-11-30', {
        totalCitas: 1,
        citas: [cita(8, 'CONFIRMADA', '2026-11-30T19:00:00Z')],
        huecos: [{ iniciaEn: '2026-11-30T19:45:00.000Z', terminaEn: '2026-12-01T02:00:00.000Z' }],
        jornada: { inicio: '09:00', fin: '21:00' },
      }),
    ]);

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');

    expect(screen.queryByTestId('hora-09:00')).toBeNull();
    expect(screen.queryByTestId('velo-horas-pasadas')).toBeNull();
    expect(screen.queryByTestId('grupo-pasado')).toBeNull();
    expect(screen.queryByTestId('fila-abre')).toBeNull();
    expect(screen.queryByTestId('fila-cierre')).toBeNull();
    expect(screen.getByTestId('linea-ahora').props.accessibilityLabel).toBe('Ahora, 11:00');
  });

  describe('grupo «Antes»', () => {
    const ausentePasada = cita(10, 'AUSENTE', '2026-11-30T15:00:00Z'); // 10:00-10:45
    const completadaPasada = cita(11, 'COMPLETADA', '2026-11-30T16:00:00Z'); // 11:00-11:45
    const bloqueoPasado = {
      id: '00000000-0000-4000-8000-0000000000c9',
      barberoId: null,
      iniciaEn: '2026-11-30T17:00:00.000Z', // 12:00-13:00
      terminaEn: '2026-11-30T18:00:00.000Z',
      motivo: 'Almuerzo',
      estado: 'APROBADO' as const,
    };
    const futura = cita(12, 'CONFIRMADA', '2026-11-30T21:00:00Z'); // 16:00

    function conPasado() {
      // Ahora = 15:00 (UTC 20:00), jornada = 09:00-21:00.
      jest.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
      api([
        dia('2026-11-30', {
          totalCitas: 3,
          citas: [ausentePasada, completadaPasada, futura],
          bloqueos: [bloqueoPasado],
          huecos: [],
          jornada: { inicio: '09:00', fin: '21:00' },
        }),
      ]);
    }

    it('une todo lo que terminó antes de ahora en una fila cerrada con el rango y las citas', async () => {
      conPasado();
      await renderConConsultas(<Hoy />);
      const grupo = await screen.findByTestId('grupo-pasado');
      expect(grupo).toHaveTextContent('Antes · 09:00 – 15:00 · 2 citas');
      expect(grupo.props.accessibilityRole).toBe('button');
      expect(grupo.props.accessibilityState).toMatchObject({ expanded: false });
      expect(grupo.props.accessibilityLabel).toBe('Antes, de 09:00 a 15:00, 2 citas');
      expect(screen.queryByTestId(`cita-${ausentePasada.id}`)).toBeNull();
      expect(screen.queryByTestId(`cita-${completadaPasada.id}`)).toBeNull();
      expect(screen.queryByTestId(`bloqueo-${bloqueoPasado.id}`)).toBeNull();
      // Lo que sigue a ahora queda a la vista.
      expect(screen.getByTestId('linea-ahora')).toBeTruthy();
      expect(screen.getByTestId(`cita-destacada-${futura.id}`)).toBeTruthy();
    });

    it('al abrirlo muestra lo pasado atenuado por el color del texto, nunca por opacidad, y se vuelve a cerrar', async () => {
      conPasado();
      await renderConConsultas(<Hoy />);
      await fireEvent.press(await screen.findByTestId('grupo-pasado'));
      expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
        expanded: true,
      });
      expect(sinOpacidad(`cita-${ausentePasada.id}`)).toBeUndefined();
      expect(sinOpacidad(`cita-${completadaPasada.id}`)).toBeUndefined();
      expect(sinOpacidad(`bloqueo-${bloqueoPasado.id}`)).toBeUndefined();
      expect(
        StyleSheet.flatten(screen.getByTestId(`hora-cita-${ausentePasada.id}`).props.style),
      ).toMatchObject({ color: colores.claro.colorTextoSecundario });
      expect(screen.getByTestId(`bloqueo-${bloqueoPasado.id}`)).toBeTruthy();

      await fireEvent.press(screen.getByTestId('grupo-pasado'));
      expect(screen.queryByTestId(`cita-${ausentePasada.id}`)).toBeNull();
      expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
        expanded: false,
      });
    });

    describe('«Sin cerrar»: CONFIRMADA que ya terminó', () => {
      // 11:00-11:45, ya terminó y nadie la cerró.
      const sinCerrar = cita(13, 'CONFIRMADA', '2026-11-30T16:00:00Z');

      function conSinCerrar(estado: EstadoCita = 'CONFIRMADA') {
        // Ahora = 15:00 (UTC 20:00), jornada = 09:00-21:00.
        jest.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
        api([
          dia('2026-11-30', {
            totalCitas: 3,
            citas: [ausentePasada, { ...sinCerrar, estado }, futura],
            huecos: [],
            jornada: { inicio: '09:00', fin: '21:00' },
          }),
        ]);
      }

      it('queda visible sobre la línea de ahora con el grupo plegado, que no la cuenta', async () => {
        conSinCerrar();
        await renderConConsultas(<Hoy />);
        const grupo = await screen.findByTestId('grupo-pasado');
        expect(grupo).toHaveTextContent('Antes · 09:00 – 15:00 · 1 cita');
        expect(grupo.props.accessibilityState).toMatchObject({ expanded: false });
        expect(screen.queryByTestId(`cita-${ausentePasada.id}`)).toBeNull();

        const tarjeta = screen.getByTestId(`cita-${sinCerrar.id}`);
        expect(screen.getByTestId(`sin-cerrar-${sinCerrar.id}`)).toHaveTextContent('Sin cerrar');
        expect(
          StyleSheet.flatten(screen.getByTestId(`sin-cerrar-${sinCerrar.id}`).props.style),
        ).toMatchObject({ color: colores.claro.colorAviso });
        expect(tarjeta.props.accessibilityLabel).toContain('sin cerrar');
        // No se atenúa como lo pasado: pide acción.
        expect(
          StyleSheet.flatten(screen.getByTestId(`hora-cita-${sinCerrar.id}`).props.style),
        ).toMatchObject({ color: colores.claro.colorTinta });

        const orden = screen.getAllByTestId(/^fila-/).map((fila) => String(fila.props.testID));
        expect(orden).toEqual([
          `fila-cita-${sinCerrar.id}`,
          'fila-ahora',
          `fila-cita-${futura.id}`,
        ]);
      });

      it('conserva tocar para abrir el detalle y las acciones de deslizar', async () => {
        conSinCerrar();
        await renderConConsultas(<Hoy />);
        const tarjeta = await screen.findByTestId(`cita-${sinCerrar.id}`);
        expect(tarjeta.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
          'completar',
          'ausente',
        ]);
        await fireEvent(tarjeta, 'accessibilityAction', {
          nativeEvent: { actionName: 'completar' },
        });
        expect(mockEmpujar).toHaveBeenCalledWith({
          pathname: '/(barbero)/agenda/citas/[id]/pago',
          params: { id: sinCerrar.id },
        });
        await fireEvent.press(tarjeta);
        expect(mockEmpujar).toHaveBeenLastCalledWith({
          pathname: '/(barbero)/agenda/citas/[id]',
          params: { id: sinCerrar.id },
        });
      });

      it('al completarla sale de ahí y pasa al grupo «Antes»', async () => {
        conSinCerrar();
        await renderConConsultas(<Hoy />);
        await screen.findByTestId(`sin-cerrar-${sinCerrar.id}`);

        conSinCerrar('COMPLETADA');
        await act(async () => {
          screen.getByTestId('agenda-hoy').props.refreshControl.props.onRefresh();
        });
        await waitFor(() => expect(screen.queryByTestId(`cita-${sinCerrar.id}`)).toBeNull());
        expect(screen.queryByTestId(`sin-cerrar-${sinCerrar.id}`)).toBeNull();
        expect(screen.getByTestId('grupo-pasado')).toHaveTextContent(
          'Antes · 09:00 – 15:00 · 2 citas',
        );
        await fireEvent.press(screen.getByTestId('grupo-pasado'));
        expect(screen.getByTestId(`cita-${sinCerrar.id}`)).toBeTruthy();
        expect(screen.queryByTestId(`sin-cerrar-${sinCerrar.id}`)).toBeNull();
      });
    });

    it('con solo un bloqueo pasado dice «sin citas»; con una, «1 cita»', async () => {
      jest.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
      api([
        dia('2026-11-30', {
          totalCitas: 1,
          citas: [futura],
          bloqueos: [bloqueoPasado],
          huecos: [],
          jornada: { inicio: '09:00', fin: '21:00' },
        }),
      ]);
      await renderConConsultas(<Hoy />);
      expect(await screen.findByTestId('grupo-pasado')).toHaveTextContent(
        'Antes · 09:00 – 15:00 · sin citas',
      );
    });

    it('el rango empieza en la primera cita si fue antes de abrir la jornada', async () => {
      jest.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
      api([
        dia('2026-11-30', {
          totalCitas: 2,
          citas: [cita(13, 'COMPLETADA', '2026-11-30T12:30:00Z'), futura], // 07:30
          huecos: [],
          jornada: { inicio: '09:00', fin: '21:00' },
        }),
      ]);
      await renderConConsultas(<Hoy />);
      expect(await screen.findByTestId('grupo-pasado')).toHaveTextContent(
        'Antes · 07:30 – 15:00 · 1 cita',
      );
    });

    it('otra fecha lo muestra todo, sin grupo ni línea de ahora', async () => {
      mockParametros = { fecha: '2026-11-29' };
      const ayer = cita(14, 'COMPLETADA', '2026-11-29T15:00:00Z');
      api([
        dia('2026-11-29', {
          totalCitas: 1,
          citas: [ayer],
          huecos: [],
        }),
      ]);
      await renderConConsultas(<Hoy />);
      await screen.findByTestId('agenda-lista');
      expect(screen.queryByTestId('grupo-pasado')).toBeNull();
      expect(screen.getByTestId(`cita-${ayer.id}`)).toBeTruthy();
      expect(screen.queryByTestId('linea-ahora')).toBeNull();
    });
  });

  it('desplaza una vez al abrir y otra al volver del blur, sin repetir por refrescos ni gestos', async () => {
    api([HOY_CON_CITAS]);
    const cliente = crearClienteConsultas();
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      const { rerender } = await renderConConsultas(<Hoy />, cliente);
      // La cita en curso de las 09:45 es el ancla y la línea de ahora queda justo encima: ancla ahí.
      await medir('fila-ahora', 164);
      expect(scrollTo).toHaveBeenCalledWith({ y: 248, animated: true });
      expect(scrollTo).toHaveBeenCalledTimes(1);

      await fireEvent(screen.getByTestId('agenda-hoy'), 'scrollBeginDrag');
      jest.setSystemTime(new Date('2026-11-30T15:10:00Z'));
      await act(async () => {
        screen.getByTestId('agenda-hoy').props.refreshControl.props.onRefresh();
      });
      await medir('fila-ahora', 164, 130);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      mockEnfocada = false;
      await rerender(
        <QueryClientProvider client={cliente}>
          <Hoy />
        </QueryClientProvider>,
      );
      mockEnfocada = true;
      await rerender(
        <QueryClientProvider client={cliente}>
          <Hoy />
        </QueryClientProvider>,
      );
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({ y: 278, animated: true });
    } finally {
      scrollTo.mockRestore();
    }
  });

  describe('D-107: Hoy tras registrar una cita (cita=<id>)', () => {
    const dosCitas = dia('2026-11-30', {
      totalCitas: 3,
      citas: [HECHA, EN_CURSO, PENDIENTE],
      huecos: [],
    });

    it('baja a la cita registrada cuando aparece en la respuesta y suelta el parámetro', async () => {
      mockParametros = { cita: PENDIENTE.id };
      api([dosCitas]);
      const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      try {
        await renderConConsultas(<Hoy />);
        // Sin `cita` el ancla es la línea de ahora (y 164); con `cita`, la fila de las 11:00.
        await medir(`fila-cita-${PENDIENTE.id}`, 300);
        expect(scrollTo).toHaveBeenCalledTimes(1);
        expect(scrollTo).toHaveBeenCalledWith({ y: 384, animated: true });
        expect(mockFijarParametros).toHaveBeenCalledWith({ cita: undefined });
      } finally {
        scrollTo.mockRestore();
      }
    });

    it('espera el refresco y baja a la cita cuando llega en esa respuesta', async () => {
      mockParametros = { cita: PENDIENTE.id };
      api([dosCitas]);
      const cliente = crearClienteConsultas();
      // Caché anterior al registro: la cita aún no está.
      const anterior = dia('2026-11-30', { totalCitas: 2, citas: [HECHA, EN_CURSO], huecos: [] });
      cliente.setQueryData(
        claveAgenda(BARBERIA_ID, { fecha: '2026-11-30', barberoId: BARBERO_ID }),
        {
          desde: '2026-11-30',
          hasta: '2026-11-30',
          completadas: 0,
          ingresos: '0.00',
          dias: [anterior],
        },
      );
      const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      try {
        await renderConConsultas(<Hoy />, cliente);
        await medir(`fila-cita-${PENDIENTE.id}`, 300);
        await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
        expect(scrollTo).toHaveBeenCalledWith({ y: 384, animated: true });
      } finally {
        scrollTo.mockRestore();
      }
    });

    it('si la cita no aparece tras el refresco no espera más y usa el ancla normal', async () => {
      mockParametros = { cita: '00000000-0000-4000-8000-0000000000ff' };
      api([dosCitas]);
      const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      try {
        await renderConConsultas(<Hoy />);
        await medir('fila-ahora', 164);
        expect(scrollTo).toHaveBeenCalledWith({ y: 248, animated: true });
        await waitFor(() => expect(mockFijarParametros).toHaveBeenCalledWith({ cita: undefined }));
      } finally {
        scrollTo.mockRestore();
      }
    });

    it('si la cita pedida ya terminó, abre el grupo «Antes» y baja hasta ella', async () => {
      mockParametros = { cita: HECHA.id };
      api([dosCitas]);
      const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      try {
        await renderConConsultas(<Hoy />);
        expect(await screen.findByTestId(`cita-${HECHA.id}`)).toBeTruthy();
        expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
          expanded: true,
        });
        await medir(`fila-cita-${HECHA.id}`, 60);
        expect(scrollTo).toHaveBeenCalledWith({ y: 144, animated: true });
        expect(mockFijarParametros).toHaveBeenCalledWith({ cita: undefined });
      } finally {
        scrollTo.mockRestore();
      }
    });
  });

  it('respeta el gesto del barbero si empieza a desplazar antes de medir la lista', async () => {
    api([HOY_CON_CITAS]);
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      await renderConConsultas(<Hoy />);
      await screen.findByTestId('contenedor-linea-tiempo');
      await fireEvent(screen.getByTestId('agenda-hoy'), 'scrollBeginDrag');
      await medir('fila-ahora', 164, 200);
      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      scrollTo.mockRestore();
    }
  });

  it('usa la línea de ahora si todas las citas del día ya terminaron', async () => {
    api([dia('2026-11-30', { totalCitas: 1, citas: [HECHA], huecos: [] })]);
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      await renderConConsultas(<Hoy />);
      await medir('fila-ahora', 288);
      expect(scrollTo).toHaveBeenCalledWith({ y: 372, animated: true });
    } finally {
      scrollTo.mockRestore();
    }
  });

  it('en una fecha abierta desde Semana va a su primera cita y muestra el hueco libre largo', async () => {
    const fecha = '2026-12-01';
    mockParametros = { fecha };
    api([
      dia(fecha, {
        totalCitas: 2,
        citas: [
          cita(8, 'CONFIRMADA', '2026-12-01T18:00:00Z'),
          cita(9, 'CONFIRMADA', '2026-12-01T20:00:00Z'),
        ],
        huecos: [{ iniciaEn: '2026-12-01T14:00:00Z', terminaEn: '2026-12-01T18:00:00Z' }],
      }),
    ]);
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      await renderConConsultas(<Hoy />);
      await medir('fila-cita-00000000-0000-4000-8000-000000000008', 144);
      expect(scrollTo).toHaveBeenCalledWith({ y: 228, animated: true });
      expect(screen.queryByTestId('hora-11:00')).toBeNull();
      expect(screen.getByTestId('fila-abre')).toHaveTextContent('Abre a las 09:00');
      expect(screen.getByTestId('fila-cierre')).toHaveTextContent('Cierre · 17:00');
      await fireEvent.press(screen.getByText('Libre · 09:00 – 13:00'));
      await fireEvent.press(await screen.findByTestId('tramo-bloquear'));
      expect(mockEmpujar).toHaveBeenLastCalledWith({
        pathname: '/(barbero)/agenda/bloquear',
        params: { fecha, desde: '09:00', hasta: '13:00' },
      });
    } finally {
      scrollTo.mockRestore();
    }
  });

  it('rotula «Libre hasta las 13:00» el tramo largo que ya empezó y abre Bloquear desde ahora', async () => {
    // Ahora = 11:00; el tramo libre 09:00-13:00 ya empezó y la cita de las 14:00 lo sigue.
    jest.setSystemTime(new Date('2026-11-30T16:00:00.000Z'));
    api([
      dia('2026-11-30', {
        totalCitas: 1,
        citas: [cita(8, 'CONFIRMADA', '2026-11-30T19:00:00Z')],
        huecos: [{ iniciaEn: '2026-11-30T14:00:00Z', terminaEn: '2026-11-30T18:00:00Z' }],
      }),
    ]);
    await renderConConsultas(<Hoy />);
    const tramo = await screen.findByTestId('libre-11:00');
    expect(tramo).toHaveTextContent('Libre hasta las 13:00');
    expect(screen.queryByText(/Libre · /)).toBeNull();
    await fireEvent.press(tramo);
    // Un tramo que ya empezó solo se ofrece de ahora en adelante, para registrar y para bloquear.
    expect(await screen.findByTestId('titulo-tramo-libre')).toHaveTextContent(
      'Libre de 11:00 a 13:00',
    );
    await fireEvent.press(screen.getByTestId('tramo-bloquear'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/bloquear',
      params: { fecha: '2026-11-30', desde: '11:00', hasta: '13:00' },
    });
  });

  it('«Libre hasta» solo mientras el tramo corre; antes de empezar dice «Libre · desde – hasta»', async () => {
    // Ahora = 08:00: el tramo 09:00-13:00 todavía no empieza.
    jest.setSystemTime(new Date('2026-11-30T13:00:00.000Z'));
    api([
      dia('2026-11-30', {
        totalCitas: 1,
        citas: [cita(8, 'CONFIRMADA', '2026-11-30T20:00:00Z')],
        huecos: [{ iniciaEn: '2026-11-30T14:00:00Z', terminaEn: '2026-11-30T18:00:00Z' }],
      }),
    ]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByText('Libre · 09:00 – 13:00')).toBeTruthy();
    expect(screen.queryByText(/Libre hasta/)).toBeNull();
  });

  it('un tramo libre que ya terminó no se muestra', async () => {
    // Ahora = 13:00 justo: el tramo 09:00-13:00 terminó; la cita sigue a las 15:00.
    jest.setSystemTime(new Date('2026-11-30T18:00:00.000Z'));
    api([
      dia('2026-11-30', {
        totalCitas: 1,
        citas: [cita(8, 'CONFIRMADA', '2026-11-30T20:00:00Z')],
        huecos: [{ iniciaEn: '2026-11-30T14:00:00Z', terminaEn: '2026-11-30T18:00:00Z' }],
      }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');
    expect(screen.queryAllByTestId(/^libre-/)).toHaveLength(0);
    expect(screen.queryByText(/Libre/)).toBeNull();
  });

  it('D-108: sin conexión el hueco libre se ve sin «+», no responde y su etiqueta lo explica', async () => {
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    const tramo = await screen.findByTestId('libre-12:00');
    expect(tramo.props.accessibilityRole).toBe('button');
    await act(async () => {
      onlineManager.setOnline(false);
    });
    try {
      const sinAccion = await screen.findByTestId('libre-12:00');
      expect(sinAccion.props.accessibilityRole).toBeUndefined();
      expect(sinAccion.props.accessibilityLabel).toContain('Sin conexión');
      mockEmpujar.mockClear();
      await fireEvent.press(sinAccion);
      expect(screen.queryByTestId('hoja-tramo-libre')).toBeNull();
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        onlineManager.setOnline(true);
      });
    }
  });

  describe('antes de abrir y después del cierre', () => {
    const diaConJornada = (fin: string) =>
      dia('2026-11-30', {
        totalCitas: 1,
        citas: [cita(8, 'CONFIRMADA', '2026-11-30T15:00:00Z')],
        huecos: [],
        jornada: { inicio: '09:00', fin },
      });

    it('06:30 con apertura a las 09:00: la línea de ahora y «Abre a las 09:00», sin cuadrícula vacía', async () => {
      jest.setSystemTime(new Date('2026-11-30T11:30:00.000Z'));
      api([diaConJornada('20:00')]);
      await renderConConsultas(<Hoy />);
      expect(await screen.findByTestId('fila-abre')).toHaveTextContent('Abre a las 09:00');
      expect(screen.getByTestId('linea-ahora').props.accessibilityLabel).toBe('Ahora, 06:30');
      expect(screen.queryByTestId('fila-cierre')).toBeNull();
      expect(screen.queryByTestId('grupo-pasado')).toBeNull();
      const orden = screen.getAllByTestId(/^fila-/).map((fila) => String(fila.props.testID));
      expect(orden.slice(0, 2)).toEqual(['fila-ahora', 'fila-abre']);
    });

    it('23:35 con cierre a las 20:00: «Cierre · 20:00» y la línea de ahora al final', async () => {
      jest.setSystemTime(new Date('2026-12-01T04:35:00.000Z'));
      api([diaConJornada('20:00')]);
      await renderConConsultas(<Hoy />);
      await abrirDiaCompleto();
      expect(await screen.findByTestId('fila-cierre')).toHaveTextContent('Cierre · 20:00');
      expect(screen.getByTestId('linea-ahora').props.accessibilityLabel).toBe('Ahora, 23:35');
      expect(screen.queryByTestId('fila-abre')).toBeNull();
      const orden = screen.getAllByTestId(/^fila-/).map((fila) => String(fila.props.testID));
      expect(orden.slice(-2)).toEqual(['fila-cierre', 'fila-ahora']);
    });

    it('«Ver el día completo» abre el día con lo pasado ya abierto', async () => {
      jest.setSystemTime(new Date('2026-12-01T03:00:00.000Z'));
      api([dia('2026-11-30', { totalCitas: 1, citas: [HECHA] })]);
      await renderConConsultas(<Hoy />);
      await abrirDiaCompleto();
      expect((await screen.findByTestId('linea-ahora')).props.accessibilityLabel).toBe(
        'Ahora, 22:00',
      );
      expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
        expanded: true,
      });
      expect(screen.getByTestId(`cita-${HECHA.id}`)).toBeTruthy();
      expect(screen.getByTestId('fila-cierre')).toHaveTextContent('Cierre · 17:00');
      await fireEvent.press(screen.getByTestId('boton-ver-dia-completo'));
      expect(screen.queryByTestId('agenda-lista')).toBeNull();
    });

    it('sin jornada no hay filas de abre ni de cierre', async () => {
      jest.setSystemTime(new Date('2026-12-01T04:35:00.000Z'));
      api([
        dia('2026-11-30', {
          totalCitas: 1,
          citas: [cita(8, 'CONFIRMADA', '2026-11-30T15:00:00Z')],
          huecos: [],
          jornada: null,
        }),
      ]);
      await renderConConsultas(<Hoy />);
      await abrirDiaCompleto();
      await screen.findByTestId('linea-ahora');
      expect(screen.queryByTestId('fila-abre')).toBeNull();
      expect(screen.queryByTestId('fila-cierre')).toBeNull();
    });
  });

  it('con movimiento reducido Hoy abre en la cita destacada con las cifras definitivas', async () => {
    jest.setSystemTime(new Date('2026-11-30T16:00:00.000Z'));
    mockReducir = true;
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      api([
        dia('2026-11-30', {
          totalCitas: 1,
          citas: [cita(9, 'CONFIRMADA', '2026-11-30T19:00:00Z')],
          huecos: [],
          jornada: { inicio: '09:00', fin: '21:00' },
        }),
      ]);
      await renderConConsultas(<Hoy />);
      expect(await screen.findByTestId('cita-del-momento')).toBeTruthy();
      expect(screen.getByTestId('cuenta-regresiva-agenda').props.accessibilityLabel).toBe(
        'En 3:00:00',
      );
      expect(screen.getByLabelText('0 de 1 cita completada')).toHaveTextContent('0/1');
      expect(screen.getByLabelText('1 cita por atender')).toBeTruthy();
      expect(screen.getByTestId('cifra-ascendente')).toHaveTextContent('$0.00');
      await medir('fila-ahora', 40);
      expect(scrollTo).toHaveBeenCalledWith({ y: expect.any(Number), animated: false });
    } finally {
      scrollTo.mockRestore();
      mockReducir = false;
    }
  });
});

describe('Pulido Hoy/Día y Tu semana', () => {
  it('en una cita de 30 min muestra hora, duración y servicio en una línea truncada, con el mismo alto mínimo y sin desbordar', async () => {
    const citaCorta = cita(1, 'CONFIRMADA', '2026-11-30T14:00:00Z', {
      terminaEn: '2026-11-30T14:30:00.000Z',
      servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
      cliente: { nombre: 'Mateo Díaz', telefono: '+593991234567' },
      marcaCliente: 'FRECUENTE',
    });
    const alPresionarCita = jest.fn();

    await renderConConsultas(
      <AgendaLista
        zona="America/Guayaquil"
        fecha="2026-11-30"
        citas={[citaCorta]}
        bloqueos={[]}
        libres={[]}
        destacada={null}
        ahora={null}
        alPresionarLibre={jest.fn()}
        alPresionarCita={alPresionarCita}
      />,
    );

    const tarjeta = screen.getByTestId(`cita-${citaCorta.id}`);
    const estiloTarjeta = StyleSheet.flatten(tarjeta.props.style) as {
      minHeight?: number;
      height?: number;
      overflow?: string;
    };
    expect(estiloTarjeta.minHeight).toBe(64);
    expect(estiloTarjeta.height).toBeUndefined();
    expect(estiloTarjeta.overflow).toBe('hidden');

    const servicio = screen.getByTestId(`servicio-cita-${citaCorta.id}`);
    expect(servicio.props.numberOfLines).toBe(1);
    expect(servicio).toHaveTextContent('Corte clásico · Frecuente');
    expect(screen.getByTestId(`duracion-cita-${citaCorta.id}`)).toHaveTextContent('30 min');
    expect(screen.queryByTestId(`punto-estado-${citaCorta.id}`)).toBeNull();

    // Texto completo en accessibilityLabel y toque abre detalle.
    expect(tarjeta.props.accessibilityLabel).toBe(
      '09:00, 30 minutos, Mateo D., Corte clásico, cliente frecuente',
    );
    // El teléfono vive solo en el detalle de la cita.
    expect(tarjeta.props.accessibilityLabel).not.toContain('+593991234567');
    expect(screen.queryByText(/593991234567/)).toBeNull();

    await fireEvent.press(tarjeta);
    expect(alPresionarCita).toHaveBeenCalledWith(citaCorta);
  });

  it('T8.61 / D-113: Tu semana muestra el resumen compartido (anillo, ganado, por atender y ocupación)', async () => {
    api([
      dia('2026-11-30', {
        totalCitas: 3,
        ingresos: '24.00',
        citas: [HECHA, EN_CURSO, PENDIENTE, CANCELADA],
      }),
      dia('2026-12-01'),
      dia('2026-12-02'),
      dia('2026-12-03'),
      dia('2026-12-04'),
      dia('2026-12-05'),
      dia('2026-12-06'),
    ]);
    await renderConConsultas(<Semana />);

    await waitFor(() => expect(screen.getByTestId('resumen-semana')).toBeTruthy());
    expect(screen.getByTestId('progreso-citas-dia').props.accessibilityLabel).toBe(
      '1 de 3 citas completadas',
    );
    expect(screen.getByLabelText('$24.00 ganado')).toBeTruthy();
    expect(screen.getByLabelText('2 citas por atender')).toBeTruthy();
    expect(screen.getByTestId('resumen-ocupacion')).toBeTruthy();
  });
});

describe('T10.91: frase de contexto y tarjeta de cita sin cerrar', () => {
  it('«Estás atendiendo a Cliente2» durante la cita en curso', async () => {
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('contexto-hoy')).toHaveTextContent(
      'Estás atendiendo a Cliente2',
    );
  });

  it('«Tu próxima cita es a las 11:00» con la hora de la barbería, no la del teléfono', async () => {
    jest.setSystemTime(new Date('2026-11-30T15:40:00.000Z'));
    api([HOY_CON_CITAS]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('contexto-hoy')).toHaveTextContent(
      'Tu próxima cita es a las 11:00',
    );
  });

  it('«Día libre» cuando el día no tiene citas', async () => {
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('contexto-hoy')).toHaveTextContent('Día libre');
  });

  it('«Jornada terminada» cuando ya no queda ninguna cita por atender', async () => {
    jest.setSystemTime(new Date('2026-12-01T01:00:00.000Z'));
    api([dia('2026-11-30', { totalCitas: 1, citas: [HECHA] })]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('contexto-hoy')).toHaveTextContent('Jornada terminada');
  });

  it('otro día abierto desde Semana no muestra la frase', async () => {
    mockParametros = { fecha: '2026-12-02' };
    api([
      dia('2026-12-02', { totalCitas: 1, citas: [cita(5, 'CONFIRMADA', '2026-12-02T15:00Z')] }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('titulo-agenda');
    expect(screen.queryByTestId('contexto-hoy')).toBeNull();
  });

  const VIEJA = cita(6, 'CONFIRMADA', '2026-11-20T15:00:00Z', { pendienteDeCierre: true });
  const VIEJA_2 = cita(7, 'CONFIRMADA', '2026-11-21T15:00:00Z', { pendienteDeCierre: true });

  it('muestra cliente, hora y servicio de la primera, Completar abre el pago y no hay «Ver todas» con una sola', async () => {
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    const tarjeta = await screen.findByTestId('tarjeta-cita-sin-cerrar');
    expect(within(tarjeta).getByText('Cliente6 Pérez')).toBeTruthy();
    expect(within(tarjeta).getByText(/10:00/)).toBeTruthy();
    expect(within(tarjeta).getByText(/Degradado/)).toBeTruthy();
    expect(screen.queryByTestId('sin-cerrar-ver-todas')).toBeNull();

    await fireEvent.press(screen.getByTestId('sin-cerrar-completar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]/pago',
      params: { id: VIEJA.id },
    });
  });

  it('un solo acento fuerte: Completar es secundario con cita del momento y primario sin ella', async () => {
    const fondoCompletar = () =>
      (
        StyleSheet.flatten(capaVisual(screen.getByTestId('sin-cerrar-completar')).props.style) as {
          backgroundColor?: string;
        }
      ).backgroundColor;

    // 10:00: hay una cita en curso, que lleva el acento.
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), HOY_CON_CITAS]);
    const conMomento = await renderConConsultas(<Hoy />);
    await screen.findByTestId('cita-del-momento');
    await screen.findByTestId('sin-cerrar-completar');
    expect(fondoCompletar()).not.toBe(colores.claro.colorPrimario);
    conMomento.unmount();
  });

  it('sin cita del momento, Completar de la cita sin cerrar es la acción principal', async () => {
    jest.setSystemTime(new Date('2026-11-30T13:00:00.000Z')); // 08:00, nada empezó
    api([
      dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }),
      dia('2026-11-30', { totalCitas: 0 }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('sin-cerrar-completar');
    expect(screen.queryByTestId('cita-del-momento')).toBeNull();
    const estilo = StyleSheet.flatten(
      capaVisual(screen.getByTestId('sin-cerrar-completar')).props.style,
    ) as {
      backgroundColor?: string;
    };
    expect(estilo.backgroundColor).toBe(colores.claro.colorPrimario);
  });

  it('Ausente pide confirmación y marca la cita', async () => {
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), dia('2026-11-30')]);
    const marcoAusente = () =>
      fetchSimulado.mock.calls.some(
        ([url, opciones]) =>
          url.endsWith(`/citas/${VIEJA.id}/estado`) &&
          opciones.method === 'PATCH' &&
          String(opciones.body).includes('AUSENTE'),
      );
    await renderConConsultas(<Hoy />);
    await fireEvent.press(await screen.findByTestId('sin-cerrar-ausente'));
    // T10.98: la confirmación es una hoja; abrirla y volver no envía nada.
    expect(screen.getByTestId('hoja-confirmar-ausente-texto')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-confirmar-ausente-cancelar'));
    expect(marcoAusente()).toBe(false);

    await fireEvent.press(screen.getByTestId('sin-cerrar-ausente'));
    await fireEvent.press(screen.getByTestId('hoja-confirmar-ausente-confirmar'));
    await waitFor(() => expect(marcoAusente()).toBe(true));
  });

  it('Ausente: si la API rechaza, el error se ve dentro de la hoja y se puede reintentar', async () => {
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), dia('2026-11-30')]);
    const base = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, opciones) =>
      opciones?.method === 'PATCH'
        ? ({
            ok: false,
            status: 403,
            json: () =>
              Promise.resolve({ error: { codigo: 'ACCESO_DENEGADO', mensaje: 'mensaje crudo' } }),
          } as unknown as Response)
        : (base?.(url, opciones) as Promise<Response>),
    );
    await renderConConsultas(<Hoy />);
    await fireEvent.press(await screen.findByTestId('sin-cerrar-ausente'));
    await fireEvent.press(screen.getByTestId('hoja-confirmar-ausente-confirmar'));

    expect(await screen.findByTestId('hoja-confirmar-ausente-error')).toHaveTextContent(
      'No tienes permiso para hacer esto.',
    );
    expect(screen.getByTestId('hoja-confirmar-ausente-confirmar')).toBeEnabled();
  });

  it('con más de una, «Ver todas» abre Citas sin cerrar', async () => {
    api([
      dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }),
      dia('2026-11-21', { totalCitas: 1, citas: [VIEJA_2] }),
      dia('2026-11-30'),
    ]);
    await renderConConsultas(<Hoy />);
    await fireEvent.press(await screen.findByTestId('sin-cerrar-ver-todas'));
    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/citas-sin-cerrar');
  });

  it('sin conexión deshabilita Completar y Ausente', async () => {
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('sin-cerrar-completar');
    await act(async () => {
      onlineManager.setOnline(false);
    });
    try {
      expect(screen.getByTestId('sin-cerrar-completar').props.accessibilityState.disabled).toBe(
        true,
      );
      expect(screen.getByTestId('sin-cerrar-ausente').props.accessibilityState.disabled).toBe(true);
    } finally {
      await act(async () => {
        onlineManager.setOnline(true);
      });
    }
  });
});

describe('T10.92: cierre del día', () => {
  // Hoy 30 nov, 17:30 en Guayaquil (UTC-5); la jornada cierra a las 17:00.
  const A_LAS_1730 = new Date('2026-11-30T22:30:00.000Z');
  const ATENDIDA_1 = cita(1, 'COMPLETADA', '2026-11-30T14:00:00Z');
  const ATENDIDA_2 = cita(2, 'COMPLETADA', '2026-11-30T15:00:00Z');
  const AUSENTE = cita(3, 'AUSENTE', '2026-11-30T16:00:00Z');
  const CERRADO = dia('2026-11-30', {
    totalCitas: 3,
    completadas: 2,
    ingresos: '30.00',
    citas: [ATENDIDA_1, ATENDIDA_2, AUSENTE],
    huecos: [],
  });

  it('antes de que termine la jornada no hay cierre: sigue el resumen del día', async () => {
    jest.setSystemTime(new Date('2026-11-30T21:00:00.000Z')); // 16:00
    api([CERRADO]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('resumen-dia')).toBeTruthy();
    expect(screen.queryByTestId('cierre-dia')).toBeNull();
    expect(screen.getByTestId('agenda-lista')).toBeTruthy();
  });

  it('con la jornada terminada y sin citas por atender muestra atendidas, ausentes y ganado', async () => {
    jest.setSystemTime(A_LAS_1730);
    api([CERRADO]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('cierre-dia');
    expect(screen.getByTestId('cierre-resumen')).toBeTruthy();
    expect(screen.getByLabelText('2 de 3 citas completadas')).toBeTruthy();
    expect(screen.getByLabelText('$30.00 ganado')).toBeTruthy();
    expect(screen.getByLabelText('1 ausente')).toBeTruthy();
    expect(screen.queryByTestId('resumen-dia')).toBeNull();
    expect(screen.getByTestId('contexto-hoy')).toHaveTextContent('Jornada terminada');
  });

  it('sin pendientes muestra un mensaje breve y la línea de tiempo contraída se abre con «Ver el día completo»', async () => {
    jest.setSystemTime(A_LAS_1730);
    api([CERRADO]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByTestId('cierre-sin-pendientes')).toHaveTextContent(
      'Todo cerrado. Buen trabajo hoy.',
    );
    expect(screen.queryByTestId('agenda-lista')).toBeNull();

    const boton = screen.getByTestId('boton-ver-dia-completo');
    expect(boton.props.accessibilityState.expanded).toBe(false);
    expect(screen.getByText('Ver el día completo')).toBeTruthy();

    await fireEvent.press(boton);
    expect(await screen.findByTestId('agenda-lista')).toBeTruthy();
    expect(screen.getByText('Ocultar el día completo')).toBeTruthy();
    expect(screen.getByTestId('boton-ver-dia-completo').props.accessibilityState.expanded).toBe(
      true,
    );

    await fireEvent.press(screen.getByTestId('boton-ver-dia-completo'));
    expect(screen.queryByTestId('agenda-lista')).toBeNull();
    expect(screen.getByText('Ver el día completo')).toBeTruthy();
  });

  it('abrir el día completo no desplaza la vista a la cita ancla', async () => {
    jest.setSystemTime(A_LAS_1730);
    api([CERRADO]);
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      await renderConConsultas(<Hoy />);
      await abrirDiaCompleto();
      const linea = await screen.findByTestId('contenedor-linea-tiempo');
      await fireEvent(linea, 'layout', { nativeEvent: { layout: { y: 100 } } });
      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      scrollTo.mockRestore();
    }
  });

  it('el cierre espera a la última cita activa aunque la jornada ya haya terminado', async () => {
    // Una confirmada de 17:15 a 18:00: a las 17:30 todavía corre; a las 18:10 ya terminó.
    const tarde = cita(4, 'CONFIRMADA', '2026-11-30T22:15:00Z', {
      terminaEn: '2026-11-30T23:00:00.000Z',
    });
    const conTarde = dia('2026-11-30', { totalCitas: 1, citas: [tarde], huecos: [] });
    jest.setSystemTime(A_LAS_1730);
    api([conTarde]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('contexto-hoy');
    expect(screen.queryByTestId('cierre-dia')).toBeNull();
  });

  it('pasada la última cita activa y el fin de la jornada empieza el cierre con esa cita por cerrar', async () => {
    const tarde = cita(4, 'CONFIRMADA', '2026-11-30T22:15:00Z', {
      terminaEn: '2026-11-30T23:00:00.000Z',
    });
    jest.setSystemTime(new Date('2026-11-30T23:10:00.000Z'));
    api([dia('2026-11-30', { totalCitas: 1, citas: [tarde], huecos: [] })]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('cierre-dia');
    expect(screen.getByTestId(`por-cerrar-${tarde.id}`)).toBeTruthy();
  });

  it('el día completo del cierre no separa las sin cerrar: van en su hora, sin «Sin cerrar»', async () => {
    const tarde = cita(4, 'CONFIRMADA', '2026-11-30T22:15:00Z', {
      terminaEn: '2026-11-30T23:00:00.000Z',
    });
    jest.setSystemTime(new Date('2026-11-30T23:10:00.000Z'));
    api([dia('2026-11-30', { totalCitas: 2, citas: [ATENDIDA_1, tarde], huecos: [] })]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('cierre-dia');
    expect(screen.getByTestId(`por-cerrar-${tarde.id}`)).toBeTruthy();
    await abrirDiaCompleto();
    expect(screen.getByTestId(`cita-${tarde.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`sin-cerrar-${tarde.id}`)).toBeNull();
    // La de las 17:15 empezó tras el cierre de las 17:00: queda después de «Cierre», fuera del grupo.
    expect(screen.getByTestId('grupo-pasado')).toHaveTextContent('Antes · 09:00 – 18:10 · 1 cita');
    expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
      expanded: true,
    });
  });

  it('la última cita terminó pero la jornada sigue abierta: todavía no hay cierre', async () => {
    jest.setSystemTime(new Date('2026-11-30T21:00:00.000Z')); // 16:00, jornada hasta 17:00
    api([dia('2026-11-30', { totalCitas: 1, citas: [ATENDIDA_1], huecos: [] })]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('contexto-hoy');
    expect(screen.queryByTestId('cierre-dia')).toBeNull();
  });

  it('con 0 citas en el día se mantiene el estado vacío', async () => {
    jest.setSystemTime(A_LAS_1730);
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    expect(await screen.findByText(textos.agenda.vacioTitulo)).toBeTruthy();
    expect(screen.queryByTestId('cierre-dia')).toBeNull();
  });

  it('«Por cerrar» une las terminadas de hoy y las pendientes de cierre, ordenadas y sin duplicados', async () => {
    const vieja = cita(6, 'CONFIRMADA', '2026-11-20T15:00:00Z', { pendienteDeCierre: true });
    const terminada = cita(4, 'CONFIRMADA', '2026-11-30T17:00:00Z');
    const pendienteYTerminada = cita(7, 'CONFIRMADA', '2026-11-30T16:30:00Z', {
      pendienteDeCierre: true,
    });
    const sinConfirmar = cita(5, 'PENDIENTE', '2026-11-30T18:00:00Z');
    jest.setSystemTime(A_LAS_1730);
    api([
      dia('2026-11-20', { totalCitas: 1, citas: [vieja] }),
      dia('2026-11-30', {
        totalCitas: 4,
        citas: [terminada, sinConfirmar, pendienteYTerminada, ATENDIDA_1],
        huecos: [],
      }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('cierre-dia');

    const ids = screen.getAllByTestId(/^por-cerrar-0000/).map((nodo) => nodo.props.testID);
    expect(ids).toEqual([
      `por-cerrar-${vieja.id}`,
      `por-cerrar-${pendienteYTerminada.id}`,
      `por-cerrar-${terminada.id}`,
    ]);
    expect(screen.getByText('Por cerrar · 3')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-cita-sin-cerrar')).toBeNull();
    expect(screen.queryByTestId(`por-cerrar-${sinConfirmar.id}`)).toBeNull();
    expect(screen.queryByTestId('cierre-sin-pendientes')).toBeNull();
  });

  it('desde «Por cerrar» se completa, se marca ausente y se abre el detalle', async () => {
    const terminada = cita(4, 'CONFIRMADA', '2026-11-30T17:00:00Z');
    jest.setSystemTime(A_LAS_1730);
    api([dia('2026-11-30', { totalCitas: 1, citas: [terminada], huecos: [] })]);
    await renderConConsultas(<Hoy />);
    await fireEvent.press(await screen.findByTestId(`por-cerrar-completar-${terminada.id}`));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]/pago',
      params: { id: terminada.id },
    });
    await fireEvent.press(screen.getByTestId(`por-cerrar-ausente-${terminada.id}`));
    expect(screen.getByTestId('hoja-confirmar-ausente-texto')).toHaveTextContent(/Cliente4 Pérez/);
    await fireEvent.press(screen.getByTestId('hoja-confirmar-ausente-cancelar'));
    await fireEvent.press(screen.getByText('Cliente4 Pérez'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: terminada.id },
    });
  });

  it('otra fecha abierta desde Semana nunca muestra el cierre', async () => {
    jest.setSystemTime(A_LAS_1730);
    mockParametros = { fecha: '2026-11-29' };
    api([
      dia('2026-11-29', {
        totalCitas: 1,
        citas: [cita(8, 'COMPLETADA', '2026-11-29T15:00Z')],
        huecos: [],
      }),
    ]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-lista');
    expect(screen.queryByTestId('cierre-dia')).toBeNull();
  });
});

describe('T10.95: Hoy abierto en otra fecha', () => {
  const VIEJA = cita(6, 'CONFIRMADA', '2026-11-20T15:00:00Z', { pendienteDeCierre: true });

  function abrirFecha(fecha: string, cambios: Partial<DiaAgenda> = {}) {
    mockParametros = { fecha };
    api([dia('2026-11-20', { totalCitas: 1, citas: [VIEJA] }), dia(fecha, cambios)]);
  }

  it('«Volver a hoy» es una píldora con borde e ícono junto al título, con el mismo destino y testID', async () => {
    abrirFecha('2026-12-04');
    await renderConConsultas(<Hoy />);
    const pildora = await screen.findByTestId('boton-volver-hoy');
    expect(pildora.props.accessibilityRole).toBe('button');
    expect(pildora.props.accessibilityLabel).toBe('Volver a hoy');
    expect(StyleSheet.flatten(pildora.props.style)).toMatchObject({
      borderWidth: 1,
      borderColor: colores.claro.colorBorde,
    });
    expect(within(pildora).getByText('Hoy')).toBeTruthy();
    // Siempre visible: aparece también con el día vacío y comparte fila con el título.
    expect(screen.getByTestId('sin-citas')).toBeTruthy();
    expect(pildora.parent).toBeTruthy();
    expect(within(pildora.parent!).getByTestId('titulo-agenda')).toBeTruthy();
    await fireEvent.press(pildora);
    expect(mockReemplazar).toHaveBeenCalledWith('/agenda/hoy');
  });

  it('en hoy no hay «Volver a hoy»', async () => {
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('titulo-agenda');
    expect(screen.queryByTestId('boton-volver-hoy')).toBeNull();
  });

  it.each([
    ['2026-11-29', 'Ayer'],
    ['2026-12-01', 'Mañana'],
    ['2026-11-27', 'Viernes 27'],
    ['2026-12-04', 'Viernes 4'],
  ])('el título de %s es «%s», sin coma ni punto final', async (fecha, esperado) => {
    abrirFecha(fecha);
    await renderConConsultas(<Hoy />);
    expect((await screen.findByTestId('titulo-agenda')).props.accessibilityLabel).toBe(esperado);
  });

  it('el título de hoy no cambia', async () => {
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    expect((await screen.findByTestId('titulo-agenda')).props.accessibilityLabel).toBe(
      'Hoy, Andrés',
    );
  });

  it('un día pasado sin citas dice «Este día no tuviste citas.» y no ofrece Bloquear', async () => {
    abrirFecha('2026-11-29');
    await renderConConsultas(<Hoy />);
    expect(await screen.findByText('Este día no tuviste citas.')).toBeTruthy();
    expect(screen.queryByTestId('boton-bloquear')).toBeNull();
    expect(screen.queryByText(textos.agenda.vacioTexto)).toBeNull();
  });

  it('un día futuro sin citas dice «Aún no hay citas este día.» y ofrece Bloquear', async () => {
    abrirFecha('2026-12-01');
    await renderConConsultas(<Hoy />);
    expect(await screen.findByText('Aún no hay citas este día.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-bloquear'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/bloquear',
      params: { fecha: '2026-12-01' },
    });
  });

  it('con 0 citas el resumen no se muestra, tampoco hoy', async () => {
    api([dia('2026-11-30')]);
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('sin-citas');
    expect(screen.queryByTestId('resumen-dia')).toBeNull();
    expect(screen.queryByTestId('progreso-citas-dia')).toBeNull();
  });

  it('un día pasado con citas usa la forma del cierre: atendidas/total, ganado y ausentes', async () => {
    abrirFecha('2026-11-27', {
      totalCitas: 2,
      completadas: 1,
      ingresos: '15.00',
      citas: [
        cita(1, 'COMPLETADA', '2026-11-27T15:00:00Z'),
        cita(2, 'AUSENTE', '2026-11-27T16:00:00Z'),
      ],
      huecos: [],
    });
    await renderConConsultas(<Hoy />);
    expect(await screen.findByLabelText('1 de 2 citas completadas')).toBeTruthy();
    expect(screen.getByLabelText('$15.00 ganado')).toBeTruthy();
    expect(screen.getByLabelText('1 ausente')).toBeTruthy();
    expect(screen.queryByText(/por atender/)).toBeNull();
  });

  it('un día futuro con citas mantiene «por atender»', async () => {
    abrirFecha('2026-12-01', {
      totalCitas: 1,
      citas: [cita(8, 'CONFIRMADA', '2026-12-01T15:00:00Z')],
      huecos: [],
    });
    await renderConConsultas(<Hoy />);
    expect(await screen.findByLabelText('1 cita por atender')).toBeTruthy();
    expect(screen.queryByTestId('cierre-ausentes')).toBeNull();
  });

  it('la tarjeta de cita sin cerrar solo aparece en hoy', async () => {
    abrirFecha('2026-12-01');
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('sin-citas');
    // La consulta de pendientes llega aparte: se espera a que haya salido.
    await waitFor(() =>
      expect(pedidos().some((pedido) => pedido.searchParams.has('desde'))).toBe(true),
    );
    expect(screen.queryByTestId('tarjeta-cita-sin-cerrar')).toBeNull();
  });
});
