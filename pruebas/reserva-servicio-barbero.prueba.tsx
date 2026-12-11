// T3.7 y T3.10 (App 2.0): reserva pasos 1 y 2 (RES-01, RES-02, RN-23, BUS-10, D-26). El paso 3 se prueba en
// reserva-fecha-hora.prueba.tsx (T3.8).
// Se simula fetch para usar las consultas reales de servicios y barberos de la barbería.
import { fireEvent, screen, within } from '@testing-library/react-native';

import type { BarberoBarberia, ServicioBarberia } from '@/api/contrato';

import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import ReservaServicio from '../app/(cliente)/barberias/[id]/reserva/servicio';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
// T1: goBack del navegador padre (quita la ruta `reserva` entera, sin desmontar lo de abajo).
const mockCerrarFlujo = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeVolver = true;
let mockTienePadre = true;
let mockIndicePadre = 1;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({
    getParent: () =>
      mockTienePadre
        ? {
            canGoBack: () => true,
            getState: () => ({ index: mockIndicePadre }),
            goBack: mockCerrarFlujo,
          }
        : undefined,
  }),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => mockPuedeVolver,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: 'Corte a tijera y máquina',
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
const CEJAS: ServicioBarberia = {
  id: '55555555-5555-4555-8555-555555555555',
  nombre: 'Cejas',
  descripcion: null,
  precio: '5.00',
  duracionMinutos: 15,
};

const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id, BARBA.id],
  calificacionPromedio: '4.80',
  totalResenas: 12,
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

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function api(servicios: ServicioBarberia[] = [CORTE, BARBA, CEJAS]) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: servicios });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [LUIS, MARIO] });
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
  });
}

