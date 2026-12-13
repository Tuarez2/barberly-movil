// T4.8: Bloquear horario y Mi disponibilidad del barbero (AGE-08, AGE-09, RN-26, HU-AGE-03, D-41,
// D-42). Se simula fetch para usar las llamadas reales a /barberias/:id/bloqueos y a la agenda.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { Bloqueo, CitaAgenda, DiaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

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

function diaConJornada(fecha: string, cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [],
    jornada: { inicio: '09:00', fin: '21:00' },
    ...cambios,
  };
}

function api(responder: (url: URL, metodo: string) => Respuesta | null) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const analizada = new URL(url);
    const metodo = init.method ?? 'GET';
    const propia = responder(analizada, metodo);
    const resultado: Respuesta =
      propia ??
      (analizada.pathname.endsWith(`/barberias/${BARBERIA_ID}`)
        ? { status: 200, cuerpo: { datos: { id: BARBERIA_ID, zonaHoraria: 'America/Guayaquil' } } }
        : analizada.pathname.endsWith('/agenda')
          ? {
              status: 200,
              cuerpo: {
                datos: {
                  desde: analizada.searchParams.get('fecha') ?? '2026-11-30',
                  hasta: analizada.searchParams.get('fecha') ?? '2026-11-30',
                  dias: [diaConJornada(analizada.searchParams.get('fecha') ?? '2026-11-30')],
                },
              },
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
  estado: 'APROBADO',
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
  it('AGE-08: bloquea un rango, muestra el rango en el botón, vuelve, anuncia aviso e invalida la agenda', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '16:00', hasta: '17:00' };
    api((_url, metodo) =>
      metodo === 'POST' ? { status: 201, cuerpo: { datos: BLOQUEO_CREADO } } : null,
    );
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      const cliente = crearClienteConsultas();
      const invalidar = jest.spyOn(cliente, 'invalidateQueries');
      await renderConConsultas(<Bloquear />, cliente);

      // La sesión no trae `puedeEditarHorario`: el día completo se ofrece siempre (AGE-09).
      expect(await screen.findByTestId('pestana-dia')).toBeTruthy();
      expect(screen.queryByTestId('boton-ver-bloqueos')).toBeNull();
      await screen.findByTestId('selector-rango');
      expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityLabel).toBe(
        'Bloquear 16:00 – 17:00',
      );
      await fireEvent.changeText(screen.getByTestId('campo-motivo'), '  Cita médica ');
      await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(haptica.exito).toHaveBeenCalled();
      expect(anunciar).toHaveBeenCalledWith('Horario bloqueado.');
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
    } finally {
      anunciar.mockRestore();
    }
  });

  it('selector Desde/Hasta, hoja de horas, chips rápidos, barra del día y cierre exacto (21:00)', async () => {
    const citaManana: CitaAgenda = {
      id: '00000000-0000-4000-8000-000000000001',
      estado: 'CONFIRMADA',
      // 11:00 a 11:30 en Guayaquil (UTC 16:00 a 16:30).
      iniciaEn: '2026-11-30T16:00:00.000Z',
      terminaEn: '2026-11-30T16:30:00.000Z',
      pendienteDeCierre: false,
      cliente: { nombre: 'Mateo Andrade', telefono: null },
      servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
      barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
    };
    api((url, metodo) => {
      if (metodo === 'POST') return { status: 201, cuerpo: { datos: BLOQUEO_CREADO } };
      if (url.pathname.endsWith('/agenda')) {
        const fecha = url.searchParams.get('fecha') ?? '2026-11-30';
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde: fecha,
              hasta: fecha,
              dias: [
                diaConJornada(fecha, {
                  totalCitas: 1,
                  citas: [citaManana],
                  jornada: { inicio: '09:00', fin: '21:00' },
                }),
              ],
            },
          },
        };
      }
      return null;
    });

    await renderConConsultas(<Bloquear />);
    await screen.findByTestId('selector-rango');

    // Hoy a las 10:00 Guayaquil: preselecciona 10:00 -> 11:00 (Desde + 1 h cabe justo antes de la cita).
    await waitFor(() => expect(screen.getByTestId('valor-desde')).toHaveTextContent('10:00'));
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('11:00');
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityLabel).toBe(
      'Bloquear 10:00 – 11:00',
    );

    // Barra del día no interactiva con resumen accesible, cita y bloqueo.
    expect(screen.getByTestId('barra-dia-bloqueo').props.accessibilityLabel).toBe(
      'Jornada 09:00 a 21:00, 1 cita, bloqueo de 10:00 a 11:00',
    );
    expect(screen.getByTestId('barra-cita-0')).toBeTruthy();
    expect(screen.getByTestId('barra-bloqueo-elegido')).toBeTruthy();

    // Desde 10:00 con cita a las 11:00: 30 min y 1 h habilitados; 2 h y Hasta el cierre deshabilitados.
    expect(screen.getByTestId('duracion-30').props.accessibilityState).toMatchObject({
      disabled: false,
    });
    expect(screen.getByTestId('duracion-60').props.accessibilityState).toMatchObject({
      disabled: false,
      selected: true,
    });
    expect(screen.getByTestId('duracion-120').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('duracion-cierre').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Tocar 30 min actualiza Hasta a 10:30 y el botón refleja el nuevo rango.
    await fireEvent.press(screen.getByTestId('duracion-30'));
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('10:30');
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityLabel).toBe(
      'Bloquear 10:00 – 10:30',
    );

    // Abrir hoja de Desde: 21 h no existe en Desde; en las 11 h (:00 y :15 ocupadas por cita) se marca solo :30.
    await fireEvent.press(screen.getByTestId('campo-desde'));
    expect(screen.queryByTestId('hora-base-21')).toBeNull();
    await fireEvent.press(screen.getByTestId('hora-base-11'));
    expect(screen.getByTestId('minuto-00').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('minuto-15').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('minuto-30').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: false,
    });
    // El barbero puede cambiar el minuto a :45 y confirmar.
    await fireEvent.press(screen.getByTestId('minuto-45'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    // Al cambiar Desde a 11:45 (Hasta anterior 10:30 quedó inválido), Hasta se recalcula a 12:45 (+1 h).
    expect(screen.getByTestId('valor-desde')).toHaveTextContent('11:45');
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('12:45');

    // Al cambiar Desde a 10:30 (cita a las 11:00 -> +1 h no cabe), Hasta queda vacío y botón deshabilitado.
    await fireEvent.press(screen.getByTestId('campo-desde'));
    await fireEvent.press(screen.getByTestId('hora-base-10'));
    await fireEvent.press(screen.getByTestId('minuto-30'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));
    expect(screen.getByTestId('valor-desde')).toHaveTextContent('10:30');
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('--:--');
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Desde 20:00 -> Hasta el cierre (21:00) y guardar.
    await fireEvent.press(screen.getByTestId('campo-desde'));
    await fireEvent.press(screen.getByTestId('hora-base-20'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));
    expect(screen.getByTestId('valor-desde')).toHaveTextContent('20:00');
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('21:00');

    // Hoja de Hasta desde 20:00: no muestra horas previas ni sin minutos válidos; 21 h solo habilita :00.
    await fireEvent.press(screen.getByTestId('campo-hasta'));
    expect(screen.queryByTestId('hora-base-09')).toBeNull();
    expect(screen.queryByTestId('hora-base-19')).toBeNull();
    await fireEvent.press(screen.getByTestId('hora-base-21'));
    expect(screen.getByTestId('minuto-00').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: false,
    });
    expect(screen.getByTestId('minuto-15').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    // 20:00 a 21:00 en Guayaquil (UTC-5) = 2026-12-01T01:00:00Z a 02:00:00Z.
    expect(cuerpoPost()).toEqual({
      iniciaEn: '2026-12-01T01:00:00.000Z',
      terminaEn: '2026-12-01T02:00:00.000Z',
    });
  });

  it('preselección por zona horaria de la barbería, otro día al inicio de jornada y casos límite', async () => {
    // 15:05 UTC = 09:05 en America/Mexico_City (UTC-6) -> próximo cuarto de hora libre = 09:15.
    jest.setSystemTime(new Date('2026-11-30T15:05:00.000Z'));
    api((url) => {
      if (url.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return {
          status: 200,
          cuerpo: { datos: { id: BARBERIA_ID, zonaHoraria: 'America/Mexico_City' } },
        };
      }
      if (url.pathname.endsWith('/agenda')) {
        const fecha = url.searchParams.get('fecha') ?? '2026-11-30';
        const jornada = fecha === '2026-12-02' ? null : { inicio: '09:00', fin: '18:00' };
        return {
          status: 200,
          cuerpo: {
            datos: { desde: fecha, hasta: fecha, dias: [diaConJornada(fecha, { jornada })] },
          },
        };
      }
      return null;
    });

    await renderConConsultas(<Bloquear />);
    await screen.findByTestId('selector-rango');
    await waitFor(() => expect(screen.getByTestId('valor-desde')).toHaveTextContent('09:15'));
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('10:15');

    // Al pasar a otro día (2026-12-01), arranca al inicio de la jornada (09:00 -> 10:00).
    await fireEvent.press(screen.getByTestId('dia-2026-12-01'));
    await waitFor(() => expect(screen.getByTestId('valor-desde')).toHaveTextContent('09:00'));
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('10:00');

    // Día sin jornada (2026-12-02): muestra sinJornada y botón deshabilitado.
    await fireEvent.press(screen.getByTestId('dia-2026-12-02'));
    expect(await screen.findByTestId('sin-jornada-bloquear')).toHaveTextContent(
      textos.bloqueos.sinJornada,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('hoy con la jornada ya terminada muestra "Ya terminó la jornada" y deshabilita guardar', async () => {
    // 2026-12-01T02:10:00Z = 21:10 en Guayaquil del 30 nov (jornada termina 21:00).
    jest.setSystemTime(new Date('2026-12-01T02:10:00.000Z'));
    api(() => null);

    await renderConConsultas(<Bloquear />);
    expect(await screen.findByTestId('jornada-terminada-bloquear')).toHaveTextContent(
      textos.bloqueos.jornadaTerminada,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('AGE-09, D-42: con permiso bloquea el día completo de medianoche a medianoche', async () => {
    api((_url, metodo) =>
      metodo === 'POST' ? { status: 201, cuerpo: { datos: BLOQUEO_CREADO } } : null,
    );
    await renderConConsultas(<Bloquear />);

    await fireEvent.press(await screen.findByTestId('pestana-dia'));
    expect(screen.queryByTestId('selector-rango')).toBeNull();
    await fireEvent.press(screen.getByTestId('dia-2026-12-01'));
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    expect(cuerpoPost()).toEqual({
      iniciaEn: '2026-12-01T05:00:00.000Z',
      terminaEn: '2026-12-02T05:00:00.000Z',
    });
  });

  it('CU-14 A2: sin permiso para el día completo avisa y conserva el formulario', async () => {
    api((_url, metodo) =>
      metodo === 'POST'
        ? {
            status: 403,
            cuerpo: { error: { codigo: 'ACCESO_DENEGADO', mensaje: 'denegado' } },
          }
        : null,
    );
    await renderConConsultas(<Bloquear />);

    await fireEvent.press(await screen.findByTestId('pestana-dia'));
    await fireEvent.press(screen.getByTestId('dia-2026-12-01'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Viaje');
    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

    expect(await screen.findByText(textos.bloqueos.mensajes.ACCESO_DENEGADO)).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();
    expect(screen.queryByTestId('selector-rango')).toBeNull();
    expect(screen.getByTestId('campo-motivo').props.value).toBe('Viaje');
    expect(screen.getByTestId('boton-guardar-bloqueo')).toBeTruthy();
  });

  it('muestra debajo la lista de próximos bloqueos y permite quitar uno con HojaInferior', async () => {
    const PROPIO: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000c1',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-04T18:00:00.000Z',
      terminaEn: '2026-12-04T19:00:00.000Z',
      motivo: 'Almuerzo',
      estado: 'APROBADO',
    };
    api((url, metodo) => {
      if (metodo === 'DELETE') return { status: 204 };
      if (url.pathname.endsWith('/bloqueos') && metodo === 'GET') {
        return {
          status: 200,
          cuerpo: { datos: [PROPIO], meta: { pagina: 1, limite: 50, total: 1 } },
        };
      }
      return null;
    });

    await renderConConsultas(<Bloquear />);
    expect(await screen.findByText('Vie 4 dic · 13:00 a 14:00')).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-bloqueos')).toBeNull();

    await fireEvent.press(screen.getByTestId(`quitar-${PROPIO.id}`));
    expect(await screen.findByTestId('hoja-quitar-bloqueo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-quitar-bloqueo'));

    await waitFor(() => expect(llamadas('DELETE')).toHaveLength(1));
    expect(haptica.exito).toHaveBeenCalled();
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
      if (url.pathname.endsWith('/agenda')) {
        const fecha = url.searchParams.get('fecha') ?? '2026-11-30';
        return {
          status: 200,
          cuerpo: {
            datos: {
              desde: fecha,
              hasta: fecha,
              dias: [diaConJornada(fecha, { totalCitas: 1, citas: [citaAgenda] })],
            },
          },
        };
      }
      return null;
    });
    await renderConConsultas(<Bloquear />);
    await screen.findByTestId('selector-rango');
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
    expect(screen.getByTestId('valor-desde')).toHaveTextContent('10:00');
    expect(screen.getByTestId('valor-hasta')).toHaveTextContent('12:00');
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
      api((_url, metodo) => {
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
        return null;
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
      await screen.findByTestId('selector-rango');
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
    api((_url, metodo) =>
      metodo === 'POST'
        ? {
            status: 422,
            cuerpo: { error: { codigo: 'HORARIO_PASADO', mensaje: 'pasado' } },
          }
        : null,
    );
    await renderConConsultas(<Bloquear />);
    await screen.findByTestId('selector-rango');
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
    estado: 'APROBADO',
  };
  const CIERRE: Bloqueo = {
    id: '00000000-0000-4000-8000-0000000000c2',
    barberoId: null,
    iniciaEn: '2026-12-25T05:00:00.000Z',
    terminaEn: '2026-12-26T05:00:00.000Z',
    motivo: 'Navidad',
    estado: 'APROBADO',
  };

  it('AGE-08, D-41: lista los propios y los de toda la barbería; solo quita los propios con HojaInferior', async () => {
    api((url, metodo) => {
      if (metodo === 'DELETE') return { status: 204 };
      if (url.pathname.endsWith('/horarios')) return { status: 200, cuerpo: { datos: [] } };
      if (url.pathname.endsWith('/bloqueos')) {
        return {
          status: 200,
          cuerpo: { datos: [PROPIO, CIERRE], meta: { pagina: 1, limite: 50, total: 2 } },
        };
      }
      return null;
    });
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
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
    expect(await screen.findByTestId('hoja-quitar-bloqueo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-quitar-bloqueo'));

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
      url.pathname.endsWith('/horarios') ? { status: 200, cuerpo: { datos: [] } } : null,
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

describe('D-80: bloqueo que espera la aprobación del dueño', () => {
  it('si la API lo deja PENDIENTE, anuncia que se envió al dueño', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '16:00', hasta: '17:00' };
    api((_url, metodo) =>
      metodo === 'POST'
        ? { status: 201, cuerpo: { datos: { ...BLOQUEO_CREADO, estado: 'PENDIENTE' } } }
        : null,
    );
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await renderConConsultas(<Bloquear />);
      await screen.findByTestId('selector-rango');
      await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));

      await waitFor(() => expect(mockAtras).toHaveBeenCalled());
      expect(anunciar).toHaveBeenCalledWith(textos.agenda.avisosBreves.bloqueoPorAprobar);
    } finally {
      anunciar.mockRestore();
    }
  });

  it('la lista de próximos bloqueos marca el pendiente', async () => {
    const PENDIENTE: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000c7',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-12-04T18:00:00.000Z',
      terminaEn: '2026-12-04T19:00:00.000Z',
      motivo: 'Médico',
      estado: 'PENDIENTE',
    };
    api((url, metodo) =>
      url.pathname.endsWith('/bloqueos') && metodo === 'GET'
        ? { status: 200, cuerpo: { datos: [PENDIENTE], meta: { pagina: 1, limite: 50, total: 1 } } }
        : null,
    );

    await renderConConsultas(<Bloquear />);
    expect(await screen.findByTestId(`pendiente-${PENDIENTE.id}`)).toBeTruthy();
    expect(screen.getByText(textos.disponibilidad.pendiente)).toBeTruthy();
  });

  it('T8.61: cuando modoBloqueos es APROBAR explica que queda pendiente y muestra explicación si "Hasta el cierre" está desactivado', async () => {
    mockParametros = { fecha: '2026-11-30', desde: '11:00', hasta: '12:00' };
    api((url, metodo) => {
      if (url.pathname.endsWith(`/barberias/${BARBERIA_ID}`) && metodo === 'GET') {
        return {
          status: 200,
          cuerpo: {
            datos: {
              id: BARBERIA_ID,
              zonaHoraria: 'America/Guayaquil',
              reglas: { modoBloqueos: 'APROBAR' },
            },
          },
        };
      }
      if (url.pathname.endsWith('/agenda') && metodo === 'GET') {
        return {
          status: 200,
          cuerpo: {
            datos: {
              dias: [
                {
                  fecha: '2026-11-30',
                  totalCitas: 1,
                  completadas: 0,
                  ingresos: '0.00',
                  citas: [
                    {
                      id: '00000000-0000-4000-8000-000000000088',
                      estado: 'CONFIRMADA',
                      iniciaEn: '2026-11-30T20:00:00.000Z',
                      terminaEn: '2026-11-30T20:30:00.000Z',
                      cliente: { nombre: 'Pedro', telefono: '+593991234567' },
                      servicio: { id: 's1', nombre: 'Corte' },
                    },
                  ],
                  bloqueos: [],
                  huecos: [],
                  jornada: { inicio: '09:00', fin: '18:00' },
                },
              ],
            },
          },
        };
      }
      return null;
    });

    await renderConConsultas(<Bloquear />);
    expect(await screen.findByTestId('motivo-cierre-deshabilitado')).toHaveTextContent(
      textos.bloqueos.cierreConCitas,
    );
    expect(screen.getByTestId('nota-modo-bloqueo')).toHaveTextContent(
      textos.bloqueos.notaPendiente,
    );
    expect(screen.getByTestId('boton-guardar-bloqueo')).toHaveTextContent(
      textos.bloqueos.solicitarRango('11:00', '12:00'),
    );
  });
});
