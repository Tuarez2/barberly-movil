// T10.105 (D-107): pasos Cliente y Resumen, envío con claveIdempotencia, HORARIO_OCUPADO, descarte
// y vuelta a Hoy. Stack real; fetch simulado para usar las consultas y la mutación reales.
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Slot, useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';
import { textos } from '@/textos';

import LayoutRegistrarCita from '../app/(barbero)/agenda/citas/nueva/_layout';
import RegistrarCitaCliente from '../app/(barbero)/agenda/citas/nueva/cliente';
import RegistrarCitaFechaHora from '../app/(barbero)/agenda/citas/nueva/fecha-hora';
import RegistrarCitaResumen from '../app/(barbero)/agenda/citas/nueva/resumen';
import RegistrarCitaServicio from '../app/(barbero)/agenda/citas/nueva/servicio';
import { crearClienteConsultas } from './utilidades';

const BARBERIA = '00000000-0000-4000-8000-0000000000b1';
const BARBERO = '00000000-0000-4000-8000-0000000000a1';
const CORTE = '00000000-0000-4000-8000-000000000051';
const CLIENTE = '00000000-0000-4000-8000-0000000000c1';
const CITA = '00000000-0000-4000-8000-000000000001';
// En la zona de la barbería aún es el 18 a las 23:05, mientras UTC ya es 19.
const AHORA = new Date('2026-12-19T07:05:00Z');
const ZONA = 'America/Los_Angeles';
const HOY = '2026-12-18';
const MANANA = '2026-12-19';
const PRIMERA = '2026-12-19T07:30:00Z';
const HORA_MANANA = '2026-12-19T18:30:00Z';
const RUTA = '(barbero)/agenda/citas/nueva';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const t = textos.registrarCita;

jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    activa: {
      id: 'membresia',
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
      barberoId: '00000000-0000-4000-8000-0000000000a1',
    },
  }),
}));

type RespuestaPost = () => Response | Promise<Response>;

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const fetchOriginal = globalThis.fetch;
let clientes: { id: string; nombre: string }[];
// Respuestas de POST en orden; la última se repite.
let respuestasPost: RespuestaPost[];

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
  } as Response;
}

function simularApi() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const { pathname } = new URL(url);
    if (opciones?.method === 'POST') {
      const siguiente = respuestasPost.length > 1 ? respuestasPost.shift() : respuestasPost[0];
      return (siguiente as RespuestaPost)();
    }
    if (pathname.endsWith('/clientes')) return respuesta(200, { datos: clientes });
    if (pathname.endsWith('/servicios')) {
      return respuesta(200, {
        datos: [{ id: CORTE, nombre: 'Degradado', duracionMinutos: 45, precio: '25.00' }],
      });
    }
    if (pathname.endsWith('/barberos')) {
      return respuesta(200, { datos: [{ id: BARBERO, servicios: [CORTE] }] });
    }
    if (pathname.endsWith('/disponibilidad/dias')) {
      return respuesta(200, {
        datos: [
          { fecha: HOY, disponible: true },
          { fecha: MANANA, disponible: true },
        ],
      });
    }
    if (pathname.endsWith('/disponibilidad')) {
      const fecha = new URL(url).searchParams.get('fecha');
      const horas = fecha === HOY ? [PRIMERA] : [HORA_MANANA];
      return respuesta(200, {
        datos: { fecha, horarios: horas.map((iniciaEn) => ({ iniciaEn })) },
      });
    }
    return respuesta(200, {
      datos: { id: BARBERIA, zonaHoraria: ZONA, reglas: { diasMaxAnticipacion: 30 } },
    });
  });
}

function HoyFalso() {
  const parametros = useLocalSearchParams();
  return <Text testID="hoy-falso">{JSON.stringify(parametros)}</Text>;
}

function pedidosPost() {
  return fetchSimulado.mock.calls
    .filter(([, opciones]) => opciones?.method === 'POST')
    .map(([url, opciones]) => ({
      ruta: new URL(url).pathname,
      cuerpo: JSON.parse(String(opciones?.body)) as Record<string, unknown>,
    }));
}

