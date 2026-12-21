// T10.142 (E4D.AE, RN-AGE-C, D-113): No repetir bloqueos en la app del barbero.
// Cubre: bloqueos propios y de toda la barbería como tiempo ocupado en «Por horas» (caso captura
// 15:00-16:00), horas de ruta en conflicto, día sin horas libres sin --:--, «Hasta el cierre» por
// bloqueo, cobertura completa en «Día completo» y «Varios días» (deduplicada entre meses, sin
// afirmar mientras falte un mes, priorizando citas en conflicto) y respuesta 409 BLOQUEO_REPETIDO.
import type { QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen } from '@testing-library/react-native';

import {
  hastaParaDuracion,
  horaDesdeOcupada,
  horaHastaDeshabilitada,
  rangoCruzaBloqueo,
  rangoCubiertoPorBloqueos,
  rangoInicialBloqueo,
} from '@/agenda/bloqueos';
import type { Bloqueo, CitaAgenda, DiaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { sumarDias } from '@/utilidades/fechas';

import Bloquear from '../app/(barbero)/agenda/bloquear';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const ZONA = 'America/Guayaquil';
// Miércoles 23 dic 2026, 13:02 en Guayaquil (UTC-5 = 18:02 UTC).
const AHORA_23_DIC_13_02 = new Date('2026-12-23T18:02:00.000Z');

const mockAtras = jest.fn();
let mockParametros: Record<string, string> = {};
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
      puedeEditarHorario: true,
    },
    puedeEditarHorario: true,
  }),
}));

type Respuesta = { status: number; cuerpo?: unknown };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

function bloqueoDePrueba(
  id: string,
  iniciaEn: string,
  terminaEn: string,
  cambios: Partial<Bloqueo> = {},
): Bloqueo {
  return {
    id,
    barberoId: BARBERO_ID,
    iniciaEn,
    terminaEn,
    motivo: null,
    estado: 'APROBADO',
    ...cambios,
  };
}

