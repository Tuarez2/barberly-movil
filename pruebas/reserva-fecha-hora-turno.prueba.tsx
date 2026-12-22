// E4D.AP (D-124): Fecha y hora comprueba la hora que llega de «Reservar ese turno» (`desdeTurno`) con la
// disponibilidad real antes de dejar continuar. Se simula fetch; solo Date es falso (hoy fijo).
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type {
  BarberoBarberia,
  DetalleBarberia,
  DiaDisponible,
  ServicioBarberia,
} from '@/api/contrato';

import ReservaFechaHora from '../app/(cliente)/barberias/[id]/reserva/fecha-hora';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockVolver = jest.fn();
let mockParametros: Record<string, string> = {};
// Simula que `setParams` no llega a la ruta: la hora no puede depender del parámetro del aviso.
let mockIgnorarParametros = false;
const mockOyentes = new Set<() => void>();
// Como en expo-router, `setParams` mezcla los parámetros (undefined los quita) y vuelve a dibujar.
const mockFijarParametros = (siguiente: Record<string, string | undefined>) => {
  if (mockIgnorarParametros) return;
  const nuevo = { ...mockParametros, ...siguiente } as Record<string, string | undefined>;
  mockParametros = Object.fromEntries(
    Object.entries(nuevo).filter(([, valor]) => valor !== undefined),
  ) as Record<string, string>;
  mockOyentes.forEach((oyente) => oyente());
};

jest.mock('expo-router', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  return {
    useLocalSearchParams: () =>
      useSyncExternalStore(
        (avisar) => {
          mockOyentes.add(avisar);
          return () => mockOyentes.delete(avisar);
        },
        () => mockParametros,
      ),
    useNavigation: () => ({ getParent: () => undefined }),
    useRouter: () => ({
      push: mockEmpujar,
      back: mockVolver,
      replace: mockReemplazar,
      dismissTo: mockDescartarHasta,
      setParams: mockFijarParametros,
      canGoBack: () => true,
    }),
  };
});
// Registra cada dibujo de «Continuar» (D-124): ninguno puede salir habilitado con una hora sin comprobar.
const mockDibujosContinuar: { deshabilitado: boolean; etiqueta: string }[] = [];
jest.mock('@/componentes/boton', () => {
  const real = jest.requireActual<typeof import('@/componentes/boton')>('@/componentes/boton');
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    ...real,
    Boton: (props: React.ComponentProps<typeof real.Boton>) => {
      if (props.testID === 'boton-continuar') {
        mockDibujosContinuar.push({
          deshabilitado: Boolean(props.deshabilitado),
          etiqueta: props.etiquetaAccesible ?? '',
        });
      }
      return React.createElement(real.Boton, props);
    },
  };
});
// T8.27: el botón de lista de espera consulta GET /lista-espera/mias solo con sesión.
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({ estado: 'con-sesion' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
};
const BARBA: ServicioBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Barba',
  descripcion: null,
  precio: '10.50',
  duracionMinutos: 20,
};
const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id, BARBA.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};
const MARIO: BarberoBarberia = {
  id: '44444444-4444-4444-8444-444444444444',
  nombreVisible: 'Mario',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

function detalle(zonaHoraria: string, diasMaxAnticipacion = 60): DetalleBarberia {
  return {
    id: ID,
    nombre: 'La Navaja',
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
    zonaHoraria,
    reglas: {
      minutosMinCancelacion: 120,
      minutosMinAnticipacion: 30,
      diasMaxAnticipacion,
      maxCitasActivas: 3,
    },
  };
}

// Hoy: martes 1 de diciembre de 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-01T15:00:00.000Z');

// Diciembre completo: hoy ya sin horarios, el 2 y el 3 con horario libre según /dias.
function diasDiciembre(disponibles: string[] = ['2026-12-02', '2026-12-03']): DiaDisponible[] {
  return Array.from({ length: 31 }, (_, indice) => {
    const fecha = `2026-12-${String(indice + 1).padStart(2, '0')}`;
    const disponible = disponibles.includes(fecha);
    return {
      fecha,
      disponible,
      libres: disponible ? 4 : 0,
      cerrado: false,
      primerInicio: disponible ? `${fecha}T14:00:00.000Z` : null,
    };
  });
}

const HORARIOS: Record<string, string[]> = {
  // 09:00, 09:15, 13:00 y 18:30 en Guayaquil.
  '2026-12-02': [
    '2026-12-02T14:00:00.000Z',
    '2026-12-02T14:15:00.000Z',
    '2026-12-02T18:00:00.000Z',
    '2026-12-02T23:30:00.000Z',
  ],
  // /dias lo marcó libre, pero se ocupó antes de pedir los horarios.
  '2026-12-03': [],
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function errorApi(status: number, codigo: string) {
  return respuesta(status, { error: { codigo, mensaje: 'x' } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

interface OpcionesApi {
  zona?: string;
  dias?: DiaDisponible[] | ((desde: string, hasta: string) => DiaDisponible[]);
  // Respuesta forzada de /disponibilidad (sin /dias).
  horarios?: (fecha: string) => Promise<Response>;
  // Retiene /disponibilidad/dias hasta que se resuelva esta promesa.
  diasRetenidos?: Promise<void>;
  diasMaxAnticipacion?: number;
  // Cita devuelta por GET /citas/:id en modo reprogramar.
  cita?: { id: string; iniciaEn: string; barbero: { id: string; nombreVisible: string } };
}

function api({
  zona = 'America/Guayaquil',
  dias = diasDiciembre(),
  horarios,
  diasRetenidos,
  diasMaxAnticipacion,
  cita,
}: OpcionesApi = {}) {
  fetchSimulado.mockImplementation(async (url) => {
    const { pathname: ruta, searchParams } = new URL(url);
    if (cita && ruta === `/api/v1/citas/${cita.id}`) return respuesta(200, { datos: cita });
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE, BARBA] });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS, MARIO] });
    if (ruta.endsWith('/disponibilidad/dias')) {
      await diasRetenidos;
      return respuesta(200, {
        datos:
          typeof dias === 'function'
            ? dias(searchParams.get('desde') ?? '', searchParams.get('hasta') ?? '')
            : dias,
      });
    }
    if (ruta.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha') ?? '';
      if (horarios) return horarios(fecha);
      const lista = HORARIOS[fecha] ?? [];
      return respuesta(200, {
        datos: { fecha, horarios: lista.map((iniciaEn) => ({ iniciaEn })) },
      });
    }
    if (ruta === `/api/v1/barberias/${ID}`) {
      return respuesta(200, { datos: detalle(zona, diasMaxAnticipacion) });
    }
    return errorApi(404, 'NO_ENCONTRADO');
  });
}