async function montar(entrada = '') {
  const cliente = crearClienteConsultas();
  await renderRouter(
    {
      _layout: function Raiz() {
        return (
          <QueryClientProvider client={cliente}>
            <ProveedorAvisoBreve>
              <Slot />
            </ProveedorAvisoBreve>
          </QueryClientProvider>
        );
      },
      '(barbero)/agenda/(pestanas)/hoy': HoyFalso,
      [`${RUTA}/_layout`]: LayoutRegistrarCita,
      [`${RUTA}/servicio`]: RegistrarCitaServicio,
      [`${RUTA}/fecha-hora`]: RegistrarCitaFechaHora,
      [`${RUTA}/cliente`]: RegistrarCitaCliente,
      [`${RUTA}/resumen`]: RegistrarCitaResumen,
    },
    { initialUrl: '/agenda/hoy' },
  );
  // Hoy queda debajo: así salir del flujo vuelve a él, como en la app.
  await act(async () => {
    router.push(`/agenda/citas/nueva/servicio${entrada}` as never);
  });
  return cliente;
}

async function elegirServicio() {
  await fireEvent.press(await screen.findByTestId(`opcion-servicio-${CORTE}`));
  await fireEvent.press(screen.getByTestId('boton-continuar'));
  await screen.findByTestId('registrar-cita-fecha-hora');
}

