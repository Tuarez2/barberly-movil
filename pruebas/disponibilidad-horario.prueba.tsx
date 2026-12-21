// T2.18: Mi disponibilidad con horario semanal y Editar mi día (ADM-06, RN-05, RN-10, RN-24, D-31,
// D-44; nodos 79:1206, 79:1274 y 79:1363). Se simula fetch para ejercer GET y PUT /horarios reales.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { esquemaFormularioDia } from '@/agenda/horarios';
import type { CitaAfectada, HorarioAtencion } from '@/api/contrato';
import { claveBarberia } from '@/api/barberias';
import { claveResultadoHorario, type ResultadoGuardadoHorario } from '@/api/horarios';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import Disponibilidad from '../app/(barbero)/agenda/disponibilidad';
import EditarMiDia from '../app/(barbero)/agenda/disponibilidad/[dia]';
import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const mockEmpujar = jest.fn();
const mockAtras = jest.fn();
const mockReemplazar = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeEditar = false;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockAtras,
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
  useSesion: () => ({
    activa: {
      id: 'm1',
      rol: 'BARBERO',
      barberoId: BARBERO_ID,
      puedeEditarHorario: mockPuedeEditar,
      barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
    },
    puedeEditarHorario: mockPuedeEditar,
  }),
}));

const GENERAL_LUNES: HorarioAtencion = {
  barberoId: null,
  diaSemana: 1,
  horaApertura: '09:00',
  horaCierre: '18:00',
  inicioPausa: '13:00',
  finPausa: '14:00',
};
const GENERAL_MARTES: HorarioAtencion = {
  barberoId: null,
  diaSemana: 2,
  horaApertura: '09:00',
  horaCierre: '18:00',
  inicioPausa: null,
  finPausa: null,
};
const BARBERO_LUNES: HorarioAtencion = {
  barberoId: BARBERO_ID,
  diaSemana: 1,
  horaApertura: '09:00',
  horaCierre: '17:00',
  inicioPausa: '13:00',
  finPausa: '14:00',
};
const BARBERO_MARTES: HorarioAtencion = {
  barberoId: BARBERO_ID,
  diaSemana: 2,
  horaApertura: '10:00',
  horaCierre: '18:00',
  inicioPausa: null,
  finPausa: null,
};

const CITA_AFECTADA: CitaAfectada = {
  id: '00000000-0000-4000-8000-000000000099',
  iniciaEn: '2026-12-08T22:30:00.000Z',
  terminaEn: '2026-12-08T23:00:00.000Z',
  barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
  servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Corte clásico' },
};

