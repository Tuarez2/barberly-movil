// E4D.A, T10.6: Cuenta regresiva precisa del ticket de Explorar (sin sobreestimar, redondeo
// hacia abajo) y actualización en vivo con useAhoraVisible cada 60 s solo mientras la pantalla
// está visible y al volver del segundo plano (también en TarjetaProximaCita de Mis citas).
import { act, render, screen, within } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import { AppState, type AppStateStatus } from 'react-native';

import type { CitaResumida } from '@/api/contrato';
import { TarjetaProximaCita } from '@/componentes/tarjeta-proxima-cita';
import { cuentaRegresiva, TicketProximaCita } from '@/componentes/ticket-proxima-cita';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const BASE = new Date('2026-12-06T15:00:00.000Z'); // 10:00 Guayaquil

function sumarMs(base: Date, ms: number): string {
  return new Date(base.getTime() + ms).toISOString();
}

function cita(iniciaEn: string): CitaResumida {
  const inicio = new Date(iniciaEn);
  return {
    id: '00000000-0000-4000-8000-000000000001',
    estado: 'CONFIRMADA',
    iniciaEn: inicio.toISOString(),
    terminaEn: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    anticipoVenceEn: null,
    barberia: {
      id: 'b1',
      nombre: 'La Esquina del Corte',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
    },
    servicio: { id: 's1', nombre: 'Corte clásico' },
    barbero: { id: 'p1', nombreVisible: 'Luis', urlFoto: null },
    puedeCancelar: true,
    tieneResena: false,
    puedeResenar: false,
  };
}

describe('T10.6: cuentaRegresiva (redondeo hacia abajo y umbrales exactos)', () => {
  const MIN = 60_000;
  const HORA = 60 * MIN;

  it('menos de 1 min (y ya empezada) devuelve "Ahora" sin unidad', () => {
    expect(cuentaRegresiva(sumarMs(BASE, -5 * MIN), BASE)).toEqual({
      numero: 'Ahora',
      unidad: '',
      compacta: 'Ahora',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 0), BASE)).toEqual({
      numero: 'Ahora',
      unidad: '',
      compacta: 'Ahora',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 59_999), BASE)).toEqual({
      numero: 'Ahora',
      unidad: '',
      compacta: 'Ahora',
    });
  });

  it('de 1 min a 59 min devuelve minutos hacia abajo', () => {
    expect(cuentaRegresiva(sumarMs(BASE, 1 * MIN), BASE)).toEqual({
      numero: '1',
      unidad: 'min',
      compacta: 'en 1 min',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 45 * MIN + 40_000), BASE)).toEqual({
      numero: '45',
      unidad: 'min',
      compacta: 'en 45 min',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 59 * MIN), BASE)).toEqual({
      numero: '59',
      unidad: 'min',
      compacta: 'en 59 min',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 59 * MIN + 59_000), BASE)).toEqual({
      numero: '59',
      unidad: 'min',
      compacta: 'en 59 min',
    });
  });

  it('de 60 min a 47 h 59 min devuelve solo horas hacia abajo (nunca sobreestima)', () => {
    expect(cuentaRegresiva(sumarMs(BASE, 60 * MIN), BASE)).toEqual({
      numero: '1',
      unidad: 'hora',
      compacta: 'en 1 h',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 65 * MIN), BASE)).toEqual({
      numero: '1',
      unidad: 'hora',
      compacta: 'en 1 h',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 2 * HORA + 40 * MIN), BASE)).toEqual({
      numero: '2',
      unidad: 'horas',
      compacta: 'en 2 h',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 47 * HORA + 59 * MIN), BASE)).toEqual({
      numero: '47',
      unidad: 'horas',
      compacta: 'en 47 h',
    });
  });

  it('48 h o más devuelve días hacia abajo', () => {
    expect(cuentaRegresiva(sumarMs(BASE, 48 * HORA), BASE)).toEqual({
      numero: '2',
      unidad: 'días',
      compacta: 'en 2 d',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 71 * HORA + 59 * MIN), BASE)).toEqual({
      numero: '2',
      unidad: 'días',
      compacta: 'en 2 d',
    });
    expect(cuentaRegresiva(sumarMs(BASE, 72 * HORA), BASE)).toEqual({
      numero: '3',
      unidad: 'días',
      compacta: 'en 3 d',
    });
  });
});

describe('T10.6: actualización en vivo con useAhoraVisible', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: BASE });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('actualiza el ticket cada minuto y muestra "Ahora" al bajar de 1 min', async () => {
    // 2 minutos después de BASE (10:02 Guayaquil).
    const proxima = cita(sumarMs(BASE, 2 * 60_000));
    await render(<TicketProximaCita cita={proxima} alAbrir={jest.fn()} />);

    const cuenta = () => within(screen.getByTestId('cuenta-regresiva'));
    expect(cuenta().getByText('en 2 min')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(cuenta().getByText('en 1 min')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(cuenta().getByText('Ahora')).toBeTruthy();
    expect(screen.getByTestId('ticket-proxima-cita').props.accessibilityLabel).toContain(
      'Es ahora. Abrir la cita',
    );
  });

  it('pausa el intervalo al perder foco en navegación y se pone al día al volver', async () => {
    const oyentes = new Map<string, () => void>();
    const navegacionFalsa = {
      isFocused: () => true,
      addListener: (evento: string, fn: () => void) => {
        oyentes.set(evento, fn);
        return () => oyentes.delete(evento);
      },
    };
    const proxima = cita(sumarMs(BASE, 45 * 60_000));
    await render(
      <NavigationContext.Provider value={navegacionFalsa as never}>
        <TicketProximaCita cita={proxima} alAbrir={jest.fn()} />
      </NavigationContext.Provider>,
    );

    const cuenta = () => within(screen.getByTestId('cuenta-regresiva'));
    expect(cuenta().getByText('en 45 min')).toBeTruthy();

    // Sale de la pestaña: el intervalo se detiene y el texto no cambia mientras no es visible.
    await act(async () => {
      oyentes.get('blur')?.();
    });
    await act(async () => {
      jest.advanceTimersByTime(5 * 60_000);
    });
    expect(cuenta().getByText('en 45 min')).toBeTruthy();

    // Vuelve a enfocarse: se actualiza al instante a 40 min.
    await act(async () => {
      oyentes.get('focus')?.();
    });
    expect(cuenta().getByText('en 40 min')).toBeTruthy();
  });

  it('se actualiza al instante cuando AppState vuelve a active (Ticket y TarjetaProximaCita)', async () => {
    let alCambiarApp: ((estado: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, listener) => {
      alCambiarApp = listener;
      return { remove: jest.fn() };
    });

    // 2026-12-06 23:55 Guayaquil (04:55Z del 7 dic); cita el 7 dic a las 10:00 Guayaquil (15:00Z).
    jest.setSystemTime(new Date('2026-12-07T04:55:00.000Z'));
    const proxima = cita('2026-12-07T15:00:00.000Z');
    await render(<TarjetaProximaCita cita={proxima} alVer={jest.fn()} />);

    expect(screen.getByText('Mañana')).toBeTruthy();

    // App va a segundo plano y regresa tras la medianoche local (00:05 del 7 dic = 05:05Z).
    await act(async () => {
      alCambiarApp?.('background');
    });
    jest.setSystemTime(new Date('2026-12-07T05:05:00.000Z'));
    await act(async () => {
      alCambiarApp?.('active');
    });

    expect(screen.getByText('Hoy')).toBeTruthy();
  });
});
