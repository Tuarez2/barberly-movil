// Pruebas de Semana Premium (D-113, T10.136): navegación ±12 semanas, esqueleto al cambiar,
// semana pasada (ausentes, aviso «de esa semana», día pasado sin citas sin $0.00, sin «Ahora»),
// bloqueos de día completo / días intermedios de vacaciones vs. parciales en día libre, cambio de
// semana a medianoche (domingo → lunes) y cambio de año (28 dic al 3 ene), sin conexión en semana
// no cacheada, cifras reiniciadas al cambiar de semana y ausencia de MarcaClienteChip.
import { notifyManager, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { act as actSincrono } from 'react';
import { AppState, type AppStateStatus, StyleSheet } from 'react-native';

import type { Bloqueo, CitaAgenda, DiaAgenda, EstadoCita, HorarioAtencion } from '@/api/contrato';
import { textos } from '@/textos';
import { sumarDias } from '@/utilidades/fechas';

import Semana from '../app/(barbero)/agenda/(pestanas)/semana';
import {
  capaVisual,
  crearClienteConsultas,
  pausarRespuestas,
  renderConConsultas,
} from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const mockEmpujar = jest.fn();
let mockReducir = false;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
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
      barberoId: 'bar-1',
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
    },
  }),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const fetchOriginal = global.fetch;
const cuadroOriginal = globalThis.requestAnimationFrame;
// Miércoles 23 dic 2026, 14:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-23T19:00:00.000Z');

function iso(fecha: string, hora: string): string {
  return new Date(`${fecha}T${hora}:00-05:00`).toISOString();
}

function crearCita(
  id: string,
  fecha: string,
  inicio: string,
  fin: string,
  estado: EstadoCita = 'CONFIRMADA',
  extras: Partial<CitaAgenda> = {},
): CitaAgenda {
  return {
    id,
    estado,
    iniciaEn: iso(fecha, inicio),
    terminaEn: iso(fecha, fin),
    pendienteDeCierre: false,
    cliente: { nombre: 'Mateo Silva', telefono: null },
    servicio: { id: 'srv-1', nombre: 'Corte' },
    barbero: { id: 'bar-1', nombreVisible: 'Andrés' },
    ...extras,
  };
}

function crearDia(fecha: string, cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [{ iniciaEn: iso(fecha, '09:00'), terminaEn: iso(fecha, '20:00') }],
    jornada: { inicio: '09:00', fin: '20:00' },
    ...cambios,
  };
}

function semanaVacia(desde: string, sobrescrituras: Record<string, Partial<DiaAgenda>> = {}) {
  return Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(desde, i);
    return crearDia(fecha, sobrescrituras[fecha] ?? {});
  });
}

function configurarApi(
  generador: (
    desde: string,
    hasta: string,
  ) => {
    dias: DiaAgenda[];
    ingresos?: string;
    completadas?: number;
  },
  horarios?: HorarioAtencion[] | 'error',
) {
  fetchSimulado.mockImplementation(async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: { zonaHoraria: 'America/Guayaquil' } }),
      } as unknown as Response;
    }
    if (parsed.pathname.endsWith(`/barberias/${BARBERIA_ID}/horarios`)) {
      if (horarios === 'error') {
        return {
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: { codigo: 'INTERNO', mensaje: '' } }),
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: horarios ?? [] }),
      } as unknown as Response;
    }
    const desde = parsed.searchParams.get('desde') ?? '';
    const hasta = parsed.searchParams.get('hasta') ?? '';
    const resultado = generador(desde, hasta);
    const completadas =
      resultado.completadas ??
      resultado.dias.reduce((suma, dia) => suma + (dia.completadas ?? 0), 0);
    const ingresos =
      resultado.ingresos ??
      (
        resultado.dias.reduce(
          (suma, dia) => suma + Math.round(Number(dia.ingresos ?? '0') * 100),
          0,
        ) / 100
      ).toFixed(2);
    return {
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          datos: { desde, hasta, completadas, ingresos, dias: resultado.dias },
        }),
    } as unknown as Response;
  });
}

