// T10.104 (D-107): Stack real y disponibilidad simulada sin tocar la API.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import LayoutRegistrarCita from '../app/(barbero)/agenda/citas/nueva/_layout';
import RegistrarCitaFechaHora from '../app/(barbero)/agenda/citas/nueva/fecha-hora';
import RegistrarCitaServicio from '../app/(barbero)/agenda/citas/nueva/servicio';
import { textos } from '@/textos';

import { crearClienteConsultas } from './utilidades';

const BARBERIA = '00000000-0000-4000-8000-0000000000b1';
const BARBERO = '00000000-0000-4000-8000-0000000000a1';
const CORTE = '00000000-0000-4000-8000-000000000051';
const BARBA = '00000000-0000-4000-8000-000000000052';
const AJENO = '00000000-0000-4000-8000-000000000053';
// En la zona de la barbería aún es el 18 a las 23:05, mientras UTC ya es 19.
const AHORA = new Date('2026-12-19T07:05:00Z');
const ZONA = 'America/Los_Angeles';
const HOY = '2026-12-18';
const MANANA = '2026-12-19';
const PRIMERA = '2026-12-19T07:30:00Z';
const SEGUNDA = '2026-12-19T07:45:00Z';
const HORA_MANANA = '2026-12-19T18:30:00Z';
const RUTA = '(barbero)/agenda/citas/nueva';

jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    activa: {
      id: 'membresia',
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    },
  }),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const fetchOriginal = globalThis.fetch;

function responder(datos: unknown): Response {
  return { ok: true, status: 200, json: async () => ({ datos }) } as Response;
}

function simularApi(horasHoy = [PRIMERA, SEGUNDA], diasAbiertos = true) {
  fetchSimulado.mockImplementation(async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/servicios')) {
      return responder([
        { id: CORTE, nombre: 'Degradado', duracionMinutos: 45, precio: '25.00' },
        { id: BARBA, nombre: 'Barba', duracionMinutos: 30, precio: '10.00' },
        { id: AJENO, nombre: 'Color', duracionMinutos: 60, precio: '35.00' },
      ]);
    }
    if (pathname.endsWith('/barberos')) {
      return responder([{ id: BARBERO, servicios: [CORTE, BARBA] }]);
    }
    if (pathname.endsWith('/disponibilidad/dias')) {
      return responder([
        { fecha: HOY, disponible: diasAbiertos && horasHoy.length > 0 },
        { fecha: MANANA, disponible: diasAbiertos },
      ]);
    }
    if (pathname.endsWith('/disponibilidad')) {
      const fecha = searchParams.get('fecha');
      const servicio = searchParams.get('servicioId');
      const horas =
        fecha === HOY
          ? servicio === BARBA
            ? horasHoy.filter((inicio) => inicio !== PRIMERA)
            : horasHoy
          : diasAbiertos
            ? [HORA_MANANA]
            : [];
      return responder({ fecha, horarios: horas.map((iniciaEn) => ({ iniciaEn })) });
    }
    return responder({ id: BARBERIA, zonaHoraria: ZONA, reglas: { diasMaxAnticipacion: 30 } });
  });
}

async function montar(consulta = '') {
  const cliente = crearClienteConsultas();
  await renderRouter(
    {
      _layout: function Raiz() {
        return (
          <QueryClientProvider client={cliente}>
            <Slot />
          </QueryClientProvider>
        );
      },
      [`${RUTA}/_layout`]: LayoutRegistrarCita,
      [`${RUTA}/servicio`]: RegistrarCitaServicio,
      [`${RUTA}/fecha-hora`]: RegistrarCitaFechaHora,
    },
    { initialUrl: `/agenda/citas/nueva/servicio${consulta}` },
  );
  return cliente;
}

async function continuarCon(servicioId: string) {
  await fireEvent.press(await screen.findByTestId(`opcion-servicio-${servicioId}`));
  await fireEvent.press(screen.getByTestId('boton-continuar'));
  await screen.findByTestId('registrar-cita-fecha-hora');
}

