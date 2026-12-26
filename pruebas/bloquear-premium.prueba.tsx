// T10.137 (E4D.AE, D-113): Bloquear horario Premium por horas y día completo / «Lo que queda de hoy».
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { horaDeMinutos } from '@/agenda/agenda';
import {
  citasActivasFuturasDia,
  citasQueCruzanRango,
  citasVecinasRango,
  estadoDiaTiraBloqueo,
  horasDesdeDisponibles,
  marcasHoraBloqueo,
  ordenarTramosBloqueo,
  tramoLoQueQuedaDeHoy,
} from '@/agenda/bloqueos';
import type { Bloqueo, CitaAgenda, DiaAgenda, HorarioAtencion } from '@/api/contrato';
import { colores } from '@/tema';
import { textos } from '@/textos';
import { sumarDias } from '@/utilidades/fechas';

import Bloquear from '../app/(barbero)/agenda/bloquear';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const ZONA = 'America/Guayaquil';
// Lunes 30 nov 2026, 14:02 en Guayaquil (UTC-5 = 19:02 UTC).
const AHORA_14_02 = new Date('2026-11-30T19:02:00.000Z');

const mockAtras = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeEditarHorario = true;
let clienteActivo: QueryClient | null = null;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: jest.fn(),
    back: mockAtras,
    replace: jest.fn(),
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
      barberoId: BARBERO_ID,
      barberia: { id: BARBERIA_ID },
      puedeEditarHorario: mockPuedeEditarHorario,
    },
    puedeEditarHorario: mockPuedeEditarHorario,
  }),
}));

type Respuesta = { status: number; cuerpo?: unknown };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

function citaDePrueba(
  id: string,
  iniciaEn: string,
  terminaEn: string,
  cambios: Partial<CitaAgenda> = {},
): CitaAgenda {
  return {
    id,
    estado: 'CONFIRMADA',
    iniciaEn,
    terminaEn,
    pendienteDeCierre: false,
    cliente: { nombre: 'Mateo Silva', telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
    ...cambios,
  };
}

function diaBase(fecha: string, cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [],
    jornada: { inicio: '09:00', fin: '20:00' },
    ...cambios,
  };
}

function crearDiasRango(
  desde: string,
  hasta: string,
  porFecha?: (fecha: string) => Partial<DiaAgenda>,
): DiaAgenda[] {
  const lista: DiaAgenda[] = [];
  let cursor = desde;
  while (cursor <= hasta && lista.length < 32) {
    lista.push(diaBase(cursor, porFecha?.(cursor)));
    cursor = sumarDias(cursor, 1);
  }
  return lista;
}

const BLOQUEO_CREADO: Bloqueo = {
  id: '00000000-0000-4000-8000-0000000000f1',
  barberoId: BARBERO_ID,
  iniciaEn: '2026-11-30T19:15:00.000Z',
  terminaEn: '2026-12-01T01:00:00.000Z',
  motivo: null,
  estado: 'APROBADO',
};

function configurarApi(
  responder: (url: URL, metodo: string) => Respuesta | Promise<Response> | null,
) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const analizada = new URL(url);
    const metodo = init?.method ?? 'GET';
    const propia = responder(analizada, metodo);
    if (propia && 'then' in propia) return propia;
    const desde = analizada.searchParams.get('desde') ?? '2026-11-30';
    const hasta = analizada.searchParams.get('hasta') ?? desde;
    const resultado: Respuesta =
      propia ??
      (analizada.pathname.endsWith(`/barberias/${BARBERIA_ID}`)
        ? { status: 200, cuerpo: { datos: { id: BARBERIA_ID, zonaHoraria: ZONA } } }
        : analizada.pathname.endsWith('/horarios')
          ? { status: 200, cuerpo: { datos: [] } }
          : analizada.pathname.endsWith('/agenda')
            ? {
                status: 200,
                cuerpo: { datos: { desde, hasta, dias: crearDiasRango(desde, hasta) } },
              }
            : analizada.pathname.endsWith('/bloqueos') && metodo === 'GET'
              ? { status: 200, cuerpo: { datos: [], meta: { pagina: 1, limite: 50, total: 0 } } }
              : { status: 404, cuerpo: { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } } });
    return {
      ok: resultado.status < 400,
      status: resultado.status,
      json: () => Promise.resolve(resultado.cuerpo),
    } as unknown as Response;
  });
}

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === metodo);
}

