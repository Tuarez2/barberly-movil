// «Dónde hacértelo» (D-135, IA-05): ubicación a tiempo, lenta, sin permiso y negada; aviso de lejanía
// y de única opción; títulos de sección al cargar más; simulación en memoria; y las coordenadas fuera
// de lo que se guarda en el teléfono (RN-BUS-A, RN-27, RN-IA-B).
import { dehydrate } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import { olvidarUbicacion } from '@/utilidades/ubicacion';
import { pedir } from '@/api/cliente';
import type { BarberiaPorEstilo } from '@/api/contrato';
import { debePersistirConsulta, sanitizarDatosPersistidos } from '@/api/persistencia-cache';
import { descartarSimulaciones, guardarSimulacion } from '@/asesor/simulaciones-asesor';
import { textos } from '@/textos';

import DondeHacertelo from '../app/(cliente)/asesor/donde-hacertelo';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockPermisoActual = jest.fn();
const mockPedirPermiso = jest.fn();
const mockUltimaPosicion = jest.fn();
const mockPosicionActual = jest.fn();
const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockPermisoActual(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockPedirPermiso(...a),
  getLastKnownPositionAsync: (...a: unknown[]) => mockUltimaPosicion(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockPosicionActual(...a),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useNavigation: () => ({}),
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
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
jest.mock('@/api/cliente', () => {
  const real = jest.requireActual<typeof import('@/api/cliente')>('@/api/cliente');
  return { ...real, pedir: jest.fn() };
});

const t = textos.asesor;
const POSICION = { coords: { latitude: -0.944123, longitude: -80.729456 } };
const SIMULADA = 'data:image/jpeg;base64,c2ltdWxhZGE=';

function opcion(
  id: string,
  distanciaKm: number | null,
  cambios: Partial<BarberiaPorEstilo['barberia']> = {},
): BarberiaPorEstilo {
  return {
    barberia: {
      id,
      nombre: `Barbería ${id}`,
      direccion: 'Av. Principal 1',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      abierta: true,
      calificacionPromedio: '4.80',
      totalResenas: 8,
      esFavorita: false,
      distanciaKm,
      proximoHorarioHoy: null,
      abreEn: null,
      precioDesde: '5.00',
      visibleParaClientes: true,
      fechaRegresoEn: null,
      ...cambios,
    },
    servicio: {
      id: `servicio-${id}`,
      nombre: 'Fade clásico',
      descripcion: null,
      precio: '18.00',
      duracionMinutos: 45,
    },
    precioDesde: '18.00',
    duracionMinutos: 45,
    fotosPortafolio: [],
  };
}

// Las páginas que responde la API, con y sin coordenadas. La distancia solo llega con ellas.
let paginas: BarberiaPorEstilo[][] = [];

function rutas(): URLSearchParams[] {
  return (pedir as jest.Mock).mock.calls.map(
    ([ruta]) => new URLSearchParams(String(ruta).split('?')[1]),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  descartarSimulaciones();
  // La posición en memoria no pasa de un caso al siguiente.
  olvidarUbicacion();
  mockParametros = { estilo: 'fade', consultaEstiloId: 'c-1' };
  mockPermisoActual.mockResolvedValue({ status: 'granted' });
  mockPedirPermiso.mockResolvedValue({ status: 'granted' });
  mockUltimaPosicion.mockResolvedValue(POSICION);
  mockPosicionActual.mockResolvedValue(POSICION);
  paginas = [[opcion('a', 1), opcion('b', 5)]];
  (pedir as jest.Mock).mockImplementation(async (ruta: string) => {
    const parametros = new URLSearchParams(ruta.split('?')[1]);
    const conUbicacion = parametros.has('lat');
    const pagina = Number(parametros.get('pagina'));
    const total = paginas.flat().length;
    const limite = paginas[0]?.length ?? 10;
    const datos = (paginas[pagina - 1] ?? []).map((fila) =>
      conUbicacion ? fila : { ...fila, barberia: { ...fila.barberia, distanciaKm: null } },
    );
    return { datos, meta: { pagina, limite, total } };
  });
});

async function abrir(cliente = crearClienteConsultas()) {
  const vista = await renderConConsultas(<DondeHacertelo />, cliente);
  await screen.findByTestId('barberia-estilo-a');
  return vista;
}

const cargarMas = () => fireEvent(screen.getByTestId('lista-donde-hacertelo'), 'endReached');

describe('D-135: encabezado', () => {
  it('dice el corte y cuántas barberías lo hacen, sin descripción', async () => {
    await abrir();

    expect(screen.getByText('Fade medio')).toBeTruthy();
    expect(screen.getByText('2 barberías hacen este corte')).toBeTruthy();
    expect(screen.queryByText(/Barberías que hacen/)).toBeNull();
  });
});

describe('D-135, RN-BUS-A: ubicación', () => {
  it('con permiso usa la ubicación sola: la primera consulta ya va por cercanía', async () => {
    await abrir();

    expect(rutas().map((parametros) => parametros.get('lat'))).toEqual(['-0.944']);
    expect(rutas()[0]?.get('lng')).toBe('-80.729');
    expect(screen.queryByTestId('boton-ver-cercanas')).toBeNull();
    expect(mockPedirPermiso).not.toHaveBeenCalled();
  });

  it('si tarda más de 1,5 s sale por precio, no se reordena sola y se aplica al tocar', async () => {
    jest.useFakeTimers();
    try {
      let llegar: (posicion: unknown) => void = () => undefined;
      mockUltimaPosicion.mockReturnValue(
        new Promise((resolver) => {
          llegar = resolver;
        }),
      );
      await renderConConsultas(<DondeHacertelo />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1400);
      });
      expect(screen.getByTestId('esqueleto-donde-hacertelo')).toBeTruthy();
      expect(pedir).not.toHaveBeenCalled();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(200);
      });
      await screen.findByTestId('barberia-estilo-a');
      await act(async () => {
        llegar(POSICION);
      });
      expect(rutas()).toHaveLength(1);
      expect(rutas()[0]?.has('lat')).toBe(false);

      await fireEvent.press(screen.getByTestId('boton-ver-cercanas'));
      await waitFor(() => expect(rutas().at(-1)?.get('lat')).toBe('-0.944'));
      await waitFor(() => expect(screen.queryByTestId('boton-ver-cercanas')).toBeNull());
      expect(mockPedirPermiso).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('sin permiso ordena por precio y lo pide solo al tocar el botón', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    await abrir();
    expect(rutas()[0]?.has('lat')).toBe(false);
    expect(mockPedirPermiso).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-ver-cercanas'));

    await waitFor(() => expect(rutas().at(-1)?.get('lat')).toBe('-0.944'));
    expect(rutas().at(-1)?.get('pagina')).toBe('1');
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('boton-ver-cercanas')).toBeNull());
  });

  it('con el permiso negado sigue por precio y lo dice como en Explorar', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'denied' });
    mockPedirPermiso.mockResolvedValue({ status: 'denied' });
    await abrir();

    await fireEvent.press(screen.getByTestId('boton-ver-cercanas'));

    expect(await screen.findByText(textos.explorar.ubicacionNegada)).toBeTruthy();
    expect(rutas().every((parametros) => !parametros.has('lat'))).toBe(true);
    expect(screen.getByTestId('boton-ver-cercanas')).toBeTruthy();
  });

  it('si falla la lista por cercanía sigue la de precio y el botón la vuelve a pedir', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'undetermined' });
    const responder = (pedir as jest.Mock).getMockImplementation() as (ruta: string) => unknown;
    let fallar = true;
    (pedir as jest.Mock).mockImplementation(async (ruta: string) => {
      if (fallar && ruta.includes('lat=')) throw new Error('sin red');
      return responder(ruta);
    });
    await abrir();

    await fireEvent.press(screen.getByTestId('boton-ver-cercanas'));

    expect(await screen.findByTestId('error-cercania')).toBeTruthy();
    expect(screen.getByTestId('barberia-estilo-a')).toBeTruthy();
    expect(screen.queryByTestId('error-donde-hacertelo')).toBeNull();
    expect(screen.queryByText(t.sinUbicacion)).toBeNull();

    fallar = false;
    await fireEvent.press(screen.getByTestId('boton-ver-cercanas'));

    await waitFor(() => expect(screen.queryByTestId('error-cercania')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('boton-ver-cercanas')).toBeNull());
  });

  it('RN-BUS-A: las coordenadas no están en lo que se guarda en el teléfono', async () => {
    const cliente = crearClienteConsultas();
    await abrir(cliente);
    const enMemoria = JSON.stringify(
      cliente
        .getQueryCache()
        .getAll()
        .map((consulta) => consulta.queryKey),
    );
    expect(enMemoria).toContain('-80.729');

    const guardado = JSON.stringify(
      sanitizarDatosPersistidos(
        dehydrate(cliente, { shouldDehydrateQuery: debePersistirConsulta }),
      ),
    );

    expect(guardado).not.toContain('-0.944');
    expect(guardado).not.toContain('-80.729');
  });
});