beforeEach(() => {
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: ['setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  simularApi();
});

afterEach(async () => {
  try {
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    jest.useRealTimers();
  }
});

describe('T10.104: Servicio y Fecha y hora del barbero', () => {
  it('muestra solo las tarjetas del barbero y preselecciona una hora válida en la zona de la barbería', async () => {
    await montar(`?fecha=${MANANA}&hora=10:30`);
    const tarjeta = await screen.findByTestId(`opcion-servicio-${CORTE}`);
    expect(within(tarjeta).getByText('45 min')).toBeTruthy();
    expect(within(tarjeta).getByText('$25.00')).toBeTruthy();
    expect(screen.queryByTestId(`opcion-servicio-${AJENO}`)).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 4' })).toBeTruthy();
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();
    await continuarCon(CORTE);

    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 4' })).toBeTruthy();
    expect(
      (await screen.findByTestId(`hora-${HORA_MANANA}`)).props.accessibilityState?.selected,
    ).toBe(true);
    expect(screen.getByTestId(`hora-${HORA_MANANA}`).props.accessibilityLabel).toBe('10:30');
    expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeEnabled();
    expect(fetchSimulado).toHaveBeenCalledWith(
      expect.stringContaining(`barberoId=${BARBERO}&fecha=${MANANA}`),
      expect.anything(),
    );
  });

  it('avisa si la hora de entrada no cabe y deja elegir otro horario del mismo día', async () => {
    await montar(`?fecha=${MANANA}&hora=10:45`);
    await continuarCon(CORTE);
    expect(await screen.findByTestId('aviso-hora-no-disponible')).toHaveTextContent(
      'Esa hora ya no está libre para este servicio',
    );
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_MANANA}`));
    expect(screen.queryByTestId('aviso-hora-no-disponible')).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeEnabled();
  });

  it('Lo antes posible mueve el calendario a hoy y selecciona la primera hora libre', async () => {
    await montar(`?fecha=${MANANA}`);
    await continuarCon(CORTE);
    expect((await screen.findByTestId(`dia-${MANANA}`)).props.accessibilityState?.selected).toBe(
      true,
    );
    await fireEvent.press(await screen.findByTestId('chip-lo-antes-posible'));
    expect(screen.getByTestId(`dia-${HOY}`).props.accessibilityState?.selected).toBe(true);
    expect((await screen.findByTestId(`hora-${PRIMERA}`)).props.accessibilityState?.selected).toBe(
      true,
    );
    expect(screen.getByTestId(`hora-${SEGUNDA}`).props.accessibilityState?.selected).toBe(false);
  });

  it('omite Lo antes posible cuando hoy no quedan horas para el servicio', async () => {
    simularApi([]);
    const cliente = await montar();
    await continuarCon(CORTE);
    await screen.findByTestId(`hora-${HORA_MANANA}`);
    await waitFor(() => {
      const consulta = [
        'barberias',
        BARBERIA,
        'disponibilidad',
        'horarios',
        {
          servicioId: CORTE,
          barberoId: BARBERO,
          fecha: HOY,
        },
      ];
      expect(cliente.getQueryState(consulta)?.status).toBe('success');
    });
    expect(screen.queryByTestId('chip-lo-antes-posible')).toBeNull();
  });

  it('al volver conserva lo elegido y revalida la hora al cambiar de servicio', async () => {
    await montar();
    await continuarCon(CORTE);
    await fireEvent.press(await screen.findByTestId(`hora-${PRIMERA}`));
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(
      (await screen.findByTestId(`opcion-servicio-${CORTE}`)).props.accessibilityState?.selected,
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect((await screen.findByTestId(`hora-${PRIMERA}`)).props.accessibilityState?.selected).toBe(
      true,
    );

    await fireEvent.press(screen.getByTestId('boton-volver'));
    await continuarCon(BARBA);
    expect((await screen.findByTestId(`hora-${SEGUNDA}`)).props.accessibilityState?.selected).toBe(
      false,
    );
    expect(screen.queryByTestId(`hora-${PRIMERA}`)).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();

    await fireEvent.press(screen.getByTestId(`hora-${SEGUNDA}`));
    await fireEvent.press(screen.getByTestId('boton-volver'));
    await continuarCon(CORTE);
    expect((await screen.findByTestId(`hora-${SEGUNDA}`)).props.accessibilityState?.selected).toBe(
      true,
    );
  });

  it('si la fecha de entrada está cerrada elige el próximo día disponible y un día sin horas se lee como tal', async () => {
    simularApi([]);
    await montar(`?fecha=${HOY}`);
    await continuarCon(CORTE);
    expect((await screen.findByTestId(`dia-${MANANA}`)).props.accessibilityState?.selected).toBe(
      true,
    );
    expect(await screen.findByTestId(`hora-${HORA_MANANA}`)).toBeTruthy();
    expect(screen.getByTestId(`dia-${HOY}`).props.accessibilityLabel).toContain(
      'Sin horario ese día',
    );

    // Tocar el día cerrado muestra la leyenda corta y no deja continuar.
    await fireEvent.press(screen.getByTestId(`dia-${HOY}`));
    expect(await screen.findByTestId('sin-horarios')).toHaveTextContent('Sin horario ese día');
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();
  });

  it('si no hay ningún día disponible muestra el estado vacío, sin bucles de consultas', async () => {
    simularApi([], false);
    await montar();
    await continuarCon(CORTE);
    expect(await screen.findByTestId('sin-dias-disponibles')).toHaveTextContent(
      textos.registrarCita.sinDiasDisponibles,
    );
    expect(screen.queryByTestId('chip-lo-antes-posible')).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();
    const pedidosDias = fetchSimulado.mock.calls.filter(([url]) =>
      new URL(url).pathname.endsWith('/disponibilidad/dias'),
    );
    expect(pedidosDias).toHaveLength(1);
  });

  it('D-112: Registrar cita del barbero NO envía considerarMisCitas a disponibilidad', async () => {
    await montar();
    await continuarCon(CORTE);
    await screen.findByTestId(`hora-${PRIMERA}`);

    const urls = fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .filter((u) => u.pathname.includes('/disponibilidad'));
    expect(urls.length).toBeGreaterThanOrEqual(2);
    for (const url of urls) {
      expect(url.searchParams.has('considerarMisCitas')).toBe(false);
    }
  });
});
