// D-135, RES-13: «Dónde hacértelo» abre la barbería con el servicio marcado, y reservar desde ahí no
// pierde el corte ni la consulta del asesor.
import { fireEvent, screen, within } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import type { BarberoBarberia, DetalleBarberia, ServicioBarberia } from '@/api/contrato';
import { textos } from '@/textos';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePathname: () => '/barberias',
  usePreventRemove: jest.fn(),
  useNavigation: () => undefined,
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: jest.fn(), perfil: { id: 'u1' }, invitado: false }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '18.00',
  duracionMinutos: 45,
};
const BARBA: ServicioBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Barba',
  descripcion: null,
  precio: '10.00',
  duracionMinutos: 20,
};

const BARBERIA: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion: null,
  direccion: 'Av. Amazonas 123',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '0.00',
  totalResenas: 0,
  cierraA: null,
  esFavorita: false,
  precioDesde: '10.00',
  latitud: null,
  longitud: null,
  horarios: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
  cierres: [],
};

const BARBEROS: BarberoBarberia[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombreVisible: 'Luis',
    urlFoto: null,
    servicios: [CORTE.id, BARBA.id],
    calificacionPromedio: '4.80',
    totalResenas: 12,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c-1', estilo: 'fade' };
  globalThis.fetch = jest.fn(async (url: string) => {
    const ruta = new URL(url).pathname;
    const datos = ruta.endsWith('/servicios')
      ? [BARBA, CORTE]
      : ruta.endsWith('/barberos')
        ? BARBEROS
        : ruta.endsWith(`/barberias/${ID}`)
          ? BARBERIA
          : [];
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 10, total: 0 } }),
    } as unknown as Response;
  }) as unknown as typeof fetch;
});

async function abrir() {
  await renderConConsultas(<Detalle />);
  await screen.findByText('Barba');
}

const barra = () =>
  within(screen.getByTestId('barra-reserva-barberia')).getByRole('button', {
    name: /reservar/i,
  });
const fila = (servicio: ServicioBarberia) => screen.getByTestId(`fila-servicio-${servicio.id}`);
const marcado = (servicio: ServicioBarberia) =>
  Boolean(fila(servicio).props.accessibilityState?.selected);

const conCorte = {
  pathname: '/(cliente)/barberias/[id]/reserva/barbero',
  params: {
    id: ID,
    servicioId: CORTE.id,
    consultaEstiloId: 'c-1',
    estilo: 'fade',
    sinPasoServicio: '1',
  },
};

describe('D-135, RES-13: la barbería abierta desde «Dónde hacértelo»', () => {
  it('llega con el servicio marcado y al reservar lleva el corte y la consulta', async () => {
    await abrir();
    expect(marcado(CORTE)).toBe(true);
    expect(marcado(BARBA)).toBe(false);

    await fireEvent.press(barra());

    expect(mockEmpujar).toHaveBeenCalledWith(conCorte);
  });

  it('con otro servicio no viajan, y al volver al original se recuperan', async () => {
    await abrir();

    await fireEvent.press(fila(BARBA));
    soltarFrenos();
    await fireEvent.press(barra());
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id, sinPasoServicio: '1' },
    });

    soltarFrenos();
    await fireEvent.press(fila(CORTE));
    soltarFrenos();
    await fireEvent.press(barra());
    expect(mockEmpujar).toHaveBeenLastCalledWith(conCorte);
  });

  it('si el servicio de la ruta ya no está, abre sin nada marcado y sin error', async () => {
    mockParametros = { ...mockParametros, servicioId: '99999999-9999-4999-8999-999999999999' };
    await abrir();

    expect(marcado(CORTE)).toBe(false);
    expect(marcado(BARBA)).toBe(false);
    expect(screen.queryByTestId('error-detalle')).toBeNull();
    expect(screen.queryByText(textos.detalleBarberia.noDisponible)).toBeNull();
  });
});
