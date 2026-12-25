// E4D.A, T10.4: Pausa rápida desde Hoy (15, 30 o 60 min, redondeo a bloques de 15 min, aviso si
// sale de la jornada y detalle de citas en conflicto en HORARIO_OCUPADO).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { calcularPausaRapida } from '@/agenda/bloqueos';
import type { Bloqueo, CitaAgenda, DiaAgenda } from '@/api/contrato';
import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';
import { haptica } from '@/utilidades/haptica';

import Hoy from '../app/(barbero)/agenda/(pestanas)/hoy';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    perfil: { nombre: 'Andrés Pérez' },
    activa: {
      barberoId: '00000000-0000-4000-8000-0000000000a1',
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
    },
  }),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

const CITA_CHOQUE: CitaAgenda = {
  id: '00000000-0000-4000-8000-0000000000c1',
  estado: 'CONFIRMADA',
  iniciaEn: '2026-11-30T15:30:00.000Z', // 10:30 Guayaquil
  terminaEn: '2026-11-30T16:00:00.000Z', // 11:00 Guayaquil
  pendienteDeCierre: false,
  servicio: { id: 's1', nombre: 'Corte clásico' },
  barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
  cliente: { nombre: 'Mateo Vera', telefono: '+593991234567' },
};

function diaBase(cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha: '2026-11-30',
    totalCitas: 1,
    completadas: 0,
    ingresos: '0.00',
    citas: [CITA_CHOQUE],
    bloqueos: [],
    huecos: [],
    jornada: { inicio: '09:00', fin: '21:00' },
    ...cambios,
  };
}

function configurarApi(
  dia: DiaAgenda,
  alCrearBloqueo?: (cuerpo: Record<string, unknown>) => { status: number; cuerpo: unknown },
) {
  fetchSimulado.mockImplementation(async (url, init) => {
    const analizada = new URL(url);
    const metodo = init.method ?? 'GET';
    let respuesta: { status: number; cuerpo: unknown };
    if (analizada.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
      respuesta = {
        status: 200,
        cuerpo: { datos: { id: BARBERIA_ID, zonaHoraria: 'America/Guayaquil' } },
      };
    } else if (analizada.pathname.endsWith('/agenda')) {
      const fecha = analizada.searchParams.get('fecha') ?? dia.fecha;
      respuesta = {
        status: 200,
        cuerpo: {
          datos: {
            desde: fecha,
            hasta: fecha,
            completadas: dia.completadas,
            ingresos: dia.ingresos,
            dias: [{ ...dia, fecha }],
          },
        },
      };
    } else if (analizada.pathname.endsWith('/bloqueos') && metodo === 'POST' && alCrearBloqueo) {
      const cuerpo = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      respuesta = alCrearBloqueo(cuerpo);
    } else {
      respuesta = { status: 200, cuerpo: { datos: [] } };
    }
    return {
      ok: respuesta.status < 400,
      status: respuesta.status,
      json: () => Promise.resolve(respuesta.cuerpo),
    } as unknown as Response;
  });
}

