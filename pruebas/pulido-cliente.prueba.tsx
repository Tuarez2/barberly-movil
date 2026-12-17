// Pruebas del paquete E4B.P (T8.59): próxima apertura con pausas/cierres, salto del paso 1
// (3 pasos y Atrás al detalle), compartir en Cita lista sin datos del cliente y detalle de barbería.
import { fireEvent, screen, within } from '@testing-library/react-native';
import { Share, StyleSheet } from 'react-native';

import { claveBarberia } from '@/api/barberias';
import { claveCita } from '@/api/citas';
import type { BarberoBarberia, DetalleBarberia, ServicioBarberia } from '@/api/contrato';
import { progresoPaso } from '@/reserva/estado-reserva';
import { estadoAperturaBarberia } from '@/utilidades/apertura';

import DetalleBarberiaPantalla from '../app/(cliente)/barberias/[id]/index';
import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import ReservaExito from '../app/(cliente)/barberias/[id]/reserva/exito';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const CITA_ID = '00000000-0000-4000-8000-000000000099';
const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte clásico',
  descripcion: 'Corte a tijera y máquina.',
  precio: '12.00',
  duracionMinutos: 30,
};
const BARBERO: BarberoBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombreVisible: 'Carlos Mendoza',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '4.90',
  totalResenas: 15,
  totalTrabajos: 2,
  miniaturasPortafolio: [
    { id: 'f1', url: 'https://archivos.prueba/corte-1.jpg', estilo: 'fade' },
    { id: 'f2', url: 'https://archivos.prueba/corte-2.jpg', estilo: 'french-crop' },
  ],
};

const BARBERIA_BASE: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion:
    'Barbería tradicional con más de veinte años de trayectoria atendiendo cortes clásicos, degradados modernos, perfilado de barba con toalla caliente y asesoría personalizada.',
  direccion: 'Av. Amazonas 123',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '4.80',
  totalResenas: 12,
  cierraA: '20:00',
  esFavorita: false,
  precioDesde: '12.00',
  latitud: -2.17,
  longitud: -79.9,
  horarios: [
    {
      diaSemana: 1,
      horaApertura: '09:00',
      horaCierre: '18:00',
      inicioPausa: '13:00',
      finPausa: '14:00',
    },
    {
      diaSemana: 2,
      horaApertura: '09:00',
      horaCierre: '18:00',
      inicioPausa: null,
      finPausa: null,
    },
  ],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};

let mockParametros: Record<string, string> = {};
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
let mockPuedeVolver = false;

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => undefined }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    dismissTo: mockDismissTo,
    canGoBack: () => mockPuedeVolver,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = { id: ID };
  mockPuedeVolver = false;
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T8.59: estadoAperturaBarberia (zona horaria, pausas y cierres)', () => {
  it('muestra "Cerrada · abre a las 9:00" antes de abrir hoy', () => {
    // Lunes 2026-12-07 08:00 Guayaquil (13:00Z).
    const texto = estadoAperturaBarberia(
      { ...BARBERIA_BASE, abierta: false, cierraA: null },
      new Date('2026-12-07T13:00:00.000Z'),
    );
    expect(texto).toBe('Cerrada · abre a las 9:00');
  });

  it('respeta la pausa del mediodía y anuncia la reapertura de la tarde', () => {
    // Lunes 2026-12-07 13:15 Guayaquil (18:15Z), pausa 13:00-14:00.
    const texto = estadoAperturaBarberia(
      { ...BARBERIA_BASE, abierta: false, cierraA: null },
      new Date('2026-12-07T18:15:00.000Z'),
    );
    expect(texto).toBe('Cerrada · abre a las 14:00');
  });

  it('cuando ya cerró hoy anuncia "Cerrada · abre mañana 9:00"', () => {
    // Lunes 2026-12-07 19:00 Guayaquil (2026-12-08T00:00:00Z).
    const texto = estadoAperturaBarberia(
      { ...BARBERIA_BASE, abierta: false, cierraA: null },
      new Date('2026-12-08T00:00:00.000Z'),
    );
    expect(texto).toBe('Cerrada · abre mañana 9:00');
  });

  it('respeta cierres programados y salta al siguiente día hábil', () => {
    // Martes 2026-12-08 19:00 Guayaquil (2026-12-09T00:00:00Z) → próximo lunes 9:00.
    // Con cierre el lunes 14 todo el día, salta al martes 15 9:00.
    const texto = estadoAperturaBarberia(
      {
        ...BARBERIA_BASE,
        abierta: false,
        cierraA: null,
        cierres: [
          {
            iniciaEn: '2026-12-14T05:00:00.000Z',
            terminaEn: '2026-12-15T05:00:00.000Z',
          },
        ],
      },
      new Date('2026-12-09T00:00:00.000Z'),
    );
    expect(texto).toBe('Cerrada · abre el martes 9:00');
  });
});