describe('D-135: lejanía y única opción', () => {
  it('si la más cercana está a más de 50 km avisa y deja volver a las otras opciones', async () => {
    paginas = [[opcion('a', 260), opcion('b', 300)]];
    await abrir();

    expect(screen.getByText(t.sinCercanas)).toBeTruthy();
    expect(screen.queryByTestId('seccion-mas-lejos')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-otras-opciones'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('con cercanas y lejanas pone «Más lejos» una vez y «Sin ubicación» al final, también al cargar más', async () => {
    paginas = [
      [opcion('a', 5), opcion('b', 60)],
      [opcion('c', 80), opcion('d', null)],
    ];
    await abrir();
    expect(screen.getAllByTestId('seccion-mas-lejos')).toHaveLength(1);

    await cargarMas();
    await screen.findByTestId('barberia-estilo-d');

    expect(screen.getAllByText(t.masLejos)).toHaveLength(1);
    expect(screen.getAllByText(t.sinUbicacion)).toHaveLength(1);
    expect(screen.queryByTestId('aviso-todas-lejos')).toBeNull();
  });

  it('si las lejanas empiezan en la segunda página, el título sale allí', async () => {
    paginas = [
      [opcion('a', 5), opcion('b', 20)],
      [opcion('c', 70), opcion('d', 90)],
    ];
    await abrir();
    expect(screen.queryByTestId('seccion-mas-lejos')).toBeNull();

    await cargarMas();
    await screen.findByTestId('barberia-estilo-d');

    expect(screen.getAllByTestId('seccion-mas-lejos')).toHaveLength(1);
  });

  it.each([
    ['cerca', 3, t.unicaBarberia],
    ['lejos', 260, t.unicaBarberiaLejos],
    ['sin coordenadas', null, t.unicaBarberia],
  ])('con una sola %s da un solo aviso y deja volver', async (_caso, km, mensaje) => {
    paginas = [[opcion('a', km)]];
    await abrir();

    expect(screen.getByText(mensaje)).toBeTruthy();
    expect(screen.getByText('1 barbería hace este corte')).toBeTruthy();
    expect(screen.queryByText(t.sinCercanas)).toBeNull();
    expect(screen.getAllByTestId('boton-otras-opciones')).toHaveLength(1);
  });

  it('sin ubicación no habla de distancias', async () => {
    mockPermisoActual.mockResolvedValue({ status: 'denied' });
    paginas = [[opcion('a', 260), opcion('b', null)]];
    await abrir();

    expect(screen.queryByText(t.sinCercanas)).toBeNull();
    expect(screen.queryByText(t.masLejos)).toBeNull();
    expect(screen.queryByText(t.sinUbicacion)).toBeNull();
  });
});

describe('D-135, RN-27, RN-IA-B: simulación', () => {
  const simulacion = { dataUri: SIMULADA, base64: 'c2ltdWxhZGE=', tipoMime: 'image/jpeg' };

  it('si está en memoria para la consulta y el corte, la muestra sin caché de disco', async () => {
    guardarSimulacion('c-1', 'fade', simulacion);
    await abrir();

    const imagen = screen.getByTestId('imagen-simulacion');
    expect(imagen.props.cachePolicy).toBe('none');
    expect(JSON.stringify(imagen.props.source)).toContain(SIMULADA);
    expect(screen.getByText(t.asiTeQuedaria)).toBeTruthy();
    expect(screen.getByText(t.imagenSimulada)).toBeTruthy();
  });

  it.each([
    ['otra consulta', 'c-2', 'fade'],
    ['otro corte', 'c-1', 'mullet'],
  ])('no muestra la de %s', async (_caso, consulta, estilo) => {
    guardarSimulacion(consulta, estilo, simulacion);
    await abrir();

    expect(screen.queryByTestId('simulacion-donde-hacertelo')).toBeNull();
  });

  it('nunca la lee de la ruta', async () => {
    mockParametros = { ...mockParametros, simulacion: SIMULADA, dataUri: SIMULADA };
    await abrir();

    expect(screen.queryByTestId('simulacion-donde-hacertelo')).toBeNull();
  });
});

describe('D-135: tarjeta de cada barbería', () => {
  const NOMBRE_LARGO = 'Señorío Añejo Barbería y Salón de Caballeros del Centro Histórico';
  const foto = {
    id: 'f1',
    perfilBarberoId: 'p1',
    barberiaId: 'a',
    url: 'https://cdn.test/f1.jpg',
    estilo: 'fade' as const,
    descripcion: null,
    creadaEn: '2026-12-07T15:00:00.000Z',
  };

  it('muestra el nombre completo en hasta 2 líneas, calificación y distancia, dirección y servicio', async () => {
    paginas = [[opcion('a', 1.2, { nombre: NOMBRE_LARGO }), opcion('b', 5)]];
    await abrir();

    expect(screen.getByText(NOMBRE_LARGO).props.numberOfLines).toBe(2);
    expect(screen.getByTestId('linea-barberia-a').props.children).toBe(
      '★\u00A04.8\u00A0(8) · A\u00A01,2\u00A0km',
    );
    expect(screen.getAllByText('Av. Principal 1')).toHaveLength(2);
    expect(screen.getAllByText('Servicio: Fade clásico')).toHaveLength(2);
    expect(screen.getAllByText('$18 · 45 min')).toHaveLength(2);
    expect(screen.queryByText(/Desde/)).toBeNull();
  });

  it('con fotos pone el título «Trabajos…»; sin fotos, no', async () => {
    paginas = [[{ ...opcion('a', 1), fotosPortafolio: [foto] }, opcion('b', 5)]];
    await abrir();

    expect(screen.getAllByText(t.trabajosConCorte)).toHaveLength(1);
    expect(screen.queryByTestId('fotos-estilo-barberia-b')).toBeNull();

    await fireEvent(screen.getByTestId('foto-estilo-f1'), 'error', { nativeEvent: { error: 'x' } });
    expect(screen.queryByText(t.trabajosConCorte)).toBeNull();
  });

  it('«Reservar» va al flujo de hoy y el resto abre la barbería, los dos con el corte y la consulta', async () => {
    await abrir();

    await fireEvent.press(screen.getByTestId('reservar-estilo-a'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: {
        id: 'a',
        servicioId: 'servicio-a',
        consultaEstiloId: 'c-1',
        estilo: 'fade',
        sinPasoServicio: '1',
      },
    });

    soltarFrenos();
    await fireEvent.press(screen.getByTestId('barberia-estilo-a'));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: 'a', servicioId: 'servicio-a', consultaEstiloId: 'c-1', estilo: 'fade' },
    });
  });

  it('son dos acciones separadas para el lector de pantalla', async () => {
    await abrir();

    expect(screen.getByRole('button', { name: 'Reservar en Barbería a' })).toBeTruthy();
    const abrirBarberia = screen.getByTestId('barberia-estilo-a');
    expect(abrirBarberia.props.accessibilityLabel).toContain('Barbería a');
    expect(abrirBarberia.props.accessibilityLabel).toContain(
      'Servicio: Fade clásico, $18 · 45 min',
    );
  });
});
