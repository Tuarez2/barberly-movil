// T10.139 (E4D.AE, D-113): Mi disponibilidad y Editar mi día Premium.
// Cubre: total neto semanal («59 h · 6 días») igual que la API (cruce + pausa general y propia sin
// doble descuento), eje semanal, FranjaDia de 8 y 16 px, «Hoy» según zonaHoraria y cruce de
// medianoche, barbería cerrada o día fuera del general en Mi disponibilidad (ajuste 2), día editado
// fuera del general (ajuste 1), HojaSelectorHora filtrada y ajuste de pausa, HojaConfirmar para
// otros días fuera de horario, FUERA_DE_HORARIO por índice y estados sin conexión.
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import {
  ajustarPausaTrasCambioJornada,
  detectarAjustesOtrosDias,
  ejeHorarioSemanal,
  formatearHorasNetas,
  horasEntradaValidas,
  horasFinPausaValidas,
  horasInicioPausaValidas,
  horasSalidaValidas,
  jornadaEfectivaDia,
  mensajeFueraDeHorario,
  resumenSemanalHorario,
  tramosEdicionDia,
  tramosHorarioDia,
} from '@/agenda/horarios';
import { claveBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import type { Bloqueo, DiaHorario, HorarioAtencion } from '@/api/contrato';
import { claveBloqueos } from '@/agenda/bloqueos';
import { claveHorarios } from '@/api/horarios';
import { textos } from '@/textos';

import Disponibilidad from '../app/(barbero)/agenda/disponibilidad';
import EditarMiDia from '../app/(barbero)/agenda/disponibilidad/[dia]';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const ZONA_GUAYAQUIL = 'America/Guayaquil';
// Miércoles 23 dic 2026, 23:50 Guayaquil (jueves 24 dic 04:50 UTC).
const AHORA_MIE_23_50 = new Date('2026-12-24T04:50:00.000Z');

const mockEmpujar = jest.fn();
const mockAtras = jest.fn();
const mockReemplazar = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeEditar = true;
let clienteActivo: QueryClient | null = null;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockAtras,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    activa: {
      id: 'm1',
      rol: 'BARBERO',
      barberoId: BARBERO_ID,
      puedeEditarHorario: mockPuedeEditar,
      barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
    },
    puedeEditarHorario: mockPuedeEditar,
  }),
}));

function filaHorario(
  barberoId: string | null,
  diaSemana: number,
  horaApertura: string,
  horaCierre: string,
  inicioPausa: string | null = null,
  finPausa: string | null = null,
): HorarioAtencion {
  return { barberoId, diaSemana, horaApertura, horaCierre, inicioPausa, finPausa };
}

// Semana de la maqueta: 59 h · 6 días (L-J 09-20 pausa 13-14 = 40 h; V 10-21 pausa 13-14 = 10 h; S 09-18 = 9 h; D libre).
const HORARIOS_MAQUETA: HorarioAtencion[] = [
  filaHorario(null, 1, '09:00', '21:00'),
  filaHorario(null, 2, '09:00', '21:00'),
  filaHorario(null, 3, '09:00', '21:00'),
  filaHorario(null, 4, '09:00', '21:00'),
  filaHorario(null, 5, '09:00', '21:00'),
  filaHorario(null, 6, '09:00', '20:00'),
  filaHorario(BARBERO_ID, 1, '09:00', '20:00', '13:00', '14:00'),
  filaHorario(BARBERO_ID, 2, '09:00', '20:00', '13:00', '14:00'),
  filaHorario(BARBERO_ID, 3, '09:00', '20:00', '13:00', '14:00'),
  filaHorario(BARBERO_ID, 4, '09:00', '20:00', '13:00', '14:00'),
  filaHorario(BARBERO_ID, 5, '10:00', '21:00', '13:00', '14:00'),
  filaHorario(BARBERO_ID, 6, '09:00', '18:00'),
];

type Respuesta = { status: number; cuerpo?: unknown };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

