// T9.9: Registrar cita del barbero y detalle de una cita reasignada (RES-16, ADM-09, D-66, D-67,
// RN-PNL-C). Se simula fetch para usar las consultas y la mutación reales contra
// GET /disponibilidad, GET /clientes y POST /barberias/:id/citas.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { CitaPersonal } from '@/api/contrato';
import { textos } from '@/textos';
import { fechaLocal, horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import DetalleCitaBarbero from '../app/(barbero)/agenda/citas/[id]';
import RegistrarCita from '../app/(barbero)/agenda/citas/nueva';
import { renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const SERVICIO_ID = '00000000-0000-4000-8000-000000000051';
const SERVICIO_AJENO_ID = '00000000-0000-4000-8000-000000000052';
const CLIENTE_ID = '00000000-0000-4000-8000-0000000000c1';
const CITA_ID = '00000000-0000-4000-8000-000000000001';
const ZONA = 'America/Guayaquil';
// 23:50 del jueves 10 de diciembre en Guayaquil (UTC-5); en Tokio ya es el viernes 11, 13:50.
const INICIO_2350 = '2026-12-11T04:50:00.000Z';
const FIN_2350 = '2026-12-11T05:35:00.000Z';
// Los inicios de cita van en bloques de 15 minutos (RN-10): 23:45 de la barbería.
const INICIO = '2026-12-11T04:45:00.000Z';
const t = textos.registrarCita;
const tCita = textos.citaBarbero;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function pedidosPost() {
  return fetchSimulado.mock.calls
    .filter(([, opciones]) => opciones?.method === 'POST')
    .map(([url, opciones]) => ({
      ruta: new URL(url).pathname,
      cuerpo: JSON.parse(String(opciones?.body)) as Record<string, unknown>,
    }));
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

// Servicio, día (el primero libre se elige solo) y hora.
async function elegirServicioYHora() {
  await renderConConsultas(<RegistrarCita />);
  await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_ID}`));
  await fireEvent.press(await screen.findByTestId(`hora-${INICIO}`));
}

async function escribirTelefono(telefono: string) {
  await fireEvent.changeText(await screen.findByTestId('campo-telefono'), telefono);
}

async function escribirNombre(nombre: string) {
  await fireEvent.changeText(await screen.findByTestId('campo-nombre'), nombre);
}

describe('T9.9: Registrar cita del barbero (RES-16, D-66, D-67, RN-PNL-C)', () => {
  it('RES-16, D-67: registra a un cliente sin cuenta con nombre y teléfono y su propio barbero', async () => {
    await elegirServicioYHora();
    await escribirTelefono('0991234567');
    await escribirNombre('Ana Pérez');
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));

    await waitFor(() => expect(pedidosPost()).toHaveLength(1));
    const [{ ruta, cuerpo }] = pedidosPost() as [{ ruta: string; cuerpo: Record<string, unknown> }];
    expect(ruta.endsWith(`/barberias/${BARBERIA_ID}/citas`)).toBe(true);
    expect(cuerpo).toMatchObject({
      servicioId: SERVICIO_ID,
      barberoId: BARBERO_ID,
      iniciaEn: INICIO,
      nombreCliente: 'Ana Pérez',
      telefonoCliente: '+593991234567',
    });
    expect(cuerpo).not.toHaveProperty('clienteId');
    expect(cuerpo.claveIdempotencia).toMatch(UUID);
    await waitFor(() =>
      expect(mockReemplazar).toHaveBeenCalledWith({
        pathname: '/agenda/hoy',
        params: { fecha: '2026-12-10' },
      }),
    );
  });

  it('D-66: con coincidencia ofrece "Usar <nombre>" y registra con clienteId, sin nombre ni teléfono', async () => {
    clientes = [{ id: CLIENTE_ID, nombre: 'Luis Pérez' }];
    await elegirServicioYHora();
    await escribirTelefono('0991234567');
    await fireEvent.press(await screen.findByTestId('chip-usar-cliente'));
    expect(screen.getByText(t.clienteElegido('Luis Pérez'))).toBeTruthy();
    expect(screen.queryByTestId('campo-nombre')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));

    await waitFor(() => expect(pedidosPost()).toHaveLength(1));
    const { cuerpo } = pedidosPost()[0] as { cuerpo: Record<string, unknown> };
    expect(cuerpo.clienteId).toBe(CLIENTE_ID);
    expect(cuerpo).not.toHaveProperty('nombreCliente');
    expect(cuerpo).not.toHaveProperty('telefonoCliente');
  });

  it('D2: el reintento tras un error de red usa la misma claveIdempotencia y cambiar los datos la renueva', async () => {
    respuestasPost = [
      () => Promise.reject(new TypeError('Network request failed')),
      () => Promise.reject(new TypeError('Network request failed')),
      () => respuesta(201, { datos: { id: CITA_ID, estado: 'CONFIRMADA' } }),
    ];
    await elegirServicioYHora();
    await escribirTelefono('0991234567');
    await escribirNombre('Ana Pérez');

    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    expect(await screen.findByText(/No hay conexión/)).toBeTruthy();
    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(2));
    const [primero, segundo] = pedidosPost();
    expect(segundo?.cuerpo.claveIdempotencia).toBe(primero?.cuerpo.claveIdempotencia);
    expect(primero?.cuerpo.claveIdempotencia).toMatch(UUID);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.changeText(screen.getByTestId('campo-notas'), 'Sin tocar la barba');
    await waitFor(() => expect(screen.getByTestId('boton-guardar-cita')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(3));
    const tercero = pedidosPost()[2];
    expect(tercero?.cuerpo.notas).toBe('Sin tocar la barba');
    expect(tercero?.cuerpo.claveIdempotencia).not.toBe(primero?.cuerpo.claveIdempotencia);
  });

  it('HORARIO_OCUPADO: muestra el texto claro, no navega y deja elegir otro horario', async () => {
    respuestasPost = [
      () => respuesta(409, { error: { codigo: 'HORARIO_OCUPADO', mensaje: 'mensaje crudo' } }),
    ];
    await elegirServicioYHora();
    await escribirTelefono('0991234567');
    await escribirNombre('Ana Pérez');
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));

    expect(await screen.findByText(t.mensajes.HORARIO_OCUPADO as string)).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(mockReemplazar).not.toHaveBeenCalled();
  });
});

describe('T9.9: servicios y validación local', () => {
  it('BUS-07: solo ofrece los servicios del propio barbero', async () => {
    await renderConConsultas(<RegistrarCita />);
    expect(await screen.findByTestId(`opcion-servicio-${SERVICIO_ID}`)).toBeTruthy();
    expect(screen.queryByTestId(`opcion-servicio-${SERVICIO_AJENO_ID}`)).toBeNull();
  });

  it('RES-16: teléfono, nombre y notas inválidos se marcan en su campo y no se envía nada', async () => {
    await elegirServicioYHora();
    await escribirTelefono('123');
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    expect(await screen.findByText(t.telefonoInvalido)).toBeTruthy();

    await escribirTelefono('0991234567');
    await escribirNombre('A');
    await fireEvent.changeText(screen.getByTestId('campo-notas'), 'x'.repeat(201));
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    expect(await screen.findByText(t.nombreInvalido)).toBeTruthy();
    expect(screen.getByText(t.notasLargas)).toBeTruthy();
    expect(pedidosPost()).toHaveLength(0);
  });

  it('D-75: cliente sin cuenta rechaza palabras de más de 20 caracteres y limpia espacios repetidos', async () => {
    await elegirServicioYHora();
    await escribirTelefono('0991234567');
    await escribirNombre('A'.repeat(21));
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    expect(await screen.findByText('Cada palabra puede tener hasta 20 caracteres')).toBeTruthy();
    expect(pedidosPost()).toHaveLength(0);

    await escribirNombre("  José   O'Connor-Núñez 99  ");
    await fireEvent.press(screen.getByTestId('boton-guardar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(1));
    expect(pedidosPost()[0]?.cuerpo).toMatchObject({ nombreCliente: "José O'Connor-Núñez" });
  });
});

describe('T9.9: zona horaria de la barbería (Panel, zona horaria)', () => {
  it('sin zonaHoraria de la barbería no se muestra ninguna hora: error con reintento', async () => {
    const base = fetchSimulado.getMockImplementation() as (
      url: string,
      opciones: RequestInit,
    ) => Promise<Response>;
    fetchSimulado.mockImplementation(async (url, opciones) =>
      new URL(url).pathname.endsWith(`/barberias/${BARBERIA_ID}`)
        ? respuesta(500, { error: { codigo: 'INTERNO', mensaje: '' } })
        : base(url, opciones),
    );
    await renderConConsultas(<RegistrarCita />);
    expect(await screen.findByTestId('error-registrar')).toBeTruthy();
    expect(screen.queryByTestId(`opcion-servicio-${SERVICIO_ID}`)).toBeNull();
  });

  it('con el teléfono en Asia/Tokyo, el chip 23:45 de la barbería y el iniciaEn enviado son los correctos', async () => {
    const original = Intl.DateTimeFormat;
    // Los formatos sin zona explícita usarían la del teléfono: aquí, Tokio.
    const espia = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        ((lugar?: string | string[], opciones?: Intl.DateTimeFormatOptions) =>
          new original(lugar, { timeZone: 'Asia/Tokyo', ...opciones })) as never,
      );
    try {
      await elegirServicioYHora();
      expect(screen.getByText('23:45')).toBeTruthy();
      expect(screen.queryByText('13:45')).toBeNull();
      await escribirTelefono('0991234567');
      await escribirNombre('Ana Pérez');
      await fireEvent.press(screen.getByTestId('boton-guardar-cita'));

      await waitFor(() => expect(pedidosPost()).toHaveLength(1));
      expect(pedidosPost()[0]?.cuerpo.iniciaEn).toBe(INICIO);
      // El día es el de la barbería (jueves 10), no el de Tokio (viernes 11).
      await waitFor(() =>
        expect(mockReemplazar).toHaveBeenCalledWith({
          pathname: '/agenda/hoy',
          params: { fecha: '2026-12-10' },
        }),
      );
    } finally {
      espia.mockRestore();
    }
  });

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

describe('Pulido Registrar cita: próximo día disponible, leyenda sin horario y aviso breve', () => {
  it('al abrir selecciona el próximo día disponible dentro de diasMaxAnticipacion aunque la fecha inicial esté cerrada', async () => {
    mockParametros = { fecha: '2026-12-09' };
    const base = fetchSimulado.getMockImplementation() as (
      url: string,
      opciones: RequestInit,
    ) => Promise<Response>;
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const analizada = new URL(url);
      if (analizada.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return respuesta(200, {
          datos: {
            id: BARBERIA_ID,
            nombre: 'Urdesa',
            zonaHoraria: ZONA,
            reglas: { diasMaxAnticipacion: 14 },
          },
        });
      }
      if (analizada.pathname.endsWith('/disponibilidad/dias')) {
        return respuesta(200, {
          datos: [
            { fecha: '2026-12-09', disponible: false },
            { fecha: '2026-12-10', disponible: true },
            { fecha: '2026-12-11', disponible: false },
          ],
        });
      }
      return base(url, opciones);
    });

    await renderConConsultas(<RegistrarCita />);
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_ID}`));

    // Seleccionó 2026-12-10 automáticamente (no 2026-12-09 que estaba sin horario).
    await screen.findByTestId(`hora-${INICIO}`);
    expect(screen.getByTestId('dia-2026-12-10').props.accessibilityState).toMatchObject({
      selected: true,
    });

    // Tocar un día sin horario muestra la leyenda corta "Sin horario ese día".
    await fireEvent.press(screen.getByTestId('dia-2026-12-11'));
    expect(await screen.findByTestId('sin-horarios')).toHaveTextContent('Sin horario ese día');
  });

  it('si no hay ningún día disponible dentro de diasMaxAnticipacion muestra estado vacío sin bucles', async () => {
    let peticionesDias = 0;
    const base = fetchSimulado.getMockImplementation() as (
      url: string,
      opciones: RequestInit,
    ) => Promise<Response>;
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const analizada = new URL(url);
      if (analizada.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return respuesta(200, {
          datos: {
            id: BARBERIA_ID,
            nombre: 'Urdesa',
            zonaHoraria: ZONA,
            reglas: { diasMaxAnticipacion: 10 },
          },
        });
      }
      if (analizada.pathname.endsWith('/disponibilidad/dias')) {
        peticionesDias += 1;
        return respuesta(200, {
          datos: [
            { fecha: '2026-12-09', disponible: false },
            { fecha: '2026-12-10', disponible: false },
          ],
        });
      }
      return base(url, opciones);
    });

    await renderConConsultas(<RegistrarCita />);
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_ID}`));

    expect(await screen.findByTestId('sin-dias-disponibles')).toBeTruthy();
    expect(screen.getByText(t.sinDiasDisponibles)).toBeTruthy();
    expect(peticionesDias).toBe(1);
  });

  it('al guardar la cita dispara háptica de éxito y anuncia el aviso breve', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await elegirServicioYHora();
      await escribirTelefono('0991234567');
      await escribirNombre('Ana Pérez');
      await fireEvent.press(screen.getByTestId('boton-guardar-cita'));

      await waitFor(() => expect(anunciar).toHaveBeenCalledWith('Cita guardada.'));
      expect(haptica.exito).toHaveBeenCalled();
    } finally {
      anunciar.mockRestore();
    }
  });
});
