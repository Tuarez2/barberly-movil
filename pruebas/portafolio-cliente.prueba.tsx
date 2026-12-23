// T10.25 (E4D.F, D-73, D-74): cliente -> "Trabajos (N)" en detalle de barberia, galeria con filtro
// por estilo, miniaturas y "N trabajos de <estilo>" en Elegir barbero, hasta 3 fotos en "Donde
// hacertelo" y verificacion de exclusion en la cache sin conexion de D-73.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { claveBarberos } from '@/api/barberias';
import { pedir } from '@/api/cliente';
import type {
  BarberiaPorEstilo,
  BarberoBarberia,
  DetalleBarberia,
  FotoPortafolio,
  ServicioBarberia,
} from '@/api/contrato';
import { esClavePersistible, sanitizarDatosPersistidos } from '@/api/persistencia-cache';
import { clavePortafolio } from '@/api/portafolio';

import DondeHacertelo from '../app/(cliente)/asesor/donde-hacertelo';
import GaleriaBarbero from '../app/(cliente)/barberias/[id]/barberos/[perfilId]/trabajos';
import DetalleBarberiaPantalla from '../app/(cliente)/barberias/[id]/index';
import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import { renderConConsultas } from './utilidades';

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const PERFIL_1 = '22222222-2222-4222-8222-222222222221';
const PERFIL_2 = '22222222-2222-4222-8222-222222222222';
const SERVICIO_ID = '33333333-3333-4333-8333-333333333331';

const DETALLE: DetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'La Navaja',
  descripcion: 'Barbería clásica',
  direccion: 'Av. 9 de Octubre 100',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  cierraA: '19:00',
  calificacionPromedio: '4.80',
  totalResenas: 12,
  esFavorita: false,
  precioDesde: '10.00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};

const SERVICIO: ServicioBarberia = {
  id: SERVICIO_ID,
  nombre: 'Fade clásico',
  descripcion: null,
  precio: '10.00',
  duracionMinutos: 30,
};

const BARBERO_CON_TRABAJOS: BarberoBarberia = {
  id: PERFIL_1,
  nombreVisible: 'Carlos',
  urlFoto: null,
  servicios: [SERVICIO_ID],
  calificacionPromedio: '4.90',
  totalResenas: 10,
  totalTrabajos: 4,
  cantidadTrabajosEstilo: 3,
  miniaturasPortafolio: [
    {
      id: '44444444-4444-4444-8444-444444444441',
      url: 'https://cdn.test/barberos/p1/portafolio-1.jpg',
      estilo: 'fade',
    },
    {
      id: '44444444-4444-4444-8444-444444444442',
      url: 'https://cdn.test/barberos/p1/portafolio-2.jpg',
      estilo: 'fade',
    },
  ],
};

const BARBERO_SIN_TRABAJOS: BarberoBarberia = {
  id: PERFIL_2,
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [SERVICIO_ID],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  cantidadTrabajosEstilo: 0,
  miniaturasPortafolio: [],
};

const FOTOS_GALERIA: FotoPortafolio[] = [
  {
    id: '55555555-5555-4555-8555-555555555551',
    perfilBarberoId: PERFIL_1,
    barberiaId: BARBERIA_ID,
    url: 'https://cdn.test/barberos/p1/portafolio-a.jpg',
    estilo: 'fade',
    descripcion: 'Fade limpio',
    creadaEn: '2026-12-07T15:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555552',
    perfilBarberoId: PERFIL_1,
    barberiaId: BARBERIA_ID,
    url: 'https://cdn.test/barberos/p1/portafolio-b.jpg',
    estilo: 'taper',
    descripcion: null,
    creadaEn: '2026-12-07T14:00:00.000Z',
  },
];