function configurarApi(
  horarios: HorarioAtencion[],
  opciones: {
    zona?: string;
    bloqueos?: Bloqueo[];
    alGuardar?: (cuerpo: { barberoId: string; horarios: DiaHorario[] }) => Respuesta;
  } = {},
) {
  const zona = opciones.zona ?? ZONA_GUAYAQUIL;
  const bloqueos = opciones.bloqueos ?? [];
  fetchSimulado.mockImplementation(async (url, init) => {
    const metodo = init?.method ?? 'GET';
    const pathname = new URL(url).pathname;
    if (/^\/api\/v1\/barberias\/[^/]+$/.test(pathname)) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: { id: BARBERIA_ID, zonaHoraria: zona } }),
      } as unknown as Response;
    }
    if (pathname.endsWith('/bloqueos')) {
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            datos: bloqueos,
            meta: { pagina: 1, limite: 50, total: bloqueos.length },
          }),
      } as unknown as Response;
    }
    if (metodo === 'PUT' && pathname.endsWith('/horarios')) {
      const cuerpo = JSON.parse(String(init?.body)) as {
        barberoId: string;
        horarios: DiaHorario[];
      };
      const resp = opciones.alGuardar?.(cuerpo) ?? {
        status: 200,
        cuerpo: { datos: { horarios: [], citasAfectadas: [] } },
      };
      return {
        ok: resp.status < 400,
        status: resp.status,
        json: () => Promise.resolve(resp.cuerpo),
      } as unknown as Response;
    }
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos: horarios }),
    } as unknown as Response;
  });
}

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === metodo);
}

async function renderizar(elemento: React.ReactElement, cliente = crearClienteConsultas()) {
  clienteActivo = cliente;
  return renderConConsultas(elemento, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
  mockPuedeEditar = true;
  clienteActivo = null;
  onlineManager.setOnline(true);
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  jest.useFakeTimers({
    now: AHORA_MIE_23_50,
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
    ],
  });
});