describe('T3.7: reserva, pasos 1 y 2', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID };
    mockPuedeVolver = true;
    mockTienePadre = true;
    mockIndicePadre = 1;
  });

  it('RES-01: el paso 1 lista los servicios activos; se elige uno y Continuar abre el paso 2 con él', async () => {
    api();
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<ReservaServicio />);

    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    await responder();
    expect(await screen.findByText('Corte')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 4' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Elige tu servicio.' })).toBeTruthy();
    expect(screen.getByText('Barba')).toBeTruthy();
    expect(screen.getByText('Cejas')).toBeTruthy();
    expect(new URL(fetchSimulado.mock.calls[0]?.[0] ?? '').pathname).toBe(
      `/api/v1/barberias/${ID}/servicios`,
    );

    // Sin elección, Continuar está deshabilitado.
    expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    await fireEvent.press(screen.getByRole('radio', { name: 'Barba, 20 min, $10.50' }));
    expect(
      screen.getByRole('radio', { name: 'Barba, 20 min, $10.50' }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    });
    expect(mockEmpujar).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });
  });

  it('RES-13: con el mismo servicio del asesor, la consulta sigue al paso 2', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c1' };
    api();
    await renderConConsultas(<ReservaServicio />);

    expect(
      (
        await screen.findByRole('radio', {
          name: 'Corte, Corte a tijera y máquina · 30 min, $25.00',
        })
      ).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c1' },
    });
  });

  it('RES-13: al cambiar el servicio del asesor, la consulta se descarta', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c1' };
    api();
    await renderConConsultas(<ReservaServicio />);

    await fireEvent.press(await screen.findByRole('radio', { name: 'Barba, 20 min, $10.50' }));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });
  });

  it('el paso 1 sin servicios muestra el vacío', async () => {
    api([]);
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('sin-servicios')).toBeTruthy();
    expect(screen.getByText('Esta barbería aún no publica servicios.')).toBeTruthy();
  });

  it('un error de red en el paso 1 se muestra con Reintentar', async () => {
    fetchSimulado.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('error-reserva')).toBeTruthy();
    api();
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    expect(await screen.findByText('Corte')).toBeTruthy();
  });

  it('Volver del paso 1 regresa al detalle', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('RN-23: el paso 2 solo muestra los barberos que ofrecen el servicio, más Cualquiera disponible', async () => {
    mockParametros = { id: ID, servicioId: BARBA.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByText('Luis')).toBeTruthy();
    expect(screen.queryByText('Mario')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 4' })).toBeTruthy();
    expect(screen.getByRole('header', { name: '¿Quién te atiende?' })).toBeTruthy();
    expect(screen.getByText('Barba · 20 min')).toBeTruthy();
    expect(screen.getByTestId('fila-cualquiera')).toBeTruthy();
  });

  it('RN-23 y T10.5: con Corte aparecen los dos barberos con su promedio o Nuevo', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    const filaLuis = await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    expect(within(filaLuis).getByText('Luis')).toBeTruthy();
    expect(within(filaLuis).getByTestId('calificacion-barbero')).toHaveTextContent('★ 4.8 (12)');
    expect(filaLuis.props.accessibilityLabel).toBe('Luis, ★ 4.8 (12), Corte · Barba');

    const filaMario = screen.getByTestId(`fila-barbero-${MARIO.id}`);
    expect(within(filaMario).getByText('Mario')).toBeTruthy();
    expect(within(filaMario).getByTestId('calificacion-barbero')).toHaveTextContent('Nuevo');
    expect(filaMario.props.accessibilityLabel).toBe('Mario, Nuevo, Corte');
  });

  it('RES-02: se elige un barbero y Continuar abre el paso 3 con servicio y barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Mario');

    await fireEvent.press(screen.getByTestId(`fila-barbero-${MARIO.id}`));
    expect(within(screen.getByTestId('barra-barbero')).getByText('Mario')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: MARIO.id },
    });
  });

  it('RES-02: Cualquiera disponible abre el paso 3 sin barberoId', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    await fireEvent.press(
      await screen.findByRole('radio', {
        name: 'Cualquiera disponible, Te asignamos uno al confirmar.',
      }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('RN-23: si ningún barbero ofrece el servicio, no hay Cualquiera y se puede elegir otro', async () => {
    mockParametros = { id: ID, servicioId: CEJAS.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('sin-barberos')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro servicio' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('un servicio que ya no está activo pide elegir otro', async () => {
    mockParametros = { id: ID, servicioId: '99999999-9999-4999-8999-999999999999' };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('servicio-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();
  });

  it('NO_ENCONTRADO en el paso 2 avisa que la barbería no está disponible', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    fetchSimulado.mockImplementation(async () =>
      respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } }),
    );
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
  });

  it('Volver sin historial (enlace directo) reemplaza por el detalle de la barbería', async () => {
    mockPuedeVolver = false;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('DATOS_INVALIDOS (id mal formado) se muestra como no disponible, sin Reintentar', async () => {
    mockParametros = { id: 'no-es-un-uuid' };
    fetchSimulado.mockImplementation(async () =>
      respuesta(400, { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Inválido' } }),
    );
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar')).toBeNull();
  });
});

describe('E4D.G T1: Cerrar (X) sale de toda la reserva', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID };
    mockPuedeVolver = true;
    mockTienePadre = true;
    mockIndicePadre = 1;
  });

  it('sin haber elegido nada cierra directo, sin pedir confirmación', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(screen.queryByTestId('boton-confirmar-salir')).toBeNull();
    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
    // Sale del flujo entero (navegador padre), no retrocede un paso.
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('con un servicio elegido pide confirmar; "Seguir reservando" no cierra y "Salir" sí', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');
    await fireEvent.press(screen.getByRole('radio', { name: 'Barba, 20 min, $10.50' }));

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    expect(await screen.findByText('Perderás lo que elegiste hasta ahora.')).toBeTruthy();
    expect(mockCerrarFlujo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-seguir-reservando'));
    expect(mockCerrarFlujo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));
    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
  });

  it('en el paso 2 con el servicio ya elegido también pide confirmación', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Luis');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));

    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
  });

  it('sin navegador padre (enlace directo) vuelve al detalle de la barbería', async () => {
    mockTienePadre = false;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(mockCerrarFlujo).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('padre sin pantalla debajo (abierta desde una notificación): no sube de navegador y vuelve al detalle', async () => {
    mockIndicePadre = 0;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(mockCerrarFlujo).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('sin navegador padre al reprogramar vuelve al detalle de la cita', async () => {
    mockTienePadre = false;
    const CITA = '99999999-9999-4999-8999-999999999999';
    mockParametros = { id: ID, servicioId: CORTE.id, reprogramarCitaId: CITA };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Luis');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));

    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/citas/[id]',
      params: { id: CITA },
    });
  });
});