function llamadas(sufijo: string): URL[] {
  return fetchSimulado.mock.calls
    .map(([url]) => new URL(url))
    .filter((url) => url.pathname.endsWith(sufijo));
}

function consulta(url: URL | undefined): Record<string, string> {
  return Object.fromEntries(url?.searchParams ?? []);
}

describe('D-124: Fecha y hora comprueba la hora de «Reservar ese turno»', () => {
  beforeAll(() => {
    // Solo el reloj de Date: React Query y Reanimated siguen con temporizadores reales.
    jest.useFakeTimers({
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
    });
  });

  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID, servicioId: CORTE.id };
    mockIgnorarParametros = false;
    mockDibujosContinuar.length = 0;
  });

  const NUEVE = '2026-12-02T14:00:00.000Z';
  const NUEVE_Y_CUARTO = '2026-12-02T14:15:00.000Z';
  const DESDE_TURNO = {
    id: ID,
    servicioId: CORTE.id,
    sinPasoServicio: '1',
    fecha: '2026-12-02',
    iniciaEn: NUEVE,
    desdeTurno: '1',
  };
  const continuar = () => screen.getByTestId('boton-continuar');
  const deshabilitado = () =>
    (continuar().props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;

  // Controla cuándo responde /disponibilidad para ver el estado «comprobando».
  function conHorariosPendientes() {
    let liberar!: () => void;
    const puerta = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    api({
      horarios: async (fecha) => {
        await puerta;
        return respuesta(200, {
          datos: { fecha, horarios: (HORARIOS[fecha] ?? []).map((iniciaEn) => ({ iniciaEn })) },
        });
      },
    });
    return () =>
      act(async () => {
        liberar();
      });
  }

  it('mientras comprueba, «Continuar» sigue deshabilitado y la hora no está elegida; al confirmarla queda elegida', async () => {
    mockParametros = { ...DESDE_TURNO };
    const responder = conHorariosPendientes();
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-02');

    expect(deshabilitado()).toBe(true);
    expect(screen.getByText('Elige una hora')).toBeTruthy();

    await responder();
    expect(await screen.findByText('Mié 2 dic · 09:00')).toBeTruthy();
    expect(deshabilitado()).toBe(false);
    // La comprobación usa la misma consulta que la lista de horas: una sola petición para ese día.
    expect(
      llamadas('/disponibilidad').filter((u) => u.searchParams.get('fecha') === '2026-12-02'),
    ).toHaveLength(1);
    expect(consulta(llamadas('/disponibilidad')[0])).toEqual({
      servicioId: CORTE.id,
      considerarMisCitas: 'true',
      fecha: '2026-12-02',
    });
  });

  it('con barbero marcado la comprobación va con su barberoId', async () => {
    mockParametros = { ...DESDE_TURNO, barberoId: LUIS.id };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    await waitFor(() => expect(deshabilitado()).toBe(false));
    expect(consulta(llamadas('/disponibilidad')[0]).barberoId).toBe(LUIS.id);
  });

  it('si la hora ya no está libre abre ese día sin hora elegida y con el aviso que ya existe', async () => {
    mockParametros = { ...DESDE_TURNO, iniciaEn: '2026-12-02T14:30:00.000Z' };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    const aviso = await screen.findByTestId('aviso-hora-no-disponible');
    expect(aviso).toBeTruthy();
    expect(screen.getByText('Esa hora ya no está libre. Elige otra.')).toBeTruthy();
    expect(deshabilitado()).toBe(true);
    expect(screen.getByText('Elige una hora')).toBeTruthy();
    expect(screen.getByTestId('dia-2026-12-02').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('con un barbero marcado el aviso lo nombra', async () => {
    mockParametros = { ...DESDE_TURNO, barberoId: LUIS.id, iniciaEn: '2026-12-02T14:30:00.000Z' };
    api();
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(screen.getByText('Esa hora ya no está libre con Luis. Elige otra.')).toBeTruthy();
    expect(deshabilitado()).toBe(true);
  });

  it('si la hora choca con otra cita del cliente (D-112) no queda elegida y avisa del cruce', async () => {
    mockParametros = { ...DESDE_TURNO };
    api({
      horarios: async (fecha) =>
        respuesta(200, {
          datos: {
            fecha,
            horarios: [{ iniciaEn: NUEVE, cruzaConTuCita: true }, { iniciaEn: NUEVE_Y_CUARTO }],
          },
        }),
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('aviso-cruce-cliente')).toBeTruthy();
    expect(deshabilitado()).toBe(true);
    expect(screen.getByText('Elige una hora')).toBeTruthy();
  });

  it('si ese día ya no se puede elegir (cerrado) la hora no queda elegida y avisa', async () => {
    mockParametros = { ...DESDE_TURNO };
    api({
      dias: diasDiciembre().map((dia) =>
        dia.fecha === '2026-12-02'
          ? { ...dia, cerrado: true, disponible: false, libres: 0, primerInicio: null }
          : dia,
      ),
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
    expect(deshabilitado()).toBe(true);
  });

  it('si la comprobación falla por el servidor la hora no queda elegida y se ofrece reintentar', async () => {
    mockParametros = { ...DESDE_TURNO };
    let falla = true;
    api({
      horarios: async (fecha) =>
        falla
          ? errorApi(500, 'ERROR_INTERNO')
          : respuesta(200, {
              datos: { fecha, horarios: HORARIOS[fecha]?.map((iniciaEn) => ({ iniciaEn })) ?? [] },
            }),
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByTestId('error-horarios')).toBeTruthy();
    expect(deshabilitado()).toBe(true);
    expect(screen.getByText('Elige una hora')).toBeTruthy();

    falla = false;
    await fireEvent.press(screen.getByTestId('error-horarios-reintentar'));
    expect(await screen.findByText('Mié 2 dic · 09:00')).toBeTruthy();
    expect(deshabilitado()).toBe(false);
  });

  it('nunca se puede continuar sin comprobar: sin conexión la hora tampoco queda elegida', async () => {
    mockParametros = { ...DESDE_TURNO };
    api({ horarios: () => new Promise<Response>(() => undefined) });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-02');

    expect(deshabilitado()).toBe(true);
    await fireEvent.press(continuar());
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('una vez resuelta no se repite ni borra lo que la persona elija después', async () => {
    mockParametros = { ...DESDE_TURNO };
    api();
    const cliente = crearClienteConsultas();
    await renderConConsultas(<ReservaFechaHora />, cliente);
    await screen.findByText('Mié 2 dic · 09:00');
    const pedidas = llamadas('/disponibilidad').length;

    await fireEvent.press(screen.getByTestId(`hora-${NUEVE_Y_CUARTO}`));
    expect(await screen.findByText('Mié 2 dic · 09:15')).toBeTruthy();
    await act(async () => {
      await cliente.invalidateQueries();
    });

    expect(screen.getByText('Mié 2 dic · 09:15')).toBeTruthy();
    expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    expect(deshabilitado()).toBe(false);
    expect(llamadas('/disponibilidad').length).toBeGreaterThanOrEqual(pedidas);
  });

  it('«Continuar» abre el Resumen con la hora comprobada y sin el parámetro propio', async () => {
    mockParametros = { ...DESDE_TURNO };
    api();
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByText('Mié 2 dic · 09:00');

    await fireEvent.press(continuar());

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    const destino = mockEmpujar.mock.calls[0]?.[0] as { pathname: string; params: object };
    expect(destino.pathname).toBe('/(cliente)/barberias/[id]/reserva/resumen');
    expect(destino.params).toEqual({
      id: ID,
      servicioId: CORTE.id,
      iniciaEn: NUEVE,
      sinPasoServicio: '1',
    });
  });

  it('el día se cuenta en la zona de la barbería (Madrid: 23:30Z ya es el día siguiente)', async () => {
    mockParametros = {
      ...DESDE_TURNO,
      fecha: '2026-12-03',
      iniciaEn: '2026-12-02T23:30:00.000Z',
    };
    api({
      zona: 'Europe/Madrid',
      dias: diasDiciembre(['2026-12-02', '2026-12-03']),
      horarios: async (fecha) =>
        respuesta(200, {
          datos: {
            fecha,
            horarios: fecha === '2026-12-03' ? [{ iniciaEn: '2026-12-02T23:30:00.000Z' }] : [],
          },
        }),
    });
    await renderConConsultas(<ReservaFechaHora />);

    expect(await screen.findByText('Jue 3 dic · 00:30')).toBeTruthy();
    expect(deshabilitado()).toBe(false);
  });

  it('sin `desdeTurno` la hora que trae el Resumen o un aviso sigue preelegida sin esperar la comprobación', async () => {
    mockParametros = { ...DESDE_TURNO, desdeTurno: '' };
    delete (mockParametros as Record<string, string | undefined>).desdeTurno;
    api({ horarios: () => new Promise<Response>(() => undefined) });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-02');

    expect(screen.getByText('Mié 2 dic · 09:00')).toBeTruthy();
    expect(deshabilitado()).toBe(false);
  });

  it('reprogramar ignora `desdeTurno`', async () => {
    mockParametros = { ...DESDE_TURNO, reprogramarCitaId: 'cita-1', barberoId: LUIS.id };
    api({
      cita: {
        id: 'cita-1',
        iniciaEn: '2026-12-03T14:00:00.000Z',
        barbero: { id: LUIS.id, nombreVisible: 'Luis' },
      },
      horarios: () => new Promise<Response>(() => undefined),
    });
    await renderConConsultas(<ReservaFechaHora />);
    await screen.findByTestId('dia-2026-12-02');

    expect(screen.getByText('Mié 2 dic · 09:00')).toBeTruthy();
  });

  // Ningún dibujo de «Continuar» salió habilitado desde que se abrió la pantalla.
  const nuncaHabilitado = () => mockDibujosContinuar.every((dibujo) => dibujo.deshabilitado);

  describe('Abandono y veredicto (retoque)', () => {
    it('cambiar de día mientras comprueba la abandona: sin hora y sin aviso; volver al día no la preelige', async () => {
      mockParametros = { ...DESDE_TURNO };
      const responder = conHorariosPendientes();
      await renderConConsultas(<ReservaFechaHora />);
      await screen.findByTestId('dia-2026-12-02');

      await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
      await responder();
      await screen.findByTestId('dia-2026-12-03');

      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(screen.queryByTestId('aviso-cruce-cliente')).toBeNull();
      expect(deshabilitado()).toBe(true);
      expect(screen.getByText('Elige una hora')).toBeTruthy();

      await fireEvent.press(screen.getByTestId('dia-2026-12-02'));
      expect(await screen.findByTestId(`hora-${NUEVE}`)).toBeTruthy();
      expect(screen.getByText('Elige una hora')).toBeTruthy();
      expect(deshabilitado()).toBe(true);
      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(nuncaHabilitado()).toBe(true);
    });

    it('cambiar de día tras un error también la abandona, y volver a ese día no preelige la hora', async () => {
      mockParametros = { ...DESDE_TURNO };
      let falla = true;
      api({
        horarios: async (fecha) =>
          falla && fecha === '2026-12-02'
            ? errorApi(500, 'ERROR_INTERNO')
            : respuesta(200, {
                datos: {
                  fecha,
                  horarios: (HORARIOS[fecha] ?? []).map((iniciaEn) => ({ iniciaEn })),
                },
              }),
      });
      await renderConConsultas(<ReservaFechaHora />);
      expect(await screen.findByTestId('error-horarios')).toBeTruthy();

      await fireEvent.press(screen.getByTestId('dia-2026-12-03'));
      await waitFor(() =>
        expect(
          llamadas('/disponibilidad').some((u) => u.searchParams.get('fecha') === '2026-12-03'),
        ).toBe(true),
      );
      await act(async () => {});
      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(deshabilitado()).toBe(true);
      falla = false;
      await fireEvent.press(screen.getByTestId('dia-2026-12-02'));
      expect(await screen.findByTestId(`hora-${NUEVE}`)).toBeTruthy();

      expect(screen.getByText('Elige una hora')).toBeTruthy();
      expect(deshabilitado()).toBe(true);
      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(nuncaHabilitado()).toBe(true);
    });

    it('avanzar de tramo antes del veredicto la abandona sin aviso', async () => {
      mockParametros = { ...DESDE_TURNO };
      let liberar!: () => void;
      const puerta = new Promise<void>((resolver) => {
        liberar = resolver;
      });
      // Cada tramo trae sus propios días: el 2 de diciembre ya no existe en el segundo.
      api({
        diasMaxAnticipacion: 60,
        dias: (desde, hasta) =>
          diasDiciembre().filter((dia) => dia.fecha >= desde && dia.fecha <= hasta).length > 0
            ? diasDiciembre()
            : [
                {
                  fecha: desde,
                  disponible: true,
                  libres: 4,
                  cerrado: false,
                  primerInicio: `${desde}T14:00:00.000Z`,
                },
              ],
        horarios: async (fecha) => {
          await puerta;
          return respuesta(200, {
            datos: { fecha, horarios: (HORARIOS[fecha] ?? []).map((iniciaEn) => ({ iniciaEn })) },
          });
        },
      });
      await renderConConsultas(<ReservaFechaHora />);
      await screen.findByTestId('dia-2026-12-02');

      await fireEvent.press(screen.getByTestId('boton-mas-dias'));
      await waitFor(() => expect(screen.queryByTestId('boton-dias-anteriores')).not.toBeNull());
      await act(async () => {
        liberar();
      });
      await act(async () => {});

      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(screen.getByText('Elige una hora')).toBeTruthy();
      expect(deshabilitado()).toBe(true);
      expect(nuncaHabilitado()).toBe(true);
    });

    it('elegir otra hora antes del veredicto la deja como elegida y no se vuelve a comprobar', async () => {
      mockParametros = { ...DESDE_TURNO };
      const responder = conHorariosPendientes();
      await renderConConsultas(<ReservaFechaHora />);
      await screen.findByTestId('dia-2026-12-02');
      await responder();
      await fireEvent.press(await screen.findByTestId(`hora-${NUEVE_Y_CUARTO}`));

      expect(await screen.findByText('Mié 2 dic · 09:15')).toBeTruthy();
      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    });

    it('el día solo se da por perdido cuando de verdad no se puede elegir y nadie lo cambió', async () => {
      mockParametros = { ...DESDE_TURNO };
      api({
        dias: diasDiciembre().map((dia) =>
          dia.fecha === '2026-12-02'
            ? { ...dia, cerrado: true, disponible: false, libres: 0 }
            : dia,
        ),
      });
      await renderConConsultas(<ReservaFechaHora />);

      expect(await screen.findByTestId('aviso-hora-no-disponible')).toBeTruthy();
      expect(nuncaHabilitado()).toBe(true);
    });

    it('con el día cerrado en la caché no se decide hasta recargar: si al recargar está abierto, queda la hora', async () => {
      const cliente = crearClienteConsultas();
      // Primera visita: el día 2 figura cerrado y queda así en la caché.
      mockParametros = { id: ID, servicioId: CORTE.id };
      api({
        dias: diasDiciembre().map((dia) =>
          dia.fecha === '2026-12-02'
            ? { ...dia, cerrado: true, disponible: false, libres: 0 }
            : dia,
        ),
      });
      const primera = await renderConConsultas(<ReservaFechaHora />, cliente);
      await screen.findByTestId('dia-2026-12-02');
      await primera.unmount();
      mockDibujosContinuar.length = 0;

      // Segunda visita desde «Reservar ese turno»: /dias tarda y al llegar ya está abierto.
      let abrir!: () => void;
      const retenido = new Promise<void>((resolver) => {
        abrir = resolver;
      });
      mockParametros = { ...DESDE_TURNO };
      api({ diasRetenidos: retenido });
      await renderConConsultas(<ReservaFechaHora />, cliente);
      await screen.findByTestId('dia-2026-12-02');

      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(deshabilitado()).toBe(true);

      await act(async () => {
        abrir();
      });
      expect(await screen.findByText('Mié 2 dic · 09:00')).toBeTruthy();
      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(deshabilitado()).toBe(false);
    });

    it('con datos viejos tras una recarga fallida de los días no se decide nada', async () => {
      const cliente = crearClienteConsultas();
      mockParametros = { id: ID, servicioId: CORTE.id };
      api({
        dias: diasDiciembre().map((dia) =>
          dia.fecha === '2026-12-02'
            ? { ...dia, cerrado: true, disponible: false, libres: 0 }
            : dia,
        ),
      });
      const primera = await renderConConsultas(<ReservaFechaHora />, cliente);
      await screen.findByTestId('dia-2026-12-02');
      await primera.unmount();

      mockParametros = { ...DESDE_TURNO };
      api();
      const base = fetchSimulado.getMockImplementation();
      fetchSimulado.mockImplementation(async (url, init) =>
        new URL(url).pathname.endsWith('/disponibilidad/dias')
          ? errorApi(500, 'ERROR_INTERNO')
          : (base as (u: string, i: RequestInit) => Promise<Response>)(url, init),
      );
      await renderConConsultas(<ReservaFechaHora />, cliente);
      await screen.findByTestId('dia-2026-12-02');
      await waitFor(() => expect(llamadas('/disponibilidad/dias').length).toBeGreaterThan(1));
      await act(async () => {});

      expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
      expect(deshabilitado()).toBe(true);
    });

    const SIN_NUEVE = (fecha: string) =>
      respuesta(200, {
        datos: { fecha, horarios: [{ iniciaEn: NUEVE_Y_CUARTO, cruzaConTuCita: false }] },
      });
    const NUEVE_CRUZADA = (fecha: string) =>
      respuesta(200, {
        datos: {
          fecha,
          horarios: [
            { iniciaEn: NUEVE, cruzaConTuCita: true },
            { iniciaEn: NUEVE_Y_CUARTO, cruzaConTuCita: false },
          ],
        },
      });

    it.each([
      ['ya no está libre', 'no-libre', SIN_NUEVE, false],
      ['ya no está libre (el parámetro no llega)', 'no-libre', SIN_NUEVE, true],
      ['choca con otra cita del cliente', 'cruce', NUEVE_CRUZADA, false],
      ['choca con otra cita del cliente (el parámetro no llega)', 'cruce', NUEVE_CRUZADA, true],
    ])(
      'cuando %s la hora queda en null en ese mismo paso: ningún dibujo habilita «Continuar»',
      async (_nombre, tipo, responderHorarios, ignorar) => {
        mockIgnorarParametros = ignorar;
        mockParametros = { ...DESDE_TURNO };
        api({ horarios: async (fecha) => responderHorarios(fecha) });
        await renderConConsultas(<ReservaFechaHora />);
        await screen.findByTestId(`hora-${NUEVE_Y_CUARTO}`);
        await waitFor(() =>
          expect(
            llamadas('/disponibilidad').some((u) => u.searchParams.get('fecha') === '2026-12-02'),
          ).toBe(true),
        );
        await act(async () => {});

        expect(screen.getByText('Elige una hora')).toBeTruthy();
        expect(deshabilitado()).toBe(true);
        expect(nuncaHabilitado()).toBe(true);
        if (!ignorar) {
          expect(
            screen.getByTestId(
              tipo === 'cruce' ? 'aviso-cruce-cliente' : 'aviso-hora-no-disponible',
            ),
          ).toBeTruthy();
        }
      },
    );
  });
});