describe('T8.59: salto del paso 1 en Reserva', () => {
  it('progresoPaso reduce el flujo a 3 pasos cuando sinPasoServicio es verdadero', () => {
    expect(progresoPaso(2, true)).toEqual({ paso: 1, totalPasos: 3 });
    expect(progresoPaso(3, true)).toEqual({ paso: 2, totalPasos: 3 });
    expect(progresoPaso(4, true)).toEqual({ paso: 3, totalPasos: 3 });
    expect(progresoPaso(2, false)).toEqual({ paso: 2, totalPasos: 4 });
  });

  it('ReservaBarbero muestra "Paso 1 de 3" y Atrás regresa al detalle de la barbería', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, sinPasoServicio: '1' };
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [BARBERO] });
      return respuesta(404, {});
    });

    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Carlos Mendoza');

    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 3' })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });
});

describe('T8.59: Cita lista (compartir sin datos del cliente y sin re-pedir foto)', () => {
  it('comparte solo barbería, fecha, hora y dirección, y no vuelve a pedir foto si ya existe', async () => {
    const compartir = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    mockParametros = { id: ID, citaId: CITA_ID };

    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveBarberia(ID), BARBERIA_BASE);
    cliente.setQueryData(claveCita(CITA_ID), {
      id: CITA_ID,
      estado: 'CONFIRMADA',
      iniciaEn: '2026-12-08T15:00:00.000Z',
      terminaEn: '2026-12-08T15:30:00.000Z',
      duracionReserva: 30,
      precioReserva: '12.00',
      notas: null,
      barberia: {
        id: ID,
        nombre: 'Clásica Norte',
        direccion: 'Av. Amazonas 123',
        telefono: '+593991234567',
      },
      servicio: { id: CORTE.id, nombre: 'Corte clásico' },
      barbero: { id: BARBERO.id, nombreVisible: 'Carlos Mendoza', urlFoto: null },
      urlFotoReferencia: 'https://archivos.prueba/ref.jpg',
      puedeCancelar: true,
      canceladaEn: null,
      motivoCancelacion: null,
    });

    await renderConConsultas(<ReservaExito />, cliente);

    expect(await screen.findByTestId('boton-calendario-exito')).toBeTruthy();
    expect(screen.getByTestId('foto-referencia-lista')).toBeTruthy();
    expect(screen.queryByTestId('foto-referencia-vacia')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-compartir-exito'));
    expect(compartir).toHaveBeenCalledTimes(1);
    const mensaje = compartir.mock.calls[0]?.[0]?.message ?? '';
    expect(mensaje).toContain('Clásica Norte');
    expect(mensaje).toContain('Av. Amazonas 123');
    expect(mensaje).toContain('10:00');
    // Sin datos del cliente.
    expect(mensaje).not.toMatch(/@|099|cliente/i);

    compartir.mockRestore();
  });
});

describe('T10.57: Detalle de barbería', () => {
  it('conserva portafolio, descripción y reseñas junto a WhatsApp y Cómo llegar', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta === `/api/v1/barberias/${ID}`) return respuesta(200, { datos: BARBERIA_BASE });
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: [CORTE] });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [BARBERO] });
      if (ruta.endsWith('/resenas')) {
        return respuesta(200, {
          datos: [],
          meta: {
            pagina: 1,
            limite: 10,
            total: 0,
            promedio: '4.80',
            totalResenas: 12,
            distribucion: { '1': 0, '2': 0, '3': 0, '4': 2, '5': 10 },
            porBarbero: [],
          },
        });
      }
      return respuesta(404, {});
    });

    await renderConConsultas(<DetalleBarberiaPantalla />);
    await screen.findByText('Clásica Norte');

    const comoLlegar = screen.getByTestId('boton-como-llegar');
    const whatsapp = screen.getByTestId('boton-whatsapp-detalle');
    expect(StyleSheet.flatten(whatsapp.props.style)).toEqual(
      StyleSheet.flatten(comoLlegar.props.style),
    );
    expect(StyleSheet.flatten(whatsapp.props.style)).toMatchObject({
      minHeight: 44,
      flexGrow: 1,
      flexBasis: 128,
      alignItems: 'center',
      justifyContent: 'center',
    });
    expect(
      within(whatsapp).getByTestId('icono-whatsapp', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-llamar-detalle')).toBeNull();
    expect(screen.queryByText(/991234567|099 123 4567/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Redes sociales/ })).toBeNull();
    expect(screen.getByTestId('barra-reserva-barberia')).toBeTruthy();
    expect(screen.getByTestId('tira-trabajos-barberia')).toBeTruthy();
    expect(
      within(screen.getByTestId('tira-trabajos-barberia')).getByTestId('trabajo-barberia-f1'),
    ).toBeTruthy();

    expect(screen.getByTestId('descripcion-barberia').props.numberOfLines).toBe(3);
    await fireEvent.press(screen.getByTestId('boton-ver-mas-descripcion'));
    expect(screen.getByTestId('descripcion-barberia').props.numberOfLines).toBeUndefined();

    await fireEvent.press(screen.getByTestId('calificacion-barberia-detalle'));
    expect(await screen.findByTestId('seccion-resenas')).toBeTruthy();
  });
});
