// T4.8: Bloquear horario y Mi disponibilidad del barbero (AGE-08, AGE-09, RN-26, HU-AGE-03, D-41,
// D-42). Se simula fetch para usar las llamadas reales a /barberias/:id/bloqueos y a la agenda.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import type { Bloqueo, CitaAgenda } from '@/api/contrato';
import { textos } from '@/textos';

import Bloquear from '../app/(barbero)/agenda/bloquear';
import Disponibilidad from '../app/(barbero)/agenda/disponibilidad';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const mockEmpujar = jest.fn();
const mockAtras = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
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
      barberoId: '00000000-0000-4000-8000-0000000000a1',
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
    },
  }),
}));

// Lunes 30 nov 2026, 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-11-30T15:00:00.000Z');

type Respuesta = { status: number; cuerpo?: unknown };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function api(responder: (url: URL, metodo: string) => Respuesta) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const { status, cuerpo } = responder(new URL(url), init.method ?? 'GET');
    return {
      ok: status < 400,
      status,
      json: () => Promise.resolve(cuerpo),
    } as unknown as Response;
  });
}

// Dos toques que llegan antes de que se vuelva a pintar la pantalla (isPending aún en false):
// se dispara el clic del Pressable dos veces dentro de un mismo act.
async function dobleToque(boton: ReturnType<typeof screen.getByTestId>) {
  const { onClick } = boton.props as { onClick: (evento: unknown) => void };
  const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
  await act(async () => {
    onClick(evento);
    onClick(evento);
  });
}

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init.method ?? 'GET') === metodo);
}

function cuerpoPost() {
  const [primera] = llamadas('POST');
  return JSON.parse(String(primera?.[1].body)) as Record<string, string>;
}

