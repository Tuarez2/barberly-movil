// E4D.AP (D-124, BUS-08, BUS-10): pestaña Horario del detalle. Tabla de la semana con hoy en su fila,
// primer turno y «Reservar ese turno». Se simula fetch para las consultas reales.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import { invalidarDisponibilidadTodasBarberias } from '@/api/disponibilidad';
import type {
  BarberoBarberia,
  DetalleBarberia,
  ProximoTurnoBarbero,
  Resena,
  ServicioBarberia,
} from '@/api/contrato';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { colores, ForzarModo, type ModoTema } from '@/tema';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockEstado = { enfocada: true };

// Lunes 21 de diciembre de 2026, 13:30 en Guayaquil.
const LUNES_1330 = '2026-12-21T18:30:00.000Z';
let mockAhora = new Date(LUNES_1330);
jest.mock('@/utilidades/usar-ahora-visible', () => ({ useAhoraVisible: () => mockAhora }));
jest.mock('expo-router', () => ({
  useIsFocused: () => mockEstado.enfocada,
  usePathname: () => `/barberias/${ID}`,
  usePreventRemove: jest.fn(),
  useNavigation: () => undefined,
  useLocalSearchParams: () => ({ id: ID }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: jest.fn(), perfil: undefined, invitado: true }),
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
  precio: '25.00',
  duracionMinutos: 30,
};
const BARBA: ServicioBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Barba',
  descripcion: null,
  precio: '10.50',
  duracionMinutos: 20,
};
const CEJAS: ServicioBarberia = {
  id: '55555555-5555-4555-8555-555555555555',
  nombre: 'Cejas',
  descripcion: null,
  precio: '5.00',
  duracionMinutos: 10,
};

const BARBERIA: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion: 'Barbería de barrio desde 1998.',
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
  precioDesde: '5.00',
  latitud: null,
  longitud: null,
  horarios: [
    {
      diaSemana: 1,
      horaApertura: '09:00',
      horaCierre: '18:00',
      inicioPausa: '13:00',
      finPausa: '14:00',
    },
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

const base: Pick<BarberoBarberia, 'urlFoto' | 'totalTrabajos' | 'miniaturasPortafolio'> = {
  urlFoto: null,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};
const LUIS: BarberoBarberia = {
  ...base,
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  servicios: [CORTE.id, BARBA.id],
  calificacionPromedio: '4.80',
  totalResenas: 12,
  totalTrabajos: 7,
  estilosFrecuentes: ['fade-alto', 'mullet'],
};
const MARIO: BarberoBarberia = {
  ...base,
  id: '44444444-4444-4444-8444-444444444444',
  nombreVisible: 'Mario',
  urlFoto: '/archivos/mario.jpg',
  servicios: [CORTE.id],
  calificacionPromedio: '5.00',
  totalResenas: 2,
  estilosFrecuentes: [],
};
const NICO: BarberoBarberia = {
  ...base,
  id: '66666666-6666-4666-8666-666666666666',
  nombreVisible: 'Nico',
  servicios: [BARBA.id, CEJAS.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
};

const HOY_1630 = '2026-12-21T21:30:00.000Z';
const MANANA_0900 = '2026-12-22T14:00:00.000Z';
const VIERNES_0900 = '2026-12-25T14:00:00.000Z';
const PASADO = '2026-12-21T15:00:00.000Z'; // 10:00 locales, ya vencido a las 13:30

const RESENA: Resena = {
  id: '00000000-0000-4000-8000-0000000000f1',
  citaId: '00000000-0000-4000-8000-0000000000c1',
  calificacion: 5,
  comentario: 'Buenísimo',
  autor: 'Mateo V.',
  servicio: { id: BARBA.id, nombre: 'Barba' },
  barbero: { id: LUIS.id, nombreVisible: 'Luis' },
  creadoEn: '2026-12-03T15:00:00.000Z',
  actualizadoEn: '2026-12-03T15:00:00.000Z',
  esPropia: false,
  editableHastaEn: null,
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let barberosActuales: BarberoBarberia[] = [LUIS, MARIO, NICO];
// Respuesta de próximos turnos según el servicio pedido (null = sin servicioId).
let turnosPara: (servicioId: string | null) => ProximoTurnoBarbero[] = () => [];
let fallaTurnos: number | null = null;
let puertaTurnos: Promise<void> | null = null;

function api(detalle: DetalleBarberia = BARBERIA) {
  fetchSimulado.mockImplementation(async (url) => {
    const direccion = new URL(url);
    const ruta = direccion.pathname;
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, { datos: [CORTE, BARBA, CEJAS], meta: { total: 3 } });
    }
    if (ruta.endsWith('/barberos/proximos-turnos')) {
      if (puertaTurnos) await puertaTurnos;
      if (fallaTurnos !== null) {
        return respuesta(fallaTurnos, {
          error: { codigo: 'DEMASIADAS_SOLICITUDES', mensaje: 'Muchas solicitudes' },
        });
      }
      const datos = turnosPara(direccion.searchParams.get('servicioId'));
      return respuesta(200, { datos, meta: { total: datos.length } });
    }
    if (ruta.endsWith('/barberos')) {
      return respuesta(200, { datos: barberosActuales, meta: { total: barberosActuales.length } });
    }
    if (ruta.endsWith('/resenas')) {
      return respuesta(200, {
        datos: [RESENA],
        meta: {
          pagina: 1,
          limite: 10,
          total: 1,
          promedio: '5.00',
          totalResenas: 1,
          distribucion: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 },
          porBarbero: [],
        },
      });
    }
    return respuesta(200, { datos: detalle });
  });
}

