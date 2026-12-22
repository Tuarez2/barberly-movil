// E4D.H (T10.40, O4, D-83, RN-PAU-A, RN-PAU-B, RN-NOT-D):
// Barbería pausada en detalle (con/sin fecha de regreso), favoritas (TarjetaBarberia y FilaBarberia),
// textos de error nuevos (BARBERIA_PAUSADA, ANTICIPO_SUPERA_PRECIO) y aviso CITA_SERVICIO_CAMBIADO.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ErrorApi } from '@/api/cliente';
import type {
  BarberiaListada,
  BarberoBarberia,
  DetalleBarberia,
  ServicioBarberia,
} from '@/api/contrato';
import { FilaBarberia } from '@/componentes/fila-barberia';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { citaDeAviso, destinoDeAviso } from '@/notificaciones/push';
import { mensajeDeError } from '@/textos/errores';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => ({ id: '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90' }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte clásico',
  descripcion: 'Corte a tijera y máquina',
  precio: '12.00',
  duracionMinutos: 30,
};

const BARBEROS: BarberoBarberia[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombreVisible: 'Luis',
    urlFoto: null,
    servicios: [CORTE.id],
    calificacionPromedio: '4.90',
    totalResenas: 5,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

const BARBERIA_PAUSADA: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion: 'Barbería de barrio.',
  direccion: 'Av. Amazonas 123',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: false,
  visibleParaClientes: false,
  fechaRegresoEn: null,
  calificacionPromedio: '4.80',
  totalResenas: 10,
  cierraA: null,
  esFavorita: true,
  precioDesde: '12.00',
  latitud: null,
  longitud: null,
  horarios: [
    { diaSemana: 1, horaApertura: '09:00', horaCierre: '18:00', inicioPausa: null, finPausa: null },
  ],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
  cierres: [],
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function mockearDetalle(detalle: DetalleBarberia) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, { datos: [CORTE], meta: { total: 1 } });
    }
    if (ruta.endsWith('/barberos')) {
      return respuesta(200, { datos: BARBEROS, meta: { total: 1 } });
    }
    return respuesta(200, { datos: detalle });
  });
}

describe('T10.40: O4 barbería pausada y avisos O6 en la app móvil', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('RN-PAU-A / D-83: detalle de barbería pausada sin fecha muestra Cerrada temporalmente y oculta Reservar y asesor', async () => {
    mockearDetalle(BARBERIA_PAUSADA);
    await renderConConsultas(<Detalle />);

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.getByText('Cerrada temporalmente')).toBeTruthy();
    expect(screen.getByTestId('aviso-barberia-pausada')).toBeTruthy();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
    expect(screen.queryByText('Descubre tu estilo')).toBeNull();

    // Tocar un servicio no abre el flujo de reserva.
    const filaServicio = screen.getByTestId(`fila-servicio-${CORTE.id}`);
    fireEvent.press(filaServicio);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('RN-PAU-B / D-83: detalle de barbería pausada con fechaRegresoEn muestra la fecha en zona horaria local', async () => {
    // 2026-12-20T05:00:00.000Z = 20 de diciembre 00:00 en America/Guayaquil (UTC-5).
    mockearDetalle({
      ...BARBERIA_PAUSADA,
      fechaRegresoEn: '2026-12-20T05:00:00.000Z',
    });
    await renderConConsultas(<Detalle />);

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.getByText(/Cerrada temporalmente · regresa 20 de diciembre/i)).toBeTruthy();
    expect(screen.getByTestId('aviso-barberia-pausada')).toHaveTextContent(/20 de diciembre/i);
    expect(screen.queryByTestId('boton-reservar')).toBeNull();
  });

  it('D-83 (Favoritas): TarjetaBarberia y FilaBarberia muestran Cerrada temporalmente cuando la barbería está pausada', async () => {
    const barberiaFavoritaPausada: BarberiaListada = {
      id: ID,
      nombre: 'Clásica Norte',
      direccion: 'Av. Amazonas 123',
      urlPortada: null,
      abierta: false,
      visibleParaClientes: false,
      fechaRegresoEn: '2026-12-20T05:00:00.000Z',
      calificacionPromedio: '4.80',
      totalResenas: 10,
      esFavorita: true,
      distanciaKm: null,
      proximoHorarioHoy: null,
      abreEn: null,
      precioDesde: '12.00',
      zonaHoraria: 'America/Guayaquil',
    };

    const { rerender } = await render(
      <TarjetaBarberia barberia={barberiaFavoritaPausada} alPresionar={jest.fn()} />,
    );
    expect(screen.getByText('Cerrada temporalmente')).toBeTruthy();
    expect(screen.queryByText(/Libre hoy/)).toBeNull();

    await rerender(<FilaBarberia barberia={barberiaFavoritaPausada} alPresionar={jest.fn()} />);
    expect(screen.getByText('Cerrada temporalmente')).toBeTruthy();
  });

  it('D-83: traduce los errores BARBERIA_PAUSADA y ANTICIPO_SUPERA_PRECIO a mensajes claros', () => {
    expect(mensajeDeError(new ErrorApi('BARBERIA_PAUSADA', 409, 'x'))).toMatch(
      /cerrada temporalmente/i,
    );
    expect(mensajeDeError(new ErrorApi('ANTICIPO_SUPERA_PRECIO', 409, 'x'))).toMatch(
      /anticipo.*supera/i,
    );
  });

  it('RN-NOT-D: el aviso CITA_SERVICIO_CAMBIADO abre el detalle de la cita para cliente y barbero', () => {
    const aviso = { tipo: 'CITA_SERVICIO_CAMBIADO', citaId: 'cita-123' };
    expect(citaDeAviso(aviso, false)).toBe('cita-123');
    expect(citaDeAviso(aviso, true)).toBe('cita-123');
    expect(destinoDeAviso(aviso, false)).toBe('/citas/cita-123');
    expect(destinoDeAviso(aviso, true)).toBe('/agenda/citas/cita-123');
  });
});