function fijarReloj(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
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
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  mockParametros = {};
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('calcularPausaRapida (RN-10 y jornada)', () => {
  it('redondea 10:07 al siguiente bloque de 15 min (10:15 a 10:45)', () => {
    const resultado = calcularPausaRapida(
      new Date('2026-11-30T15:07:00.000Z'), // 10:07 Guayaquil
      30,
      { inicio: '09:00', fin: '21:00' },
      '2026-11-30',
      'America/Guayaquil',
    );
    expect(resultado).toEqual({
      iniciaEn: '2026-11-30T15:15:00.000Z',
      terminaEn: '2026-11-30T15:45:00.000Z',
      desde: '10:15',
      hasta: '10:45',
      redondeado: true,
      fueraDeJornada: false,
      motivoFuera: null,
    });
  });

  it('marca fueraDeJornada si el redondeo o la duración superan el cierre del día', () => {
    // 20:40 Guayaquil → redondea a 20:45; 15 min entra justo (20:45–21:00), 30 min se pasa (21:15).
    const ahora = new Date('2026-12-01T01:40:00.000Z');
    const corta = calcularPausaRapida(
      ahora,
      15,
      { inicio: '09:00', fin: '21:00' },
      '2026-11-30',
      'America/Guayaquil',
    );
    const larga = calcularPausaRapida(
      ahora,
      30,
      { inicio: '09:00', fin: '21:00' },
      '2026-11-30',
      'America/Guayaquil',
    );
    expect(corta.fueraDeJornada).toBe(false);
    expect(corta.desde).toBe('20:45');
    expect(corta.hasta).toBe('21:00');
    expect(larga.fueraDeJornada).toBe(true);
    expect(larga.motivoFuera).toBe('fueraDeRango');
  });

  it('marca sinJornada cuando el día no tiene jornada', () => {
    const resultado = calcularPausaRapida(
      new Date('2026-11-30T15:07:00.000Z'),
      15,
      null,
      '2026-11-30',
      'America/Guayaquil',
    );
    expect(resultado.fueraDeJornada).toBe(true);
    expect(resultado.motivoFuera).toBe('sinJornada');
  });
});

describe('T10.4: Pausa rápida en Hoy', () => {
  it('muestra "De 10:15 a 10:45" antes de confirmar, crea el bloqueo con motivo Pausa y anuncia aviso', async () => {
    fijarReloj('2026-11-30T15:07:00.000Z'); // 10:07 Guayaquil
    mockParametros = { pausa: '1' };
    const creado: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000d1',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-11-30T15:15:00.000Z',
      terminaEn: '2026-11-30T15:45:00.000Z',
      motivo: 'Pausa',
      estado: 'APROBADO',
    };
    const cuerposEnviados: Record<string, unknown>[] = [];
    configurarApi(diaBase(), (cuerpo) => {
      cuerposEnviados.push(cuerpo);
      return { status: 201, cuerpo: { datos: creado } };
    });
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);

    try {
      const cliente = crearClienteConsultas();
      await renderConConsultas(
        <ProveedorAvisoBreve>
          <Hoy />
        </ProveedorAvisoBreve>,
        cliente,
      );

      await screen.findByTestId('rango-pausa-rapida');

      expect(screen.getByTestId('rango-pausa-rapida')).toHaveTextContent('De 10:15 a 10:45');

      // Cambiar duración actualiza la vista previa antes de enviar.
      await fireEvent.press(screen.getByTestId('chip-pausa-15'));
      expect(screen.getByTestId('rango-pausa-rapida')).toHaveTextContent('De 10:15 a 10:30');
      await fireEvent.press(screen.getByTestId('chip-pausa-60'));
      expect(screen.getByTestId('rango-pausa-rapida')).toHaveTextContent('De 10:15 a 11:15');
      await fireEvent.press(screen.getByTestId('chip-pausa-30'));
      expect(screen.getByTestId('rango-pausa-rapida')).toHaveTextContent('De 10:15 a 10:45');

      await fireEvent.press(screen.getByTestId('boton-confirmar-pausa'));

      await waitFor(() => expect(cuerposEnviados).toHaveLength(1));
      expect(cuerposEnviados[0]).toEqual({
        barberoId: BARBERO_ID,
        iniciaEn: '2026-11-30T15:15:00.000Z',
        terminaEn: '2026-11-30T15:45:00.000Z',
        motivo: 'Pausa',
      });
      await waitFor(() => expect(haptica.exito).toHaveBeenCalledTimes(1));
      expect(anunciar).toHaveBeenCalledWith('Pausa creada de 10:15 a 10:45.');
    } finally {
      anunciar.mockRestore();
    }
  });

  it('avisa en la hoja y no envía la petición si el redondeo deja la pausa fuera de la jornada', async () => {
    fijarReloj('2026-12-01T01:50:00.000Z'); // 20:50 Guayaquil → redondea a 21:00 (cierre)
    mockParametros = { pausa: '1' };
    const alCrear = jest.fn(() => ({ status: 201, cuerpo: { datos: {} } }));
    configurarApi(diaBase(), alCrear);

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('rango-pausa-rapida');

    expect(screen.getByTestId('aviso-pausa-fuera-jornada')).toHaveTextContent(
      'Esta pausa queda fuera de tu jornada de hoy (09:00–21:00). Prueba una duración más corta.',
    );
    const confirmar = screen.getByTestId('boton-confirmar-pausa');
    expect(confirmar.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(confirmar);
    expect(alCrear).not.toHaveBeenCalled();
  });

  it('en HORARIO_OCUPADO muestra con qué cita choca dentro de la hoja', async () => {
    fijarReloj('2026-11-30T15:07:00.000Z'); // 10:07 Guayaquil → 10:15 a 10:45 choca con cita 10:30–11:00
    configurarApi(diaBase(), () => ({
      status: 409,
      cuerpo: {
        error: {
          codigo: 'HORARIO_OCUPADO',
          mensaje: 'Hay citas en ese rango',
          detalles: [
            {
              id: CITA_CHOQUE.id,
              iniciaEn: CITA_CHOQUE.iniciaEn,
              terminaEn: CITA_CHOQUE.terminaEn,
            },
          ],
        },
      },
    }));

    mockParametros = { pausa: '1' };
    await renderConConsultas(<Hoy />);
    await screen.findByTestId('rango-pausa-rapida');
    await fireEvent.press(screen.getByTestId('boton-confirmar-pausa'));

    const bloque = await screen.findByTestId('conflicto-pausa-rapida');
    expect(bloque).toHaveTextContent(
      /No puedes pausar en este horario porque choca con esta cita:/,
    );
    expect(screen.getByTestId(`conflicto-cita-${CITA_CHOQUE.id}`)).toHaveTextContent(
      /10:30 a 11:00/,
    );
    expect(screen.getByTestId(`conflicto-cita-${CITA_CHOQUE.id}`)).toHaveTextContent(
      /Mateo Vera · Corte clásico/,
    );
    expect(haptica.error).toHaveBeenCalledTimes(1);
  });

  it('D-142: mientras guarda, la hoja no se cierra con «Cerrar», el velo ni el asa', async () => {
    fijarReloj('2026-11-30T15:07:00.000Z');
    mockParametros = { pausa: '1' };
    configurarApi(diaBase());
    const responder = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation((url, init) =>
      init.method === 'POST' ? new Promise<Response>(() => {}) : responder(url, init),
    );

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('rango-pausa-rapida');
    await fireEvent.press(screen.getByTestId('boton-confirmar-pausa'));
    await waitFor(() => expect(screen.getByTestId('boton-cancelar-pausa')).toBeDisabled());

    await fireEvent.press(screen.getByTestId('boton-cancelar-pausa'));
    await fireEvent.press(screen.getByTestId('hoja-pausa-rapida-velo'));
    const asa = screen.getByTestId('hoja-pausa-rapida-zona-asa', { includeHiddenElements: true });
    await fireEvent(asa, 'responderGrant', { nativeEvent: { pageY: 400, timestamp: 0 } });
    await fireEvent(asa, 'responderMove', { nativeEvent: { pageY: 600, timestamp: 600 } });
    await fireEvent(asa, 'responderRelease', { nativeEvent: { pageY: 600, timestamp: 600 } });

    // El velo se apaga solo cuando la hoja se está cerrando.
    expect(screen.getByTestId('hoja-pausa-rapida-velo')).toBeEnabled();
  });

  it('no muestra el botón Pausa cuando se abre otro día desde Semana', async () => {
    fijarReloj('2026-11-30T15:07:00.000Z');
    mockParametros = { fecha: '2026-12-01', pausa: '1' };
    configurarApi(diaBase({ fecha: '2026-12-01' }));

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('boton-volver-hoy');
    expect(screen.queryByTestId('rango-pausa-rapida')).toBeNull();
  });

  it('T10.142: si la pausa se cruza con un bloqueo existente, avisa y no deja guardar hasta elegir una duración libre', async () => {
    fijarReloj('2026-11-30T15:07:00.000Z'); // 10:07 Guayaquil → pausa 30 min = 10:15 a 10:45
    mockParametros = { pausa: '1' };
    const bloqueoExistente = {
      id: '00000000-0000-4000-8000-0000000000d9',
      barberoId: BARBERO_ID,
      iniciaEn: '2026-11-30T15:30:00.000Z', // 10:30 Guayaquil
      terminaEn: '2026-11-30T16:30:00.000Z', // 11:30 Guayaquil
      motivo: 'Médico',
      estado: 'APROBADO' as const,
    };
    const alCrear = jest.fn(() => ({ status: 201, cuerpo: { datos: bloqueoExistente } }));
    configurarApi(diaBase({ bloqueos: [bloqueoExistente] }), alCrear);

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('rango-pausa-rapida');

    // 30 min (10:15 a 10:45) cruza 10:30-11:30 -> avisa y deshabilita confirmar.
    expect(screen.getByTestId('aviso-pausa-bloqueada')).toHaveTextContent(
      'Ya tienes bloqueado ese horario.',
    );
    expect(screen.getByTestId('boton-confirmar-pausa').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('boton-confirmar-pausa'));
    expect(alCrear).not.toHaveBeenCalled();

    // 15 min (10:15 a 10:30) termina justo donde empieza el bloqueo -> válido y habilitado.
    await fireEvent.press(screen.getByTestId('chip-pausa-15'));
    expect(screen.queryByTestId('aviso-pausa-bloqueada')).toBeNull();
    expect(screen.getByTestId('boton-confirmar-pausa').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });
});
