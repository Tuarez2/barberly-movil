// T9.9: detalle de una cita sin cuenta o reasignada (RES-16, ADM-09, D-67, RN-PNL-C). El registro de
// citas del barbero se prueba en registrar-cita-pasos y registrar-cita-cliente-resumen (D-107).
import { fireEvent, screen } from '@testing-library/react-native';

import type { CitaPersonal } from '@/api/contrato';
import { textos } from '@/textos';
import { fechaLocal, horaLocal } from '@/utilidades/fechas';

import DetalleCitaBarbero from '../app/(barbero)/agenda/citas/[id]';
import { renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const SERVICIO_ID = '00000000-0000-4000-8000-000000000051';
const SERVICIO_AJENO_ID = '00000000-0000-4000-8000-000000000052';
const CITA_ID = '00000000-0000-4000-8000-000000000001';
const ZONA = 'America/Guayaquil';
// 23:50 del jueves 10 de diciembre en Guayaquil (UTC-5); en Tokio ya es el viernes 11, 13:50.
const INICIO_2350 = '2026-12-11T04:50:00.000Z';
const FIN_2350 = '2026-12-11T05:35:00.000Z';
// Los inicios de cita van en bloques de 15 minutos (RN-10): 23:45 de la barbería.
const INICIO = '2026-12-11T04:45:00.000Z';
const tCita = textos.citaBarbero;

const mockReemplazar = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: { nombre: 'Andrés Salazar', notificacionesNoLeidas: 0 },
    activa: {
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    },
  }),
}));

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

type RespuestaPost = () => Response | Promise<Response>;

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let clientes: { id: string; nombre: string }[];
// Respuestas de POST en orden; la última se repite.
let respuestasPost: RespuestaPost[];
let citaServidor: CitaPersonal | null;

function citaPersonal(): CitaPersonal {
  return {
    id: CITA_ID,
    estado: 'CONFIRMADA',
    iniciaEn: INICIO_2350,
    terminaEn: FIN_2350,
    duracionReserva: 45,
    precioReserva: '25.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      urlPortada: null,
      zonaHoraria: ZONA,
      latitud: null,
      longitud: null,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
    },
    servicio: { id: SERVICIO_ID, nombre: 'Degradado' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    // Cita sin cuenta (D-67): nombreCliente y telefonoCliente llegan en `cliente`.
    cliente: { nombre: 'Ana Pérez', telefono: '+593991234567' },
    pendienteDeCierre: false,
    montoSugerido: '25.00',
    pago: null,
  };
}

function api() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const ruta = new URL(url).pathname;
    if (opciones?.method === 'POST') {
      const siguiente = respuestasPost.length > 1 ? respuestasPost.shift() : respuestasPost[0];
      return (siguiente as RespuestaPost)();
    }
    if (ruta.endsWith('/disponibilidad/dias')) {
      return respuesta(200, {
        datos: [
          { fecha: '2026-12-10', disponible: true },
          { fecha: '2026-12-11', disponible: false },
        ],
      });
    }
    if (ruta.endsWith('/disponibilidad')) {
      return respuesta(200, { datos: { fecha: '2026-12-10', horarios: [{ iniciaEn: INICIO }] } });
    }
    if (ruta.endsWith('/clientes')) return respuesta(200, { datos: clientes });
    if (ruta.endsWith('/barberos')) {
      return respuesta(200, {
        datos: [
          { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null, servicios: [SERVICIO_ID] },
          {
            id: '00000000-0000-4000-8000-0000000000a2',
            nombreVisible: 'Diego',
            urlFoto: null,
            servicios: [SERVICIO_ID, SERVICIO_AJENO_ID],
          },
        ],
        meta: { total: 2 },
      });
    }
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, {
        datos: [
          {
            id: SERVICIO_ID,
            nombre: 'Degradado',
            descripcion: null,
            precio: '25.00',
            duracionMinutos: 45,
          },
          {
            id: SERVICIO_AJENO_ID,
            nombre: 'Barba',
            descripcion: null,
            precio: '10.00',
            duracionMinutos: 30,
          },
        ],
        meta: { total: 2 },
      });
    }
    if (ruta.endsWith(`/barberias/${BARBERIA_ID}`)) {
      return respuesta(200, { datos: { id: BARBERIA_ID, nombre: 'Urdesa', zonaHoraria: ZONA } });
    }
    if (ruta.endsWith(`/citas/${CITA_ID}`) && citaServidor) {
      return respuesta(200, { datos: citaServidor });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'mensaje crudo' } });
  });
}

beforeEach(() => {
  fetchSimulado.mockReset();
  mockReemplazar.mockReset();
  mockParametros = {};
  clientes = [];
  citaServidor = null;
  respuestasPost = [() => respuesta(201, { datos: { id: CITA_ID, estado: 'CONFIRMADA' } })];
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  api();
});

describe('T9.9: zona horaria de la barbería (Panel, zona horaria)', () => {
  it('una cita a las 23:50 de la barbería se ve en su día y hora con el teléfono en otra zona', async () => {
    // Visto desde Tokio sería otro día y otra hora: la app nunca usa la zona del teléfono.
    const enTokio = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      dateStyle: 'short',
      timeStyle: 'short',
      hourCycle: 'h23',
    }).format(new Date(INICIO_2350));
    expect(enTokio).toContain('2026-12-11');
    expect(fechaLocal(new Date(INICIO_2350), ZONA)).toBe('2026-12-10');
    expect(horaLocal(INICIO_2350, ZONA)).toBe('23:50');

    // Detalle: "jue 10 dic · 23:50", con el nombre y el teléfono de la cita sin cuenta.
    citaServidor = citaPersonal();
    mockParametros = { id: CITA_ID };
    await renderConConsultas(<DetalleCitaBarbero />);
    expect(await screen.findByText(/10 dic · 23:50 a 00:35/)).toBeTruthy();
    expect(screen.getByTestId('nombre-cliente').props.children).toBe('Ana Pérez');
    expect(screen.getByText('+593991234567')).toBeTruthy();
  });
});

describe('T9.9: cita reasignada (ADM-09, RN-PNL-B)', () => {
  it('NO_ENCONTRADO muestra "Esta cita ya no está en tu agenda" y un botón para volver', async () => {
    mockParametros = { id: CITA_ID };
    await renderConConsultas(<DetalleCitaBarbero />);

    expect(await screen.findByTestId('cita-no-encontrada')).toBeTruthy();
    expect(screen.getByText('Esta cita ya no está en tu agenda')).toBeTruthy();
    expect(screen.getByText(tCita.noEncontradaTexto)).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    expect(screen.queryByTestId('boton-completar')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-ir-hoy'));
    expect(mockReemplazar).toHaveBeenCalledWith('/agenda/hoy');
  });
});