const OPCION_ESTILO: BarberiaPorEstilo = {
  barberia: {
    id: BARBERIA_ID,
    nombre: 'La Navaja',
    direccion: 'Av. 9 de Octubre 100',
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '4.80',
    totalResenas: 12,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '10.00',
  },
  servicio: SERVICIO,
  precioDesde: '10.00',
  duracionMinutos: 30,
  fotosPortafolio: [
    {
      id: '66666666-6666-4666-8666-666666666661',
      url: 'https://cdn.test/barberos/p1/fade-1.jpg',
      estilo: 'fade',
    },
    {
      id: '66666666-6666-4666-8666-666666666662',
      url: 'https://cdn.test/barberos/p1/fade-2.jpg',
      estilo: 'fade',
    },
    {
      id: '66666666-6666-4666-8666-666666666663',
      url: 'https://cdn.test/barberos/p1/fade-3.jpg',
      estilo: 'fade',
    },
  ],
};

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => mockParametros,
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  useNavigation: () => ({ getParent: () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/cliente', () => {
  const real = jest.requireActual<typeof import('@/api/cliente')>('@/api/cliente');
  return {
    ...real,
    pedir: jest.fn(),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  (pedir as jest.Mock).mockImplementation(async (ruta: string) => {
    if (ruta === `/barberias/${BARBERIA_ID}`) return { datos: DETALLE };
    if (ruta === `/barberias/${BARBERIA_ID}/servicios`) return { datos: [SERVICIO] };
    if (ruta.startsWith(`/barberias/${BARBERIA_ID}/barberos?estilo=fade`)) {
      return { datos: [BARBERO_CON_TRABAJOS, BARBERO_SIN_TRABAJOS] };
    }
    if (ruta === `/barberias/${BARBERIA_ID}/barberos`) {
      return {
        datos: [
          { ...BARBERO_CON_TRABAJOS, cantidadTrabajosEstilo: undefined },
          { ...BARBERO_SIN_TRABAJOS, cantidadTrabajosEstilo: undefined },
        ],
      };
    }
    if (ruta.includes('/portafolio?') && ruta.includes('estilo=fade')) {
      return {
        datos: [FOTOS_GALERIA[0]],
        meta: { total: 1, estilosConFotos: ['fade', 'taper'], siguienteCursor: null },
      };
    }
    if (ruta.includes('/portafolio?')) {
      return {
        datos: FOTOS_GALERIA,
        meta: { total: 2, estilosConFotos: ['fade', 'taper'], siguienteCursor: null },
      };
    }
    if (ruta.startsWith('/asesor-estilo/barberias?')) {
      return {
        datos: [OPCION_ESTILO],
        meta: { pagina: 1, limite: 10, total: 1 },
      };
    }
    return { datos: [] };
  });
});

describe('T10.25 (D-74): portafolio del cliente', () => {
  it('en detalle de barberia muestra "Trabajos (4)" y abre la galeria del barbero', async () => {
    mockParametros = { id: BARBERIA_ID };
    await renderConConsultas(<DetalleBarberiaPantalla />);

    const pestanaBarberos = await screen.findByText('Barberos');
    await fireEvent.press(pestanaBarberos);

    const botonTrabajos = await screen.findByTestId(`boton-trabajos-barbero-${PERFIL_1}`);
    expect(screen.getByText('Trabajos (4)')).toBeTruthy();

    await fireEvent.press(botonTrabajos);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/barberos/[perfilId]/trabajos',
      params: { id: BARBERIA_ID, perfilId: PERFIL_1, nombre: 'Carlos' },
    });
  });

  it('galeria del cliente muestra fotos con cachePolicy="disk" y filtra por estilo', async () => {
    const [primera, segunda] = FOTOS_GALERIA;
    if (!primera || !segunda) throw new Error('Faltan fotos de prueba');
    mockParametros = { id: BARBERIA_ID, perfilId: PERFIL_1, nombre: 'Carlos' };
    await renderConConsultas(<GaleriaBarbero />);

    const img = await screen.findByTestId(`imagen-galeria-${primera.id}`);
    expect(img.props.cachePolicy).toBe('disk');
    expect(screen.getByTestId(`foto-galeria-${segunda.id}`)).toBeTruthy();

    // D-131: solo se ofrecen los estilos con fotos, también después de filtrar.
    expect(screen.queryByTestId('filtro-estilo-mullet')).toBeNull();
    await fireEvent.press(screen.getByTestId('filtro-estilo-fade'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        expect.stringContaining('estilo=fade'),
        expect.objectContaining({ autenticado: true }),
      );
      expect(screen.queryByTestId(`foto-galeria-${segunda.id}`)).toBeNull();
    });
    expect(screen.getByTestId('filtro-estilo-taper')).toBeTruthy();
    expect(screen.queryByTestId('filtro-estilo-mullet')).toBeNull();
  });

  it('en Elegir barbero desde el asesor envía estilo y servicio, conserva Cualquiera y muestra el portafolio filtrado', async () => {
    const [primeraMiniatura] = BARBERO_CON_TRABAJOS.miniaturasPortafolio;
    if (!primeraMiniatura) throw new Error('Falta miniatura de prueba');
    mockParametros = {
      id: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      consultaEstiloId: 'c-1',
      estilo: 'fade',
    };
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByText('3 trabajos de Fade medio')).toBeTruthy();
    expect(screen.getByTestId('fila-cualquiera')).toBeTruthy();
    const miniatura = screen.getByTestId(`miniatura-barbero-${primeraMiniatura.id}`);
    expect(miniatura.props.cachePolicy).toBe('disk');

    expect(pedir).toHaveBeenCalledWith(
      `/barberias/${BARBERIA_ID}/barberos?estilo=fade&servicioId=${SERVICIO_ID}`,
      expect.objectContaining({ autenticado: true }),
    );
  });

  it('en Donde hacertelo muestra hasta 3 fotos del estilo con cachePolicy="disk" y pasa estilo al abrir reserva', async () => {
    mockParametros = { estilo: 'fade', consultaEstiloId: 'c-1' };
    await renderConConsultas(<DondeHacertelo />);

    const filaFotos = await screen.findByTestId(`fotos-estilo-barberia-${BARBERIA_ID}`);
    expect(filaFotos).toBeTruthy();
    for (const foto of OPCION_ESTILO.fotosPortafolio) {
      const img = screen.getByTestId(`foto-estilo-${foto.id}`);
      expect(img.props.cachePolicy).toBe('disk');
    }

    await fireEvent.press(screen.getByTestId(`barberia-estilo-${BARBERIA_ID}`));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: {
        id: BARBERIA_ID,
        servicioId: SERVICIO_ID,
        consultaEstiloId: 'c-1',
        estilo: 'fade',
        sinPasoServicio: '1',
      },
    });
  });

  it('D-73 / D-74: ni ["barberias", id, "barberos", { estilo }] ni el portafolio se persisten en cache sin conexion', () => {
    expect(esClavePersistible(['barberias', BARBERIA_ID, 'barberos', { estilo: 'fade' }])).toBe(
      false,
    );
    expect(esClavePersistible(claveBarberos(BARBERIA_ID, 'fade'))).toBe(false);
    expect(esClavePersistible(claveBarberos(BARBERIA_ID, undefined, SERVICIO_ID))).toBe(false);
    expect(esClavePersistible(claveBarberos(BARBERIA_ID, 'fade', SERVICIO_ID))).toBe(false);
    expect(esClavePersistible(claveBarberos(BARBERIA_ID))).toBe(true);
    expect(esClavePersistible(clavePortafolio(BARBERIA_ID, PERFIL_1))).toBe(false);
    expect(esClavePersistible(clavePortafolio(BARBERIA_ID, PERFIL_1, 'fade'))).toBe(false);

    const sanitizado = sanitizarDatosPersistidos([BARBERO_CON_TRABAJOS]);
    expect(sanitizado[0]?.miniaturasPortafolio).toEqual([]);
  });
});