const espias: jest.SpyInstance[] = [];
function espiar<T extends jest.SpyInstance>(espia: T): T {
  espias.push(espia);
  return espia;
}
function restaurarEspias() {
  while (espias.length) espias.pop()?.mockRestore();
}
function conEscala(fontScale: number) {
  return espiar(
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 360, height: 800, scale: 2, fontScale }),
  );
}
function conModo(modo: ModoTema, elemento: React.ReactElement) {
  return renderConConsultas(<ForzarModo modo={modo}>{elemento}</ForzarModo>);
}
function plano(id: string) {
  return StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;
}

const fila = (barbero: BarberoBarberia) => screen.getByTestId(`fila-barbero-${barbero.id}`);
const barra = () => within(screen.getByTestId('barra-reserva-barberia'));
const pedidosDeTurnos = () =>
  fetchSimulado.mock.calls.filter(([url]) => url.includes('/barberos/proximos-turnos'));

beforeEach(() => {
  jest.clearAllMocks();
  mockEstado.enfocada = true;
  mockAhora = new Date(LUNES_1330);
  barberosActuales = [LUIS, MARIO, NICO];
  turnosPara = () => [
    { barberoId: LUIS.id, proximoTurno: HOY_1630 },
    { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
    { barberoId: NICO.id, proximoTurno: null },
  ];
  fallaTurnos = null;
  puertaTurnos = null;
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  conEscala(1);
  api();
});
afterEach(() => restaurarEspias());

const HORARIO = {
  horaApertura: '09:00',
  horaCierre: '20:00',
  inicioPausa: '13:00',
  finPausa: '14:00',
};
const DIAS_SEMANA = [0, 1, 2, 3, 4, 5, 6];
const semana = (
  cambios: Record<number, Partial<DetalleBarberia['horarios'][number]> | null> = {},
) =>
  DIAS_SEMANA.flatMap((diaSemana) => {
    const cambio = cambios[diaSemana];
    return cambio === null ? [] : [{ diaSemana, ...HORARIO, ...cambio }];
  });
// 08:00 a 20:00 y 14:00 a 16:00 locales del lunes 21 (UTC-5), expresado en UTC.
const lunes = (desde: string, hasta: string) => ({
  iniciaEn: `2026-12-21T${desde}:00.000Z`,
  terminaEn: `2026-12-21T${hasta}:00.000Z`,
});

async function abrirHorario(detalle: Partial<DetalleBarberia> = {}) {
  api({ ...BARBERIA, horarios: semana(), cierres: [], ...detalle });
  await conModo('claro', <Detalle />);
  await screen.findByText('Clásica Norte');
  await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));
}
const filas = () =>
  screen.getAllByTestId(/^horario-\d$/).map((fila) => fila.props.testID as string);
const filaDia = (dia: number) => within(screen.getByTestId(`horario-${dia}`));