type Respuesta = { status: number; cuerpo?: unknown };
let zonaBarberia = 'America/Guayaquil';
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let horariosServidor: HorarioAtencion[] = [];
let respuestaHorariosGet: Respuesta | null = null;
let respuestaHorariosPut: Respuesta | null = null;

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init.method ?? 'GET') === metodo);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  mockPuedeEditar = false;
  horariosServidor = [GENERAL_LUNES, GENERAL_MARTES, BARBERO_LUNES, BARBERO_MARTES];
  respuestaHorariosGet = null;
  respuestaHorariosPut = null;
  zonaBarberia = 'America/Guayaquil';
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url, init) => {
    const metodo = init.method ?? 'GET';
    const pathname = new URL(url).pathname;
    // T8.45: ConZona pide la barbería para su zonaHoraria.
    if (/^\/api\/v1\/barberias\/[^/]+$/.test(new URL(url).pathname)) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: { zonaHoraria: zonaBarberia } }),
      } as unknown as Response;
    }
    if (pathname.endsWith('/bloqueos')) {
      return {
        ok: true,
        status: 200,
        json: () => Promise.resolve({ datos: [], meta: { pagina: 1, limite: 50, total: 0 } }),
      } as unknown as Response;
    }
    if (metodo === 'PUT' && pathname.endsWith('/horarios')) {
      const respuesta = respuestaHorariosPut ?? {
        status: 200,
        cuerpo: { datos: { horarios: horariosServidor, citasAfectadas: [] } },
      };
      return {
        ok: respuesta.status < 400,
        status: respuesta.status,
        json: () => Promise.resolve(respuesta.cuerpo),
      } as unknown as Response;
    }
    const respuesta = respuestaHorariosGet ?? { status: 200, cuerpo: { datos: horariosServidor } };
    return {
      ok: respuesta.status < 400,
      status: respuesta.status,
      json: () => Promise.resolve(respuesta.cuerpo),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T2.18: Mi disponibilidad — Mi horario semanal (79:1206 y 79:1274)', () => {
  it('muestra esqueleto mientras carga y luego el horario semanal en solo lectura sin permiso', async () => {
    mockPuedeEditar = false;
    // T8.45: con la zona ya en caché, la pausa solo detiene los horarios.
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveBarberia(BARBERIA_ID), { zonaHoraria: 'America/Guayaquil' });
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Disponibilidad />, cliente);

    expect(screen.getByTestId('esqueleto-horario')).toBeTruthy();
    await liberar();

    expect(await screen.findByTestId('lista-horario-semanal')).toBeTruthy();
    expect(screen.getByText(textos.disponibilidad.nota)).toBeTruthy();
    const filaLunes = screen.getByTestId('dia-horario-lunes');
    expect(within(filaLunes).getByText('09:00 – 17:00')).toBeTruthy();
    expect(within(filaLunes).getByText('Pausa 13:00 – 14:00')).toBeTruthy();
    const filaMartes = screen.getByTestId('dia-horario-martes');
    expect(within(filaMartes).getByText('10:00 – 18:00')).toBeTruthy();
    expect(within(filaMartes).getByText(textos.disponibilidad.sinPausa)).toBeTruthy();
    expect(screen.getAllByText(textos.disponibilidad.cerrado).length).toBe(5);

    await fireEvent.press(filaLunes);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('D-44: con puedeEditarHorario verdadero, cada día abre Editar mi día', async () => {
    mockPuedeEditar = true;
    await renderConConsultas(<Disponibilidad />);

    expect(await screen.findByTestId('lista-horario-semanal')).toBeTruthy();
    expect(screen.getByText(textos.disponibilidad.notaConPermiso)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('dia-horario-martes'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/disponibilidad/[dia]',
      params: { dia: 'martes' },
    });
  });

  it('si falla GET /horarios muestra error y permite reintentar', async () => {
    respuestaHorariosGet = { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'x' } } };
    await renderConConsultas(<Disponibilidad />);

    expect(await screen.findByTestId('error-horario')).toBeTruthy();
    respuestaHorariosGet = null;
    await fireEvent.press(screen.getByTestId('boton-reintentar-horario'));

    expect(await screen.findByTestId('lista-horario-semanal')).toBeTruthy();
  });

  it('RN-24: muestra el aviso de citas afectadas al volver de Editar mi día y abre la cita', async () => {
    mockPuedeEditar = true;
    const cliente = crearClienteConsultas();
    cliente.setQueryData<ResultadoGuardadoHorario>(claveResultadoHorario(BARBERIA_ID), {
      diaNombre: 'Martes',
      citasAfectadas: [CITA_AFECTADA],
    });
    await renderConConsultas(<Disponibilidad />, cliente);

    expect(await screen.findByTestId('aviso-citas-afectadas')).toBeTruthy();
    const filaCita = screen.getByTestId(`cita-afectada-${CITA_AFECTADA.id}`);
    expect(within(filaCita).getByText('Corte clásico')).toBeTruthy();
    expect(within(filaCita).getByText('17:30')).toBeTruthy();
    expect(within(filaCita).getByText('30 min')).toBeTruthy();
    expect(within(filaCita).getByText('Mar 8 dic')).toBeTruthy();

    await fireEvent.press(filaCita);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]',
      params: { id: CITA_AFECTADA.id },
    });
  });

  it('T8.45: las horas usan la zonaHoraria de la barbería, no una fija', async () => {
    zonaBarberia = 'America/Mexico_City'; // UTC-6: una hora antes que Guayaquil
    mockPuedeEditar = true;
    const cliente = crearClienteConsultas();
    cliente.setQueryData<ResultadoGuardadoHorario>(claveResultadoHorario(BARBERIA_ID), {
      diaNombre: 'Martes',
      citasAfectadas: [CITA_AFECTADA],
    });
    await renderConConsultas(<Disponibilidad />, cliente);

    const filaCita = await screen.findByTestId(`cita-afectada-${CITA_AFECTADA.id}`);
    expect(within(filaCita).getByText('16:30')).toBeTruthy();
    expect(within(filaCita).getByText('Mar 8 dic')).toBeTruthy();
  });

  it('T8.45: si no llega la zona de la barbería, muestra error con reintento y ninguna hora', async () => {
    const responder = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation(async (url, init) =>
      /^\/api\/v1\/barberias\/[^/]+$/.test(new URL(url).pathname)
        ? ({ ok: false, status: 500, json: () => Promise.resolve({}) } as unknown as Response)
        : responder(url, init),
    );
    await renderConConsultas(<Disponibilidad />);

    expect(await screen.findByTestId('error-zona')).toBeTruthy();
    expect(screen.queryByTestId('lista-horario-semanal')).toBeNull();
  });
});