function ultimoPost(): Record<string, string> {
  const posts = llamadas('POST');
  const ultima = posts.at(-1);
  return JSON.parse(String(ultima?.[1]?.body)) as Record<string, string>;
}

async function renderizar(cliente = crearClienteConsultas()) {
  clienteActivo = cliente;
  return renderConConsultas(<Bloquear />, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
  mockPuedeEditarHorario = true;
  clienteActivo = null;
  onlineManager.setOnline(true);
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  jest.useFakeTimers({
    now: AHORA_14_02,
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

describe('Lógica pura de Bloquear Premium (D-113, T10.137)', () => {
  it('horasDesdeDisponibles filtra horas pasadas para hoy y conserva toda la jornada en días futuros', () => {
    const jornada = { inicio: '09:00', fin: '20:00' };
    const hoy = horasDesdeDisponibles(jornada, '2026-11-30', '2026-11-30', AHORA_14_02, ZONA);
    expect(hoy[0]).toBe('14:15');
    expect(hoy.includes('14:00')).toBe(false);
    expect(hoy.at(-1)).toBe('19:45');

    const manana = horasDesdeDisponibles(jornada, '2026-12-01', '2026-11-30', AHORA_14_02, ZONA);
    expect(manana[0]).toBe('09:00');
  });

  it('tramoLoQueQuedaDeHoy respeta cita activa en curso y devuelve null si no queda jornada', () => {
    const jornada = { inicio: '09:00', fin: '20:00' };
    // Sin cita en curso a las 14:02 -> 14:15 a 20:00.
    expect(
      tramoLoQueQuedaDeHoy({
        jornada,
        citas: [],
        hoy: '2026-11-30',
        ahora: AHORA_14_02,
        zona: ZONA,
      }),
    ).toEqual({ desde: '14:15', hasta: '20:00' });

    // Cita en curso 14:00 a 14:30 (19:00 a 19:30 UTC) -> arranca en 14:30.
    const citaEnCurso = citaDePrueba(
      'c-curso',
      '2026-11-30T19:00:00.000Z',
      '2026-11-30T19:30:00.000Z',
    );
    expect(
      tramoLoQueQuedaDeHoy({
        jornada,
        citas: [citaEnCurso],
        hoy: '2026-11-30',
        ahora: AHORA_14_02,
        zona: ZONA,
      }),
    ).toEqual({ desde: '14:30', hasta: '20:00' });

    // Cita en curso que termina 14:25 (no múltiplo de 15) -> primer cuarto de hora 14:30.
    const citaImpar = citaDePrueba(
      'c-impar',
      '2026-11-30T19:00:00.000Z',
      '2026-11-30T19:25:00.000Z',
    );
    expect(
      tramoLoQueQuedaDeHoy({
        jornada,
        citas: [citaImpar],
        hoy: '2026-11-30',
        ahora: AHORA_14_02,
        zona: ZONA,
      }),
    ).toEqual({ desde: '14:30', hasta: '20:00' });

    // Cita en curso que cubre hasta el cierre (20:00 = 01:00Z del día siguiente) -> null.
    const citaHastaCierre = citaDePrueba(
      'c-cierre',
      '2026-11-30T19:00:00.000Z',
      '2026-12-01T01:00:00.000Z',
    );
    expect(
      tramoLoQueQuedaDeHoy({
        jornada,
        citas: [citaHastaCierre],
        hoy: '2026-11-30',
        ahora: AHORA_14_02,
        zona: ZONA,
      }),
    ).toBeNull();
  });

  it('citasQueCruzanRango usa solape exacto y difiere de citasActivasFuturasDia', () => {
    // 14:00-14:10, 15:00-15:45 y 20:00-20:30 en Guayaquil.
    const termina1410 = citaDePrueba('c1', '2026-11-30T19:00:00.000Z', '2026-11-30T19:10:00.000Z');
    const enMedio = citaDePrueba('c2', '2026-11-30T20:00:00.000Z', '2026-11-30T20:45:00.000Z');
    const trasCierre = citaDePrueba('c3', '2026-12-01T01:00:00.000Z', '2026-12-01T01:30:00.000Z');
    const todas = [termina1410, enMedio, trasCierre];

    // Nota de la tira: todas terminan después de las 14:02 -> 3.
    expect(citasActivasFuturasDia(todas, AHORA_14_02).map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    // Conflicto con [14:15, 20:00): solo c2.
    expect(
      citasQueCruzanRango(todas, '2026-11-30T19:15:00.000Z', '2026-12-01T01:00:00.000Z').map(
        (c) => c.id,
      ),
    ).toEqual(['c2']);
  });

  it('citasVecinasRango encuentra la cita anterior más cercana y la posterior más cercana', () => {
    const antes = citaDePrueba('a', '2026-11-30T19:00:00.000Z', '2026-11-30T19:45:00.000Z', {
      cliente: { nombre: 'Mateo Silva', telefono: null },
    });
    const despues = citaDePrueba('d', '2026-11-30T21:30:00.000Z', '2026-11-30T22:00:00.000Z', {
      cliente: { nombre: 'Iván Castro', telefono: null },
    });
    const vecinos = citasVecinasRango({
      citas: [antes, despues],
      fecha: '2026-11-30',
      desde: '14:45',
      hasta: '15:45',
      zona: ZONA,
    });
    expect(vecinos.antes?.hora).toBe('14:45');
    expect(vecinos.despues?.hora).toBe('16:30');
  });

  it('estadoDiaTiraBloqueo distingue cargando, disponible, cerrado y bloqueado', () => {
    const horarios: HorarioAtencion[] = [
      {
        barberoId: null,
        diaSemana: 2, // Martes 2026-12-01
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: BARBERO_ID,
        diaSemana: 2,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
    ];
    const bloqueoJornada: Bloqueo = {
      id: 'b-jornada',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-01T14:00:00.000Z', // 09:00 Guayaquil
      terminaEn: '2026-12-02T01:00:00.000Z', // 20:00 Guayaquil
      motivo: 'Curso',
      estado: 'APROBADO',
    };
    expect(
      estadoDiaTiraBloqueo({
        dia: undefined,
        ahora: AHORA_14_02,
        zona: ZONA,
        horarios,
        barberoId: BARBERO_ID,
      }).estado,
    ).toBe('cargando');
    expect(
      estadoDiaTiraBloqueo({
        dia: diaBase('2026-12-01', { jornada: null, bloqueos: [bloqueoJornada] }),
        ahora: AHORA_14_02,
        zona: ZONA,
        horarios,
        barberoId: BARBERO_ID,
      }),
    ).toEqual({ estado: 'bloqueado', cerrado: true, citasFuturas: 0 });
    expect(
      estadoDiaTiraBloqueo({
        dia: diaBase('2026-12-01', { jornada: null, bloqueos: [] }),
        ahora: AHORA_14_02,
        zona: ZONA,
        horarios,
        barberoId: BARBERO_ID,
      }),
    ).toEqual({ estado: 'cerrado', cerrado: true, citasFuturas: 0 });
  });

  it('marcasHoraBloqueo conserva marcas intermedias al menos al 18 % de ambos extremos', () => {
    expect(marcasHoraBloqueo({ inicio: 9 * 60, fin: 20 * 60 }).map(horaDeMinutos)).toEqual([
      '09:00',
      '12:00',
      '15:00',
      '18:00',
      '20:00',
    ]);
    expect(marcasHoraBloqueo({ inicio: 9 * 60 + 30, fin: 20 * 60 }).map(horaDeMinutos)).toEqual([
      '09:30',
      '13:00',
      '16:00',
      '20:00',
    ]);
    expect(marcasHoraBloqueo({ inicio: 10 * 60, fin: 20 * 60 }).map(horaDeMinutos)).toEqual([
      '10:00',
      '13:00',
      '16:00',
      '20:00',
    ]);
    expect(marcasHoraBloqueo({ inicio: 9 * 60, fin: 19 * 60 }).map(horaDeMinutos)).toEqual([
      '09:00',
      '12:00',
      '15:00',
      '19:00',
    ]);
  });

  it('ordenarTramosBloqueo coloca noDisponible debajo, bloqueoNuevo en medio y citas encima', () => {
    const ordenados = ordenarTramosBloqueo(
      [
        { inicio: 13 * 60, fin: 14 * 60, tipo: 'noDisponible' },
        { inicio: 15 * 60, fin: 16 * 60, tipo: 'cita' },
        { inicio: 10 * 60, fin: 11 * 60, tipo: 'citaPasada' },
      ],
      { inicio: 14 * 60 + 15, fin: 20 * 60, tipo: 'bloqueoNuevo' },
    );
    expect(ordenados.map((tramo) => tramo.tipo)).toEqual([
      'noDisponible',
      'bloqueoNuevo',
      'cita',
      'citaPasada',
    ]);
  });
});

describe('Bloquear horario Premium (pantalla, T10.137)', () => {
  it('Ajuste 1: «Lo que queda de hoy» con cita en curso 14:00-14:30 a las 14:02 envía desde las 14:30', async () => {
    const citaEnCurso = citaDePrueba(
      '00000000-0000-4000-8000-000000000010',
      '2026-11-30T19:00:00.000Z',
      '2026-11-30T19:30:00.000Z',
    );
    configurarApi((url, metodo) => {
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30' ? { totalCitas: 1, citas: [citaEnCurso] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));

    expect(await screen.findByText('Lo que queda de hoy')).toBeTruthy();
    expect(screen.getByText('El día ya empezó: se bloquea de 14:30 a 20:00.')).toBeTruthy();
    expect(screen.queryByTestId('aviso-citas-dia')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo')).toHaveTextContent('Bloquear');

    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    // 14:30 a 20:00 Guayaquil = 19:30 UTC a 01:00 UTC del día siguiente.
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-11-30T19:30:00.000Z',
      terminaEn: '2026-12-01T01:00:00.000Z',
    });
  });

  it('Ajuste 1 (límite): cita en curso hasta el cierre deja sin jornada restante y deshabilita guardar', async () => {
    const citaHastaCierre = citaDePrueba(
      '00000000-0000-4000-8000-000000000011',
      '2026-11-30T19:00:00.000Z',
      '2026-12-01T01:00:00.000Z',
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30' ? { totalCitas: 1, citas: [citaHastaCierre] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));

    expect(await screen.findByTestId('jornada-terminada-bloquear')).toHaveTextContent(
      textos.bloqueos.jornadaTerminada,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Ajustes 2 y 7: conflicto exacto (excluye 14:00-14:10 y post-cierre), nota usa terminaEn > ahora, «Ver citas» abre conflicto sin POST ni GET extra', async () => {
    const citaAntes = citaDePrueba(
      '00000000-0000-4000-8000-000000000021',
      '2026-11-30T19:00:00.000Z', // 14:00
      '2026-11-30T19:10:00.000Z', // 14:10 (termina > ahora 14:02, antes del inicio 14:15)
      { cliente: { nombre: 'Luis Pérez', telefono: null } },
    );
    const citaEnRango = citaDePrueba(
      '00000000-0000-4000-8000-000000000022',
      '2026-11-30T20:00:00.000Z', // 15:00
      '2026-11-30T20:45:00.000Z', // 15:45
      {
        cliente: { nombre: 'Iván Castro', telefono: null },
        servicio: { id: 's-1', nombre: 'Corte y barba' },
        marcaCliente: 'FRECUENTE',
      },
    );
    const citaTrasCierre = citaDePrueba(
      '00000000-0000-4000-8000-000000000023',
      '2026-12-01T01:00:00.000Z', // 20:00
      '2026-12-01T01:30:00.000Z', // 20:30 (después del cierre 20:00)
      { cliente: { nombre: 'Diego León', telefono: null } },
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30'
                  ? { totalCitas: 3, citas: [citaAntes, citaEnRango, citaTrasCierre] }
                  : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');

    // Tira de hoy cuenta las 3 citas con terminaEn > ahora.
    expect(screen.getByTestId('dia-2026-11-30-nota')).toHaveTextContent('3 citas');
    expect(screen.getByTestId('dia-2026-12-01-nota')).toHaveTextContent('Libre');

    await fireEvent.press(screen.getByTestId('pestana-dia'));
    // Conflicto exacto para 14:15–20:00: solo 1 cita (15:00-15:45).
    expect(await screen.findByTestId('aviso-citas-dia')).toHaveTextContent(
      'Te queda 1 cita. Resuélvela antes de bloquear.',
    );
    expect(screen.getByTestId('boton-guardar-bloqueo')).toHaveTextContent('Ver citas');

    const getsAgendaAntes = llamadas('GET').filter(([u]) =>
      new URL(u).pathname.endsWith('/agenda'),
    ).length;
    expect(getsAgendaAntes).toBe(1);

    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    // Abre VistaConflicto sin llamar POST /bloqueos ni volver a pedir GET /agenda.
    expect(await screen.findByTestId('conflicto-bloqueo')).toBeTruthy();
    expect(llamadas('POST')).toHaveLength(0);
    const getsAgendaDespues = llamadas('GET').filter(([u]) =>
      new URL(u).pathname.endsWith('/agenda'),
    ).length;
    expect(getsAgendaDespues).toBe(1);

    expect(screen.getByTestId(`cita-conflicto-${citaEnRango.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`cita-conflicto-${citaAntes.id}`)).toBeNull();
    expect(screen.queryByTestId(`cita-conflicto-${citaTrasCierre.id}`)).toBeNull();
    expect(screen.getByText('Iván C.')).toBeTruthy();
    expect(screen.getByText('Corte y barba · Frecuente')).toBeTruthy();
    expect(screen.getByText('15:00')).toBeTruthy();
    expect(screen.getByText('45 min')).toBeTruthy();
  });

  it('Ajuste 3: recalcula «Lo que queda de hoy» al enviar y al reintentar tras cancelar; «Por horas» vencido no llama a la API', async () => {
    // Parte A: «Por horas» hoy a las 14:02 ofrece solo >= 14:15 en HojaSelectorHora; si el reloj pasa a 14:20 al pulsar Bloquear, avisa sin llamar a la API.
    configurarApi((_url, metodo) =>
      metodo === 'POST' ? { status: 201, cuerpo: { datos: BLOQUEO_CREADO } } : null,
    );
    await renderizar();
    await screen.findByTestId('selector-rango');
    await waitFor(() => expect(screen.getByTestId('valor-desde')).toHaveTextContent('14:15'));

    await fireEvent.press(screen.getByTestId('campo-desde'));
    expect(screen.queryByTestId('hora-base-09')).toBeNull();
    expect(screen.queryByTestId('hora-base-13')).toBeNull();
    expect(screen.getByTestId('hora-base-14')).toBeTruthy();
    expect(screen.getByTestId('minuto-00').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('minuto-15').props.accessibilityState).toMatchObject({
      disabled: false,
      selected: true,
    });
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    // Avanza el reloj a 14:20 antes de tocar Bloquear: el aviso se muestra en BarraInferior (una sola vez).
    jest.setSystemTime(new Date('2026-11-30T19:20:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    expect(screen.getAllByTestId('error-bloqueo')).toHaveLength(1);
    expect(
      within(screen.getByTestId('barra-inferior-bloquear')).getByTestId('error-bloqueo'),
    ).toHaveTextContent(textos.bloqueos.mensajes.HORARIO_PASADO);
    expect(llamadas('POST')).toHaveLength(0);

    // Parte B: pasa a «Día completo» (ahora es 14:20), avanza a 14:31 justo antes de enviar -> envía 14:45.
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    jest.setSystemTime(new Date('2026-11-30T19:31:00.000Z'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(llamadas('POST')).toHaveLength(1));
    // 14:45 Guayaquil = 19:45 UTC.
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-11-30T19:45:00.000Z',
      terminaEn: '2026-12-01T01:00:00.000Z',
    });
  });

  it('Ajuste 3 (reintento): al cancelar citas en «Lo que queda de hoy» recalcula el inicio al reintentar', async () => {
    const citaFutura = citaDePrueba(
      '00000000-0000-4000-8000-000000000031',
      '2026-11-30T20:00:00.000Z', // 15:00
      '2026-11-30T20:30:00.000Z',
    );
    configurarApi((url, metodo) => {
      if (metodo === 'PATCH') return { status: 200, cuerpo: { datos: {} } };
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30' ? { totalCitas: 1, citas: [citaFutura] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo')); // Ver citas
    await fireEvent.press(await screen.findByTestId('boton-cancelar-conflicto'));

    // Mientras cancela, el reloj avanza de 14:02 a 14:16 -> el reintento debe enviar desde 14:30.
    jest.setSystemTime(new Date('2026-11-30T19:16:00.000Z'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Emergencia');
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    await waitFor(() => expect(llamadas('POST')).toHaveLength(1));
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-11-30T19:30:00.000Z',
      terminaEn: '2026-12-01T01:00:00.000Z',
    });
  });

  it('Ajuste 4 (carga): mientras carga el rango no muestra puntos del cliente, reserva espacio vacío y deshabilita guardar', async () => {
    let resolverAgenda: ((respuesta: Response) => void) | null = null;
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        return new Promise<Response>((resolver) => {
          resolverAgenda = resolver;
        });
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('esqueleto-horas-bloqueo');

    expect(screen.queryByTestId('dia-2026-11-30-puntos')).toBeNull();
    expect(screen.queryByTestId('dia-2026-11-30-nota')).toBeNull();
    expect(screen.queryByText('Libre')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    await act(async () => {
      resolverAgenda?.({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            datos: {
              desde: '2026-11-30',
              hasta: '2026-12-13',
              dias: crearDiasRango('2026-11-30', '2026-12-13'),
            },
          }),
      } as unknown as Response);
    });
    expect(await screen.findByTestId('selector-rango')).toBeTruthy();
  });

  it('Ajuste 4 (sin conexión): sin conexión y sin datos muestra estado sin conexión, no esqueleto infinito ni «Libre»', async () => {
    const cliente = crearClienteConsultas();
    // Pre-carga la barbería en caché para que ConZona muestre la pantalla; la agenda queda sin caché.
    cliente.setQueryData(['barberias', BARBERIA_ID], {
      id: BARBERIA_ID,
      zonaHoraria: ZONA,
    });
    onlineManager.setOnline(false);
    configurarApi(() => null);

    await renderizar(cliente);
    expect(await screen.findByTestId('sin-conexion-bloquear')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-horas-bloqueo')).toBeNull();
    expect(screen.queryByText('Libre')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Ajuste 5: día con jornada null cubierto por bloqueo muestra «Bloqueado» (no «Cerrado»), no es tocable y cabe a 1,3×', async () => {
    const horarios: HorarioAtencion[] = [
      {
        barberoId: null,
        diaSemana: 2, // Martes 2026-12-01
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: BARBERO_ID,
        diaSemana: 2,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
    ];
    const bloqueoMartes: Bloqueo = {
      id: 'b-martes',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-01T14:00:00.000Z',
      terminaEn: '2026-12-02T01:00:00.000Z',
      motivo: 'Congreso',
      estado: 'APROBADO',
    };
    configurarApi((url) => {
      if (url.pathname.endsWith('/horarios')) return { status: 200, cuerpo: { datos: horarios } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) => {
                if (fecha === '2026-12-01') return { jornada: null, bloqueos: [bloqueoMartes] };
                if (fecha === '2026-12-02') return { jornada: null, bloqueos: [] };
                return {};
              }),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');

    await waitFor(() =>
      expect(screen.getByTestId('dia-2026-12-01-nota')).toHaveTextContent('Bloqueado'),
    );
    expect(screen.getByTestId('dia-2026-12-01').props.accessibilityLabel).toContain('Bloqueado');
    expect(screen.getByTestId('dia-2026-12-01').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    // Escala acotada y ajuste automático para caber en 64 px con fuente del sistema a 1,3×.
    expect(
      screen.getByTestId('dia-2026-12-01-nota').props.maxFontSizeMultiplier,
    ).toBeLessThanOrEqual(1.1);
    expect(screen.getByTestId('dia-2026-12-01-nota').props.adjustsFontSizeToFit).toBe(true);

    // Miércoles sin bloqueo sigue diciendo «Cerrado».
    expect(screen.getByTestId('dia-2026-12-02-nota')).toHaveTextContent('Cerrado');
  });

  it('Ajuste 6: sin fecha en ruta y con hoy Cerrado selecciona el primer día disponible una sola vez', async () => {
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30' || fecha === '2026-12-01' ? { jornada: null } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');

    // Hoy (30 nov) y mañana (1 dic) cerrados -> salta automáticamente al 2 dic.
    await waitFor(() =>
      expect(screen.getByTestId('dia-2026-12-02').props.accessibilityState).toMatchObject({
        selected: true,
      }),
    );

    // Si el barbero elige 3 dic, no vuelve a sobreescribirse.
    await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
    expect(screen.getByTestId('dia-2026-12-03').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('Permiso: sin puedeEditarHorario deshabilita «Día completo», muestra nota y no cambia de modo', async () => {
    mockPuedeEditarHorario = false;
    configurarApi(() => null);

    await renderizar();
    await screen.findByTestId('selector-rango');

    expect(screen.getByTestId('pestana-dia').props.accessibilityState).toEqual({
      selected: false,
      disabled: true,
    });
    expect(screen.getByTestId('nota-permiso-dia-completo')).toHaveTextContent(
      textos.bloqueos.permisoDiaCompleto,
    );

    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(screen.getByTestId('selector-rango')).toBeTruthy();
    expect(screen.queryByTestId('tarjeta-dia-completo')).toBeNull();
  });

  it('ListaBloqueos: «Pendiente de aprobación» aparece en su propia línea con icono reloj y colorTinta', async () => {
    const pendiente: Bloqueo = {
      id: '00000000-0000-4000-8000-000000000099',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-04T18:00:00.000Z',
      terminaEn: '2026-12-04T19:00:00.000Z',
      motivo: 'Médico',
      estado: 'PENDIENTE',
    };
    configurarApi((url, metodo) =>
      url.pathname.endsWith('/bloqueos') && metodo === 'GET'
        ? { status: 200, cuerpo: { datos: [pendiente], meta: { pagina: 1, limite: 50, total: 1 } } }
        : null,
    );

    await renderizar();
    const filaPendiente = await screen.findByTestId(`pendiente-${pendiente.id}`);
    expect(filaPendiente).toBeTruthy();
    const textoPendiente = screen.getByText(textos.disponibilidad.pendiente);
    const estilosTexto = Array.isArray(textoPendiente.props.style)
      ? textoPendiente.props.style.flat(Infinity)
      : [textoPendiente.props.style];
    expect(estilosTexto).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: colores.claro.colorTinta })]),
    );
  });

  it('En «Día completo» dibuja noDisponible, bloqueoNuevo y citas encima, con marcas en posición absoluta', async () => {
    const citaTarde = citaDePrueba(
      '00000000-0000-4000-8000-000000000081',
      '2026-11-30T20:00:00.000Z', // 15:00
      '2026-11-30T20:45:00.000Z', // 15:45
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-11-30';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-11-30'
                  ? {
                      totalCitas: 1,
                      citas: [citaTarde],
                      // Huecos que dejan una pausa 13:00-14:00 como noDisponible.
                      huecos: [
                        {
                          iniciaEn: '2026-11-30T14:00:00.000Z',
                          terminaEn: '2026-11-30T18:00:00.000Z',
                        },
                        {
                          iniciaEn: '2026-11-30T19:00:00.000Z',
                          terminaEn: '2026-11-30T20:00:00.000Z',
                        },
                        {
                          iniciaEn: '2026-11-30T20:45:00.000Z',
                          terminaEn: '2026-12-01T01:00:00.000Z',
                        },
                      ],
                    }
                  : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    await screen.findByTestId('tarjeta-dia-completo');

    // Orden real en FranjaDia: índice 0 = noDisponible, índice 1 = bloqueoNuevo, índice 2 = cita.
    expect(
      screen.getByTestId('franja-dia-completo-tramo-noDisponible-0', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('franja-dia-completo-tramo-bloqueoNuevo-1', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('franja-dia-completo-tramo-cita-2', { includeHiddenElements: true }),
    ).toBeTruthy();

    // Marcas de hora en posición absoluta sobre 09:00-20:00 (12:00 en 27.2727...%).
    const marcasContenedor = screen.getByTestId('franja-dia-completo-marcas', {
      includeHiddenElements: true,
    });
    const textosMarcas = within(marcasContenedor).getAllByText(/^\d{2}:\d{2}$/, {
      includeHiddenElements: true,
    });
    expect(textosMarcas.map((n) => n.props.children)).toEqual([
      '09:00',
      '12:00',
      '15:00',
      '18:00',
      '20:00',
    ]);
    const estilos12 = [textosMarcas[1]!.props.style].flat(Infinity);
    expect(estilos12).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ position: 'absolute' }),
        expect.objectContaining({ left: `${(180 / 660) * 100}%` }),
      ]),
    );
  });

  it('Subtítulo de «Lo que queda de hoy»: antes de abrir dice «Se bloquea de X a Y.»', async () => {
    // 08:00 Guayaquil (13:00 UTC), jornada 09:00 a 20:00 -> aún no empieza.
    jest.setSystemTime(new Date('2026-11-30T13:00:00.000Z'));
    configurarApi(() => null);

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(await screen.findByText('Se bloquea de 09:00 a 20:00.')).toBeTruthy();
  });

  it('Subtítulo de «Lo que queda de hoy»: con la jornada ya iniciada dice «El día ya empezó: se bloquea de X a Y.»', async () => {
    jest.setSystemTime(AHORA_14_02);
    configurarApi(() => null);

    await renderizar();
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(await screen.findByText('El día ya empezó: se bloquea de 14:15 a 20:00.')).toBeTruthy();
  });
});