describe('Tabla de la semana (D-124)', () => {
  it('no hay tarjeta «Hoy» aparte: la tabla va en una tarjeta con superficie y borde', async () => {
    await abrirHorario();

    expect(screen.queryByTestId('horario-hoy')).toBeNull();
    expect(screen.queryByText('Hoy')).toBeNull();
    const tarjeta = StyleSheet.flatten(screen.getByTestId('tabla-horario').props.style);
    expect(tarjeta).toMatchObject({
      backgroundColor: colores.claro.colorSuperficie,
      borderColor: colores.claro.colorBorde,
      borderWidth: 1,
    });
  });

  it.each([
    [
      'al inicio (lunes)',
      '2026-12-21T18:30:00.000Z',
      ['horario-1', 'horario-2'],
      'Lunes (hoy)',
      'Martes a domingo',
    ],
    [
      'en medio (jueves)',
      '2026-12-24T18:30:00.000Z',
      ['horario-1', 'horario-4', 'horario-5'],
      'Jueves (hoy)',
      'Lunes a miércoles',
    ],
    [
      'al final (domingo)',
      '2026-12-27T18:30:00.000Z',
      ['horario-1', 'horario-0'],
      'Domingo (hoy)',
      'Lunes a sábado',
    ],
  ])('hoy %s va en su propia fila y en su lugar', async (_nombre, ahora, esperadas, hoy, otro) => {
    mockAhora = new Date(ahora);
    await abrirHorario();

    expect(filas()).toEqual(esperadas);
    expect(screen.getByText(hoy)).toBeTruthy();
    expect(screen.getByText(otro)).toBeTruthy();
  });

  it('un grupo partido por hoy conserva el orden: lunes a miércoles, jueves (hoy), viernes a domingo', async () => {
    mockAhora = new Date('2026-12-24T18:30:00.000Z');
    await abrirHorario();

    expect(screen.getByText('Viernes a domingo')).toBeTruthy();
    expect(screen.getByText('Lunes a miércoles')).toBeTruthy();
    expect(filaDia(4).getByText('Jueves (hoy)')).toBeTruthy();
  });

  it('la fila de hoy va en negrita con la línea izquierda en colorTinta; las demás, sin ella', async () => {
    mockAhora = new Date('2026-12-24T18:30:00.000Z');
    await abrirHorario();

    expect(plano('horario-4').borderLeftColor).toBe(colores.claro.colorTinta);
    expect(plano('horario-1').borderLeftColor).toBe(colores.claro.colorSuperficie);
    const negrita = StyleSheet.flatten(filaDia(4).getByText('Jueves (hoy)').props.style);
    const normal = StyleSheet.flatten(filaDia(1).getByText('Lunes a miércoles').props.style);
    expect(negrita.fontFamily).not.toBe(normal.fontFamily);
  });

  it('las horas van como «09:00 a 20:00» con cifras tabulares', async () => {
    await abrirHorario();
    const horas = filaDia(1).getByText('09:00 a 20:00');

    expect(StyleSheet.flatten(horas.props.style).fontVariant).toContain('tabular-nums');
    expect(screen.queryByText(/–/)).toBeNull();
  });

  it('si cambia el día con la pantalla abierta, la tabla se actualiza', async () => {
    await abrirHorario();
    expect(filas()).toEqual(['horario-1', 'horario-2']);

    mockAhora = new Date('2026-12-22T05:30:00.000Z'); // 00:30 del martes en Guayaquil
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    expect(filas()).toEqual(['horario-1', 'horario-2', 'horario-3']);
    expect(screen.getByText('Martes (hoy)')).toBeTruthy();
    expect(screen.queryByText('Lunes (hoy)')).toBeNull();
  });

  it('el día se cuenta en la zona de la barbería (Madrid: ya es martes a las 00:30)', async () => {
    mockAhora = new Date('2026-12-21T23:30:00.000Z');
    await abrirHorario({ zonaHoraria: 'Europe/Madrid' });

    expect(screen.getByText('Martes (hoy)')).toBeTruthy();
  });

  it('sin cierres muestra el horario normal aunque ya haya pasado la hora de cierre', async () => {
    mockAhora = new Date('2026-12-22T03:30:00.000Z'); // 22:30 del lunes
    await abrirHorario();

    expect(filaDia(1).getByText('09:00 a 20:00')).toBeTruthy();
    expect(filaDia(1).queryByText(/Cerrado/)).toBeNull();
  });

  it('un cierre parcial deja los tramos que sí se atienden, uno por línea', async () => {
    // 16:00 a 18:00 locales.
    await abrirHorario({ cierres: [lunes('21:00', '23:00')] });

    expect(filaDia(1).getByText('09:00 a 13:00')).toBeTruthy();
    expect(filaDia(1).getByText('14:00 a 16:00')).toBeTruthy();
    expect(filaDia(1).getByText('18:00 a 20:00')).toBeTruthy();
    expect(filaDia(1).queryByText(/pausa/)).toBeNull();
    expect(screen.getByTestId('horario-1').props.accessibilityLabel).toBe(
      'Lunes, hoy, de 09:00 a 13:00, de 14:00 a 16:00, de 18:00 a 20:00',
    );
  });

  it('un cierre de toda la jornada dice «Cerrado · cierre especial»', async () => {
    await abrirHorario({
      // 08:00 a 21:00 locales: cubre de 09:00 a 20:00.
      cierres: [{ iniciaEn: '2026-12-21T13:00:00.000Z', terminaEn: '2026-12-22T02:00:00.000Z' }],
    });

    expect(filaDia(1).getByText('Cerrado · cierre especial')).toBeTruthy();
    expect(screen.getByTestId('horario-1').props.accessibilityLabel).toBe(
      'Lunes, hoy, cerrado por un cierre especial',
    );
  });

  it('un cierre de varios días que incluye hoy también, y sigue en «Cierres próximos»', async () => {
    await abrirHorario({
      cierres: [{ iniciaEn: '2026-12-20T15:00:00.000Z', terminaEn: '2026-12-23T15:00:00.000Z' }],
    });

    expect(filaDia(1).getByText('Cerrado · cierre especial')).toBeTruthy();
    expect(within(screen.getByTestId('seccion-cierres')).getByText(/Cerrado del/)).toBeTruthy();
  });

  it('un cierre fuera de la jornada o dentro de la pausa no cambia la fila de hoy', async () => {
    await abrirHorario({
      // 21:00 a 22:00 locales (después del cierre) y 13:15 a 13:45 (dentro de la pausa).
      cierres: [lunes('02:00', '03:00'), lunes('18:15', '18:45')].map((c, i) =>
        i === 0
          ? { iniciaEn: '2026-12-22T02:00:00.000Z', terminaEn: '2026-12-22T03:00:00.000Z' }
          : c,
      ),
    });

    expect(filaDia(1).getByText('09:00 a 20:00')).toBeTruthy();
    expect(filaDia(1).queryByText(/Cerrado/)).toBeNull();
  });

  it('un día sin horario dice «Cerrado» y conserva su lugar y su marca', async () => {
    mockAhora = new Date('2026-12-24T18:30:00.000Z');
    await abrirHorario({ horarios: semana({ 4: null }) });

    expect(filaDia(4).getByText('Jueves (hoy)')).toBeTruthy();
    expect(filaDia(4).getByText('Cerrado')).toBeTruthy();
    expect(plano('horario-4').borderLeftColor).toBe(colores.claro.colorTinta);
  });

  it('«Cierres próximos» omite los que solo afectan a hoy y deja los demás', async () => {
    await abrirHorario({
      cierres: [
        lunes('21:00', '23:00'),
        // Jueves 24 de diciembre, 08:00 a 18:00 locales.
        { iniciaEn: '2026-12-24T13:00:00.000Z', terminaEn: '2026-12-24T23:00:00.000Z' },
      ],
    });

    const cierres = within(screen.getByTestId('seccion-cierres'));
    expect(cierres.getByText('Cerrado el jue 24 dic')).toBeTruthy();
    expect(cierres.queryByText(/lun 21 dic/)).toBeNull();
  });

  it('si solo había cierres de hoy, la sección «Cierres próximos» desaparece', async () => {
    await abrirHorario({ cierres: [lunes('21:00', '23:00')] });

    expect(screen.queryByTestId('seccion-cierres')).toBeNull();
  });

  it('la pausa común es la última fila: «Pausa» y «13:00 a 14:00», sin «habitual»', async () => {
    await abrirHorario();
    const pausa = within(screen.getByTestId('horario-pausa'));

    expect(pausa.getByText('Pausa')).toBeTruthy();
    expect(pausa.getByText('13:00 a 14:00')).toBeTruthy();
    expect(screen.queryByText(/habitual/i)).toBeNull();
    const ids = screen.getAllByTestId(/^horario-/).map((fila) => fila.props.testID as string);
    expect(ids.at(-1)).toBe('horario-pausa');
  });

  it('las excepciones y «sin pausa» siguen aclaradas en su fila', async () => {
    await abrirHorario({
      horarios: semana({ 3: { finPausa: '15:00' }, 5: { inicioPausa: null, finPausa: null } }),
    });

    expect(filaDia(3).getByText('pausa 13:00 a 15:00')).toBeTruthy();
    expect(filaDia(5).getByText('sin pausa')).toBeTruthy();
    expect(filaDia(1).queryByText(/pausa/)).toBeNull();
  });

  it('sin pausa común no hay fila de pausa y cada fila muestra la suya', async () => {
    await abrirHorario({
      horarios: [
        { diaSemana: 1, ...HORARIO },
        { diaSemana: 2, ...HORARIO, inicioPausa: '14:00', finPausa: '15:00' },
        { diaSemana: 3, ...HORARIO, inicioPausa: null, finPausa: null },
      ],
    });

    expect(screen.queryByTestId('horario-pausa')).toBeNull();
    expect(filaDia(1).getByText('pausa 13:00 a 14:00')).toBeTruthy();
    expect(filaDia(2).getByText('pausa 14:00 a 15:00')).toBeTruthy();
  });

  it('barbería pausada: se ve la tabla', async () => {
    await abrirHorario({ visibleParaClientes: false });

    expect(screen.getByTestId('tabla-horario')).toBeTruthy();
    expect(screen.getByText('Lunes (hoy)')).toBeTruthy();
  });
});