afterEach(async () => {
  await cleanup();
  clienteActivo?.clear();
  clienteActivo = null;
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe('Lógica pura de Mi disponibilidad y Editar mi día (D-113, T10.139)', () => {
  it('calcula 59 h · 6 días y resta pausa general y propia sin contar solapes dos veces', () => {
    const generales = HORARIOS_MAQUETA.filter((f) => f.barberoId === null);
    const propios = HORARIOS_MAQUETA.filter((f) => f.barberoId === BARBERO_ID);
    const resumen = resumenSemanalHorario(generales, propios);
    expect(resumen).toEqual({ minutosNetos: 59 * 60, diasLaborables: 6 });
    expect(formatearHorasNetas(resumen.minutosNetos)).toBe('59 h');

    // Pausas solapadas: general 13:00-14:00, propia 13:30-14:30 -> unión 13:00-14:30 (1 h 30 min),
    // sobre cruce 09:00-18:00 = 7 h 30 min netos.
    const solapadas = jornadaEfectivaDia(
      {
        diaSemana: 1,
        horaApertura: '09:00',
        horaCierre: '18:00',
        inicioPausa: '13:30',
        finPausa: '14:30',
      },
      {
        diaSemana: 1,
        horaApertura: '09:00',
        horaCierre: '18:00',
        inicioPausa: '13:00',
        finPausa: '14:00',
      },
    );
    expect(solapadas.minutosNetos).toBe(7 * 60 + 30);
    expect(formatearHorasNetas(solapadas.minutosNetos)).toBe('7 h 30 min');

    // Solo pausa general (barbero sin pausa propia): igual descuenta la pausa general y se refleja en FranjaDia.
    const soloGeneral = jornadaEfectivaDia(
      {
        diaSemana: 2,
        horaApertura: '09:00',
        horaCierre: '18:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        diaSemana: 2,
        horaApertura: '09:00',
        horaCierre: '18:00',
        inicioPausa: '13:00',
        finPausa: '14:00',
      },
    );
    expect(soloGeneral.minutosNetos).toBe(8 * 60);
    expect(
      tramosHorarioDia(
        {
          diaSemana: 2,
          horaApertura: '09:00',
          horaCierre: '18:00',
          inicioPausa: null,
          finPausa: null,
        },
        {
          diaSemana: 2,
          horaApertura: '09:00',
          horaCierre: '18:00',
          inicioPausa: '13:00',
          finPausa: '14:00',
        },
      ),
    ).toEqual([
      { inicio: 9 * 60, fin: 13 * 60, tipo: 'horario' },
      { inicio: 14 * 60, fin: 18 * 60, tipo: 'horario' },
    ]);
  });

  it('ejeHorarioSemanal sale del general y cae a propio o 09:00–20:00 si no hay general', () => {
    const generales = HORARIOS_MAQUETA.filter((f) => f.barberoId === null);
    const propios = HORARIOS_MAQUETA.filter((f) => f.barberoId === BARBERO_ID);
    expect(ejeHorarioSemanal(generales, propios)).toEqual({ inicio: 9 * 60, fin: 21 * 60 });
    expect(ejeHorarioSemanal([], propios)).toEqual({ inicio: 9 * 60, fin: 21 * 60 });
    expect(ejeHorarioSemanal([], [])).toEqual({ inicio: 9 * 60, fin: 20 * 60 });
  });

  it('generadores de horas válidas, ajuste de pausa, tramos en vivo y detección de otros días fuera', () => {
    const general: DiaHorario = {
      diaSemana: 3,
      horaApertura: '09:00',
      horaCierre: '21:00',
      inicioPausa: null,
      finPausa: null,
    };
    const entradas = horasEntradaValidas(general);
    expect(entradas[0]).toBe('09:00');
    expect(entradas.at(-1)).toBe('20:45');
    expect(horasSalidaValidas(general, '09:00')[0]).toBe('09:15');
    expect(horasSalidaValidas(general, '09:00').at(-1)).toBe('21:00');
    expect(horasInicioPausaValidas('09:00', '18:00')[0]).toBe('09:00');
    expect(horasFinPausaValidas('09:00', '18:00', '13:00')[0]).toBe('13:15');

    // Acortar salida a 12:00 deja pausa 13:00-14:00 fuera -> se apaga conPausa.
    expect(ajustarPausaTrasCambioJornada('09:00', '12:00', true, '13:00', '14:00').conPausa).toBe(
      false,
    );
    // Acortar salida a 13:30 recorta pausa 13:00-14:00 a 13:00-13:30.
    expect(ajustarPausaTrasCambioJornada('09:00', '13:30', true, '13:00', '14:00')).toEqual({
      conPausa: true,
      inicioPausa: '13:00',
      finPausa: '13:30',
    });

    const tramos = tramosEdicionDia({
      abierto: true,
      horaApertura: '09:00',
      horaCierre: '20:00',
      conPausa: true,
      inicioPausa: '13:00',
      finPausa: '14:00',
      general,
    });
    expect(tramos).toEqual([
      { inicio: 13 * 60, fin: 14 * 60, tipo: 'noDisponible' },
      { inicio: 9 * 60, fin: 13 * 60, tipo: 'horario' },
      { inicio: 14 * 60, fin: 20 * 60, tipo: 'horario' },
    ]);

    const ajustes = detectarAjustesOtrosDias(
      [
        {
          diaSemana: 3,
          horaApertura: '09:00',
          horaCierre: '20:00',
          inicioPausa: null,
          finPausa: null,
        },
        {
          diaSemana: 5,
          horaApertura: '08:00',
          horaCierre: '13:30',
          inicioPausa: '13:00',
          finPausa: '13:30',
        },
        {
          diaSemana: 6,
          horaApertura: '08:00',
          horaCierre: '18:00',
          inicioPausa: '13:00',
          finPausa: '14:00',
        },
        {
          diaSemana: 0,
          horaApertura: '09:00',
          horaCierre: '15:00',
          inicioPausa: null,
          finPausa: null,
        },
      ],
      [
        general,
        {
          diaSemana: 5,
          horaApertura: '09:00',
          horaCierre: '13:00',
          inicioPausa: null,
          finPausa: null,
        },
        {
          diaSemana: 6,
          horaApertura: '09:00',
          horaCierre: '20:00',
          inicioPausa: null,
          finPausa: null,
        },
      ],
      3,
    );
    expect(ajustes.map((a) => [a.dia.slug, a.motivo, a.ajustado])).toEqual([
      [
        'viernes',
        'recortadoSinPausa',
        {
          diaSemana: 5,
          horaApertura: '09:00',
          horaCierre: '13:00',
          inicioPausa: null,
          finPausa: null,
        },
      ],
      [
        'sabado',
        'recortado',
        {
          diaSemana: 6,
          horaApertura: '09:00',
          horaCierre: '18:00',
          inicioPausa: '13:00',
          finPausa: '14:00',
        },
      ],
      ['domingo', 'barberiaCerrada', null],
    ]);

    const errorApi = new ErrorApi('FUERA_DE_HORARIO', 422, 'fuera', [
      { campo: 'horarios.1', mensaje: 'fuera' },
    ]);
    expect(
      mensajeFueraDeHorario(errorApi, [
        {
          diaSemana: 3,
          horaApertura: '09:00',
          horaCierre: '20:00',
          inicioPausa: null,
          finPausa: null,
        },
        {
          diaSemana: 5,
          horaApertura: '08:00',
          horaCierre: '20:00',
          inicioPausa: null,
          finPausa: null,
        },
      ]),
    ).toBe('Tu horario del viernes queda fuera del horario de la barbería.');
  });
});

describe('Mi disponibilidad Premium (pantalla, T10.139)', () => {
  it('muestra «59 h · 6 días», franjas, «Hoy» según zonaHoraria y lo actualiza al cruzar medianoche', async () => {
    const oyentes: ((estado: AppStateStatus) => void)[] = [];
    const originalAdd = AppState.addEventListener;
    AppState.addEventListener = ((_evento: 'change', oyente: (estado: AppStateStatus) => void) => {
      oyentes.push(oyente);
      return { remove: () => undefined };
    }) as typeof AppState.addEventListener;

    try {
      configurarApi(HORARIOS_MAQUETA);
      await renderizar(<Disponibilidad />);

      expect(await screen.findByTestId('total-horario-semanal')).toHaveTextContent('59 h · 6 días');
      // 23:50 Guayaquil del miércoles (ya es jueves 04:50 UTC) -> «Hoy» debe ir en Miércoles.
      expect(
        within(screen.getByTestId('dia-horario-miercoles')).getByTestId(
          'etiqueta-hoy-disponibilidad',
        ),
      ).toHaveTextContent('Hoy');
      expect(
        screen.getByTestId('franja-disponibilidad-lunes', { includeHiddenElements: true }),
      ).toBeTruthy();

      // Cruza medianoche en Guayaquil (jueves 24 dic 00:05 = 05:05 UTC) y vuelve al frente.
      jest.setSystemTime(new Date('2026-12-24T05:05:00.000Z'));
      await act(async () => {
        for (const oyente of oyentes) oyente('background');
        for (const oyente of oyentes) oyente('active');
      });

      await waitFor(() =>
        expect(
          within(screen.getByTestId('dia-horario-jueves')).getByTestId(
            'etiqueta-hoy-disponibilidad',
          ),
        ).toHaveTextContent('Hoy'),
      );
      expect(
        within(screen.getByTestId('dia-horario-miercoles')).queryByTestId(
          'etiqueta-hoy-disponibilidad',
        ),
      ).toBeNull();
    } finally {
      AppState.addEventListener = originalAdd;
    }
  });

  it('Ajuste 2: muestra aviso sin franja si la barbería cerró un día del barbero, y aviso con horas si queda fuera del general; ambos abren Editar mi día', async () => {
    const horariosDesfasados: HorarioAtencion[] = [
      // Barbería abre solo lunes 09:00-20:00 (domingo cerrada).
      filaHorario(null, 1, '09:00', '20:00'),
      // Barbero tiene lunes 08:00-20:00 (fuera del general) y domingo 09:00-15:00 (barbería cerrada).
      filaHorario(BARBERO_ID, 1, '08:00', '20:00', '13:00', '14:00'),
      filaHorario(BARBERO_ID, 0, '09:00', '15:00'),
    ];
    configurarApi(horariosDesfasados);
    await renderizar(<Disponibilidad />);

    // Total semanal: lunes cruce 09:00-20:00 menos 1 h pausa = 10 h; domingo = 0 h -> «10 h · 1 día».
    expect(await screen.findByTestId('total-horario-semanal')).toHaveTextContent('10 h · 1 día');

    // Domingo (barbería cerrada pero barbero tenía horario): «La barbería no abre este día», sin franja y tocable.
    const filaDomingo = screen.getByTestId('dia-horario-domingo');
    expect(within(filaDomingo).getByTestId('aviso-dia-domingo')).toHaveTextContent(
      'La barbería no abre este día',
    );
    expect(
      screen.queryByTestId('franja-disponibilidad-domingo', { includeHiddenElements: true }),
    ).toBeNull();
    await fireEvent.press(filaDomingo);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/disponibilidad/[dia]',
      params: { dia: 'domingo' },
    });

    // Lunes (fuera del general): muestra sus horas 08:00 – 20:00 + aviso y también abre Editar mi día.
    const filaLunes = screen.getByTestId('dia-horario-lunes');
    expect(within(filaLunes).getByText('08:00 – 20:00')).toBeTruthy();
    expect(within(filaLunes).getByTestId('aviso-dia-lunes')).toHaveTextContent(
      textos.disponibilidad.fueraDeHorario,
    );
    await fireEvent.press(filaLunes);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/disponibilidad/[dia]',
      params: { dia: 'lunes' },
    });
  });

  it('Sin conexión: sin datos muestra EstadoVacio sin esqueleto infinito; con caché deshabilita Quitar en ListaBloqueos', async () => {
    const clienteSinDatos = crearClienteConsultas();
    clienteSinDatos.setQueryData(claveBarberia(BARBERIA_ID), {
      id: BARBERIA_ID,
      zonaHoraria: ZONA_GUAYAQUIL,
    });
    await act(async () => {
      onlineManager.setOnline(false);
    });
    await renderizar(<Disponibilidad />, clienteSinDatos);

    expect(await screen.findByTestId('sin-conexion-horario')).toBeTruthy();
    expect(screen.getByTestId('sin-conexion-bloqueos')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-horario')).toBeNull();

    await cleanup();
    clienteSinDatos.clear();

    // Con datos en caché y sin conexión: Quitar queda deshabilitado.
    const bloqueoPropio: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000d7',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-24T19:00:00.000Z',
      terminaEn: '2026-12-24T20:00:00.000Z',
      motivo: 'Médico',
      estado: 'APROBADO',
    };
    const clienteConCache = crearClienteConsultas();
    clienteConCache.setQueryData(claveBarberia(BARBERIA_ID), {
      id: BARBERIA_ID,
      zonaHoraria: ZONA_GUAYAQUIL,
    });
    clienteConCache.setQueryData(claveHorarios(BARBERIA_ID), HORARIOS_MAQUETA);
    clienteConCache.setQueryData(
      [...claveBloqueos(BARBERIA_ID), BARBERO_ID, '2026-12-23'],
      [bloqueoPropio],
    );
    await renderizar(<Disponibilidad />, clienteConCache);

    expect(await screen.findByTestId('lista-horario-semanal')).toBeTruthy();
    expect(screen.getByTestId(`quitar-${bloqueoPropio.id}`).props.accessibilityState).toMatchObject(
      { disabled: true },
    );
  });
});

