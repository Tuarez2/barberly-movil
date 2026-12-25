// T10.138 (E4D.AE, D-113): Bloquear varios días (CalendarioRango mensual, límite 31 días, consultas
// por mes sin persistir, inicio hoy con cita en curso, conflicto agrupado, progreso y omitidas,
// una sola recarga con 20 citas, Segmentado compacto y Hoy en día bloqueado).
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus, useColorScheme } from 'react-native';

import { claveAgenda } from '@/agenda/agenda';
import {
  contarDiasInclusivos,
  descripcionBloqueo,
  inicioVariosDiasHoy,
  mesesEnRango,
  rangoMesCalendario,
  semanasCalendarioMes,
} from '@/agenda/bloqueos';
import type { Bloqueo, CitaAgenda, DiaAgenda, HorarioAtencion } from '@/api/contrato';
import { esClavePersistible } from '@/api/persistencia-cache';
import { CalendarioRango } from '@/componentes/calendario-rango';
import { colores, coloresDeSeleccion, conAlfa } from '@/tema';
import { textos } from '@/textos';
import { sumarDias } from '@/utilidades/fechas';

import Hoy from '../app/(barbero)/agenda/(pestanas)/hoy';
import Bloquear from '../app/(barbero)/agenda/bloquear';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const ZONA = 'America/Guayaquil';
// Miércoles 23 dic 2026, 14:02 en Guayaquil (UTC-5 = 19:02 UTC).
const AHORA_23_DIC_14_02 = new Date('2026-12-23T19:02:00.000Z');