function citaDePrueba(id: string, iniciaEn: string, terminaEn: string): CitaAgenda {
  return {
    id,
    estado: 'CONFIRMADA',
    iniciaEn,
    terminaEn,
    pendienteDeCierre: false,
    cliente: { nombre: 'Carlos Mendoza', telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Fade clásico' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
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

async function renderizar(elemento: React.ReactElement, cliente = crearClienteConsultas()) {
  clienteActivo = cliente;
  return renderConConsultas(elemento, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
  clienteActivo = null;
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  jest.useFakeTimers({
    now: AHORA_23_DIC_13_02,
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
  jest.useRealTimers();
});

describe('Lógica pura de bloqueos sin repetir (RN-AGE-C, T10.142)', () => {
  const bloqueo15a16 = bloqueoDePrueba(
    'b-15-16',
    '2026-12-23T20:00:00.000Z', // 15:00 Guayaquil
    '2026-12-23T21:00:00.000Z', // 16:00 Guayaquil
  );
  const jornada = { inicio: '09:00', fin: '20:00' };

  it('con 15:00–16:00 bloqueado, ocupa 15:00 a 15:45, libera 16:00 y permite terminar en 15:00', () => {
    for (const hora of ['15:00', '15:15', '15:30', '15:45']) {
      expect(horaDesdeOcupada(hora, [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(true);
    }
    expect(horaDesdeOcupada('14:45', [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(false);
    expect(horaDesdeOcupada('16:00', [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(false);

    // Terminar justo donde empieza el bloqueo (15:00) es válido; pasar de 15:00, no.
    expect(horaHastaDeshabilitada('15:00', '14:30', [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(
      false,
    );
    expect(horaHastaDeshabilitada('15:15', '14:30', [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(
      true,
    );
    expect(hastaParaDuracion('14:30', 30, jornada, [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(
      '15:00',
    );
    expect(hastaParaDuracion('14:30', 60, jornada, [], [bloqueo15a16], '2026-12-23', ZONA)).toBe(
      null,
    );
    expect(
      hastaParaDuracion('14:30', 'cierre', jornada, [], [bloqueo15a16], '2026-12-23', ZONA),
    ).toBeNull();
  });

  it('rangoInicialBloqueo salta bloques ocupados por bloqueos propios o de toda la barbería', () => {
    const cierreParcial = bloqueoDePrueba(
      'b-cierre',
      '2026-12-23T18:00:00.000Z', // 13:00 Guayaquil
      '2026-12-23T19:00:00.000Z', // 14:00 Guayaquil
      { barberoId: null },
    );
    const inicial = rangoInicialBloqueo({
      fecha: '2026-12-23',
      hoy: '2026-12-23',
      ahora: AHORA_23_DIC_13_02,
      jornada,
      citas: [],
      bloqueos: [cierreParcial],
      zona: ZONA,
    });
    expect(inicial).toEqual({ desde: '14:00', hasta: '15:00', jornadaTerminada: false });
  });

  it('rangoCubiertoPorBloqueos y rangoCruzaBloqueo distinguen cobertura total, parcial y toques exactos', () => {
    const b1 = bloqueoDePrueba('b1', '2026-12-23T19:00:00.000Z', '2026-12-23T20:00:00.000Z');
    const b2 = bloqueoDePrueba('b2', '2026-12-23T20:00:00.000Z', '2026-12-23T21:00:00.000Z', {
      estado: 'PENDIENTE',
    });
    // Unión b1 + b2 cubre 14:30-15:30 por completo.
    expect(
      rangoCubiertoPorBloqueos('2026-12-23T19:30:00.000Z', '2026-12-23T20:30:00.000Z', [b1, b2]),
    ).toBe(true);
    // Solape parcial 14:30-16:30 no está cubierto por completo, pero sí se cruza.
    expect(
      rangoCubiertoPorBloqueos('2026-12-23T19:30:00.000Z', '2026-12-23T21:30:00.000Z', [b1, b2]),
    ).toBe(false);
    expect(
      rangoCruzaBloqueo('2026-12-23T19:30:00.000Z', '2026-12-23T21:30:00.000Z', [b1, b2]),
    ).toBe(true);
    // Terminar exacto en 14:00 no se cruza con b1 (14:00-15:00).
    expect(rangoCruzaBloqueo('2026-12-23T18:00:00.000Z', '2026-12-23T19:00:00.000Z', [b1])).toBe(
      false,
    );
  });
});

describe('Pantalla Bloquear sin repetir bloqueos (T10.142)', () => {
  it('Caso de la captura: con 15:00–16:00 bloqueado, Por horas no ofrece 15:00–15:45, sí 16:00 y deshabilita Hasta el cierre', async () => {
    const bloqueo15a16 = bloqueoDePrueba(
      'b-15-16',
      '2026-12-23T20:00:00.000Z', // 15:00 Guayaquil
      '2026-12-23T21:00:00.000Z', // 16:00 Guayaquil
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) =>
                f === '2026-12-23' ? { bloqueos: [bloqueo15a16] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');

    // Con Desde inicial 13:15 y bloqueo 15:00-16:00, «Hasta el cierre» queda deshabilitado con el nuevo texto.
    expect(screen.getByTestId('duracion-cierre').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('motivo-cierre-deshabilitado')).toHaveTextContent(
      textos.bloqueos.cierreOcupado,
    );

    // Abrir selector Desde: la hora 15 no existe (15:00-15:45 ocupadas), 16 sí existe.
    await fireEvent.press(screen.getByTestId('campo-desde'));
    expect(await screen.findByTestId('hoja-selector-hora')).toBeTruthy();
    expect(screen.queryByTestId('hora-base-15')).toBeNull();
    expect(screen.getByTestId('hora-base-16')).toBeTruthy();

    // Elegir 14:30 -> chip 30 min (termina en 15:00) habilitado; 1 h deshabilitado por el bloqueo.
    await fireEvent.press(screen.getByTestId('hora-base-14'));
    await fireEvent.press(screen.getByTestId('minuto-30'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    expect(screen.getByTestId('duracion-30').props.accessibilityState).toMatchObject({
      disabled: false,
    });
    expect(screen.getByTestId('duracion-60').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Horas recibidas por ruta que cruzan un bloqueo avisan y no llaman a la API', async () => {
    mockParametros = { fecha: '2026-12-23', desde: '15:00', hasta: '16:00' };
    const bloqueo15a16 = bloqueoDePrueba(
      'b-15-16',
      '2026-12-23T20:00:00.000Z',
      '2026-12-23T21:00:00.000Z',
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) =>
                f === '2026-12-23' ? { bloqueos: [bloqueo15a16] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByTestId('error-bloqueo')).toHaveTextContent(
      textos.bloqueos.yaBloqueado,
    );
    expect(llamadas('POST')).toHaveLength(0);
  });

  it('Sin horas libres restantes en el día: muestra aviso en la tarjeta en vez de --:-- y deshabilita guardar', async () => {
    const bloqueoResto = bloqueoDePrueba(
      'b-resto',
      '2026-12-23T18:00:00.000Z', // 13:00 Guayaquil
      '2026-12-24T01:00:00.000Z', // 20:00 Guayaquil
    );
    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) =>
                f === '2026-12-23' ? { bloqueos: [bloqueoResto] } : {},
              ),
            },
          },
        };
      }
      return null;
    });

    await renderizar(<Bloquear />);
    expect(await screen.findByTestId('sin-horas-libres-bloquear')).toHaveTextContent(
      textos.bloqueos.sinHorasLibres,
    );
    expect(screen.queryByTestId('par-horas-bloqueo')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('Día completo: con cobertura total muestra aviso y deshabilita; si además hay citas en conflicto prioriza Ver citas', async () => {
    // 23 dic (hoy): bloqueos cubren 13:15-20:00 completo (unión de dos), sin citas -> «Ya tienes bloqueado ese horario.».
    const b1 = bloqueoDePrueba('b1', '2026-12-23T18:15:00.000Z', '2026-12-23T21:00:00.000Z');
    const b2 = bloqueoDePrueba('b2', '2026-12-23T21:00:00.000Z', '2026-12-24T01:00:00.000Z');
    // 24 dic: cubierto 00:00-24:00 por bloqueo + una cita activa -> prioridad: citas («Ver citas»).
    const b24 = bloqueoDePrueba('b24', '2026-12-24T05:00:00.000Z', '2026-12-25T05:00:00.000Z');
    const cita24 = citaDePrueba('c-24', '2026-12-24T15:00:00.000Z', '2026-12-24T15:30:00.000Z');

    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) => {
                if (f === '2026-12-23') return { bloqueos: [b1, b2] };
                if (f === '2026-12-24') return { bloqueos: [b24], citas: [cita24], totalCitas: 1 };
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
    await fireEvent.press(screen.getByTestId('pestana-dia'));

    expect(await screen.findByTestId('aviso-ya-bloqueado-dia')).toHaveTextContent(
      textos.bloqueos.yaBloqueado,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Cambiar al 24 dic (tiene cita y bloqueo cubriendo todo): prioridad citas -> «Ver citas» habilitado.
    await fireEvent.press(screen.getByTestId('dia-2026-12-24'));
    expect(await screen.findByTestId('aviso-citas-dia')).toBeTruthy();
    expect(screen.queryByTestId('aviso-ya-bloqueado-dia')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo')).toHaveTextContent(textos.bloqueos.verCitas);
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  it('Varios días (ajustes 4 y 5): deduplica bloqueos entre meses, espera a que carguen y prioriza citas', async () => {
    let resolverEnero: ((r: Response) => void) | null = null;
    const vacaciones = bloqueoDePrueba(
      'b-vacaciones',
      '2026-12-28T05:00:00.000Z',
      '2027-01-04T05:00:00.000Z',
    );
    const citaEnero = citaDePrueba('c-ene', '2027-01-02T15:00:00.000Z', '2027-01-02T15:30:00.000Z');

    configurarApi((url) => {
      if (url.pathname.endsWith('/agenda')) {
        const desde = url.searchParams.get('desde') ?? '2026-12-23';
        const hasta = url.searchParams.get('hasta') ?? desde;
        if (desde === '2027-01-01' && resolverEnero === null) {
          return new Promise<Response>((resolver) => {
            resolverEnero = resolver;
          });
        }
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde,
              hasta,
              dias: crearDiasRango(desde, hasta, (f) => {
                if (f >= '2026-12-28' && f <= '2026-12-31') return { bloqueos: [vacaciones] };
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

    // Rango 28 dic – 3 ene con enero aún cargando: no afirma bloqueado ni libre y deshabilita guardar.
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-03'));
    expect(screen.getByTestId('revisando-citas-varios')).toBeTruthy();
    expect(screen.queryByTestId('aviso-ya-bloqueado-varios')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Al cargar enero con el mismo bloqueo y una cita el 2 ene:
    await act(async () => {
      resolverEnero?.({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            datos: {
              desde: '2027-01-01',
              hasta: '2027-01-31',
              dias: crearDiasRango('2027-01-01', '2027-01-31', (f) => {
                if (f === '2027-01-02') {
                  return { bloqueos: [vacaciones], citas: [citaEnero], totalCitas: 1 };
                }
                if (f >= '2027-01-01' && f <= '2027-01-03') return { bloqueos: [vacaciones] };
                return {};
              }),
            },
          }),
      } as unknown as Response);
    });

    // 28 dic – 3 ene tiene cita el 2 ene y bloqueo total -> prioriza citas («Ver citas»).
    expect(await screen.findByTestId('aviso-citas-varios')).toBeTruthy();
    expect(screen.queryByTestId('aviso-ya-bloqueado-varios')).toBeNull();
    expect(screen.getByTestId('boton-guardar-bloqueo')).toHaveTextContent(textos.bloqueos.verCitas);

    // 28 dic – 1 ene (sin citas, cubierto por completo por vacaciones) -> avisa y deshabilita guardar.
    await fireEvent.press(screen.getByTestId('calendario-dia-2026-12-28'));
    await fireEvent.press(screen.getByTestId('calendario-dia-2027-01-01'));
    expect(await screen.findByTestId('aviso-ya-bloqueado-varios')).toHaveTextContent(
      textos.bloqueos.yaBloqueado,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('409 BLOQUEO_REPETIDO desde la API: muestra texto, recarga agenda y bloqueos y no abre VistaConflicto', async () => {
    configurarApi((_url, metodo) => {
      if (metodo === 'POST') {
        return {
          status: 409,
          cuerpo: { error: { codigo: 'BLOQUEO_REPETIDO', mensaje: 'ya bloqueado' } },
        };
      }
      return null;
    });

    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    await renderizar(<Bloquear />, cliente);
    await screen.findByTestId('selector-rango');

    invalidar.mockClear();
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByTestId('error-bloqueo')).toHaveTextContent(
      textos.bloqueos.mensajes.BLOQUEO_REPETIDO,
    );
    expect(screen.queryByTestId('conflicto-bloqueo')).toBeNull();
    expect(invalidar).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['barberias', BARBERIA_ID, 'agenda'] }),
    );
    expect(invalidar).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['barberias', BARBERIA_ID, 'bloqueos'] }),
    );
  });
});
