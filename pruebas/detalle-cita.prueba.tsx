// T3.9 parte 2: detalle de una cita del cliente y su cancelación (RES-09, RES-10, RN-13, HU-RES-02,
// PO-08, PO-09) y "Ver mi cita" desde Cita lista. Se simula fetch para usar las consultas y la
// mutación reales contra GET /citas/:id y PATCH /citas/:id/cancelar.
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { claveCita } from '@/api/citas';
import type { Cita, EstadoCita } from '@/api/contrato';
import { textos } from '@/textos';

import ReservaExito from '../app/(cliente)/barberias/[id]/reserva/exito';
import DetalleCita from '../app/(cliente)/citas/[id]';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

const ID = '00000000-0000-4000-8000-000000000001';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockDescartarHasta = jest.fn();
const mockResetPadre = jest.fn();
let mockRutasPadre: {
  key?: string;
  name: string;
  state?: { index: number; routes: { key?: string; name: string }[] };
}[] = [];
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({
    getParent: () => ({
      reset: mockResetPadre,
      getState: () => ({ routes: mockRutasPadre }),
    }),
  }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    dismissTo: mockDescartarHasta,
    canGoBack: () => true,
  }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function cita(estado: EstadoCita, cambios: Partial<Cita> = {}): Cita {
  return {
    id: ID,
    estado,
    iniciaEn: '2026-12-01T15:30:00.000Z',
    terminaEn: '2026-12-01T16:15:00.000Z',
    duracionReserva: 45,
    precioReserva: '18.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
    },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Degradado' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    ...cambios,
  };
}

// 30 nov a las 10:00 en Guayaquil.
const CANCELADA_EN = '2026-11-30T15:00:00.000Z';

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let citaServidor: Cita;
let respuestaCancelar: () => Response | Promise<Response>;

function api() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const ruta = new URL(url).pathname;
    if (opciones?.method === 'PATCH' && ruta.endsWith(`/citas/${ID}/cancelar`)) {
      return respuestaCancelar();
    }
    if (ruta.endsWith(`/citas/${ID}`)) return respuesta(200, { datos: citaServidor });
    // Sin el detalle de la barbería: portada vacía y hora de Ecuador.
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
  });
}

function pedidosCancelar() {
  return fetchSimulado.mock.calls.filter(([, opciones]) => opciones?.method === 'PATCH');
}

function cuerpoCancelar(): unknown {
  const [, opciones] = pedidosCancelar().at(-1) ?? [];
  return JSON.parse(String(opciones?.body));
}

function error(status: number, codigo: string, detalles?: unknown) {
  return () => respuesta(status, { error: { codigo, mensaje: 'mensaje crudo', detalles } });
}

async function abrirDetalle() {
  mockParametros = { id: ID };
  await renderConConsultas(<DetalleCita />);
  return screen.findByTestId('detalle-cita');
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  citaServidor = cita('CONFIRMADA');
  respuestaCancelar = () => {
    const cancelada = cita('CANCELADA', { canceladaEn: CANCELADA_EN, puedeCancelar: false });
    // Tras cancelar, el servidor ya la devuelve cancelada (la caché se invalida y se vuelve a pedir).
    citaServidor = cancelada;
    return respuesta(200, { datos: cancelada });
  };
  api();
});