const BLOQUEO_CREADO: Bloqueo = {
  id: '00000000-0000-4000-8000-0000000000c9',
  barberoId: BARBERO_ID,
  iniciaEn: '2026-11-30T21:00:00.000Z',
  terminaEn: '2026-11-30T22:00:00.000Z',
  motivo: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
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
    ],
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Bloquear horario (78:1200)', () => {
  it('AGE-08: bloquea un rango del día, vuelve e invalida la agenda', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '16:00', hasta: '17:00' };
    api(() => ({ status: 201, cuerpo: { datos: BLOQUEO_CREADO } }));
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    await renderConConsultas(<Bloquear />, cliente);

    // La sesión no trae `puedeEditarHorario`: el día completo se ofrece siempre (AGE-09).
    expect(screen.getByTestId('pestana-dia')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), '  Cita médica ');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    const [[url]] = llamadas('POST') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe(`/api/v1/barberias/${BARBERIA_ID}/bloqueos`);
    // 16:00 a 17:00 en Guayaquil (UTC-5); sin barberoId: la API toma el del barbero.
    expect(cuerpoPost()).toEqual({
      iniciaEn: '2026-11-30T21:00:00.000Z',
      terminaEn: '2026-11-30T22:00:00.000Z',
      motivo: 'Cita médica',
    });
    expect(invalidar).toHaveBeenCalledWith({
      queryKey: expect.arrayContaining([BARBERIA_ID, 'agenda']),
    });
  });

  it('RN-10: valida horas en bloques de 15 minutos y el orden antes de enviar', async () => {
    api(() => ({ status: 201, cuerpo: { datos: BLOQUEO_CREADO } }));
    await renderConConsultas(<Bloquear />);

    await fireEvent.changeText(screen.getByTestId('campo-desde'), '16:10');
    await fireEvent.changeText(screen.getByTestId('campo-hasta'), '15:00');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByText(textos.bloqueos.errores.bloque)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('campo-desde'), '16:00');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    expect(await screen.findByText(textos.bloqueos.errores.orden)).toBeTruthy();
    expect(llamadas('POST')).toHaveLength(0);
  });

  it('AGE-09, D-42: con permiso bloquea el día completo de medianoche a medianoche', async () => {
    api(() => ({ status: 201, cuerpo: { datos: BLOQUEO_CREADO } }));
    await renderConConsultas(<Bloquear />);

    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(screen.queryByTestId('campo-desde')).toBeNull();
    await fireEvent.press(screen.getByTestId('dia-2026-12-01'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    expect(cuerpoPost()).toEqual({
      iniciaEn: '2026-12-01T05:00:00.000Z',
      terminaEn: '2026-12-02T05:00:00.000Z',
    });
  });

  it('CU-14 A2: sin permiso para el día completo avisa y conserva el formulario', async () => {
    api(() => ({
      status: 403,
      cuerpo: { error: { codigo: 'ACCESO_DENEGADO', mensaje: 'denegado' } },
    }));
    await renderConConsultas(<Bloquear />);

    await fireEvent.press(screen.getByTestId('pestana-dia'));
    await fireEvent.press(screen.getByTestId('dia-2026-12-01'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByText(textos.bloqueos.mensajes.ACCESO_DENEGADO)).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();
    expect(screen.queryByTestId('campo-desde')).toBeNull();
    expect(screen.getByTestId('campo-motivo').props.value).toBe('Viaje');
    expect(screen.getByTestId('boton-guardar-bloqueo')).toBeTruthy();
  });

  it('HU-AGE-03, D-42: con citas en el rango las lista y pide resolverlas antes', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '10:00', hasta: '12:00' };
    const conflicto = {
      id: '00000000-0000-4000-8000-000000000001',
      iniciaEn: '2026-11-30T15:30:00.000Z',
      terminaEn: '2026-11-30T16:00:00.000Z',
    };
    const citaAgenda: CitaAgenda = {
      ...conflicto,
      estado: 'CONFIRMADA',
      pendienteDeCierre: false,
      cliente: { nombre: 'Mateo Andrade', telefono: null },
      servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
      barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
    };
    api((url, metodo) => {
      if (metodo === 'POST') {
        return {
          status: 409,
          cuerpo: {
            error: { codigo: 'HORARIO_OCUPADO', mensaje: 'ocupado', detalles: [conflicto] },
          },
        };
      }
      const fecha = url.searchParams.get('fecha') ?? '';
      return {
        status: 200,
        cuerpo: {
          datos: {
            desde: fecha,
            hasta: fecha,
            dias: [
              {
                fecha,
                totalCitas: 1,
                citas: [citaAgenda],
                bloqueos: [],
                huecos: [],
                jornada: null,
              },
            ],
          },
        },
      };
    });
    await renderConConsultas(<Bloquear />);
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByText(textos.bloqueos.conflicto(1))).toBeTruthy();
    expect(screen.getByText('Lun 30 nov')).toBeTruthy();
    expect(screen.getByText('10:00 a 12:00')).toBeTruthy();
    expect(await screen.findByText('Mateo Andrade')).toBeTruthy();
    expect(screen.getByText('Corte clásico · 30 min')).toBeTruthy();
    expect(screen.getByText('10:30')).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-elegir-otro'));
    expect(screen.queryByTestId('conflicto-bloqueo')).toBeNull();
    expect(screen.getByTestId('campo-desde').props.value).toBe('10:00');
  });

  describe('cancelar las citas en conflicto (78:1316; RN-14, RN-17, D-42)', () => {
    const tHoja = textos.bloqueos.hojaConflicto;
    const PRIMERA = {
      id: '00000000-0000-4000-8000-000000000001',
      iniciaEn: '2026-11-30T15:30:00.000Z',
      terminaEn: '2026-11-30T16:00:00.000Z',
    };
    const SEGUNDA = {
      id: '00000000-0000-4000-8000-000000000002',
      iniciaEn: '2026-11-30T16:30:00.000Z',
      terminaEn: '2026-11-30T17:15:00.000Z',
    };
    let respuestasPatch: Respuesta[] = [];

    // El primer POST choca con las dos citas; los siguientes crean el bloqueo.
    function apiConflicto() {
      respuestasPatch = [];
      let posts = 0;
      api((url, metodo) => {
        if (metodo === 'POST') {
          posts += 1;
          return posts === 1
            ? {
                status: 409,
                cuerpo: {
                  error: {
                    codigo: 'HORARIO_OCUPADO',
                    mensaje: 'ocupado',
                    detalles: [PRIMERA, SEGUNDA],
                  },
                },
              }
            : { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
        }
        if (metodo === 'PATCH')
          return respuestasPatch.shift() ?? { status: 200, cuerpo: { datos: {} } };
        const fecha = url.searchParams.get('fecha') ?? '';
        return {
          status: 200,
          cuerpo: { datos: { desde: fecha, hasta: fecha, dias: [] } },
        };
      });
    }

    function patches() {
      return llamadas('PATCH').map(([url, init]) => ({
        ruta: new URL(url).pathname,
        cuerpo: JSON.parse(String(init.body)) as unknown,
      }));
    }

    async function abrirHoja() {
      mockParametros = { fecha: '2026-11-30', desde: '10:00', hasta: '12:00' };
      apiConflicto();
      await renderConConsultas(<Bloquear />);
      await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
      await fireEvent.press(await screen.findByTestId('boton-cancelar-conflicto'));
    }

    it('RN-14: exige el motivo, cancela cada cita y reintenta el bloqueo', async () => {
      await abrirHoja();

      expect(screen.getByText(tHoja.confirmar(2))).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
      expect(await screen.findByText(textos.citaBarbero.hoja.motivoVacio)).toBeTruthy();
      expect(patches()).toHaveLength(0);

      await fireEvent.changeText(screen.getByTestId('campo-motivo'), '  Me enfermé ');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(patches()).toEqual([
        { ruta: `/api/v1/citas/${PRIMERA.id}/cancelar`, cuerpo: { motivo: 'Me enfermé' } },
        { ruta: `/api/v1/citas/${SEGUNDA.id}/cancelar`, cuerpo: { motivo: 'Me enfermé' } },
      ]);
      expect(llamadas('POST')).toHaveLength(2);
    });

    it('sin conexión a mitad: avisa en la hoja y el reintento solo manda las que faltan', async () => {
      await abrirHoja();
      respuestasPatch = [
        { status: 200, cuerpo: { datos: {} } },
        { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'mensaje crudo' } } },
      ];

      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      expect(await screen.findByTestId('aviso-hoja')).toBeTruthy();
      expect(screen.queryByText('mensaje crudo')).toBeNull();
      expect(llamadas('POST')).toHaveLength(1);
      expect(screen.getByText(tHoja.confirmar(1))).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(patches().map((patch) => patch.ruta)).toEqual([
        `/api/v1/citas/${PRIMERA.id}/cancelar`,
        `/api/v1/citas/${SEGUNDA.id}/cancelar`,
        `/api/v1/citas/${SEGUNDA.id}/cancelar`,
      ]);
    });

    it('D-42: un doble toque en Confirmar cancela cada cita una sola vez', async () => {
      await abrirHoja();

      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
      const boton = screen.getByTestId('boton-confirmar-cancelar');
      await dobleToque(boton);

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(patches().map((patch) => patch.ruta)).toEqual([
        `/api/v1/citas/${PRIMERA.id}/cancelar`,
        `/api/v1/citas/${SEGUNDA.id}/cancelar`,
      ]);
      expect(llamadas('POST')).toHaveLength(2);
    });

    it('TRANSICION_INVALIDA: la cita ya cambió; reintenta el bloqueo igual', async () => {
      await abrirHoja();
      respuestasPatch = [
        { status: 409, cuerpo: { error: { codigo: 'TRANSICION_INVALIDA', mensaje: 'x' } } },
      ];

      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(llamadas('POST')).toHaveLength(2);
    });
  });

  it('HORARIO_PASADO: muestra su texto y no sale de la pantalla', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '08:00', hasta: '09:00' };
    api(() => ({
      status: 422,
      cuerpo: { error: { codigo: 'HORARIO_PASADO', mensaje: 'pasado' } },
    }));
    await renderConConsultas(<Bloquear />);
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByText(textos.bloqueos.mensajes.HORARIO_PASADO)).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();
  });
});

