// E4D.H (T10.41, O6, D-83, RN-CS-A, RN-CS-B, RN-36):
// Cambiar el servicio de una cita CONFIRMADA desde la app del cliente (con aviso y botón a
// reprogramar si no cabe, y oculto en PENDIENTE o fuera de plazo) y desde la app del barbero
// (permitido incluso ya iniciada, oculto en PENDIENTE y estados finales).
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import type {
  BarberoBarberia,
  CitaConFoto,
  CitaPersonal,
  EstadoCita,
  FichaEstilo,
  ServicioBarberia,
} from '@/api/contrato';

import DetalleCitaBarbero from '../app/(barbero)/agenda/citas/[id]';
import DetalleCitaCliente from '../app/(cliente)/citas/[id]';
import { horaLocal } from '@/utilidades/fechas';
import { renderConConsultas } from './utilidades';

const CITA_ID = '00000000-0000-4000-8000-000000000001';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const SERVICIO_CORTE_ID = '00000000-0000-4000-8000-000000000051';
const SERVICIO_COMBO_ID = '00000000-0000-4000-8000-000000000052';
const SERVICIO_BARATO_ID = '00000000-0000-4000-8000-000000000053';
const SERVICIO_OTRO_BARBERO_ID = '00000000-0000-4000-8000-000000000054';

const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const SERVICIOS: ServicioBarberia[] = [
  {
    id: SERVICIO_CORTE_ID,
    nombre: 'Corte clásico',
    descripcion: null,
    precio: '12.00',
    duracionMinutos: 30,
  },
  {
    id: SERVICIO_COMBO_ID,
    nombre: 'Corte y barba',
    descripcion: null,
    precio: '20.00',
    duracionMinutos: 60,
  },
  {
    id: SERVICIO_BARATO_ID,
    nombre: 'Perfilado rápido',
    descripcion: null,
    precio: '4.00',
    duracionMinutos: 15,
  },
  {
    id: SERVICIO_OTRO_BARBERO_ID,
    nombre: 'Tinte completo',
    descripcion: null,
    precio: '35.00',
    duracionMinutos: 90,
  },
];

const BARBEROS: BarberoBarberia[] = [
  {
    id: BARBERO_ID,
    nombreVisible: 'Carlos',
    urlFoto: null,
    // No ofrece SERVICIO_OTRO_BARBERO_ID.
    servicios: [SERVICIO_CORTE_ID, SERVICIO_COMBO_ID, SERVICIO_BARATO_ID],
    calificacionPromedio: '4.80',
    totalResenas: 8,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

const FICHA: FichaEstilo = {
  citaId: CITA_ID,
  notas: null,
  urlFotoReferencia: null,
  ultimoServicio: null,
};

function citaCliente(estado: EstadoCita, cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  const futura = new Date(Date.now() + 24 * 60 * 60_000);
  const fin = new Date(futura.getTime() + 30 * 60_000);
  const limite = new Date(futura.getTime() - 2 * 60 * 60_000);
  return {
    id: CITA_ID,
    estado,
    iniciaEn: futura.toISOString(),
    terminaEn: fin.toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
    },
    servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte clásico' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Carlos', urlFoto: null },
    puedeCancelar: estado === 'CONFIRMADA' || estado === 'PENDIENTE',
    cancelableHastaEn: limite.toISOString(),
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    anticipoPagado: '6.00',
    ...cambios,
  };
}

function citaBarbero(estado: EstadoCita, cambios: Partial<CitaPersonal> = {}): CitaPersonal {
  const iniciada = new Date(Date.now() - 10 * 60_000);
  const fin = new Date(iniciada.getTime() + 30 * 60_000);
  return {
    id: CITA_ID,
    estado,
    iniciaEn: iniciada.toISOString(),
    terminaEn: fin.toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
    },
    servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte clásico' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Carlos', urlFoto: null },
    puedeCancelar: false,
    cancelableHastaEn: null,
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    cliente: { nombre: 'Andrés', telefono: '+593991112233' },
    pendienteDeCierre: false,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    montoSugerido: estado === 'CONFIRMADA' ? '6.00' : null,
    anticipoPagado: '6.00',
    pago: null,
    marcaCliente: null,
    ...cambios,
  };
}

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