describe('T2.18: Editar mi día (79:1363; ADM-06, RN-05, RN-10, D-44)', () => {
  it('sin permiso muestra aviso y no el formulario', async () => {
    mockPuedeEditar = false;
    mockParametros = { dia: 'lunes' };
    await renderConConsultas(<EditarMiDia />);

    expect(screen.getByTestId('aviso-sin-permiso')).toBeTruthy();
    expect(screen.queryByTestId('pantalla-editar-dia')).toBeNull();
  });

  it('con un día inválido muestra aviso', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'feriado' };
    await renderConConsultas(<EditarMiDia />);

    expect(screen.getByTestId('dia-invalido')).toBeTruthy();
  });

  it('muestra esqueleto mientras carga, luego el horario general de referencia y valida bloques de 15 min', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'lunes' };
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<EditarMiDia />);

    expect(screen.getByTestId('esqueleto-editar-dia')).toBeTruthy();
    await liberar();

    expect(await screen.findByTestId('pantalla-editar-dia')).toBeTruthy();
    expect(
      screen.getByText('La barbería atiende de 09:00 a 18:00 (pausa 13:00 – 14:00).'),
    ).toBeTruthy();
    expect(screen.getByTestId('valor-horaApertura')).toHaveTextContent('09:00');
    expect(screen.getByTestId('valor-horaCierre')).toHaveTextContent('17:00');

    // HojaSelectorHora solo ofrece bloques de 15 min y esquemaFormularioDia sigue rechazando 09:10.
    await fireEvent.press(screen.getByTestId('campo-horaApertura'));
    expect(await screen.findByTestId('hoja-selector-hora')).toBeTruthy();
    expect(screen.getByTestId('minuto-00')).toBeTruthy();
    expect(screen.getByTestId('minuto-15')).toBeTruthy();
    expect(screen.getByTestId('minuto-30')).toBeTruthy();
    expect(screen.getByTestId('minuto-45')).toBeTruthy();
    const validacion = esquemaFormularioDia.safeParse({
      abierto: true,
      horaApertura: '09:10',
      horaCierre: '17:00',
      conPausa: false,
      inicioPausa: '13:00',
      finPausa: '14:00',
    });
    expect(validacion.success).toBe(false);
    if (!validacion.success) {
      expect(validacion.error.issues[0]?.message).toBe(textos.bloqueos.errores.bloque);
    }
    expect(llamadas('PUT')).toHaveLength(0);
  });

  it('si la barbería está cerrada ese día muestra el aviso de referencia', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'domingo' };
    await renderConConsultas(<EditarMiDia />);

    expect(await screen.findByText(textos.editarMiDia.barberiaCerrada)).toBeTruthy();
  });

  it('D-44, RN-24: guarda el día con barberoId, conserva los demás días, registra citasAfectadas y vuelve', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'martes' };
    respuestaHorariosPut = {
      status: 200,
      cuerpo: { datos: { horarios: [], citasAfectadas: [CITA_AFECTADA] } },
    };
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    await renderConConsultas(<EditarMiDia />, cliente);

    await screen.findByTestId('pantalla-editar-dia');
    // Cambiar salida a 17:00 con HojaSelectorHora.
    await fireEvent.press(screen.getByTestId('campo-horaCierre'));
    await fireEvent.press(await screen.findByTestId('hora-base-17'));
    await fireEvent.press(screen.getByTestId('minuto-00'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    // Encender pausa y elegir 12:30 a 13:30 con HojaSelectorHora.
    await fireEvent(screen.getByTestId('interruptor-pausa'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('campo-inicioPausa'));
    await fireEvent.press(await screen.findByTestId('hora-base-12'));
    await fireEvent.press(screen.getByTestId('minuto-30'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    await fireEvent.press(screen.getByTestId('campo-finPausa'));
    await fireEvent.press(await screen.findByTestId('hora-base-13'));
    await fireEvent.press(screen.getByTestId('minuto-30'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-hora'));

    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    const [[url, init]] = llamadas('PUT') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe(`/api/v1/barberias/${BARBERIA_ID}/horarios`);
    expect(JSON.parse(String(init.body))).toEqual({
      barberoId: BARBERO_ID,
      horarios: [
        {
          diaSemana: 1,
          horaApertura: '09:00',
          horaCierre: '17:00',
          inicioPausa: '13:00',
          finPausa: '14:00',
        },
        {
          diaSemana: 2,
          horaApertura: '10:00',
          horaCierre: '17:00',
          inicioPausa: '12:30',
          finPausa: '13:30',
        },
      ],
    });
    expect(cliente.getQueryData(claveResultadoHorario(BARBERIA_ID))).toEqual({
      diaNombre: 'Martes',
      citasAfectadas: [CITA_AFECTADA],
    });
    expect(invalidar).toHaveBeenCalledWith({
      queryKey: expect.arrayContaining([BARBERIA_ID, 'horarios']),
    });
    expect(invalidar).toHaveBeenCalledWith({
      queryKey: expect.arrayContaining([BARBERIA_ID, 'agenda']),
    });
    expect(haptica.exito).toHaveBeenCalled();
  });

  it('D-31: apagar "Trabajo este día" omite ese día del PUT', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'martes' };
    await renderConConsultas(<EditarMiDia />);

    await screen.findByTestId('pantalla-editar-dia');
    await fireEvent(screen.getByTestId('interruptor-trabaja'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));

    await waitFor(() => expect(mockAtras).toHaveBeenCalled());
    const [[, init]] = llamadas('PUT') as [[string, RequestInit]];
    expect(JSON.parse(String(init.body))).toEqual({
      barberoId: BARBERO_ID,
      horarios: [
        {
          diaSemana: 1,
          horaApertura: '09:00',
          horaCierre: '17:00',
          inicioPausa: '13:00',
          finPausa: '14:00',
        },
      ],
    });
  });

  it('RN-05: FUERA_DE_HORARIO muestra su aviso propio y no sale de la pantalla', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'martes' };
    respuestaHorariosPut = {
      status: 422,
      cuerpo: { error: { codigo: 'FUERA_DE_HORARIO', mensaje: 'fuera' } },
    };
    await renderConConsultas(<EditarMiDia />);

    await screen.findByTestId('pantalla-editar-dia');
    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));

    expect(await screen.findByText(textos.editarMiDia.mensajes.FUERA_DE_HORARIO)).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();
    expect(haptica.error).toHaveBeenCalled();
  });

  it('D-44: ACCESO_DENEGADO de la API muestra el aviso de permiso', async () => {
    mockPuedeEditar = true;
    mockParametros = { dia: 'martes' };
    respuestaHorariosPut = {
      status: 403,
      cuerpo: { error: { codigo: 'ACCESO_DENEGADO', mensaje: 'sin permiso' } },
    };
    await renderConConsultas(<EditarMiDia />);

    await screen.findByTestId('pantalla-editar-dia');
    await fireEvent.press(screen.getByTestId('boton-guardar-horario'));

    expect(await screen.findByText(textos.editarMiDia.mensajes.ACCESO_DENEGADO)).toBeTruthy();
    expect(mockAtras).not.toHaveBeenCalled();
  });
});
