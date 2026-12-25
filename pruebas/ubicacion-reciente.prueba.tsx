// D-140 (T10.293): «Cerca de ti» responde al instante con una posición reciente, usa una de hasta un
// día si la nueva no llega y distingue la ubicación apagada. La posición vive solo en memoria.
import { reiniciarFiltros } from '@/explorar/filtros';
import {
  EDAD_MAXIMA_POSICION,
  EDAD_MAXIMA_RESPALDO,
  metrosEntre,
  obtenerUbicacion,
  olvidarUbicacion,
  TIEMPO_LIMITE_UBICACION,
  ubicacionConocida,
} from '@/utilidades/ubicacion';

const mockUltima = jest.fn();
const mockActual = jest.fn();
const mockEncendida = jest.fn();

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getLastKnownPositionAsync: (...a: unknown[]) => mockUltima(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockActual(...a),
  hasServicesEnabledAsync: () => mockEncendida(),
  Accuracy: { Balanced: 3 },
}));

const posicion = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } });
const nunca = () => new Promise(() => undefined);

beforeEach(() => {
  jest.useFakeTimers();
  reiniciarFiltros();
  mockUltima.mockReset().mockResolvedValue(null);
  mockActual.mockReset().mockResolvedValue(posicion(-1.05, -80.45));
  mockEncendida.mockReset().mockResolvedValue(true);
});

afterEach(() => jest.useRealTimers());

it('con una posición reciente responde sin esperar la nueva', async () => {
  mockUltima.mockResolvedValue(posicion(-1.05444, -80.45444));
  mockActual.mockImplementation(nunca);

  const resultado = await obtenerUbicacion();

  // A 3 decimales (RN-BUS-A).
  expect(resultado).toMatchObject({ estado: 'ok', coordenadas: { lat: -1.054, lng: -80.454 } });
  expect(mockUltima).toHaveBeenCalledWith({ maxAge: EDAD_MAXIMA_POSICION });
});

it.each([
  ['cambió de forma apreciable', -1.06, true],
  ['apenas cambió', -1.0551, false],
])('la nueva solo se entrega si %s', async (_, latitud, cambia) => {
  mockUltima.mockResolvedValue(posicion(-1.054, -80.454));
  mockActual.mockResolvedValue(posicion(latitud, -80.454));

  const resultado = await obtenerUbicacion();
  if (resultado.estado !== 'ok') throw new Error(resultado.estado);

  expect(await resultado.actualizacion).toEqual(cambia ? { lat: latitud, lng: -80.454 } : null);
});

it('la que ya está en memoria sirve sin volver a preguntar al teléfono', async () => {
  await obtenerUbicacion();
  mockUltima.mockClear();
  mockActual.mockImplementation(nunca);

  expect(await obtenerUbicacion()).toMatchObject({ estado: 'ok' });
  expect(mockUltima).not.toHaveBeenCalled();
});

it('al cerrar sesión o cambiar de cuenta la posición en memoria se olvida', async () => {
  await obtenerUbicacion();
  reiniciarFiltros();
  mockUltima.mockClear();

  await obtenerUbicacion();

  expect(mockUltima).toHaveBeenCalledWith({ maxAge: EDAD_MAXIMA_POSICION });
});

it('si la nueva no llega a tiempo usa la última de hasta 24 horas', async () => {
  mockActual.mockImplementation(nunca);
  mockUltima.mockImplementation(async ({ maxAge }: { maxAge: number }) =>
    maxAge === EDAD_MAXIMA_RESPALDO ? posicion(-1.02, -80.4) : null,
  );

  const pendiente = obtenerUbicacion();
  await jest.advanceTimersByTimeAsync(TIEMPO_LIMITE_UBICACION);

  expect(await pendiente).toEqual({ estado: 'ok', coordenadas: { lat: -1.02, lng: -80.4 } });
});

it.each([
  [true, 'tiempo-agotado'],
  [false, 'apagada'],
])('sin posición y con la ubicación encendida=%s responde %s', async (encendida, estado) => {
  mockActual.mockImplementation(nunca);
  mockEncendida.mockResolvedValue(encendida);

  const pendiente = obtenerUbicacion();
  await jest.advanceTimersByTimeAsync(TIEMPO_LIMITE_UBICACION);

  expect(await pendiente).toEqual({ estado });
});

it.each([
  [true, 'error'],
  [false, 'apagada'],
])('si falla con la ubicación encendida=%s responde %s', async (encendida, estado) => {
  mockActual.mockRejectedValue(new Error('sin señal'));
  mockEncendida.mockResolvedValue(encendida);

  expect(await obtenerUbicacion()).toEqual({ estado });
});

// Android sin señal no agota el tiempo: rechaza. Fallar y agotarse siguen el mismo orden.
describe.each([
  [
    'falla',
    () => mockActual.mockRejectedValue(new Error('Current location is unavailable')),
    'error',
  ],
  ['se agota', () => mockActual.mockImplementation(nunca), 'tiempo-agotado'],
])('cuando la posición nueva %s', (_, preparar, sinNinguna) => {
  const haceHoras = posicion(-1.02, -80.4);
  const conUltimaDelDia = () =>
    mockUltima.mockImplementation(async ({ maxAge }: { maxAge: number }) =>
      maxAge === EDAD_MAXIMA_RESPALDO ? haceHoras : null,
    );

  const pedir = async () => {
    preparar();
    const pendiente = obtenerUbicacion();
    await jest.advanceTimersByTimeAsync(TIEMPO_LIMITE_UBICACION);
    return pendiente;
  };

  it('con la ubicación apagada lo dice, aunque haya una de hace horas', async () => {
    conUltimaDelDia();
    mockEncendida.mockResolvedValue(false);

    expect(await pedir()).toEqual({ estado: 'apagada' });
  });

  it('encendida, usa la última conocida de hasta 24 horas', async () => {
    conUltimaDelDia();

    expect(await pedir()).toEqual({ estado: 'ok', coordenadas: { lat: -1.02, lng: -80.4 } });
  });

  it(`encendida y sin ninguna, responde ${sinNinguna}`, async () => {
    expect(await pedir()).toEqual({ estado: sinNinguna });
  });
});

it('mide la distancia en metros', () => {
  expect(metrosEntre({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 })).toBeCloseTo(1112, -1);
});

it('D-145, RN-BUS-A: la posición conocida sale de la memoria, sin consultar al teléfono', async () => {
  olvidarUbicacion();
  expect(ubicacionConocida()).toBeNull();

  mockUltima.mockResolvedValue(posicion(-1.05444, -80.45444));
  mockActual.mockImplementation(nunca);
  await obtenerUbicacion();
  mockUltima.mockClear();

  expect(ubicacionConocida()).toEqual({ lat: -1.054, lng: -80.454 });
  expect(mockUltima).not.toHaveBeenCalled();
  olvidarUbicacion();
  expect(ubicacionConocida()).toBeNull();
});