function dentroDeAct(accion: () => void) {
  const entorno = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previo = entorno.IS_REACT_ACT_ENVIRONMENT;
  entorno.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    actSincrono(accion);
  } finally {
    entorno.IS_REACT_ACT_ENVIRONMENT = previo;
  }
}

beforeEach(() => {
  globalThis.requestAnimationFrame = (retorno) =>
    cuadroOriginal((instante) => dentroDeAct(() => retorno(instante)));
  notifyManager.setBatchNotifyFunction(dentroDeAct);
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockReducir = false;
  onlineManager.setOnline(true);
  global.fetch = fetchSimulado as unknown as typeof fetch;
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

let clienteActual: ReturnType<typeof crearClienteConsultas> | null = null;

function renderSemana() {
  clienteActual = crearClienteConsultas();
  return renderConConsultas(<Semana />, clienteActual);
}

afterEach(() => {
  clienteActual?.clear();
  clienteActual = null;
  notifyManager.setBatchNotifyFunction((retorno) => retorno());
  onlineManager.setOnline(true);
  global.fetch = fetchOriginal;
  jest.useRealTimers();
  globalThis.requestAnimationFrame = cuadroOriginal;
});

describe('T10.136 (D-113): Semana Premium', () => {
  it('navega entre semanas con flechas (±12 límites), muestra esqueleto al cargar y cambio de año 28 dic al 3 ene', async () => {
    configurarApi((desde) => {
      if (desde === '2026-12-21') {
        return {
          dias: semanaVacia('2026-12-21', {
            '2026-12-21': {
              totalCitas: 2,
              completadas: 2,
              ingresos: '60.00',
              citas: [
                crearCita('c1', '2026-12-21', '10:00', '11:00', 'COMPLETADA', {
                  marcaCliente: 'AUSENCIAS',
                }),
                crearCita('c2', '2026-12-21', '12:00', '13:00', 'COMPLETADA'),
              ],
            },
            '2026-12-23': {
              totalCitas: 1,
              citas: [crearCita('c3', '2026-12-23', '16:00', '17:00', 'CONFIRMADA')],
            },
          }),
          ingresos: '150.00',
        };
      }
      return { dias: semanaVacia(desde), ingresos: '0.00' };
    });

    await renderSemana();
    await screen.findByTestId('dia-2026-12-21');

    // Rango de la semana actual y sin MarcaClienteChip (D-113 ajusta D-82).
    expect(screen.getByTestId('rango-semana')).toHaveTextContent('21 al 27 de diciembre');
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Esta semana');
    expect(screen.queryByTestId('marca-cliente-ausencias')).toBeNull();
    expect(screen.queryByText('Ausencias')).toBeNull();
    expect(
      screen.getByTestId('leyenda-semana-ahora', { includeHiddenElements: true }),
    ).toBeTruthy();

    // Al avanzar a la próxima semana, mientras carga se ve el esqueleto (nunca los datos de la anterior).
    const liberar = pausarRespuestas(fetchSimulado);
    await fireEvent.press(screen.getByTestId('semana-siguiente'));

    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Próxima semana');
    expect(screen.getByTestId('rango-semana')).toHaveTextContent('28 de diciembre al 3 de enero');
    expect(await screen.findByTestId('esqueleto-semana')).toBeTruthy();
    expect(screen.queryByTestId('dia-2026-12-21')).toBeNull();

    await liberar();
    await screen.findByTestId('dia-2026-12-28');
    // Otra semana no muestra "Ahora" en la leyenda.
    expect(
      screen.queryByTestId('leyenda-semana-ahora', { includeHiddenElements: true }),
    ).toBeNull();

    // Avanzar hasta el tope +12: flecha siguiente queda deshabilitada.
    for (let paso = 2; paso <= 12; paso += 1) {
      await fireEvent.press(screen.getByTestId('semana-siguiente'));
    }
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('En 12 semanas');
    expect(screen.getByTestId('semana-siguiente').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Retroceder hasta -12: flecha anterior queda deshabilitada.
    for (let paso = 1; paso <= 24; paso += 1) {
      await fireEvent.press(screen.getByTestId('semana-anterior'));
    }
    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Hace 12 semanas');
    expect(screen.getByTestId('semana-anterior').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('semana pasada: muestra ausentes, aviso «de esa semana» y día pasado sin citas sin "$0.00"', async () => {
    mockReducir = true;
    const citaSinCerrar = crearCita('c-sin-cerrar', '2026-12-15', '10:00', '11:00', 'CONFIRMADA', {
      pendienteDeCierre: true,
    });
    const citaAusente = crearCita('c-ausente', '2026-12-16', '10:00', '11:00', 'AUSENTE');

    configurarApi((desde) => {
      if (desde === '2026-12-14') {
        return {
          dias: semanaVacia('2026-12-14', {
            // Lunes pasado sin citas: debe mostrar "Sin citas" y nada a la derecha (no "$0.00").
            '2026-12-14': { totalCitas: 0, ingresos: '0.00', citas: [] },
            // Martes con 1 cita sin cerrar.
            '2026-12-15': { totalCitas: 1, ingresos: '0.00', citas: [citaSinCerrar] },
            // Miércoles con 1 ausencia.
            '2026-12-16': { totalCitas: 1, ingresos: '0.00', citas: [citaAusente] },
          }),
          ingresos: '0.00',
        };
      }
      return { dias: semanaVacia(desde) };
    });

    await renderSemana();
    await screen.findByTestId('dia-2026-12-21');

    await fireEvent.press(screen.getByTestId('semana-anterior'));
    await screen.findByTestId('dia-2026-12-14');

    expect(screen.getByTestId('etiqueta-semana')).toHaveTextContent('Semana pasada');
    expect(screen.getByTestId('cierre-ausentes')).toHaveTextContent('1 ausente');
    expect(
      screen.queryByTestId('leyenda-semana-ahora', { includeHiddenElements: true }),
    ).toBeNull();

    // Aviso dice "de esa semana" y abre la cita marcada con pendienteDeCierre.
    const aviso = screen.getByTestId('acceso-sin-cerrar-semana');
    expect(aviso.props.accessibilityLabel).toBe(textos.agenda.semana.sinCerrar(1, false));
    await fireEvent.press(aviso);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: citaSinCerrar.id },
    });

    // Día pasado sin citas: "Sin citas" sin "$0.00".
    const lunesPasado = screen.getByTestId('dia-2026-12-14');
    expect(lunesPasado.props.accessibilityLabel).toBe(
      'lunes, 14 de diciembre, 09:00–20:00, Sin citas',
    );
    expect(lunesPasado.props.accessibilityLabel).not.toContain('$0.00');
  });

  it('muestra candado en bloqueo de día completo y día intermedio de vacaciones, pero «No trabajas» en bloqueo parcial de día libre', async () => {
    const vacaciones: Bloqueo = {
      id: 'b-vac',
      barberoId: 'bar-1',
      iniciaEn: iso('2026-12-23', '14:15'),
      terminaEn: iso('2026-12-28', '00:00'),
      motivo: 'Vacaciones',
      estado: 'APROBADO',
    };
    const cierreNavidad: Bloqueo = {
      id: 'b-nav',
      barberoId: null,
      iniciaEn: iso('2026-12-25', '00:00'),
      terminaEn: iso('2026-12-26', '00:00'),
      motivo: 'Navidad',
      estado: 'APROBADO',
    };
    const parcialEnDomingo: Bloqueo = {
      id: 'b-dom',
      barberoId: 'bar-1',
      iniciaEn: iso('2026-12-27', '10:00'),
      terminaEn: iso('2026-12-27', '11:00'),
      motivo: 'Trámite',
      estado: 'APROBADO',
    };

    configurarApi((desde) => ({
      dias: semanaVacia(desde, {
        // Día intermedio de vacaciones de varios días.
        '2026-12-24': { jornada: null, huecos: [], bloqueos: [vacaciones] },
        // Día con cierre de toda la barbería.
        '2026-12-25': { jornada: null, huecos: [], bloqueos: [cierreNavidad] },
        // Día que no trabaja con un bloqueo parcial de 1 hora: debe seguir diciendo "No trabajas".
        '2026-12-27': { jornada: null, huecos: [], bloqueos: [parcialEnDomingo] },
      }),
    }));

    await renderSemana();
    await screen.findByTestId('dia-2026-12-24');

    expect(screen.getByText('Bloqueado · Vacaciones')).toBeTruthy();
    expect(screen.getByText('Toda la barbería · Navidad')).toBeTruthy();
    expect(screen.getByTestId('dia-2026-12-27').props.accessibilityLabel).toBe(
      'domingo, 27 de diciembre, No trabajas',
    );
    expect(screen.queryByText('Bloqueado · Trámite')).toBeNull();
  });

  it('cambia de semana al cruzar la medianoche de domingo a lunes en la zona de la barbería', async () => {
    const oyentes: ((estado: AppStateStatus) => void)[] = [];
    const originalAddEventListener = AppState.addEventListener;
    AppState.addEventListener = ((_tipo: string, oyente: (estado: AppStateStatus) => void) => {
      oyentes.push(oyente);
      return { remove: jest.fn() };
    }) as typeof AppState.addEventListener;

    try {
      // Domingo 27 dic 2026, 23:59:50 en Guayaquil (UTC-5) → semana del 21 al 27 de diciembre.
      jest.setSystemTime(new Date('2026-12-28T04:59:50.000Z'));
      configurarApi((desde) => ({ dias: semanaVacia(desde) }));

      await renderSemana();
      await screen.findByTestId('dia-2026-12-27');
      expect(screen.getByTestId('rango-semana')).toHaveTextContent('21 al 27 de diciembre');

      // Cruza medianoche a lunes 28 dic 00:00:20 en Guayaquil y la app vuelve al primer plano.
      jest.setSystemTime(new Date('2026-12-28T05:00:20.000Z'));
      await act(async () => {
        for (const oyente of oyentes) oyente('background');
        for (const oyente of oyentes) oyente('active');
      });

      await waitFor(() =>
        expect(screen.getByTestId('rango-semana')).toHaveTextContent(
          '28 de diciembre al 3 de enero',
        ),
      );
      await screen.findByTestId('dia-2026-12-28');
    } finally {
      AppState.addEventListener = originalAddEventListener;
    }
  });

  it('sin conexión, una semana no cacheada muestra estado sin conexión y nunca datos de la actual', async () => {
    configurarApi((desde) => ({
      dias: semanaVacia(desde, {
        '2026-12-21': { totalCitas: 2, ingresos: '40.00' },
      }),
      ingresos: '40.00',
    }));

    await renderSemana();
    await screen.findByTestId('dia-2026-12-21');

    await act(async () => {
      onlineManager.setOnline(false);
    });

    await fireEvent.press(screen.getByTestId('semana-siguiente'));
    expect(await screen.findByTestId('semana-sin-conexion')).toBeTruthy();
    expect(screen.queryByTestId('dia-2026-12-21')).toBeNull();
  });

  it('al cambiar de semana las cifras arrancan limpias (no cuentan desde los valores de la semana anterior)', async () => {
    configurarApi((desde) =>
      desde === '2026-12-21'
        ? {
            dias: semanaVacia(desde, {
              '2026-12-21': {
                totalCitas: 3,
                completadas: 3,
                ingresos: '150.00',
                citas: [
                  crearCita('a1', '2026-12-21', '10:00', '11:00', 'COMPLETADA'),
                  crearCita('a2', '2026-12-21', '11:00', '12:00', 'COMPLETADA'),
                  crearCita('a3', '2026-12-21', '12:00', '13:00', 'COMPLETADA'),
                ],
              },
            }),
            ingresos: '150.00',
          }
        : { dias: semanaVacia(desde), ingresos: '0.00' },
    );

    await renderSemana();
    await screen.findByTestId('dia-2026-12-21');
    await waitFor(
      () => expect(screen.getByTestId('cifra-ascendente')).toHaveTextContent('$150.00'),
      { timeout: 1500 },
    );

    // Con animación activa, al cambiar a la semana siguiente ($0.00) remonta limpio en $0.00
    // (sin contar hacia abajo desde $150.00).
    await fireEvent.press(screen.getByTestId('semana-siguiente'));
    await screen.findByTestId('dia-2026-12-28');
    expect(screen.getByTestId('cifra-ascendente')).toHaveTextContent('$0.00');
    // Verifica que no usa opacidad para atenuar (lo pasado usa color de texto).
    const estiloFila = StyleSheet.flatten(
      capaVisual(screen.getByTestId('dia-2026-12-28')).props.style,
    );
    expect(estiloFila.opacity).toBeUndefined();
  });

  it('usa los horarios habituales para detectar bloqueos que cubren la jornada y oculta ocupación si es null', async () => {
    const horariosLaborables: HorarioAtencion[] = [
      {
        barberoId: null,
        diaSemana: 4,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: 'bar-1',
        diaSemana: 4,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: null,
        diaSemana: 5,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: 'bar-1',
        diaSemana: 5,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
    ];
    const bloqueoJornadaExacta: Bloqueo = {
      id: 'b-jue',
      barberoId: 'bar-1',
      iniciaEn: iso('2026-12-24', '09:00'),
      terminaEn: iso('2026-12-24', '20:00'),
      motivo: 'Capacitación',
      estado: 'APROBADO',
    };
    const vacacionesDesde0830: Bloqueo = {
      id: 'b-vie',
      barberoId: 'bar-1',
      iniciaEn: iso('2026-12-25', '08:30'),
      terminaEn: iso('2026-12-28', '00:00'),
      motivo: 'Vacaciones',
      estado: 'APROBADO',
    };

    // Todos los días sin jornada ni citas → resumen.ocupacion es null (la línea no se muestra).
    configurarApi(
      (desde) => ({
        dias: semanaVacia(desde, {
          '2026-12-21': { jornada: null, huecos: [] },
          '2026-12-22': { jornada: null, huecos: [] },
          '2026-12-23': { jornada: null, huecos: [] },
          '2026-12-24': { jornada: null, huecos: [], bloqueos: [bloqueoJornadaExacta] },
          '2026-12-25': { jornada: null, huecos: [], bloqueos: [vacacionesDesde0830] },
          '2026-12-26': { jornada: null, huecos: [] },
          '2026-12-27': { jornada: null, huecos: [] },
        }),
      }),
      horariosLaborables,
    );

    await renderSemana();
    await screen.findByText('Bloqueado · Capacitación');
    expect(screen.getByText('Bloqueado · Vacaciones')).toBeTruthy();
    expect(screen.queryByTestId('resumen-ocupacion')).toBeNull();
  });

  it('si falla la carga de horarios no bloquea Semana ni muestra error y mantiene la regla de 24 h', async () => {
    const cierre24h: Bloqueo = {
      id: 'b-24h',
      barberoId: null,
      iniciaEn: iso('2026-12-25', '00:00'),
      terminaEn: iso('2026-12-26', '00:00'),
      motivo: 'Navidad',
      estado: 'APROBADO',
    };
    configurarApi(
      (desde) => ({
        dias: semanaVacia(desde, {
          '2026-12-25': { jornada: null, huecos: [], bloqueos: [cierre24h] },
        }),
      }),
      'error',
    );

    await renderSemana();
    await screen.findByText('Toda la barbería · Navidad');
    expect(screen.queryByTestId('error-semana')).toBeNull();
  });
});