describe('T3.9: detalle de la cita y cancelar', () => {
  it('RES-10: cancela sin motivo, sin mandar el campo, y la pantalla pasa a Cancelada', async () => {
    await abrirDetalle();
    expect(screen.getByText('Confirmada')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    expect(screen.getByText(textos.detalleCita.hoja.texto)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    await waitFor(() => expect(pedidosCancelar()).toHaveLength(1));
    expect(cuerpoCancelar()).toEqual({});
    expect(await screen.findByText('Cancelada el 30 nov.')).toBeTruthy();
    expect(screen.getByText('Cancelada')).toBeTruthy();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    expect(screen.getByTestId('boton-reservar-de-nuevo')).toBeTruthy();
    expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.citaCancelada);
  });

  it.each([
    ['la cita ya quedó cancelada', true],
    ['la cita sigue confirmada', false],
  ])('D-140: cancelar sin respuesta a tiempo, cuando %s', async (_, aplicada) => {
    respuestaCancelar = () => {
      if (aplicada) citaServidor = cita('CANCELADA', { canceladaEn: CANCELADA_EN });
      return new Promise<Response>(() => undefined);
    };
    await abrirDetalle();
    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    jest.useFakeTimers();
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
    await act(() => jest.advanceTimersByTimeAsync(25_000));
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    jest.useRealTimers();

    if (aplicada) {
      expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.citaCancelada);
      await waitFor(() => expect(screen.queryByTestId('boton-confirmar-cancelar')).toBeNull());
    } else {
      expect(
        await screen.findByText('No pudimos confirmarlo; puede que sí se haya guardado.'),
      ).toBeTruthy();
      expect(screen.getByTestId('boton-confirmar-cancelar')).not.toBeBusy();
      expect(anunciar).not.toHaveBeenCalledWith(textos.confirmaciones.citaCancelada);
    }
  });

  it('D-140: sin red al volver a leer, el botón no se queda en espera', async () => {
    respuestaCancelar = () => new Promise<Response>(() => undefined);
    await abrirDetalle();
    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    jest.useFakeTimers();
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
    fetchSimulado.mockImplementation(async () => {
      throw new TypeError('Network request failed');
    });
    await act(() => jest.advanceTimersByTimeAsync(25_000));
    await act(() => jest.advanceTimersByTimeAsync(5_000));
    jest.useRealTimers();

    expect(
      await screen.findByText('No pudimos confirmarlo; puede que sí se haya guardado.'),
    ).toBeTruthy();
    expect(screen.getByTestId('boton-confirmar-cancelar')).not.toBeBusy();
  });

  it('D-140: mientras se vuelve a leer la cita no se puede cancelar otra vez', async () => {
    respuestaCancelar = () => new Promise<Response>(() => undefined);
    await abrirDetalle();
    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    jest.useFakeTimers();
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
    // La relectura tampoco responde.
    fetchSimulado.mockImplementation(() => new Promise<Response>(() => undefined));
    await act(() => jest.advanceTimersByTimeAsync(25_000));

    expect(screen.getByTestId('boton-confirmar-cancelar')).toBeBusy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
    expect(pedidosCancelar()).toHaveLength(1);
    // Tampoco se puede cerrar la hoja: el resultado se perdería.
    await fireEvent.press(screen.getByTestId('hoja-cancelar-fondo-velo'));
    expect(screen.getByTestId('boton-confirmar-cancelar')).toBeTruthy();

    await act(() => jest.advanceTimersByTimeAsync(60_000));
    jest.useRealTimers();
  });

  it('RES-10: cancela con el motivo recortado y lo muestra en la nota', async () => {
    respuestaCancelar = () => {
      citaServidor = cita('CANCELADA', {
        canceladaEn: CANCELADA_EN,
        motivoCancelacion: 'Me salió un viaje',
        puedeCancelar: false,
      });
      return respuesta(200, { datos: citaServidor });
    };
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), '  Me salió un viaje  ');
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    await waitFor(() => expect(pedidosCancelar()).toHaveLength(1));
    expect(cuerpoCancelar()).toEqual({ motivo: 'Me salió un viaje' });
    expect(await screen.findByText('Cancelada el 30 nov · Me salió un viaje')).toBeTruthy();
  });

  it('RN-13: fuera de plazo (puedeCancelar falso) no ofrece cancelar y mantiene el ícono de llamar sin duplicar abajo', async () => {
    citaServidor = cita('CONFIRMADA', { puedeCancelar: false });
    await abrirDetalle();

    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    expect(screen.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.getByText(textos.detalleCita.fueraDePlazo(true))).toBeTruthy();
    // D-101: con celular, WhatsApp va en la tarjeta y Llamar en la barra.
    expect(screen.getByTestId('boton-whatsapp-barberia')).toBeTruthy();
    expect(screen.getByTestId('boton-llamar')).toBeTruthy();
    expect(pedidosCancelar()).toHaveLength(0);
  });

  it('RN-13: CANCELACION_TARDIA cierra la hoja y pasa a fuera de plazo con el teléfono de `detalles`', async () => {
    respuestaCancelar = error(409, 'CANCELACION_TARDIA', { telefono: '+593 4 600 0000' });
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    expect(await screen.findByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.getByText(textos.detalleCita.fueraDePlazo(true))).toBeTruthy();
    // T8.29 + T8.59: el ícono de llamar ya está arriba; el número de `detalles` es fijo, sin WhatsApp ni Llamar duplicado.
    expect(screen.getByTestId('boton-llamar-barberia')).toBeTruthy();
    expect(screen.queryByTestId('boton-llamar')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
  });

  it('PO-09: TRANSICION_INVALIDA cierra la hoja, avisa y vuelve a pedir la cita', async () => {
    respuestaCancelar = error(409, 'TRANSICION_INVALIDA');
    await abrirDetalle();
    const pedidosAntes = fetchSimulado.mock.calls.filter(([url]) =>
      new URL(url).pathname.endsWith(`/citas/${ID}`),
    ).length;

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    citaServidor = cita('COMPLETADA', { puedeCancelar: false });
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    expect(await screen.findByTestId('aviso-cancelar')).toBeTruthy();
    expect(screen.getByText('Esta cita ya cambió de estado y no se puede cancelar.')).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    await waitFor(() =>
      expect(
        fetchSimulado.mock.calls.filter(([url]) => new URL(url).pathname.endsWith(`/citas/${ID}`))
          .length,
      ).toBeGreaterThan(pedidosAntes),
    );
    expect(await screen.findByText('Completada')).toBeTruthy();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
  });

  it('en cita activa muestra Cambiar cita sobre Cancelar cita, cada una en una línea', async () => {
    await abrirDetalle();

    const acciones = screen.getByTestId('acciones-barra-cita');
    expect(acciones).not.toHaveStyle({ flexDirection: 'row' });
    for (const etiqueta of [textos.detalleCita.cambiarCita.boton, textos.detalleCita.cancelar]) {
      expect(within(acciones).getByText(etiqueta).props.numberOfLines).toBe(1);
    }
  });

  it('RES-09: una cita cancelada muestra la nota y Reservar de nuevo consulta la barbería', async () => {
    citaServidor = cita('CANCELADA', {
      canceladaEn: CANCELADA_EN,
      motivoCancelacion: 'Me salió un viaje',
      puedeCancelar: false,
    });
    await abrirDetalle();

    expect(screen.getByTestId('nota-cancelada')).toBeTruthy();
    expect(screen.getByText('Cancelada el 30 nov · Me salió un viaje')).toBeTruthy();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    // Este fetch simulado responde 404 a la barbería: Reservar de nuevo avisa y no navega (D-59).
    await fireEvent.press(screen.getByTestId('boton-reservar-de-nuevo'));
    expect(await screen.findByText('Esta barbería ya no está disponible.')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('E4B.L, D-80: si la barbería canceló con poco aviso, lo dice y ofrece Elegir otra hora', async () => {
    citaServidor = cita('CANCELADA', {
      canceladaEn: CANCELADA_EN,
      motivoCancelacion: 'Corte de luz',
      cancelacionTardia: true,
      puedeCancelar: false,
    });
    await abrirDetalle();

    expect(screen.getByTestId('aviso-cancelacion-tardia')).toBeTruthy();
    expect(screen.getByText(textos.detalleCita.canceladaTardia)).toBeTruthy();
    expect(screen.queryByTestId('nota-cancelada')).toBeNull();
    const boton = screen.getByTestId('boton-reservar-de-nuevo');
    expect(screen.getByText('Elegir otra hora')).toBeTruthy();
    expect(screen.queryByText('Reservar de nuevo')).toBeNull();
    // Reserva de nuevo el mismo servicio y barbero: con la barbería en 404, avisa y no navega.
    await fireEvent.press(boton);
    expect(await screen.findByText('Esta barbería ya no está disponible.')).toBeTruthy();
  });

  it('E4B.L: cancelada por el cliente o a tiempo: sigue Reservar de nuevo sin el aviso', async () => {
    citaServidor = cita('CANCELADA', {
      canceladaEn: CANCELADA_EN,
      motivoCancelacion: null,
      cancelacionTardia: false,
      puedeCancelar: false,
    });
    await abrirDetalle();

    expect(screen.queryByTestId('aviso-cancelacion-tardia')).toBeNull();
    expect(screen.getByText('Reservar de nuevo')).toBeTruthy();
  });
});

describe('T3.9 y T10.131: Ver mi cita desde Cita lista', () => {
  it('rearma el stack del cliente en una sola acción reutilizando (pestanas) con Explorar activo', async () => {
    const rutaPestanas = {
      key: '(pestanas)-existente',
      name: '(pestanas)',
      state: {
        index: 1,
        routes: [
          { key: 'explorar-1', name: 'explorar' },
          { key: 'citas-1', name: 'citas' },
        ],
      },
    };
    mockRutasPadre = [rutaPestanas, { key: 'reserva-1', name: 'barberias/[id]/reserva' }];
    mockParametros = { id: BARBERIA_ID, citaId: ID };
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveCita(ID), cita('CONFIRMADA'));
    await renderConConsultas(<ReservaExito />, cliente);

    await fireEvent.press(await screen.findByTestId('boton-ver-mi-cita'));
    expect(mockDescartarHasta).not.toHaveBeenCalled();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(mockResetPadre).toHaveBeenCalledWith({
      index: 1,
      stale: false,
      routes: [
        {
          ...rutaPestanas,
          state: { ...rutaPestanas.state, index: 0 },
        },
        { name: 'citas/[id]/index', params: { id: ID } },
      ],
    });
  });

  it('usa la ruta de respaldo para (pestanas) si no existe en el stack padre', async () => {
    mockRutasPadre = [{ key: 'reserva-1', name: 'barberias/[id]/reserva' }];
    mockParametros = { id: BARBERIA_ID, citaId: ID };
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveCita(ID), cita('CONFIRMADA'));
    await renderConConsultas(<ReservaExito />, cliente);

    await fireEvent.press(await screen.findByTestId('boton-ver-mi-cita'));
    expect(mockResetPadre).toHaveBeenCalledWith({
      index: 1,
      stale: false,
      routes: [{ name: '(pestanas)' }, { name: 'citas/[id]/index', params: { id: ID } }],
    });
  });
});