describe('Editar mi día Premium (pantalla, T10.139)', () => {
  it('Ajuste 1: día editado fuera del general conserva sus horas, avisa, deshabilita guardar y la hoja abre en la primera hora válida', async () => {
    mockParametros = { dia: 'miercoles' };
    configurarApi([
      filaHorario(null, 3, '09:00', '20:00'),
      filaHorario(BARBERO_ID, 3, '08:00', '21:00', '13:00', '14:00'),
    ]);

    await renderizar(<EditarMiDia />);
    await screen.findByTestId('pantalla-editar-dia');

    // Conserva los valores guardados 08:00 y 21:00 sin recortarlos solos.
    expect(screen.getByTestId('valor-horaApertura')).toHaveTextContent('08:00');
    expect(screen.getByTestId('valor-horaCierre')).toHaveTextContent('21:00');
    expect(screen.getByTestId('aviso-dia-fuera-horario')).toHaveTextContent(
      'Tu horario de este día queda fuera del de la barbería (09:00 a 20:00). Ajústalo para guardar.',
    );
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Abrir Entrada: 08 no existe; abre en la primera hora válida (09:00).
    await fireEvent.press(screen.getByTestId('campo-horaApertura'));
    expect(await screen.findByTestId('hoja-selector-hora')).toBeTruthy();
    expect(screen.queryByTestId('hora-base-08')).toBeNull();
    expect(screen.getByTestId('boton-confirmar-hora')).toHaveTextContent('Usar 09:00');
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    // Sigue fuera por Salida 21:00 -> ajusta Salida a 20:00 y se habilita guardar.
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('campo-horaCierre'));
    expect(screen.queryByTestId('hora-base-21')).toBeNull();
    await fireEvent.press(screen.getByTestId('hora-base-20'));
    await fireEvent.press(screen.getByTestId('minuto-00'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    expect(screen.queryByTestId('aviso-dia-fuera-horario')).toBeNull();
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  it('Barbería cerrada: no deja encender el interruptor; si ya estaba encendido solo permite apagarlo para guardar', async () => {
    // Caso 1: domingo apagado y barbería cerrada -> interruptor deshabilitado.
    mockParametros = { dia: 'domingo' };
    configurarApi(HORARIOS_MAQUETA);
    await renderizar(<EditarMiDia />);
    await screen.findByTestId('pantalla-editar-dia');

    expect(screen.getByTestId('interruptor-trabaja').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByText(textos.editarMiDia.barberiaCerradaNoActivar)).toBeTruthy();

    await cleanup();
    clienteActivo?.clear();

    // Caso 2: barbero ya tenía domingo encendido, barbería ahora cerrada -> solo puede apagarlo.
    configurarApi([...HORARIOS_MAQUETA, filaHorario(BARBERO_ID, 0, '09:00', '15:00')]);
    await renderizar(<EditarMiDia />);
    await screen.findByTestId('pantalla-editar-dia');

    expect(screen.getByTestId('aviso-barberia-cerrada-apagar')).toBeTruthy();
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('interruptor-trabaja'));
    expect(screen.queryByTestId('aviso-barberia-cerrada-apagar')).toBeNull();
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: false,
    });
    expect(screen.getByTestId('interruptor-trabaja').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Otros días fuera de horario: abre HojaConfirmar sin llamar a la API, cancelar no guarda y confirmar envía todos ajustados', async () => {
    mockParametros = { dia: 'miercoles' };
    const enviados: { barberoId: string; horarios: DiaHorario[] }[] = [];
    configurarApi(
      [
        filaHorario(null, 3, '09:00', '21:00'),
        filaHorario(null, 5, '09:00', '13:00'),
        filaHorario(null, 6, '09:00', '20:00'),
        filaHorario(BARBERO_ID, 3, '09:00', '20:00', '13:00', '14:00'),
        // Viernes fuera con pausa que ya no cabe -> recortado sin pausa 09:00 – 13:00.
        filaHorario(BARBERO_ID, 5, '08:00', '14:00', '13:00', '14:00'),
        // Sábado fuera con pausa intacta -> recortado 09:00 – 18:00.
        filaHorario(BARBERO_ID, 6, '08:00', '18:00', '13:00', '14:00'),
        // Domingo con barbería cerrada -> No trabajas.
        filaHorario(BARBERO_ID, 0, '09:00', '15:00'),
      ],
      {
        alGuardar: (cuerpo) => {
          enviados.push(cuerpo);
          return {
            status: 200,
            cuerpo: { datos: { horarios: cuerpo.horarios, citasAfectadas: [] } },
          };
        },
      },
    );

    await renderizar(<EditarMiDia />);
    await screen.findByTestId('pantalla-editar-dia');

    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));
    expect(llamadas('PUT')).toHaveLength(0);

    const lista = await screen.findByTestId('hoja-ajustar-otros-dias-lista');
    expect(within(lista).getByText('Viernes: 09:00 – 13:00 (sin pausa)')).toBeTruthy();
    expect(within(lista).getByText('Sábado: 09:00 – 18:00')).toBeTruthy();
    expect(within(lista).getByText('Domingo: No trabajas')).toBeTruthy();

    // Cancelar no guarda nada.
    await fireEvent.press(screen.getByTestId('hoja-ajustar-otros-dias-cancelar'));
    expect(llamadas('PUT')).toHaveLength(0);

    // Volver a guardar y confirmar -> envía todo ajustado en el mismo PUT.
    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));
    await fireEvent.press(await screen.findByTestId('hoja-ajustar-otros-dias-confirmar'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.horarios).toEqual([
      {
        diaSemana: 3,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: '13:00',
        finPausa: '14:00',
      },
      {
        diaSemana: 5,
        horaApertura: '09:00',
        horaCierre: '13:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        diaSemana: 6,
        horaApertura: '09:00',
        horaCierre: '18:00',
        inicioPausa: '13:00',
        finPausa: '14:00',
      },
    ]);
  });

  it('422 FUERA_DE_HORARIO del servidor con índice en detalles nombra el día concreto y sin conexión bloquea guardar', async () => {
    mockParametros = { dia: 'miercoles' };
    configurarApi(
      [
        filaHorario(null, 3, '09:00', '21:00'),
        filaHorario(null, 5, '09:00', '21:00'),
        filaHorario(BARBERO_ID, 3, '09:00', '20:00'),
        filaHorario(BARBERO_ID, 5, '10:00', '21:00'),
      ],
      {
        alGuardar: () => ({
          status: 422,
          cuerpo: {
            error: {
              codigo: 'FUERA_DE_HORARIO',
              mensaje: 'fuera',
              detalles: [
                { campo: 'horarios.1', mensaje: 'Queda fuera del horario de la barbería' },
              ],
            },
          },
        }),
      },
    );

    await renderizar(<EditarMiDia />);
    await screen.findByTestId('pantalla-editar-dia');
    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));

    expect(await screen.findByTestId('error-guardar-horario')).toHaveTextContent(
      'Tu horario del viernes queda fuera del horario de la barbería.',
    );

    // Sin conexión con formulario ya cargado: deshabilita guardar.
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(screen.getByTestId('boton-guardar-horario').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Sin conexión y sin datos en caché muestra sin-conexion-editar-dia en vez de esqueleto infinito', async () => {
    mockParametros = { dia: 'miercoles' };
    await act(async () => {
      onlineManager.setOnline(false);
    });
    await renderizar(<EditarMiDia />);

    expect(await screen.findByTestId('sin-conexion-editar-dia')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-editar-dia')).toBeNull();
  });
});