describe('Mi disponibilidad (79:1206)', () => {
  const PROPIO: Bloqueo = {
    id: '00000000-0000-4000-8000-0000000000c1',
    barberoId: BARBERO_ID,
    iniciaEn: '2026-12-04T18:00:00.000Z',
    terminaEn: '2026-12-04T19:00:00.000Z',
    motivo: 'Almuerzo',
  };
  const CIERRE: Bloqueo = {
    id: '00000000-0000-4000-8000-0000000000c2',
    barberoId: null,
    iniciaEn: '2026-12-25T05:00:00.000Z',
    terminaEn: '2026-12-26T05:00:00.000Z',
    motivo: 'Navidad',
  };

  it('AGE-08, D-41: lista los propios y los de toda la barbería; solo quita los propios', async () => {
    api((url, metodo) => {
      if (metodo === 'DELETE') return { status: 204 };
      if (url.pathname.endsWith('/horarios')) return { status: 200, cuerpo: { datos: [] } };
      return {
        status: 200,
        cuerpo: { datos: [PROPIO, CIERRE], meta: { pagina: 1, limite: 50, total: 2 } },
      };
    });
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderConConsultas(<Disponibilidad />, cliente);

    expect(await screen.findByText('Vie 4 dic · 13:00 a 14:00')).toBeTruthy();
    expect(screen.getByText('Vie 25 dic · Día completo')).toBeTruthy();
    expect(screen.getByText('Toda la barbería · Navidad')).toBeTruthy();
    const consultaBloqueos = llamadas('GET').find(([url]) =>
      new URL(url).pathname.endsWith('/bloqueos'),
    );
    expect(new URL(consultaBloqueos?.[0] ?? '').searchParams.get('desde')).toBe('2026-11-30');
    expect(screen.queryByTestId(`quitar-${CIERRE.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId(`quitar-${PROPIO.id}`));
    const botones = alerta.mock.calls[0]?.[2] as AlertButton[];
    await botones.find((boton) => boton.style === 'destructive')?.onPress?.();

    await waitFor(() => expect(llamadas('DELETE')).toHaveLength(1));
    const [[urlBorrar]] = llamadas('DELETE') as [[string, RequestInit]];
    expect(new URL(urlBorrar).pathname).toBe(
      `/api/v1/barberias/${BARBERIA_ID}/bloqueos/${PROPIO.id}`,
    );
    await waitFor(() =>
      expect(invalidar).toHaveBeenCalledWith({
        queryKey: expect.arrayContaining([BARBERIA_ID, 'agenda']),
      }),
    );
  });

  it('sin bloqueos muestra el vacío y lleva a Bloquear horario', async () => {
    api((url) =>
      url.pathname.endsWith('/horarios')
        ? { status: 200, cuerpo: { datos: [] } }
        : { status: 200, cuerpo: { datos: [], meta: { pagina: 1, limite: 50, total: 0 } } },
    );
    await renderConConsultas(<Disponibilidad />);

    expect(await screen.findByTestId('sin-bloqueos')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-bloquear-horario'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/bloquear',
      params: {},
    });
  });
});
