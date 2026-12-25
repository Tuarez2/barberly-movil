// E4D.BJ (D-143, T10.309): pagar el anticipo es lo principal de la barra del detalle.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { AppState } from 'react-native';

import type { CitaConFoto } from '@/api/contrato';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import DetalleCita from '../app/(cliente)/citas/[id]';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const ID = '00000000-0000-4000-8000-000000000001';
const AHORA = Date.parse('2026-12-01T12:00:00.000Z');

let mockCambio: string | undefined;
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({
    id: '00000000-0000-4000-8000-000000000001',
    cambio: mockCambio,
  }),
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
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

function cita(cambios: Partial<CitaConFoto> = {}, venceEn = '2026-12-01T12:58:59.000Z') {
  return {
    id: ID,
    estado: 'PENDIENTE',
    iniciaEn: '2026-12-02T15:30:00.000Z',
    terminaEn: '2026-12-02T16:15:00.000Z',
    duracionReserva: 45,
    precioReserva: '18.00',
    notas: null,
    anticipoVenceEn: venceEn,
    barberia: {
      id: '00000000-0000-4000-8000-0000000000b1',
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Estrada 123',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: -2.17,
      longitud: -79.9,
    },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Degradado' },
    barbero: {
      id: '00000000-0000-4000-8000-0000000000a1',
      nombreVisible: 'Andrés',
      urlFoto: null,
    },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    cancelableHastaEn: '2026-12-02T13:30:00.000Z',
    anticipoPagado: null,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    politicaAnticipo: {
      monto: '3.00',
      venceEn,
      zonaHoraria: 'America/Guayaquil',
      minutosMinCancelacion: 120,
      devolucionHastaEn: '2026-12-02T13:30:00.000Z',
      condiciones: 'Si no llegas pierdes el anticipo.',
    },
    ...cambios,
  } as CitaConFoto;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const pagos = () => fetchSimulado.mock.calls.filter(([url]) => url.endsWith('/anticipo'));

// Devuelve cómo cambiar la cita en el servidor y releerla, como tras reprogramar.
async function abrir(inicial: CitaConFoto) {
  let servida = inicial;
  const cliente = crearClienteConsultas();
  fetchSimulado.mockImplementation(async (url) => {
    const datos = url.endsWith('/anticipo')
      ? { url: `${process.env.EXPO_PUBLIC_URL_API}/pagos/prueba?firma=prueba` }
      : url.endsWith(`/citas/${ID}`)
        ? servida
        : url.endsWith('/devolucion')
          ? null
          : [];
    return { ok: true, status: 200, json: () => Promise.resolve({ datos }) } as unknown as Response;
  });
  await renderConConsultas(<DetalleCita />, cliente);
  await screen.findByTestId('detalle-cita');
  return async (cambios: Partial<CitaConFoto>) => {
    servida = { ...servida, ...cambios };
    await act(async () => cliente.invalidateQueries());
  };
}

const casilla = () => screen.getByRole('checkbox', { name: textos.anticipo.acepto });
const pagar = () => screen.getByTestId('boton-pagar-anticipo');

let navegador: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockCambio = undefined;
  jest.useFakeTimers({ now: AHORA, advanceTimers: true });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  navegador = jest
    .spyOn(WebBrowser, 'openBrowserAsync')
    .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
});

afterEach(() => {
  onlineManager.setOnline(true);
  navegador.mockRestore();
  jest.useRealTimers();
});

