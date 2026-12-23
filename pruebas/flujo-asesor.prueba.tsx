// T10.81: vida de lo que el asesor guarda en memoria (D-103, RN-27): se descarta junto al salir del
// asesor, al cerrar sesión o tras 10 minutos en segundo plano; nunca antes mientras el cliente sigue
// en el flujo.
import { AppState, type AppStateStatus } from 'react-native';

import {
  descartarFlujoAsesor,
  MAXIMO_SEGUNDO_PLANO_MS,
  vigilarSegundoPlano,
} from '@/asesor/flujo-asesor';
import { fotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import {
  fotoPruebateloReserva,
  guardarFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import { guardarRestantes, guardarSimulacion, simulacionesDe } from '@/asesor/simulaciones-asesor';

let oyente: ((estado: AppStateStatus) => void) | null = null;
const quitar = jest.fn();

function llenarFlujo() {
  guardarFotoAsesor('__app__', 'data:image/jpeg;base64,Rk9UTw==');
  guardarSimulacion('c1', 's1', {
    dataUri: 'data:image/png;base64,AA',
    base64: 'AA',
    tipoMime: 'image/png',
  });
  guardarRestantes('c1', { clave: 's1', cantidad: 4, renuevaEn: null });
  guardarFotoPruebateloReserva({
    consultaEstiloId: 'c1',
    dataUri: 'data:image/png;base64,AA',
    base64: 'AA',
    tipoMime: 'image/png',
  });
}

function estaVacio() {
  return (
    fotoAsesor('__app__') === null &&
    Object.keys(simulacionesDe('c1')).length === 0 &&
    fotoPruebateloReserva('c1') === null
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  descartarFlujoAsesor();
  quitar.mockReset();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _evento: string,
    manejador: (estado: AppStateStatus) => void,
  ) => {
    oyente = manejador;
    return { remove: quitar };
  }) as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('T10.81: descarte del flujo del asesor (RN-27)', () => {
  it('descartarFlujoAsesor vacía la foto, las simulaciones y la elegida para reservar', () => {
    llenarFlujo();
    expect(estaVacio()).toBe(false);

    descartarFlujoAsesor();

    expect(estaVacio()).toBe(true);
  });

  it('con menos de 10 minutos en segundo plano no se descarta nada', () => {
    llenarFlujo();
    const parar = vigilarSegundoPlano();

    oyente?.('background');
    jest.advanceTimersByTime(MAXIMO_SEGUNDO_PLANO_MS - 1000);
    expect(estaVacio()).toBe(false);
    oyente?.('active');

    expect(estaVacio()).toBe(false);
    parar();
  });

  it('tras 10 minutos en segundo plano se descarta todo (temporizador)', () => {
    llenarFlujo();
    const parar = vigilarSegundoPlano();

    oyente?.('background');
    jest.advanceTimersByTime(MAXIMO_SEGUNDO_PLANO_MS);

    expect(estaVacio()).toBe(true);
    parar();
  });

  it('D-129: si se monta con la app ya en segundo plano, el plazo corre desde ese momento', () => {
    llenarFlujo();
    // En las pruebas `currentState` es un doble de Jest: se fija y se restaura a mano.
    const estado = AppState as { currentState: unknown };
    const anterior = estado.currentState;
    estado.currentState = 'background';
    const parar = vigilarSegundoPlano();

    jest.advanceTimersByTime(MAXIMO_SEGUNDO_PLANO_MS);

    expect(estaVacio()).toBe(true);
    estado.currentState = anterior;
    parar();
  });

  it('si el temporizador no corrió en segundo plano, al volver pasados 10 minutos se descarta', () => {
    llenarFlujo();
    const reloj = jest.spyOn(Date, 'now');
    reloj.mockReturnValue(1_000_000);
    const parar = vigilarSegundoPlano();
    oyente?.('background');
    // El sistema suspendió el JS: el tiempo pasó sin que el temporizador corriera.
    reloj.mockReturnValue(1_000_000 + MAXIMO_SEGUNDO_PLANO_MS + 5000);
    expect(estaVacio()).toBe(false);

    oyente?.('active');

    expect(estaVacio()).toBe(true);
    parar();
  });

  it('volver a primer plano cancela el temporizador', () => {
    llenarFlujo();
    const parar = vigilarSegundoPlano();
    oyente?.('background');
    jest.advanceTimersByTime(60_000);
    oyente?.('active');
    jest.advanceTimersByTime(MAXIMO_SEGUNDO_PLANO_MS * 2);

    expect(estaVacio()).toBe(false);
    parar();
  });

  it('dejar de vigilar quita la suscripción', () => {
    const parar = vigilarSegundoPlano();
    parar();
    expect(quitar).toHaveBeenCalledTimes(1);
  });
});