const SERVICIO_TURNOS = (servicioId: string | null): ProximoTurnoBarbero[] =>
  servicioId
    ? [
        { barberoId: LUIS.id, proximoTurno: VIERNES_0900 },
        { barberoId: MARIO.id, proximoTurno: null },
        { barberoId: NICO.id, proximoTurno: null },
      ]
    : [
        { barberoId: LUIS.id, proximoTurno: HOY_1630 },
        { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
        { barberoId: NICO.id, proximoTurno: null },
      ];
const irA = (pestana: string) => fireEvent.press(screen.getByRole('tab', { name: pestana }));
const marcarServicio = async (nombre: RegExp) => {
  await irA('Servicios');
  await fireEvent.press(screen.getByRole('button', { name: nombre }));
};
const marcarBarbero = async (barbero: BarberoBarberia) => {
  await irA('Barberos');
  await screen.findByTestId(`fila-barbero-${barbero.id}`);
  await fireEvent.press(fila(barbero));
};
const turnoVisible = (texto: string) => screen.findByText(texto);

describe('Primer turno sobre la tabla (D-124)', () => {
  beforeEach(() => {
    turnosPara = SERVICIO_TURNOS;
  });

  it('sin servicio ni barbero: el más temprano de todos, con punto verde', async () => {
    await abrirHorario();

    expect(await turnoVisible('Primer turno: hoy 16:30')).toBeTruthy();
    expect(plano('punto-primer-turno').backgroundColor).toBe(colores.claro.colorExito);
    expect(screen.getByTestId('primer-turno').props.accessibilityLabel).toBe(
      'Primer turno: hoy 16:30',
    );
  });

  it('el día se escribe en minúscula tras los dos puntos: «mañana 09:00» y «viernes 09:00»', async () => {
    turnosPara = () => [{ barberoId: LUIS.id, proximoTurno: MANANA_0900 }];
    await abrirHorario();
    expect(await turnoVisible('Primer turno: mañana 09:00')).toBeTruthy();
  });

  it('con barbero marcado, el suyo', async () => {
    await abrirHorario();
    await marcarBarbero(MARIO);
    await irA('Horario');

    expect(await turnoVisible('Primer turno: mañana 09:00')).toBeTruthy();
    expect(screen.queryByText('Primer turno: hoy 16:30')).toBeNull();
  });

  it('con servicio marcado, el de ese servicio', async () => {
    await abrirHorario();
    await marcarServicio(/^Corte/);
    await irA('Horario');

    expect(await turnoVisible('Primer turno: viernes 09:00')).toBeTruthy();
    expect(pedidosDeTurnos().at(-1)?.[0]).toContain(`servicioId=${CORTE.id}`);
  });

  it('sin turnos en 7 días: texto y punto gris', async () => {
    turnosPara = () => [
      { barberoId: LUIS.id, proximoTurno: null },
      { barberoId: MARIO.id, proximoTurno: null },
    ];
    await abrirHorario();

    expect(await turnoVisible('Sin turnos en 7 días')).toBeTruthy();
    expect(plano('punto-primer-turno').backgroundColor).toBe(colores.claro.colorTextoSecundario);
  });

  it('mientras carga sale un esqueleto pequeño, no el turno', async () => {
    let liberar!: () => void;
    puertaTurnos = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    await abrirHorario();

    expect(screen.getByTestId('esqueleto-primer-turno')).toBeTruthy();
    expect(screen.queryByTestId('primer-turno')).toBeNull();
    expect(screen.getByTestId('tabla-horario')).toBeTruthy();

    await act(async () => {
      liberar();
    });
    expect(await turnoVisible('Primer turno: hoy 16:30')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-primer-turno')).toBeNull();
  });

  it('si falla, la línea no sale y la tabla sigue', async () => {
    fallaTurnos = 500;
    await abrirHorario();
    await waitFor(() => expect(screen.queryByTestId('esqueleto-primer-turno')).toBeNull());

    expect(pedidosDeTurnos()).toHaveLength(1);
    expect(screen.queryByTestId('primer-turno')).toBeNull();
    expect(screen.getByTestId('tabla-horario')).toBeTruthy();
  });

  it('con 429 la línea no sale y no se reintenta en bucle', async () => {
    fallaTurnos = 429;
    await abrirHorario();
    await waitFor(() => expect(screen.queryByTestId('esqueleto-primer-turno')).toBeNull());
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 60));
    });

    expect(pedidosDeTurnos()).toHaveLength(1);
    expect(screen.queryByTestId('primer-turno')).toBeNull();
  });

  it('entre los barberos con turno vigente, el más temprano, sea cual sea el orden', async () => {
    turnosPara = () => [
      { barberoId: LUIS.id, proximoTurno: VIERNES_0900 },
      { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
      { barberoId: NICO.id, proximoTurno: null },
    ];
    await abrirHorario();

    expect(await turnoVisible('Primer turno: mañana 09:00')).toBeTruthy();
  });

  it('si el más temprano ya venció, usa el siguiente vigente mientras recarga', async () => {
    turnosPara = () => [
      { barberoId: LUIS.id, proximoTurno: PASADO },
      { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
      { barberoId: NICO.id, proximoTurno: null },
    ];
    await abrirHorario();

    expect(await turnoVisible('Primer turno: mañana 09:00')).toBeTruthy();
    await waitFor(() => expect(pedidosDeTurnos().length).toBeGreaterThanOrEqual(2));
    expect(screen.getByText('Primer turno: mañana 09:00')).toBeTruthy();
  });

  it('si todos los turnos están vencidos y sigue igual tras recargar, la línea no sale', async () => {
    turnosPara = () => [{ barberoId: LUIS.id, proximoTurno: PASADO }];
    await abrirHorario();
    await waitFor(() => expect(pedidosDeTurnos().length).toBeGreaterThanOrEqual(2));
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 80));
    });

    expect(pedidosDeTurnos()).toHaveLength(2);
    expect(screen.queryByTestId('primer-turno')).toBeNull();
    expect(screen.queryByTestId('esqueleto-primer-turno')).toBeNull();
  });

  it('al cambiar de servicio no muestra la hora del servicio anterior: esqueleto hasta que llega', async () => {
    await abrirHorario();
    expect(await turnoVisible('Primer turno: hoy 16:30')).toBeTruthy();
    let liberar!: () => void;
    puertaTurnos = new Promise<void>((resolver) => {
      liberar = resolver;
    });

    await marcarServicio(/^Corte/);
    await irA('Horario');

    expect(screen.getByTestId('esqueleto-primer-turno')).toBeTruthy();
    expect(screen.queryByText('Primer turno: hoy 16:30')).toBeNull();
    await act(async () => {
      liberar();
    });
    expect(await turnoVisible('Primer turno: viernes 09:00')).toBeTruthy();
  });

  it('usa la misma consulta y su caché: de Barberos a Horario no se pide otra vez', async () => {
    api({ ...BARBERIA, horarios: semana(), cierres: [] });
    await conModo('claro', <Detalle />);
    await screen.findByText('Clásica Norte');
    await irA('Barberos');
    await screen.findByText('Hoy 16:30');
    expect(pedidosDeTurnos()).toHaveLength(1);

    await irA('Horario');
    expect(await turnoVisible('Primer turno: hoy 16:30')).toBeTruthy();
    expect(pedidosDeTurnos()).toHaveLength(1);
  });

  it('con 30 s de vigencia, ir a otra pestaña y volver al Horario no la pide de nuevo', async () => {
    await abrirHorario();
    await turnoVisible('Primer turno: hoy 16:30');
    await irA('Servicios');
    await irA('Horario');

    expect(await turnoVisible('Primer turno: hoy 16:30')).toBeTruthy();
    expect(pedidosDeTurnos()).toHaveLength(1);
  });

  it('al deslizar, al volver a la pantalla y al invalidar por una cita sí recarga', async () => {
    const cliente = crearClienteConsultas();
    api({ ...BARBERIA, horarios: semana(), cierres: [] });
    await renderConConsultas(<Detalle />, cliente);
    await screen.findByText('Clásica Norte');
    await irA('Horario');
    await turnoVisible('Primer turno: hoy 16:30');
    expect(pedidosDeTurnos()).toHaveLength(1);

    await act(async () => {
      screen.getByTestId('detalle-barberia').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(2));

    mockEstado.enfocada = false;
    await irA('Servicios');
    mockEstado.enfocada = true;
    await irA('Horario');
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(3));

    await act(async () => {
      await invalidarDisponibilidadTodasBarberias(cliente);
    });
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(4));
  });

  it('barbería pausada: se ve la tabla, sin primer turno ni peticiones de turnos', async () => {
    await abrirHorario({ visibleParaClientes: false });

    expect(screen.getByTestId('tabla-horario')).toBeTruthy();
    expect(screen.queryByTestId('primer-turno')).toBeNull();
    expect(screen.queryByTestId('esqueleto-primer-turno')).toBeNull();
    expect(pedidosDeTurnos()).toHaveLength(0);
  });
});