// Servicio → hora (la de entrada de mañana) → pantalla de Cliente.
async function llegarACliente() {
  await montar(`?fecha=${MANANA}&hora=10:30`);
  await elegirServicio();
  await waitFor(() => expect(screen.getByTestId('boton-continuar')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('boton-continuar'));
  await screen.findByTestId('registrar-cita-cliente');
}

async function continuarCliente() {
  await fireEvent.press(screen.getByTestId('boton-continuar'));
  await screen.findByTestId('registrar-cita-resumen');
}

async function llegarAlResumenConClienteNuevo() {
  await llegarACliente();
  await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
  await fireEvent.changeText(await screen.findByTestId('campo-nombre'), 'Ana Pérez');
  await continuarCliente();
}

beforeEach(() => {
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: ['setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  fetchSimulado.mockReset();
  clientes = [];
  respuestasPost = [() => respuesta(201, { datos: { id: CITA, estado: 'CONFIRMADA' } })];
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  simularApi();
});

afterEach(async () => {
  try {
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    onlineManager.setOnline(true);
    jest.useRealTimers();
  }
});

describe('T10.105: paso Cliente (D-66, D-67)', () => {
  it('busca por teléfono: sin cuenta pide el nombre, con cuenta ofrece «Usar» y «Quitar»', async () => {
    await llegarACliente();
    expect(screen.getByRole('progressbar', { name: 'Paso 3 de 4' })).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    expect(await screen.findByTestId('campo-nombre')).toBeTruthy();
    expect(screen.queryByTestId('chip-usar-cliente')).toBeNull();

    clientes = [{ id: CLIENTE, nombre: 'Luis Pérez' }];
    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0987654321');
    expect(await screen.findByText(t.usarCliente('Luis Pérez'))).toBeTruthy();
    expect(screen.queryByTestId('campo-nombre')).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-usar-cliente'));
    expect(screen.getByTestId('cliente-vinculado')).toHaveTextContent(
      t.clienteElegido('Luis Pérez'),
    );
    await fireEvent.press(screen.getByTestId('boton-quitar-cliente'));
    expect(screen.queryByTestId('cliente-vinculado')).toBeNull();
    expect(screen.getByTestId('chip-usar-cliente')).toBeTruthy();
  });

  it('no avanza con un teléfono, un nombre o unas notas inválidos y lo marca en su campo', async () => {
    await llegarACliente();
    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '123');
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(await screen.findByText(t.telefonoInvalido)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.changeText(await screen.findByTestId('campo-nombre'), 'A');
    await fireEvent.changeText(screen.getByTestId('campo-notas'), 'x'.repeat(201));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(await screen.findByText(t.nombreInvalido)).toBeTruthy();
    expect(screen.getByText(/máximo 200 caracteres/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'A'.repeat(21));
    await fireEvent.changeText(screen.getByTestId('campo-notas'), '');
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(await screen.findByText('Cada palabra puede tener hasta 20 caracteres')).toBeTruthy();
    expect(screen.queryByTestId('registrar-cita-resumen')).toBeNull();
    expect(pedidosPost()).toHaveLength(0);
  });
});

describe('T10.105: paso Resumen y envío (RES-16, D2)', () => {
  it('muestra el ticket en la zona de la barbería y registra a un cliente sin cuenta', async () => {
    await llegarAlResumenConClienteNuevo();
    expect(screen.getByRole('progressbar', { name: 'Paso 4 de 4' })).toBeTruthy();
    expect(screen.getByLabelText('Servicio: Degradado')).toBeTruthy();
    expect(screen.getByLabelText(/^Fecha: .*19/)).toBeTruthy();
    expect(screen.getByLabelText('Hora: 10:30 – 11:15')).toBeTruthy();
    expect(screen.getByLabelText('Duración: 45 min')).toBeTruthy();
    expect(screen.getByLabelText('Precio: $25.00')).toBeTruthy();
    expect(screen.getByLabelText('Cliente: Ana Pérez')).toBeTruthy();
    expect(screen.getByLabelText('Teléfono: +593991234567')).toBeTruthy();
    expect(screen.getByLabelText(`Notas: ${t.pasos.sinNotas}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(1));
    const [{ ruta, cuerpo }] = pedidosPost() as [{ ruta: string; cuerpo: Record<string, unknown> }];
    expect(ruta).toBe(`/api/v1/barberias/${BARBERIA}/citas`);
    expect(cuerpo).toMatchObject({
      servicioId: CORTE,
      barberoId: BARBERO,
      iniciaEn: HORA_MANANA,
      nombreCliente: 'Ana Pérez',
      telefonoCliente: '+593991234567',
    });
    expect(cuerpo).not.toHaveProperty('clienteId');
    expect(cuerpo).not.toHaveProperty('notas');
    expect(cuerpo.claveIdempotencia).toMatch(UUID);
  });

  it('con un cliente existente registra con clienteId, sin nombre ni teléfono', async () => {
    clientes = [{ id: CLIENTE, nombre: 'Luis Pérez' }];
    await llegarACliente();
    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.press(await screen.findByTestId('chip-usar-cliente'));
    await fireEvent.changeText(screen.getByTestId('campo-notas'), '  Poco por los lados ');
    await continuarCliente();
    expect(screen.getByLabelText('Cliente: Luis Pérez')).toBeTruthy();
    expect(screen.getByLabelText('Notas: Poco por los lados')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(1));
    const { cuerpo } = pedidosPost()[0] as { cuerpo: Record<string, unknown> };
    expect(cuerpo).toMatchObject({ clienteId: CLIENTE, notas: 'Poco por los lados' });
    expect(cuerpo).not.toHaveProperty('nombreCliente');
    expect(cuerpo).not.toHaveProperty('telefonoCliente');
  });

  it('«Cambiar» vuelve al paso de su bloque', async () => {
    await llegarAlResumenConClienteNuevo();
    await fireEvent.press(screen.getByTestId('cambiar-cliente'));
    expect(await screen.findByTestId('registrar-cita-cliente')).toBeTruthy();
    expect(screen.getByTestId('campo-telefono').props.value).toBe('0991234567');
    await continuarCliente();

    await fireEvent.press(screen.getByTestId('cambiar-fecha-hora'));
    expect(await screen.findByTestId('registrar-cita-fecha-hora')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('boton-continuar')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await screen.findByTestId('registrar-cita-cliente');
    await continuarCliente();

    await fireEvent.press(screen.getByTestId('cambiar-servicio'));
    expect(await screen.findByTestId('registrar-cita-servicio')).toBeTruthy();
    expect(screen.getByTestId(`opcion-servicio-${CORTE}`).props.accessibilityState?.selected).toBe(
      true,
    );
  });

  it('D2: el reintento del mismo envío reutiliza la clave y cambiar un dato la renueva', async () => {
    respuestasPost = [
      () => Promise.reject(new TypeError('Network request failed')),
      () => Promise.reject(new TypeError('Network request failed')),
      () => respuesta(201, { datos: { id: CITA, estado: 'CONFIRMADA' } }),
    ];
    await llegarAlResumenConClienteNuevo();

    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    expect(await screen.findByTestId('aviso-resumen')).toBeTruthy();
    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(2));
    const [primero, segundo] = pedidosPost();
    expect(primero?.cuerpo.claveIdempotencia).toMatch(UUID);
    expect(segundo?.cuerpo.claveIdempotencia).toBe(primero?.cuerpo.claveIdempotencia);

    // Cambiar las notas es otro envío: otra clave.
    await act(async () => {
      onlineManager.setOnline(true);
    });
    await fireEvent.press(await screen.findByTestId('cambiar-cliente'));
    await fireEvent.changeText(await screen.findByTestId('campo-notas'), 'Sin tocar la barba');
    await continuarCliente();
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await waitFor(() => expect(pedidosPost()).toHaveLength(3));
    const tercero = pedidosPost()[2];
    expect(tercero?.cuerpo.notas).toBe('Sin tocar la barba');
    expect(tercero?.cuerpo.claveIdempotencia).toMatch(UUID);
    expect(tercero?.cuerpo.claveIdempotencia).not.toBe(primero?.cuerpo.claveIdempotencia);
  });

  it('un doble toque envía una sola cita', async () => {
    let liberar!: () => void;
    const espera = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    respuestasPost = [
      async () => {
        await espera;
        return respuesta(201, { datos: { id: CITA, estado: 'CONFIRMADA' } });
      },
    ];
    await llegarAlResumenConClienteNuevo();
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));
    await act(async () => {
      liberar();
    });
    await screen.findByTestId('hoy-falso');
    expect(pedidosPost()).toHaveLength(1);
  });

  it('HORARIO_OCUPADO vuelve a Fecha y hora con su aviso y sin la hora elegida', async () => {
    respuestasPost = [
      () => respuesta(409, { error: { codigo: 'HORARIO_OCUPADO', mensaje: 'mensaje crudo' } }),
    ];
    await llegarAlResumenConClienteNuevo();
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));

    expect(await screen.findByTestId('registrar-cita-fecha-hora')).toBeTruthy();
    expect(screen.getByTestId('aviso-ocupado')).toHaveTextContent(textos.reserva.fechaHora.ocupado);
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeDisabled();
    expect(screen.queryByTestId('hoy-falso')).toBeNull();

    // Elegir otra hora quita el aviso.
    await fireEvent.press(await screen.findByTestId(`hora-${HORA_MANANA}`));
    expect(screen.queryByTestId('aviso-ocupado')).toBeNull();
    expect(screen.getByTestId('boton-continuar')).toBeEnabled();
  });

  it('los demás errores se muestran en el Resumen y dejan reintentar', async () => {
    respuestasPost = [
      () => respuesta(409, { error: { codigo: 'CRUCE_DEL_CLIENTE', mensaje: 'mensaje crudo' } }),
    ];
    await llegarAlResumenConClienteNuevo();
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));

    expect(await screen.findByText(t.mensajes.CRUCE_DEL_CLIENTE as string)).toBeTruthy();
    expect(screen.getByTestId('registrar-cita-resumen')).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(screen.getByTestId('boton-registrar-cita')).toBeEnabled();
  });

  it('al registrar vuelve a Hoy en la fecha de la cita en la zona de la barbería, con su id y un aviso', async () => {
    await montar();
    await elegirServicio();
    // Sin hora de entrada: el primer día libre es hoy (18) aunque en UTC ya sea el 19.
    await fireEvent.press(await screen.findByTestId(`hora-${PRIMERA}`));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    await screen.findByTestId('registrar-cita-cliente');
    await fireEvent.changeText(screen.getByTestId('campo-telefono'), '0991234567');
    await fireEvent.changeText(await screen.findByTestId('campo-nombre'), 'Ana Pérez');
    await continuarCliente();
    await fireEvent.press(screen.getByTestId('boton-registrar-cita'));

    const hoy = await screen.findByTestId('hoy-falso');
    expect(JSON.parse(String(hoy.props.children))).toMatchObject({ fecha: HOY, cita: CITA });
    expect(screen.queryByTestId('hoja-descartar-cita')).toBeNull();
    expect(await screen.findByTestId('aviso-breve')).toHaveTextContent(t.pasos.registrada);
  });
});

describe('T10.105: salir con datos a medias', () => {
  it('con datos pide descartar: «Seguir registrando» se queda y «Descartar» vuelve a Hoy', async () => {
    await montar();
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${CORTE}`));
    await fireEvent.press(screen.getByTestId('boton-volver'));

    expect(await screen.findByTestId('hoja-descartar-cita')).toBeTruthy();
    expect(screen.getByTestId('hoja-descartar-cita-confirmar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-descartar-cita-cancelar'));
    await waitFor(() => expect(screen.queryByTestId('hoja-descartar-cita')).toBeNull());
    expect(screen.getByTestId('registrar-cita-servicio')).toBeTruthy();
    expect(screen.queryByTestId('hoy-falso')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    await fireEvent.press(await screen.findByTestId('hoja-descartar-cita-confirmar'));
    expect(await screen.findByTestId('hoy-falso')).toBeTruthy();
  });

  it('sin datos sale directo: la fecha y la hora de entrada no cuentan', async () => {
    await montar(`?fecha=${MANANA}&hora=10:30`);
    await screen.findByTestId(`opcion-servicio-${CORTE}`);
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('hoy-falso')).toBeTruthy();
    expect(screen.queryByTestId('hoja-descartar-cita')).toBeNull();
  });

  it('volver entre pasos conserva el borrador y no pide confirmación', async () => {
    await llegarAlResumenConClienteNuevo();
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(await screen.findByTestId('registrar-cita-cliente')).toBeTruthy();
    expect(screen.getByTestId('campo-telefono').props.value).toBe('0991234567');
    expect(screen.queryByTestId('hoja-descartar-cita')).toBeNull();
  });
});