describe('T10.41: O6 cambiar servicio de cita (cliente y barbero)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('RN-CS-A / RN-36 (Cliente): lista solo servicios del barbero, bloquea los menores al anticipo y envía PATCH /citas/:id/servicio', async () => {
    let citaActual = citaCliente('CONFIRMADA');
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      const metodo = opciones?.method ?? 'GET';
      if (ruta.endsWith('/servicios')) {
        return respuesta(200, { datos: SERVICIOS, meta: { total: SERVICIOS.length } });
      }
      if (ruta.endsWith('/barberos')) {
        return respuesta(200, { datos: BARBEROS, meta: { total: BARBEROS.length } });
      }
      if (metodo === 'PATCH' && ruta.endsWith(`/citas/${CITA_ID}/servicio`)) {
        citaActual = {
          ...citaActual,
          servicio: { id: SERVICIO_COMBO_ID, nombre: 'Corte y barba' },
          precioReserva: '20.00',
          duracionReserva: 60,
        };
        return respuesta(200, { datos: citaActual });
      }
      return respuesta(200, { datos: citaActual });
    });

    await renderConConsultas(<DetalleCitaCliente />);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));

    expect(await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`)).toBeTruthy();
    // Excluye el servicio que el barbero no ofrece.
    expect(screen.queryByTestId(`opcion-servicio-${SERVICIO_OTRO_BARBERO_ID}`)).toBeNull();
    // Bloquea el servicio actual y el servicio más barato que el anticipo ($6.00 > $4.00).
    expect(
      screen.getByTestId(`opcion-servicio-${SERVICIO_CORTE_ID}`).props.accessibilityState.disabled,
    ).toBe(true);
    expect(
      screen.getByTestId(`opcion-servicio-${SERVICIO_BARATO_ID}`).props.accessibilityState.disabled,
    ).toBe(true);
    expect(screen.getByText(/El anticipo pagado \(\$6\.00\) supera este precio/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cambio-servicio'));

    await waitFor(() => {
      expect(screen.getByText(/^Corte y barba · /)).toBeTruthy();
    });
    const llamadaPatch = fetchSimulado.mock.calls.find(
      ([url, opciones]) =>
        opciones?.method === 'PATCH' &&
        new URL(url).pathname.endsWith(`/citas/${CITA_ID}/servicio`),
    );
    expect(llamadaPatch).toBeDefined();
    expect(JSON.parse(String(llamadaPatch?.[1]?.body))).toEqual({ servicioId: SERVICIO_COMBO_ID });
  });

  it('O6 (Cliente): si el servicio no cabe (HORARIO_OCUPADO), muestra aviso y botón directo a Reprogramar', async () => {
    const citaActual = citaCliente('CONFIRMADA', { anticipoPagado: null });
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      const metodo = opciones?.method ?? 'GET';
      if (ruta.endsWith('/servicios')) {
        return respuesta(200, { datos: SERVICIOS, meta: { total: SERVICIOS.length } });
      }
      if (ruta.endsWith('/barberos')) {
        return respuesta(200, { datos: BARBEROS, meta: { total: BARBEROS.length } });
      }
      if (metodo === 'PATCH' && ruta.endsWith(`/citas/${CITA_ID}/servicio`)) {
        return respuesta(409, {
          error: { codigo: 'HORARIO_OCUPADO', mensaje: 'Choca con otra cita' },
        });
      }
      return respuesta(200, { datos: citaActual });
    });

    await renderConConsultas(<DetalleCitaCliente />);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cambio-servicio'));

    expect(await screen.findByTestId('aviso-cambiar-servicio')).toHaveTextContent(
      /Con 60 min no cabe a las \d\d:\d\d\./,
    );
    const botonReprogramar = await screen.findByTestId('boton-ir-reprogramar');
    await fireEvent.press(botonReprogramar);

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: BARBERIA_ID,
        // D-146: Fecha y hora abre con el servicio elegido.
        servicioId: SERVICIO_COMBO_ID,
        barberoId: BARBERO_ID,
        reprogramarCitaId: CITA_ID,
      },
    });
  });

  it.each([
    ['Cliente', 'hoja-cambiar-cita'],
    ['Barbero', 'hoja-cambiar-servicio'],
  ])('D-142 (%s): mientras guarda el servicio, el velo no cierra %s', async (rol, hoja) => {
    const cita = rol === 'Cliente' ? citaCliente('CONFIRMADA') : citaBarbero('CONFIRMADA');
    fetchSimulado.mockImplementation((url, opciones) => {
      const ruta = new URL(url).pathname;
      if (opciones?.method === 'PATCH') return new Promise<Response>(() => {});
      if (ruta.endsWith('/ficha-estilo')) return Promise.resolve(respuesta(200, { datos: FICHA }));
      if (ruta.endsWith('/servicios')) {
        return Promise.resolve(
          respuesta(200, { datos: SERVICIOS, meta: { total: SERVICIOS.length } }),
        );
      }
      if (ruta.endsWith('/barberos')) {
        return Promise.resolve(
          respuesta(200, { datos: BARBEROS, meta: { total: BARBEROS.length } }),
        );
      }
      return Promise.resolve(respuesta(200, { datos: cita }));
    });

    await renderConConsultas(rol === 'Cliente' ? <DetalleCitaCliente /> : <DetalleCitaBarbero />);
    if (rol === 'Cliente') await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(await screen.findByTestId('boton-cambiar-servicio'));
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cambio-servicio'));
    await waitFor(() =>
      expect(screen.getByTestId('boton-confirmar-cambio-servicio')).toBeDisabled(),
    );
    await fireEvent.press(screen.getByTestId(`${hoja}-velo`));

    expect(screen.getByTestId(`${hoja}-velo`)).toBeEnabled();
  });

  it('D-83 (Ajuste A, Cliente): en una cita PENDIENTE, "Cambiar cita" va directo a cambiar la hora', async () => {
    fetchSimulado.mockResolvedValue(respuesta(200, { datos: citaCliente('PENDIENTE') }));
    await renderConConsultas(<DetalleCitaCliente />);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    expect(screen.queryByTestId('boton-cambiar-servicio')).toBeNull();
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: expect.objectContaining({ reprogramarCitaId: CITA_ID }),
    });
  });

  it('D-83 (Cliente): oculta Cambiar servicio cuando la cita está fuera de plazo', async () => {
    fetchSimulado.mockResolvedValue(
      respuesta(200, { datos: citaCliente('CONFIRMADA', { puedeCancelar: false }) }),
    );
    await renderConConsultas(<DetalleCitaCliente />);
    await screen.findByText(/^Corte clásico · /);
    expect(screen.queryByTestId('boton-cambiar-cita')).toBeNull();
  });

  it('RN-CS-B (Barbero): permite cambiar servicio en cita CONFIRMADA ya iniciada', async () => {
    let citaActual = citaBarbero('CONFIRMADA');
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      const metodo = opciones?.method ?? 'GET';
      if (ruta.endsWith('/ficha-estilo')) return respuesta(200, { datos: FICHA });
      if (ruta.endsWith('/servicios')) {
        return respuesta(200, { datos: SERVICIOS, meta: { total: SERVICIOS.length } });
      }
      if (ruta.endsWith('/barberos')) {
        return respuesta(200, { datos: BARBEROS, meta: { total: BARBEROS.length } });
      }
      if (metodo === 'PATCH' && ruta.endsWith(`/citas/${CITA_ID}/servicio`)) {
        citaActual = {
          ...citaActual,
          servicio: { id: SERVICIO_COMBO_ID, nombre: 'Corte y barba' },
          precioReserva: '20.00',
          duracionReserva: 60,
          montoSugerido: '14.00',
        };
        return respuesta(200, { datos: citaActual });
      }
      return respuesta(200, { datos: citaActual });
    });

    await renderConConsultas(<DetalleCitaBarbero />);
    const botonAbrir = await screen.findByTestId('boton-cambiar-servicio');
    await fireEvent.press(botonAbrir);

    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cambio-servicio'));

    await waitFor(() => {
      expect(screen.getByText('Corte y barba')).toBeTruthy();
    });
  });

  it('D-83 (Ajuste A, Barbero): oculta Cambiar servicio en cita PENDIENTE', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/ficha-estilo')) return respuesta(200, { datos: FICHA });
      return respuesta(200, { datos: citaBarbero('PENDIENTE') });
    });
    await renderConConsultas(<DetalleCitaBarbero />);
    await screen.findByText('Corte clásico');
    expect(screen.queryByTestId('boton-cambiar-servicio')).toBeNull();
  });
});

describe('D-143: cambiar servicio sin sorpresas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  type Horarios = 'cabe' | 'no-cabe' | 'cruce' | 'falla';
  const consultasDeHorarios = () =>
    fetchSimulado.mock.calls.filter(([url]) => new URL(url).pathname.endsWith('/disponibilidad'));

  async function abrirServicios(
    horarios: Horarios,
    minutosMinAnticipacion = 60,
    diasMaxAnticipacion = 30,
  ) {
    const cita = citaCliente('CONFIRMADA', { anticipoPagado: null });
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/disponibilidad')) {
        if (horarios === 'falla') {
          return respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'x' } });
        }
        const libre = { iniciaEn: cita.iniciaEn, cruzaConTuCita: horarios === 'cruce' };
        return respuesta(200, {
          datos: { fecha: '2026-12-02', horarios: horarios === 'no-cabe' ? [] : [libre] },
        });
      }
      if (ruta.endsWith('/servicios')) return respuesta(200, { datos: SERVICIOS });
      if (ruta.endsWith('/barberos')) return respuesta(200, { datos: BARBEROS });
      if (ruta.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return respuesta(200, {
          datos: { id: BARBERIA_ID, reglas: { minutosMinAnticipacion, diasMaxAnticipacion } },
        });
      }
      return respuesta(200, { datos: cita });
    });
    await renderConConsultas(<DetalleCitaCliente />);
    await fireEvent.press(await screen.findByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cambiar-servicio'));
    await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`);
    return cita;
  }

  const elegir = (id: string) => fireEvent.press(screen.getByTestId(`opcion-servicio-${id}`));
  const listo = () =>
    waitFor(() => expect(screen.getByTestId('boton-confirmar-cambio-servicio')).toBeEnabled());

  it('nombra al barbero, marca lo elegido con ✓ y dice cómo quedaría', async () => {
    const cita = await abrirServicios('cabe');
    expect(screen.getByText('Elige otro servicio de Carlos.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.queryByTestId('nuevo-horario-servicio')).toBeNull();

    await elegir(SERVICIO_COMBO_ID);

    const zona = 'America/Guayaquil';
    const fin = new Date(Date.parse(cita.iniciaEn) + 60 * 60_000).toISOString();
    expect(screen.getByTestId('nuevo-horario-servicio')).toHaveTextContent(
      `De ${horaLocal(cita.iniciaEn, zona)} a ${horaLocal(fin, zona)} · $20`,
    );
    expect(
      within(screen.getByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`)).getByTestId(
        'marca-seleccion',
        { includeHiddenElements: true },
      ),
    ).toBeTruthy();
  });

  it('más largo y cabe: consulta con la cita excluida y no avisa nada', async () => {
    await abrirServicios('cabe');
    await elegir(SERVICIO_COMBO_ID);
    await waitFor(() => expect(consultasDeHorarios()).toHaveLength(1));
    await listo();

    const [url] = consultasDeHorarios()[0]!;
    expect(url).toContain(`servicioId=${SERVICIO_COMBO_ID}`);
    expect(url).toContain(`barberoId=${BARBERO_ID}`);
    expect(url).toContain(`excluirCitaId=${CITA_ID}`);
    expect(url).toContain('considerarMisCitas=true');
    expect(screen.queryByTestId('aviso-encaje-servicio')).toBeNull();
  });

  it.each([
    ['no-cabe', /^Con 60 min no cabe a las \d\d:\d\d\.$/],
    ['cruce', /Con 60 min choca con otra cita tuya a las \d\d:\d\d\./],
  ] as const)('más largo y %s: lo dice y ofrece elegir otra hora', async (caso, mensaje) => {
    await abrirServicios(caso);
    await elegir(SERVICIO_COMBO_ID);

    expect(await screen.findByTestId('aviso-encaje-servicio')).toHaveTextContent(mensaje);
    expect(screen.queryByTestId('boton-confirmar-cambio-servicio')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otra hora' }));
    expect(mockEmpujar).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: expect.objectContaining({
          servicioId: SERVICIO_COMBO_ID,
          reprogramarCitaId: CITA_ID,
        }),
      }),
    );
  });

  it('si la consulta falla, no afirma nada', async () => {
    await abrirServicios('falla');
    await elegir(SERVICIO_COMBO_ID);

    await waitFor(() => expect(consultasDeHorarios()).toHaveLength(1));
    await listo();
    expect(screen.queryByTestId('aviso-encaje-servicio')).toBeNull();
  });

  it.each([
    ['más corto', SERVICIO_BARATO_ID, 60, 30],
    ['dentro de la anticipación mínima', SERVICIO_COMBO_ID, 2000, 30],
    // La cita es en 24 h: a 3 minutos del mínimo, dentro de la holgura.
    ['al borde de la anticipación mínima', SERVICIO_COMBO_ID, 1437, 30],
    ['más allá de los días de reserva', SERVICIO_COMBO_ID, 60, 0],
  ])('%s: no consulta ni afirma nada', async (_caso, servicio, anticipacion, dias) => {
    await abrirServicios('no-cabe', anticipacion, dias);
    await elegir(servicio);

    await listo();
    expect(consultasDeHorarios()).toHaveLength(0);
    expect(screen.queryByTestId('aviso-encaje-servicio')).toBeNull();
  });

  it('la lista avisa con un desvanecido mientras haya más abajo', async () => {
    await abrirServicios('cabe');
    const lista = screen.getByTestId('lista-servicios-barbero');
    expect(lista.props.nestedScrollEnabled).toBe(true);

    await fireEvent(lista, 'layout', { nativeEvent: { layout: { height: 300 } } });
    await fireEvent(lista, 'contentSizeChange', 300, 500);
    expect(screen.getByTestId('desvanecido-servicios')).toBeTruthy();

    await fireEvent.scroll(lista, { nativeEvent: { contentOffset: { y: 200 } } });
    expect(screen.queryByTestId('desvanecido-servicios')).toBeNull();
  });
});