describe('Barra en la pestaña Horario (D-124)', () => {
  beforeEach(() => {
    turnosPara = SERVICIO_TURNOS;
  });

  const destino = (extra: Record<string, string> = {}) => ({
    pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
    params: {
      id: ID,
      servicioId: CORTE.id,
      sinPasoServicio: '1',
      fecha: '2026-12-25',
      iniciaEn: VIERNES_0900,
      desdeTurno: '1',
      ...extra,
    },
  });
  const conServicioEnHorario = async () => {
    await abrirHorario();
    await marcarServicio(/^Corte/);
    await irA('Horario');
    await turnoVisible('Primer turno: viernes 09:00');
  };

  it('con servicio y turno conocido: servicio, «Viernes 09:00» y «Reservar ese turno»', async () => {
    await conServicioEnHorario();

    expect(barra().getByText('Corte')).toBeTruthy();
    expect(barra().getByText('Viernes 09:00')).toBeTruthy();
    expect(barra().queryByText('$25.00')).toBeNull();
    expect(barra().getByRole('button', { name: 'Reservar ese turno' })).toBeTruthy();
  });

  it('con servicio y barbero: «Corte con Luis»', async () => {
    await abrirHorario();
    await marcarBarbero(LUIS);
    await marcarServicio(/^Corte/);
    await irA('Horario');
    await turnoVisible('Primer turno: viernes 09:00');

    expect(barra().getByText('Corte con Luis')).toBeTruthy();
    expect(barra().getByText('Viernes 09:00')).toBeTruthy();
  });

  it('«Reservar ese turno» abre Fecha y hora con servicio, día, hora y Cualquiera disponible', async () => {
    await conServicioEnHorario();

    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith(destino());
  });

  it('con barbero marcado lo lleva en el destino', async () => {
    await abrirHorario();
    await marcarBarbero(LUIS);
    await marcarServicio(/^Corte/);
    await irA('Horario');
    await turnoVisible('Primer turno: viernes 09:00');

    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledWith(destino({ barberoId: LUIS.id }));
  });

  it('el día del destino se cuenta en la zona de la barbería (Madrid)', async () => {
    turnosPara = () => [{ barberoId: LUIS.id, proximoTurno: '2026-12-25T23:30:00.000Z' }];
    await abrirHorario({ zonaHoraria: 'Europe/Madrid' });
    await marcarServicio(/^Corte/);
    await irA('Horario');
    await turnoVisible('Primer turno: sábado 00:30');

    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledWith(
      destino({ fecha: '2026-12-26', iniciaEn: '2026-12-25T23:30:00.000Z' }),
    );
  });

  it('sin servicio marcado queda la barra de siempre aunque haya turno', async () => {
    await abrirHorario();
    await turnoVisible('Primer turno: hoy 16:30');

    expect(barra().getByText('Desde')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
    expect(barra().queryByText('Reservar ese turno')).toBeNull();
  });

  it('con solo barbero marcado también queda la barra de siempre («Con Luis»)', async () => {
    await abrirHorario();
    await marcarBarbero(LUIS);
    await irA('Horario');
    await turnoVisible('Primer turno: hoy 16:30');

    expect(barra().getByText('Con')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
  });

  it.each([
    ['cargando', () => undefined],
    ['con error', () => (fallaTurnos = 500)],
    ['sin turnos', () => (turnosPara = () => [{ barberoId: LUIS.id, proximoTurno: null }])],
  ])('con servicio marcado y el turno %s, la barra no cambia', async (_nombre, preparar) => {
    await abrirHorario();
    await marcarServicio(/^Corte/);
    if (_nombre === 'cargando') {
      puertaTurnos = new Promise<void>(() => undefined);
    } else {
      preparar();
    }
    await irA('Horario');
    await waitFor(() => expect(pedidosDeTurnos().length).toBeGreaterThanOrEqual(1));

    expect(barra().getByText('Corte')).toBeTruthy();
    expect(barra().getByText('$25.00')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, sinPasoServicio: '1' },
    });
  });

  it('en las demás pestañas la barra no cambia', async () => {
    await conServicioEnHorario();

    for (const pestana of ['Servicios', 'Barberos', 'Reseñas']) {
      await irA(pestana);
      expect(barra().getByText('$25.00')).toBeTruthy();
      expect(barra().getByRole('button', { name: /^Reservar/ })).toBeTruthy();
      expect(barra().queryByText('Reservar ese turno')).toBeNull();
    }
  });

  it('anuncia la barra una sola vez por cambio', async () => {
    const anunciar = espiar(
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
    );
    await abrirHorario();
    await marcarServicio(/^Corte/);
    await irA('Horario');
    await turnoVisible('Primer turno: viernes 09:00');
    await waitFor(() =>
      expect(anunciar).toHaveBeenCalledWith('Corte, Viernes 09:00. Reservar ese turno.'),
    );
    const veces = anunciar.mock.calls.filter(
      ([texto]) => texto === 'Corte, Viernes 09:00. Reservar ese turno.',
    );
    expect(veces).toHaveLength(1);
  });

  it('invitado: ve el turno y «Reservar ese turno» pide la cuenta', async () => {
    api({ ...BARBERIA, horarios: semana(), cierres: [] });
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <Detalle />
      </ProveedorPedirCuenta>,
    );
    await screen.findByText('Clásica Norte');
    await marcarServicio(/^Corte/);
    await irA('Horario');
    expect(await turnoVisible('Primer turno: viernes 09:00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(screen.getByLabelText('Crea tu cuenta para reservar')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('sin conexión el botón sigue deshabilitado', async () => {
    await conServicioEnHorario();
    try {
      await act(async () => onlineManager.setOnline(false));

      expect(screen.getByTestId('boton-reservar').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await fireEvent.press(screen.getByTestId('boton-reservar'));
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('barbería pausada: no hay barra', async () => {
    await abrirHorario({ visibleParaClientes: false });

    expect(screen.queryByTestId('barra-reserva-barberia')).toBeNull();
  });
});