describe('D-143: la barra del detalle con el anticipo pendiente', () => {
  it('muestra el plazo, la casilla, el botón con el monto y cambiar o cancelar debajo', async () => {
    await abrir(cita());

    const barra = within(screen.getByTestId('barra-pago'));
    expect(barra.getByTestId('tiempo-para-pagar').props.accessibilityLabel).toMatch(
      /^Te quedan 58:5\d para pagar$/,
    );
    expect(barra.getByRole('checkbox', { name: textos.anticipo.acepto })).toBeTruthy();
    expect(barra.getByRole('button', { name: 'Pagar $3.00 de anticipo' })).toBeEnabled();
    expect(barra.getByTestId('boton-cambiar-cita')).toBeTruthy();
    expect(barra.getByTestId('boton-cancelar')).toBeTruthy();
    // La tarjeta conserva montos, condiciones y el aviso de prueba, sin casilla ni botón.
    const tarjeta = within(screen.getByTestId('anticipo-cita'));
    expect(tarjeta.getByText('Anticipo de $3.00')).toBeTruthy();
    expect(tarjeta.getByText(textos.anticipo.prueba)).toBeTruthy();
    expect(tarjeta.queryByRole('checkbox')).toBeNull();
    expect(tarjeta.queryByTestId('boton-pagar-anticipo')).toBeNull();
  });

  it('empieza sin marcar aunque ya la hubiera aceptado antes', async () => {
    await abrir(cita({ anticipoAceptadoEn: '2026-12-01T12:00:00.000Z' }));

    expect(casilla()).not.toBeChecked();
    // Con la casilla a la vista, la tarjeta no repite que está aceptada.
    expect(screen.queryByText(textos.anticipo.aceptada)).toBeNull();
  });

  it('reprogramar a otra hora cambia la fecha límite y se vuelve a pedir', async () => {
    const releer = await abrir(cita());
    await fireEvent.press(casilla());
    expect(casilla()).toBeChecked();

    const devolucionHastaEn = '2026-12-03T13:30:00.000Z';
    await releer({
      iniciaEn: '2026-12-03T15:30:00.000Z',
      terminaEn: '2026-12-03T16:15:00.000Z',
      politicaAnticipo: { ...cita().politicaAnticipo!, devolucionHastaEn },
    });

    await waitFor(() => expect(casilla()).not.toBeChecked());
    await fireEvent.press(pagar());
    expect(pagos()).toHaveLength(0);
    expect(screen.getByText(textos.anticipo.faltaAceptar)).toBeTruthy();
  });

  it('cambiar solo de barbero a la misma hora la deja marcada', async () => {
    const releer = await abrir(cita());
    await fireEvent.press(casilla());

    await releer({
      barbero: {
        id: '00000000-0000-4000-8000-0000000000a2',
        nombreVisible: 'Erick',
        urlFoto: null,
      },
    });

    expect((await screen.findAllByText(/Erick/)).length).toBeGreaterThan(0);
    expect(casilla()).toBeChecked();
  });

  it('volver del navegador sin pagar no la desmarca', async () => {
    navegador.mockResolvedValue({ type: WebBrowser.WebBrowserResultType.CANCEL });
    const releer = await abrir(cita());
    await fireEvent.press(casilla());
    await fireEvent.press(pagar());
    await waitFor(() => expect(navegador).toHaveBeenCalledTimes(1));
    // Como la deja la API al iniciar el cobro: aceptada y todavía sin pagar.
    await releer({ anticipoAceptadoEn: '2026-12-01T12:00:00.000Z' });
    const lecturas = () =>
      fetchSimulado.mock.calls.filter(([url]) => url.endsWith(`/citas/${ID}`)).length;
    const antes = lecturas();

    // La app vuelve al frente y relee la cita.
    await act(async () => {
      for (const [, avisar] of jest.mocked(AppState.addEventListener).mock.calls) avisar('active');
    });

    await waitFor(() => expect(lecturas()).toBeGreaterThan(antes));
    expect(casilla()).toBeChecked();
  });

  it('ya pagado, la tarjeta dice que la política está aceptada', async () => {
    await abrir(
      cita({
        estado: 'CONFIRMADA',
        anticipoVenceEn: null,
        anticipoAceptadoEn: '2026-12-01T12:00:00.000Z',
        anticipoPagado: '3.00',
      }),
    );

    expect(screen.getByText(textos.anticipo.aceptada)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('sin aceptar no paga y marca la casilla; aceptando, paga', async () => {
    await abrir(cita());

    await fireEvent.press(pagar());
    expect(screen.getByText('Acepta la política para continuar')).toBeTruthy();
    expect(haptica.error).toHaveBeenCalledTimes(1);
    expect(pagos()).toHaveLength(0);

    await fireEvent.press(casilla());
    expect(screen.queryByText('Acepta la política para continuar')).toBeNull();
    await fireEvent.press(pagar());

    await waitFor(() => expect(navegador).toHaveBeenCalledTimes(1));
    expect(pagos()).toHaveLength(1);
  });

  it('un doble toque abre el pago una sola vez', async () => {
    await abrir(cita());
    await fireEvent.press(casilla());

    // Los dos toques llegan antes de que la pantalla se vuelva a dibujar.
    await act(async () => {
      void fireEvent.press(pagar());
      void fireEvent.press(pagar());
    });

    await waitFor(() => expect(navegador).toHaveBeenCalledTimes(1));
    expect(pagos()).toHaveLength(1);
  });

  it('fuera de plazo y sin conexión conserva las dos explicaciones', async () => {
    await abrir(cita({ puedeCancelar: false, cancelableHastaEn: null }));

    await act(async () => onlineManager.setOnline(false));

    const barra = within(screen.getByTestId('barra-pago'));
    expect(barra.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(barra.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
  });

  it('cancelada sin haber pagado no dice que la política está aceptada', async () => {
    await abrir(
      cita({
        estado: 'CANCELADA',
        anticipoVenceEn: null,
        anticipoAceptadoEn: '2026-12-01T12:00:00.000Z',
      }),
    );

    expect(screen.getByTestId('anticipo-cita')).toBeTruthy();
    expect(screen.queryByText(textos.anticipo.aceptada)).toBeNull();
  });

  it('sin conexión el botón se apaga', async () => {
    await abrir(cita());

    await act(async () => onlineManager.setOnline(false));

    expect(pagar()).toBeDisabled();
    expect(pagos()).toHaveLength(0);
  });

  it('al vencer el plazo, la barra deja de ofrecer el pago', async () => {
    await abrir(cita({}, '2026-12-01T12:00:30.000Z'));
    expect(pagar()).toBeTruthy();

    await act(async () => jest.advanceTimersByTime(31_000));

    expect(screen.queryByTestId('boton-pagar-anticipo')).toBeNull();
    expect(screen.queryByTestId('tiempo-para-pagar')).toBeNull();
    expect(screen.getByTestId('barra-activa')).toBeTruthy();
    expect(screen.getByText(textos.anticipo.vencido)).toBeTruthy();
  });

  it('fuera del plazo para cambiar o cancelar, pagar sigue junto al contacto', async () => {
    await abrir(cita({ puedeCancelar: false, cancelableHastaEn: null }));

    const barra = within(screen.getByTestId('barra-pago'));
    expect(barra.getByTestId('boton-pagar-anticipo')).toBeTruthy();
    expect(barra.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(barra.getByRole('button', { name: /Llamar/ })).toBeTruthy();
    expect(barra.queryByTestId('boton-cambiar-cita')).toBeNull();
    expect(barra.queryByTestId('boton-cancelar')).toBeNull();
  });

  it('una cita confirmada no ofrece pagar', async () => {
    await abrir(cita({ estado: 'CONFIRMADA' }));

    expect(screen.queryByTestId('boton-pagar-anticipo')).toBeNull();
    expect(screen.getByTestId('barra-activa')).toBeTruthy();
  });
});

describe('D-146: el importe cambió desde el Resumen', () => {
  it.each([
    { cambio: '1', avisos: 1 },
    { cambio: undefined, avisos: 0 },
  ])('con cambio=$cambio muestra $avisos aviso', async ({ cambio, avisos }) => {
    mockCambio = cambio;
    await abrir(cita());

    expect(screen.queryAllByText('El anticipo cambió: ahora es $3.00.')).toHaveLength(avisos);
  });

  it('con cambio=nuevo dice que se pide anticipo', async () => {
    mockCambio = 'nuevo';
    await abrir(cita());

    expect(screen.getByText('Para esta cita se pide un anticipo de $3.00.')).toBeTruthy();
  });
});