const mockAtras = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeEditarHorario = true;
let clienteActivo: QueryClient | null = null;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
  useRouter: () => ({
    push: jest.fn(),
    back: mockAtras,
    replace: jest.fn(),
    setParams: jest.fn(),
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
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: { id: 'u-1', nombre: 'Andrés', correo: 'a@b.com', notificacionesNoLeidas: 0 },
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
    cliente: { nombre: 'Carlos Mendoza', telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Fade clásico' },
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
  id: '00000000-0000-4000-8000-0000000000f9',
  barberoId: BARBERO_ID,
  iniciaEn: '2026-12-28T05:00:00.000Z',
  terminaEn: '2027-01-04T05:00:00.000Z',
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
    const fecha = analizada.searchParams.get('fecha');
    const desde = analizada.searchParams.get('desde') ?? fecha ?? '2026-12-23';
    const hasta = analizada.searchParams.get('hasta') ?? fecha ?? desde;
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

async function renderizar(elemento: React.ReactElement, cliente = crearClienteConsultas()) {
  clienteActivo = cliente;
  return renderConConsultas(elemento, cliente);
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
    now: AHORA_23_DIC_14_02,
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

describe('Lógica pura de varios días (D-113, T10.138)', () => {
  it('descripcionBloqueo formatea varios días completos, inicio a media jornada y mismo día hasta 24:00', () => {
    const td = textos.disponibilidad;
    expect(
      descripcionBloqueo(
        {
          id: 'b1',
          barberoId: BARBERO_ID,
          iniciaEn: '2026-12-28T05:00:00.000Z',
          terminaEn: '2027-01-04T05:00:00.000Z',
          motivo: 'Vacaciones',
          estado: 'APROBADO',
        },
        td,
        ZONA,
      ),
    ).toBe('Lun 28 dic a Dom 3 ene');

    expect(
      descripcionBloqueo(
        {
          id: 'b2',
          barberoId: BARBERO_ID,
          iniciaEn: '2026-12-23T19:15:00.000Z', // 14:15 Guayaquil
          terminaEn: '2026-12-28T05:00:00.000Z', // 28 dic 00:00 Guayaquil
          motivo: null,
          estado: 'APROBADO',
        },
        td,
        ZONA,
      ),
    ).toBe('Mié 23 dic, 14:15 a Dom 27 dic');

    expect(
      descripcionBloqueo(
        {
          id: 'b3',
          barberoId: BARBERO_ID,
          iniciaEn: '2026-12-04T17:00:00.000Z', // 12:00 Guayaquil
          terminaEn: '2026-12-05T05:00:00.000Z', // 5 dic 00:00 Guayaquil
          motivo: null,
          estado: 'APROBADO',
        },
        td,
        ZONA,
      ),
    ).toBe('Vie 4 dic · 12:00 a 24:00');
  });

  it('mesesEnRango (31 ene a 2 mar) produce 3 meses ≤ 31 días y su clave no se persiste en disco', () => {
    const meses = mesesEnRango('2027-01-31', '2027-03-02');
    expect(meses).toEqual([
      { anio: 2027, mes: 1 },
      { anio: 2027, mes: 2 },
      { anio: 2027, mes: 3 },
    ]);
    for (const m of meses) {
      const rango = rangoMesCalendario(m.anio, m.mes);
      expect(contarDiasInclusivos(rango.desde, rango.hasta)).toBeLessThanOrEqual(31);
      expect(
        esClavePersistible(
          claveAgenda(BARBERIA_ID, { ...rango, barberoId: BARBERO_ID }, { otraSemana: true }),
        ),
      ).toBe(false);
    }
    expect(contarDiasInclusivos('2026-12-28', '2027-01-27')).toBe(31);
    expect(contarDiasInclusivos('2026-12-28', '2027-01-28')).toBe(32);
  });

  it('semanasCalendarioMes omite semanas ya pasadas e incluye vecinos del mes siguiente', () => {
    // Diciembre 2026 con hoy = 23 dic: solo muestra semana 21-27 dic y 28 dic-3 ene.
    const semanas = semanasCalendarioMes(2026, 12, '2026-12-23');
    expect(semanas).toHaveLength(2);
    expect(semanas[0]?.[0]?.fecha).toBe('2026-12-21');
    expect(semanas[1]?.[6]?.fecha).toBe('2027-01-03');
    expect(semanas[1]?.[6]?.esMesSiguiente).toBe(true);
  });

  it('inicioVariosDiasHoy calcula próximo cuarto, respeta cita en curso y da null tras 23:45', () => {
    expect(
      inicioVariosDiasHoy({ citas: [], hoy: '2026-12-23', ahora: AHORA_23_DIC_14_02, zona: ZONA })
        ?.hora,
    ).toBe('14:15');

    const enCurso = citaDePrueba('c-curso', '2026-12-23T19:00:00.000Z', '2026-12-23T19:30:00.000Z');
    expect(
      inicioVariosDiasHoy({
        citas: [enCurso],
        hoy: '2026-12-23',
        ahora: AHORA_23_DIC_14_02,
        zona: ZONA,
      })?.hora,
    ).toBe('14:30');

    // 23:46 Guayaquil (04:46 UTC del día siguiente) -> ya no quedan cuartos de hora hoy.
    const tarde = new Date('2026-12-24T04:46:00.000Z');
    expect(
      inicioVariosDiasHoy({ citas: [], hoy: '2026-12-23', ahora: tarde, zona: ZONA }),
    ).toBeNull();
  });
});

describe('Bloquear varios días (pantalla, T10.138)', () => {
  it('Ajustes 3, 5 y 6: Segmentado compacto, estado inicial vacío, 1 día válido, banda intermedia suave y envío 28 dic – 3 ene', async () => {
    configurarApi((_url, metodo) =>
      metodo === 'POST' ? { status: 201, cuerpo: { datos: BLOQUEO_CREADO } } : null,
    );

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');

    // Segmentado compacto con 3 opciones.
    expect(screen.getByTestId('pestana-varios')).toBeTruthy();
    const textoDia = within(screen.getByTestId('pestana-dia')).getByText('Día completo');
    expect(textoDia.props.maxFontSizeMultiplier).toBe(1.2);

    await fireEvent.press(screen.getByTestId('pestana-varios'));
    expect(await screen.findByTestId('calendario-rango')).toBeTruthy();

    // Ajuste 5: estado inicial sin rango -> texto guía y botón deshabilitado.
    expect(screen.getByTestId('texto-sin-rango-varios')).toHaveTextContent(
      'Toca el primer y el último día.',
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Días pasados de la semana actual (21 y 22 dic) deshabilitados.
    expect(screen.getByTestId('calendario-dia-2026-12-21').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('calendario-dia-2026-12-22').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Tocar 28 dic: cuenta como 1 día y habilita guardar.
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await waitFor(() => expect(screen.getByTestId('varios-total-dias')).toHaveTextContent('1 día'));
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: false,
    });

    // Tocar vecino del mes siguiente (3 ene 2027) -> rango 7 días con banda suave en claro.
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-03'));
    expect(screen.getByTestId('varios-desde')).toHaveTextContent('Lun 28 dic');
    expect(screen.getByTestId('varios-hasta')).toHaveTextContent('Dom 3 ene');
    expect(screen.getByTestId('varios-total-dias')).toHaveTextContent('7 días');

    const banda = screen.getByTestId('calendario-banda-2026-12-29');
    const estilosBanda = [banda.props.style].flat(Infinity);
    expect(estilosBanda).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: conAlfa(colores.claro.colorTinta, 0.08) }),
      ]),
    );

    // Enviar: un único POST de 28 dic 00:00 a 4 ene 00:00 locales.
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-28T05:00:00.000Z',
      terminaEn: '2027-01-04T05:00:00.000Z',
    });
  });

  it('Límite de 31 días: inicio 28 dic + 27 ene es válido (31 días); 28 ene reinicia en 28 ene y avisa', async () => {
    configurarApi(() => null);
    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    await screen.findByTestId('calendario-rango');

    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente'));
    expect(screen.getByTestId('calendario-titulo-mes')).toHaveTextContent(/enero.*2027/i);

    // 28 dic a 27 ene = 31 días (válido).
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-27'));
    expect(screen.getByTestId('varios-total-dias')).toHaveTextContent('31 días');
    expect(screen.queryByTestId('aviso-limite-dias')).toBeNull();

    // Reinicia en 28 dic y toca 28 ene (32 días) -> reinicia en 28 ene y muestra aviso.
    await fireEvent.press(screen.getByTestId('calendario-mes-anterior'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-28'));

    expect(screen.getByTestId('aviso-limite-dias')).toHaveTextContent(
      'Puedes bloquear hasta 31 días seguidos.',
    );
    expect(screen.getByTestId('varios-desde')).toHaveTextContent('Jue 28 ene');
    expect(screen.getByTestId('varios-total-dias')).toHaveTextContent('1 día');
  });

  it('Consultas por mes (31 ene a 2 mar): 3 consultas ≤ 31 días, deshabilita mientras falta un mes, reintenta fallo y no repite meses cargados', async () => {
    let fallarMarzo = true;
    let resolverFebrero: ((r: Response) => void) | null = null;
    const rangosPedidos: string[] = [];

    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        rangosPedidos.push(`${desde}..${hasta}`);
        if (desde === '2027-02-01' && resolverFebrero === null) {
          return new Promise<Response>((resolver) => {
            resolverFebrero = resolver;
          });
        }
        if (desde === '2027-03-01' && fallarMarzo) {
          return { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'fallo' } } };
        }
        return {
          status: 200,
          cuerpo: { datos: { desde, hasta, dias: crearDiasRango(desde, hasta) } },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    await screen.findByTestId('calendario-rango');

    // Avanza a enero 2027 y elige 31 ene; luego avanza a marzo 2027 y elige 2 mar.
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente')); // Enero 2027
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-31'));
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente')); // Febrero 2027 (pendiente)
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente')); // Marzo 2027 (falla 500)
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-03-02'));

    // Mientras febrero está pendiente y marzo falló: revisando citas, error visible y botón deshabilitado.
    expect(screen.getByTestId('revisando-citas-varios')).toBeTruthy();
    expect(await screen.findByTestId('error-meses-varios')).toBeTruthy();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Resuelve febrero y reintenta marzo -> se habilita guardar.
    await act(async () => {
      resolverFebrero?.({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            datos: {
              desde: '2027-02-01',
              hasta: '2027-02-28',
              dias: crearDiasRango('2027-02-01', '2027-02-28'),
            },
          }),
      } as unknown as Response);
    });
    fallarMarzo = false;
    await fireEvent.press(screen.getByTestId('boton-reintentar-meses'));
    await waitFor(() =>
      expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
        disabled: false,
      }),
    );

    // Verifica que todas las consultas mensuales respetaron el tope de 31 días.
    expect(rangosPedidos).toContain('2027-01-01..2027-01-31');
    expect(rangosPedidos).toContain('2027-02-01..2027-02-28');
    expect(rangosPedidos).toContain('2027-03-01..2027-03-31');

    // Volver a enero ya cargado no dispara una consulta duplicada de enero.
    const peticionesEneroAntes = rangosPedidos.filter((r) => r === '2027-01-01..2027-01-31').length;
    await fireEvent.press(screen.getByTestId('calendario-mes-anterior'));
    await fireEvent.press(screen.getByTestId('calendario-mes-anterior'));
    const peticionesEneroDespues = rangosPedidos.filter(
      (r) => r === '2027-01-01..2027-01-31',
    ).length;
    expect(peticionesEneroDespues).toBe(peticionesEneroAntes);
  });

  it('Inicio hoy (sin jornada pero con cuartos restantes) y cambio entre modos conservando fecha', async () => {
    // 21:10 Guayaquil del 23 dic (02:10 UTC del 24 dic): jornada ya terminó, pero quedan cuartos hasta 24:00.
    jest.setSystemTime(new Date('2026-12-24T02:10:00.000Z'));
    configurarApi((url, metodo) => {
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) =>
                fecha === '2026-12-23' ? { jornada: null } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    // Hoy está cerrado en la tira -> seleccionó 24 dic; cambiamos a 25 dic.
    await fireEvent.press(screen.getByTestId('dia-2026-12-25'));
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    await screen.findByTestId('calendario-rango');

    // Hoy (23 dic) a las 21:10 SÍ se puede elegir en Varios días y avisa «desde las 21:15».
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-23'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-27'));
    expect(screen.getByTestId('aviso-hoy-desde-varios')).toHaveTextContent(
      'Hoy se bloquea desde las 21:15.',
    );

    // Volver a «Por horas» conserva el 25 dic elegido previamente.
    await fireEvent.press(screen.getByTestId('pestana-rango'));
    expect(screen.getByTestId('dia-2026-12-25').props.accessibilityState).toMatchObject({
      selected: true,
    });

    // Volver a «Varios días» y enviar: envía 23 dic 21:15 a 28 dic 00:00 locales.
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-24T02:15:00.000Z',
      terminaEn: '2026-12-28T05:00:00.000Z',
    });
  });

  it('Ajuste 1: cita que empieza durante la cancelación (TRANSICION_INVALIDA) queda en omitidas y el bloqueo arranca cuando termina', async () => {
    const citaQueEmpieza = citaDePrueba(
      '00000000-0000-4000-8000-000000000101',
      '2026-12-23T19:05:00.000Z', // 14:05 Guayaquil
      '2026-12-23T19:30:00.000Z', // 14:30 Guayaquil
    );
    const citaManana = citaDePrueba(
      '00000000-0000-4000-8000-000000000102',
      '2026-12-24T15:00:00.000Z', // 10:00 Guayaquil
      '2026-12-24T15:45:00.000Z',
    );
    configurarApi((url, metodo) => {
      if (metodo === 'PATCH') {
        // Al intentar cancelar citaQueEmpieza, ya son las 14:06 -> la API responde TRANSICION_INVALIDA.
        if (url.pathname.includes(citaQueEmpieza.id)) {
          jest.setSystemTime(new Date('2026-12-23T19:06:00.000Z'));
          return {
            status: 409,
            cuerpo: { error: { codigo: 'TRANSICION_INVALIDA', mensaje: 'ya empezó' } },
          };
        }
        return { status: 200, cuerpo: { datos: {} } };
      }
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) => {
                if (fecha === '2026-12-23') return { totalCitas: 1, citas: [citaQueEmpieza] };
                if (fecha === '2026-12-24') return { totalCitas: 1, citas: [citaManana] };
                return {};
              }),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    await screen.findByTestId('calendario-rango');

    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-23'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-24'));
    // Conflicto cargado con ambas citas -> botón dice «Ver citas» y abre agrupado por día.
    expect(await screen.findByTestId('aviso-citas-varios')).toHaveTextContent(
      'Entre esos días tienes 2 citas. Resuélvelas antes de bloquear.',
    );
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    expect(await screen.findByTestId('grupo-conflicto-2026-12-23')).toBeTruthy();
    expect(screen.getByTestId('grupo-conflicto-2026-12-24')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-cancelar-conflicto'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Emergencia');
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    await waitFor(() => expect(llamadas('POST')).toHaveLength(1));
    // Se intentaron cancelar las dos; citaQueEmpieza dio TRANSICION_INVALIDA (omitida) y siguió
    // activa en curso (14:05-14:30), así que el POST arranca a las 14:30 (19:30 UTC), nunca 14:15.
    expect(llamadas('PATCH')).toHaveLength(2);
    expect(ultimoPost()).toEqual({
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-23T19:30:00.000Z',
      terminaEn: '2026-12-25T05:00:00.000Z',
    });
  });

  it('Ajustes 2 y 7: cancelar 20 citas invalida agenda y disponibilidad una sola vez, anuncia solo al inicio y maneja DEMASIADAS_SOLICITUDES', async () => {
    const citas20: CitaAgenda[] = Array.from({ length: 20 }, (_, i) => {
      const dia = i < 10 ? '2026-12-28' : '2026-12-29';
      const horaUtc = 14 + (i % 10);
      return citaDePrueba(
        `00000000-0000-4000-8000-0000000002${String(i).padStart(2, '0')}`,
        `${dia}T${String(horaUtc).padStart(2, '0')}:00:00.000Z`,
        `${dia}T${String(horaUtc).padStart(2, '0')}:30:00.000Z`,
      );
    });
    let fallarEnLaQuinta = true;
    let contadorPatch = 0;

    configurarApi((url, metodo) => {
      if (metodo === 'PATCH') {
        contadorPatch += 1;
        if (fallarEnLaQuinta && contadorPatch === 5) {
          return {
            status: 429,
            cuerpo: { error: { codigo: 'DEMASIADAS_SOLICITUDES', mensaje: 'límite' } },
          };
        }
        return { status: 200, cuerpo: { datos: {} } };
      }
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (fecha) => {
                if (fecha === '2026-12-28') return { totalCitas: 10, citas: citas20.slice(0, 10) };
                if (fecha === '2026-12-29') return { totalCitas: 10, citas: citas20.slice(10) };
                return {};
              }),
            },
          },
        };
      }
      return null;
    });

    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      const cliente = crearClienteConsultas();
      const invalidar = jest.spyOn(cliente, 'invalidateQueries');
      await renderizar(<Bloquear />, cliente);
      await screen.findByTestId('selector-rango');
      await fireEvent.press(screen.getByTestId('pestana-varios'));
      await screen.findByTestId('calendario-rango');

      await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
      await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-29'));
      await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo')); // Ver citas
      await fireEvent.press(await screen.findByTestId('boton-cancelar-conflicto'));

      // Primer intento: falla en la 5.ª con DEMASIADAS_SOLICITUDES -> quedan 16 y conserva motivo.
      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Vacaciones');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      expect(await screen.findByTestId('aviso-hoja')).toBeTruthy();
      expect(screen.getByTestId('campo-motivo').props.value).toBe('Vacaciones');
      expect(screen.getByText(textos.bloqueos.hojaConflicto.confirmar(16))).toBeTruthy();
      // Anunció solo inicio y fin con error (2 llamadas, no una por cada paso).
      expect(anunciar).toHaveBeenCalledTimes(2);

      // Segundo intento: cancela las 16 restantes sin errores.
      invalidar.mockClear();
      fallarEnLaQuinta = false;
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      // Invalidaciones del lote de 16 citas + el POST exitoso (1 agenda y 1 bloqueos).
      // En onSettled de useCancelarCitasPersonal: 16 claves de cita, 1 agenda y 1 disponibilidad.
      const llamadasDisponibilidad = invalidar.mock.calls.filter(
        ([arg]) => Array.isArray(arg?.queryKey) && arg.queryKey.includes('disponibilidad'),
      );
      expect(llamadasDisponibilidad).toHaveLength(1);
    } finally {
      anunciar.mockRestore();
    }
  });

  it('Ajuste 4: Hoy muestra «Día bloqueado» con candado y sin botón cuando un bloqueo cubre el día, y no consulta horarios en días normales', async () => {
    const horarios: HorarioAtencion[] = [
      {
        barberoId: null,
        diaSemana: 3, // Miércoles 2026-12-23
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: BARBERO_ID,
        diaSemana: 3,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
    ];
    const cierreNavidad: Bloqueo = {
      id: 'b-navidad',
      barberoId: null,
      iniciaEn: '2026-12-23T05:00:00.000Z',
      terminaEn: '2026-12-28T05:00:00.000Z',
      motivo: 'Fiestas',
      estado: 'APROBADO',
    };
    configurarApi((url) => {
      if (url.pathname.endsWith('/horarios')) return { status: 200, cuerpo: { datos: horarios } };
      if (url.pathname.endsWith('/agenda')) {
        const fecha = url.searchParams.get('fecha');
        const desde = url.searchParams.get('desde') ?? fecha ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? fecha ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) =>
                f === '2026-12-23' ? { jornada: null, bloqueos: [cierreNavidad] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Hoy />);
    const estadoBloqueado = await screen.findByTestId('dia-bloqueado-hoy');
    expect(estadoBloqueado).toBeTruthy();
    expect(screen.getByText('Día bloqueado')).toBeTruthy();
    expect(screen.getByText('Toda la barbería · Fiestas')).toBeTruthy();
    expect(screen.queryByTestId('boton-bloquear')).toBeNull();
  });

  it('Permiso: sin puedeEditarHorario deshabilita tanto «Día completo» como «Varios días»', async () => {
    mockPuedeEditarHorario = false;
    configurarApi(() => null);

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');

    expect(screen.getByTestId('pestana-dia').props.accessibilityState).toEqual({
      selected: false,
      disabled: true,
    });
    expect(screen.getByTestId('pestana-varios').props.accessibilityState).toEqual({
      selected: false,
      disabled: true,
    });
  });

  it('ListaBloqueos: muestra el rango multi-día y usa texto de confirmación adaptado en la hoja de quitar', async () => {
    const vacaciones: Bloqueo = {
      id: '00000000-0000-4000-8000-000000000301',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-28T05:00:00.000Z',
      terminaEn: '2027-01-04T05:00:00.000Z',
      motivo: 'Vacaciones',
      estado: 'APROBADO',
    };
    configurarApi((url, metodo) =>
      url.pathname.endsWith('/bloqueos') && metodo === 'GET'
        ? {
            status: 200,
            cuerpo: { datos: [vacaciones], meta: { pagina: 1, limite: 50, total: 1 } },
          }
        : null,
    );

    await renderizar(<Bloquear />);
    expect(await screen.findByText('Lun 28 dic a Dom 3 ene')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`quitar-${vacaciones.id}`));
    expect(await screen.findByTestId('texto-confirmar-quitar-bloqueo')).toHaveTextContent(
      'Los clientes podrán volver a reservar en esas fechas (Lun 28 dic a Dom 3 ene).',
    );
  });

  it('Ajuste 5 (medianoche): si el primer día queda en el pasado ajusta a hoy; si todo el rango pasa lo limpia', async () => {
    const oyentes: ((estado: AppStateStatus) => void)[] = [];
    const originalAdd = AppState.addEventListener;
    AppState.addEventListener = ((_evento: 'change', oyente: (estado: AppStateStatus) => void) => {
      oyentes.push(oyente);
      return { remove: () => undefined };
    }) as typeof AppState.addEventListener;

    try {
      configurarApi(() => null);
      await renderizar(<Bloquear />);
      await screen.findByTestId('selector-rango');
      await fireEvent.press(screen.getByTestId('pestana-varios'));
      await screen.findByTestId('calendario-rango');

      // Elegimos 23 dic a 25 dic.
      await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-23'));
      await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-25'));
      expect(screen.getByTestId('varios-desde')).toHaveTextContent('Mié 23 dic');
      expect(screen.getByTestId('varios-hasta')).toHaveTextContent('Vie 25 dic');

      // Avanza el reloj a 24 dic 08:00 Guayaquil y vuelve al frente -> ajusta inicio a 24 dic.
      jest.setSystemTime(new Date('2026-12-24T13:00:00.000Z'));
      await act(async () => {
        for (const oyente of oyentes) oyente('background');
        for (const oyente of oyentes) oyente('active');
      });
      await waitFor(() =>
        expect(screen.getByTestId('varios-desde')).toHaveTextContent('Jue 24 dic'),
      );
      expect(screen.getByTestId('varios-hasta')).toHaveTextContent('Vie 25 dic');

      // Avanza el reloj a 26 dic 08:00 Guayaquil -> todo el rango quedó en el pasado y se limpia.
      jest.setSystemTime(new Date('2026-12-26T13:00:00.000Z'));
      await act(async () => {
        for (const oyente of oyentes) oyente('background');
        for (const oyente of oyentes) oyente('active');
      });
      expect(await screen.findByTestId('texto-sin-rango-varios')).toHaveTextContent(
        'Toca el primer y el último día.',
      );
    } finally {
      AppState.addEventListener = originalAdd;
    }
  });

  it('Ajuste 4 (parcial): en Hoy con bloqueo parcial (jornada presente, sin citas) no consulta /horarios y muestra sin-citas', async () => {
    const parcial: Bloqueo = {
      id: 'b-parcial',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-23T19:00:00.000Z',
      terminaEn: '2026-12-23T20:00:00.000Z',
      motivo: 'Médico',
      estado: 'APROBADO',
    };
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const fecha = url.searchParams.get('fecha');
        const desde = url.searchParams.get('desde') ?? fecha ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? fecha ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) =>
                f === '2026-12-23'
                  ? { jornada: { inicio: '09:00', fin: '20:00' }, bloqueos: [parcial] }
                  : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Hoy />);
    expect(await screen.findByTestId('sin-citas')).toBeTruthy();
    expect(screen.queryByTestId('dia-bloqueado-hoy')).toBeNull();
    const llamadasHorarios = llamadas('GET').filter(([u]) =>
      new URL(u).pathname.endsWith('/horarios'),
    );
    expect(llamadasHorarios).toHaveLength(0);
  });

  it('Sin conexión en Varios días: muestra estado sin conexión y deshabilita guardar', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['barberias', BARBERIA_ID], { id: BARBERIA_ID, zonaHoraria: ZONA });
    configurarApi(() => null);

    await renderizar(<Bloquear />, cliente);
    await screen.findByTestId('selector-rango');
    await act(async () => {
      onlineManager.setOnline(false);
    });

    await fireEvent.press(screen.getByTestId('pestana-varios'));
    expect(await screen.findByTestId('sin-conexion-varios')).toBeTruthy();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Retoque a: omite «sin citas» en la etiqueta accesible cuando el mes del día no ha cargado o falló', async () => {
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda') && url.searchParams.get('desde') === '2027-01-01') {
        return { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'fallo' } } };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    expect(await screen.findByTestId('error-meses-varios')).toBeTruthy();

    // 28 dic (mes cargado) sí dice «sin citas»; 3 ene (vecino de enero fallido) omite la parte de citas.
    await waitFor(() =>
      expect(screen.getByTestId('calendario-dia-2026-12-28').props.accessibilityLabel).toContain(
        'sin citas',
      ),
    );
    expect(screen.getByTestId('calendario-dia-2027-01-03').props.accessibilityLabel).not.toContain(
      'sin citas',
    );
  });

  it('Retoque b: el punto de citas en los extremos usa seleccion.texto en oscuro y en claro', async () => {
    const scheme = jest.spyOn(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('react-native') as { useColorScheme: typeof useColorScheme },
      'useColorScheme',
    );
    try {
      for (const modo of ['dark', 'light'] as const) {
        scheme.mockReturnValue(modo);
        const cliente = crearClienteConsultas();
        const { unmount } = await renderizar(
          <CalendarioRango
            anio={2026}
            mes={12}
            hoy="2026-12-23"
            hoyDeshabilitado={false}
            inicio="2026-12-28"
            fin="2026-12-30"
            citasPorFecha={new Map([['2026-12-28', 2]])}
            fechasConDatos={new Set(['2026-12-28', '2026-12-29', '2026-12-30'])}
            fechasSinJornada={new Set()}
            puedeMesAnterior={false}
            puedeMesSiguiente
            alCambiarMes={jest.fn()}
            alTocarDia={jest.fn()}
          />,
          cliente,
        );
        const punto = screen.getByTestId('calendario-punto-2026-12-28');
        const estilosPunto = [punto.props.style].flat(Infinity);
        const esperado =
          modo === 'dark'
            ? coloresDeSeleccion(colores.oscuro).texto
            : coloresDeSeleccion(colores.claro).texto;
        expect(estilosPunto).toEqual(
          expect.arrayContaining([expect.objectContaining({ backgroundColor: esperado })]),
        );
        await unmount();
        cliente.clear();
      }
    } finally {
      scheme.mockRestore();
    }
  });

  it('Retoque c: rango en un mes cargado sigue habilitado aunque otro mes visible falle con error', async () => {
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda') && url.searchParams.get('desde') === '2027-01-01') {
        return { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'fallo enero' } } };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('pestana-varios'));
    expect(await screen.findByTestId('error-meses-varios')).toBeTruthy();

    // Espera a que diciembre 2026 termine de cargar; elegimos 28 dic a 30 dic y navegamos a enero (que falló).
    await waitFor(() =>
      expect(screen.getByTestId('calendario-dia-2026-12-28').props.accessibilityLabel).toContain(
        'sin citas',
      ),
    );
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-30'));
    await fireEvent.press(screen.getByTestId('calendario-mes-siguiente'));

    expect(screen.getByTestId('error-meses-varios')).toBeTruthy();
    expect(screen.getByTestId('boton-reintentar-meses')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
        disabled: false,
      }),
    );
  });
});
