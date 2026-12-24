// E4D.AO (D-123, BUS-07, BUS-10): barberos para comparar y elegir en el detalle de la barbería. Fila de
// barbero como tarjeta, próximo turno, especialidad, calificación 0/1/2/3 reseñas y barbero elegido en la
// barra de «Reservar». Se simula fetch para las consultas reales.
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
import { resumenCalificacionBarbero } from '@/api/resenas';
import { etiquetaTurno } from '@/barberos/proximos-turnos';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { colores, espacios as espaciosPrueba, ForzarModo, type ModoTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { capaVisual, crearClienteConsultas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockEstado = { enfocada: true };

jest.mock('@/utilidades/usar-ahora-visible', () => ({
  // Lunes 21 de diciembre de 2026, 13:30 en Guayaquil.
  useAhoraVisible: () => new Date('2026-12-21T18:30:00.000Z'),
}));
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
const ANA: BarberoBarberia = {
  ...base,
  id: '77777777-7777-4777-8777-777777777777',
  nombreVisible: 'Ana',
  servicios: [CORTE.id, CEJAS.id],
  calificacionPromedio: '4.00',
  totalResenas: 1,
  estilosFrecuentes: ['taper'],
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
  return StyleSheet.flatten(capaVisual(screen.getByTestId(id)).props.style) as Record<
    string,
    unknown
  >;
}

const fila = (barbero: BarberoBarberia) => screen.getByTestId(`fila-barbero-${barbero.id}`);
const estaMarcado = (barbero: BarberoBarberia) =>
  (fila(barbero).props.accessibilityState as { selected?: boolean } | undefined)?.selected === true;
const barra = () => within(screen.getByTestId('barra-reserva-barberia'));
const pedidosDeTurnos = () =>
  fetchSimulado.mock.calls.filter(([url]) => url.includes('/barberos/proximos-turnos'));

async function abrir(pestana: 'Barberos' | 'Servicios' = 'Barberos') {
  await renderConConsultas(<Detalle />);
  await screen.findByText('Clásica Norte');
  if (pestana === 'Barberos') {
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${barberosActuales[0]?.id}`);
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEstado.enfocada = true;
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

describe('Calificación del barbero (D-123)', () => {
  it.each([
    ['0.00', 0, 'Nuevo', false, false],
    ['5.00', 1, '1 reseña', false, false],
    ['4.50', 2, '2 reseñas', false, false],
    ['4.00', 3, '★ 4.0 (3)', true, false],
    ['4.80', 12, '★ 4.8 (12)', true, false],
  ])('%s con %i reseñas: «%s»', (promedio, total, texto, conPromedio) => {
    const resumen = resumenCalificacionBarbero(promedio, total);

    expect(resumen.texto).toBe(texto);
    expect(resumen.conPromedio).toBe(conPromedio);
    expect(resumen.esNueva).toBe(total === 0);
    expect(resumen.promedioCorto).toBe(conPromedio ? Number(promedio).toFixed(1) : null);
  });
});

describe('Etiqueta del próximo turno (D-123)', () => {
  const ahora = new Date('2026-12-21T18:30:00.000Z');

  it('«Hoy», «Mañana» y el día de la semana, con la hora de la barbería', () => {
    expect(etiquetaTurno(HOY_1630, 'America/Guayaquil', ahora)).toBe('Hoy 16:30');
    expect(etiquetaTurno(MANANA_0900, 'America/Guayaquil', ahora)).toBe('Mañana 09:00');
    expect(etiquetaTurno(VIERNES_0900, 'America/Guayaquil', ahora)).toBe('Viernes 09:00');
  });

  it('el día se cuenta en la zona de la barbería, no en la del teléfono', () => {
    const tarde = new Date('2026-12-22T03:00:00.000Z'); // 22:00 del 21 en Guayaquil, 04:00 del 22 en Madrid
    const turno = '2026-12-22T08:00:00.000Z';

    expect(etiquetaTurno(turno, 'America/Guayaquil', tarde)).toBe('Mañana 03:00');
    expect(etiquetaTurno(turno, 'Europe/Madrid', tarde)).toBe('Hoy 09:00');
  });
});

describe('Fila de barbero como tarjeta (D-123)', () => {
  it.each(['claro', 'oscuro'] as const)(
    'borde de 1 en reposo y de 2 al elegirlo, como la fila de servicio; mide lo mismo (%s)',
    async (modo) => {
      await conModo(
        modo,
        <>
          <FilaBarbero barbero={LUIS} elegido alElegir={jest.fn()} />
          <FilaBarbero barbero={MARIO} alElegir={jest.fn()} />
        </>,
      );
      const elegida = plano(`fila-barbero-${LUIS.id}`);
      const reposo = plano(`fila-barbero-${MARIO.id}`);

      expect(elegida).toMatchObject({
        borderWidth: 2,
        borderColor: colores[modo].colorTinta,
        backgroundColor: colores[modo].colorSuperficie,
      });
      expect(reposo).toMatchObject({ borderWidth: 1, borderColor: colores[modo].colorBorde });
      expect((reposo.borderWidth as number) + (reposo.padding as number)).toBe(
        (elegida.borderWidth as number) + (elegida.padding as number),
      );
    },
  );

  it('foto redonda de 72 alineada arriba con el nombre; sin foto, la inicial del mismo tamaño', async () => {
    await conModo(
      'claro',
      <>
        <FilaBarbero barbero={MARIO} />
        <FilaBarbero barbero={LUIS} />
      </>,
    );
    const filaMario = within(fila(MARIO));
    const filaLuis = within(fila(LUIS));

    expect(StyleSheet.flatten(filaMario.getByTestId('foto-barbero').props.style)).toMatchObject({
      width: 72,
      height: 72,
      borderRadius: 999,
    });
    expect(StyleSheet.flatten(filaLuis.getByTestId('inicial-barbero').props.style)).toMatchObject({
      width: 72,
      height: 72,
      borderRadius: 999,
    });
    expect(filaLuis.getByText('L')).toBeTruthy();
    expect(plano(`zona-barbero-${MARIO.id}`)).toMatchObject({ alignItems: 'flex-start' });
  });

  it('si la foto falla al cargar, va la inicial del mismo tamaño', async () => {
    await conModo('claro', <FilaBarbero barbero={MARIO} />);
    await fireEvent(screen.getByTestId('foto-barbero'), 'error', { nativeEvent: { error: '403' } });

    expect(screen.queryByTestId('foto-barbero')).toBeNull();
    expect(screen.getByTestId('inicial-barbero')).toBeTruthy();
    expect(screen.getByText('M')).toBeTruthy();
  });

  it('muestra nombre y calificación, la especialidad en una línea y ya no lista servicios', async () => {
    await abrir();
    const luis = within(fila(LUIS));

    expect(luis.getByText('Luis')).toBeTruthy();
    expect(luis.getByTestId('calificacion-barbero').props.children).toBe('4.8 (12)');
    expect(luis.getByTestId('icono-estrella', { includeHiddenElements: true })).toBeTruthy();
    expect(luis.getByText('Fade alto y mullet')).toBeTruthy();
    expect(luis.queryByText(/Corte/)).toBeNull();
    expect(luis.queryByText(/Barba/)).toBeNull();
  });

  it('sin especialidad (lista vacía o ausente) la línea se omite', async () => {
    await abrir();

    expect(screen.queryByTestId(`especialidad-barbero-${MARIO.id}`)).toBeNull();
    expect(screen.queryByTestId(`especialidad-barbero-${NICO.id}`)).toBeNull();
    expect(screen.getByTestId(`especialidad-barbero-${LUIS.id}`)).toBeTruthy();
  });

  it.each([
    [NICO, 'Nuevo'],
    [ANA, '1 reseña'],
    [MARIO, '2 reseñas'],
  ])('calificación de %#: «%s», sin estrella ni promedio', async (barbero, texto) => {
    barberosActuales = [barbero];
    await abrir();
    const filaBarbero = within(fila(barbero));

    expect(filaBarbero.getByTestId('calificacion-barbero').props.children).toBe(texto);
    expect(filaBarbero.queryByTestId('icono-estrella', { includeHiddenElements: true })).toBeNull();
  });

  it('muestra «Hoy 16:30», «Mañana 09:00» y el día de la semana, con punto verde', async () => {
    turnosPara = () => [
      { barberoId: LUIS.id, proximoTurno: HOY_1630 },
      { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
      { barberoId: NICO.id, proximoTurno: VIERNES_0900 },
    ];
    await conModo('claro', <Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));

    expect(await screen.findByText('Hoy 16:30')).toBeTruthy();
    expect(screen.getByText('Mañana 09:00')).toBeTruthy();
    expect(screen.getByText('Viernes 09:00')).toBeTruthy();
    expect(plano(`punto-turno-${LUIS.id}`).backgroundColor).toBe(colores.claro.colorExito);
    expect(screen.getByRole('button', { name: /Hoy 16:30/ })).toBeTruthy();
  });

  it('sin turnos en 7 días: «Sin turnos en 7 días» con punto gris', async () => {
    await conModo('claro', <Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));

    expect(await screen.findByText('Sin turnos en 7 días')).toBeTruthy();
    expect(plano(`punto-turno-${NICO.id}`).backgroundColor).toBe(
      colores.claro.colorTextoSecundario,
    );
  });

  it('«Trabajos (7)» va gris, con ícono, sin píldora y con su propio botón que no marca al barbero', async () => {
    await conModo('claro', <Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    const trabajos = screen.getByTestId(`boton-trabajos-barbero-${LUIS.id}`);

    expect(within(trabajos).getByText('Trabajos (7)')).toBeTruthy();
    expect(
      within(trabajos).getByTestId('icono-imagen', { includeHiddenElements: true }),
    ).toBeTruthy();
    const estiloBoton = StyleSheet.flatten(trabajos.props.style) as Record<string, unknown>;
    expect(estiloBoton.backgroundColor).toBeUndefined();
    expect(estiloBoton.borderWidth).toBeUndefined();
    expect(estiloBoton.minHeight).toBeGreaterThanOrEqual(44);
    expect(
      StyleSheet.flatten(within(trabajos).getByText('Trabajos (7)').props.style),
    ).toMatchObject({ color: colores.claro.colorTextoSecundario });

    jest.mocked(haptica.toque).mockClear();
    await fireEvent.press(trabajos);
    expect(estaMarcado(LUIS)).toBe(false);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/barberos/[perfilId]/trabajos',
      params: { id: ID, perfilId: LUIS.id, nombre: 'Luis' },
    });
  });

  it('con letra grande no se corta ningún texto', async () => {
    conEscala(2);
    await abrir();
    const luis = within(fila(LUIS));

    for (const texto of ['Luis', 'Fade alto y mullet']) {
      expect(luis.getByText(texto).props.numberOfLines).toBeUndefined();
    }
  });
});

describe('Próximos turnos: cuándo se piden y qué se ve (D-123)', () => {
  it('no se piden hasta abrir la pestaña Barberos; al abrirla, una sola vez y sin servicioId', async () => {
    await abrir('Servicios');
    expect(pedidosDeTurnos()).toHaveLength(0);

    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByText('Hoy 16:30');

    expect(pedidosDeTurnos()).toHaveLength(1);
    expect(pedidosDeTurnos()[0]?.[0]).not.toContain('servicioId');
  });

  it('al cambiar de servicio se piden otra vez, con ese servicio, sin vaciar la lista y con esqueleto en el turno', async () => {
    turnosPara = (servicioId) =>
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
    await abrir();
    await screen.findByText('Hoy 16:30');
    // La respuesta del servicio nuevo tarda: mientras llega, esa hora sería de otra duración.
    let liberar!: () => void;
    puertaTurnos = new Promise<void>((resolver) => {
      liberar = resolver;
    });

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('button', { name: /^Corte/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));

    expect(screen.getByTestId(`fila-barbero-${LUIS.id}`)).toBeTruthy();
    expect(screen.getByTestId(`esqueleto-turno-${LUIS.id}`)).toBeTruthy();
    expect(screen.queryByText('Hoy 16:30')).toBeNull();
    expect(screen.queryByText('Mañana 09:00')).toBeNull();
    expect(screen.queryByTestId('esqueleto-detalle')).toBeNull();

    await act(async () => {
      liberar();
    });
    expect(await screen.findByText('Viernes 09:00')).toBeTruthy();
    expect(screen.queryByTestId(`esqueleto-turno-${LUIS.id}`)).toBeNull();
    expect(pedidosDeTurnos()).toHaveLength(2);
    expect(pedidosDeTurnos()[1]?.[0]).toContain(`servicioId=${CORTE.id}`);
  });

  it('quién sale atenuado se decide con barbero.servicios, al instante, sin esperar los turnos', async () => {
    await abrir();
    await screen.findByText('Hoy 16:30');
    puertaTurnos = new Promise<void>(() => undefined); // los turnos del servicio nuevo no llegan

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('button', { name: /^Cejas/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));

    expect(screen.getByTestId(`no-ofrece-barbero-${LUIS.id}`)).toBeTruthy();
    expect(within(fila(LUIS)).getByText('No ofrece Cejas')).toBeTruthy();
    expect(screen.getByTestId(`esqueleto-turno-${NICO.id}`)).toBeTruthy();
  });

  it('si fallan, la línea del turno no sale y la pantalla sigue funcionando', async () => {
    fallaTurnos = 500;
    await abrir();
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId(`esqueleto-turno-${LUIS.id}`)).toBeNull());

    expect(screen.queryByText('Hoy 16:30')).toBeNull();
    expect(screen.queryByTestId(`esqueleto-turno-${LUIS.id}`)).toBeNull();
    expect(screen.queryByTestId('error-detalle')).toBeNull();
    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(true);
  });

  it('con 429 la línea no sale y no se reintenta en bucle', async () => {
    fallaTurnos = 429;
    await abrir();
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(1));
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 60));
    });

    expect(pedidosDeTurnos()).toHaveLength(1);
    expect(screen.queryByText('Hoy 16:30')).toBeNull();
  });

  it('un turno vencido se vuelve a pedir una sola vez; si sigue vencido, la línea no sale', async () => {
    turnosPara = () => [
      { barberoId: LUIS.id, proximoTurno: PASADO },
      { barberoId: MARIO.id, proximoTurno: MANANA_0900 },
      { barberoId: NICO.id, proximoTurno: null },
    ];
    await abrir();
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(2));
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 80));
    });

    expect(pedidosDeTurnos()).toHaveLength(2);
    expect(screen.queryByTestId(`turno-barbero-${LUIS.id}`)).toBeNull();
    expect(screen.queryByTestId(`esqueleto-turno-${LUIS.id}`)).toBeNull();
    expect(within(fila(LUIS)).queryByText(/Hoy|Mañana/)).toBeNull();
    // El resto de las filas no se ve afectado.
    expect(screen.getByText('Mañana 09:00')).toBeTruthy();
  });

  it('si al recargar llega un turno vigente, se muestra', async () => {
    let llamada = 0;
    turnosPara = () => {
      llamada += 1;
      return [
        { barberoId: LUIS.id, proximoTurno: llamada === 1 ? PASADO : HOY_1630 },
        { barberoId: MARIO.id, proximoTurno: null },
        { barberoId: NICO.id, proximoTurno: null },
      ];
    };
    await abrir();

    expect(await screen.findByText('Hoy 16:30')).toBeTruthy();
    expect(pedidosDeTurnos()).toHaveLength(2);
  });

  it('cada barbero y hora vencidos se piden una vez: otro vencido distinto sí dispara otra recarga', async () => {
    let llamada = 0;
    turnosPara = () => {
      llamada += 1;
      return [
        { barberoId: LUIS.id, proximoTurno: PASADO },
        {
          barberoId: MARIO.id,
          proximoTurno: llamada === 1 ? MANANA_0900 : '2026-12-21T16:00:00.000Z',
        },
        { barberoId: NICO.id, proximoTurno: null },
      ];
    };
    await abrir();
    await waitFor(() => expect(pedidosDeTurnos().length).toBeGreaterThanOrEqual(2));
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 80));
    });

    // La segunda respuesta trae un vencido nuevo (Mario): una recarga más y luego se detiene.
    expect(pedidosDeTurnos()).toHaveLength(3);
  });

  it('con el reloj adelantado la API puede devolver vencidos que se alternan: cada uno se pide una sola vez y no hay bucle', async () => {
    const A = '2026-12-21T15:00:00.000Z';
    const B = '2026-12-21T15:30:00.000Z';
    let llamada = 0;
    turnosPara = () => {
      llamada += 1;
      return [
        { barberoId: LUIS.id, proximoTurno: llamada % 2 === 1 ? A : B },
        { barberoId: MARIO.id, proximoTurno: null },
        { barberoId: NICO.id, proximoTurno: null },
      ];
    };
    await abrir();
    await waitFor(() => expect(pedidosDeTurnos().length).toBeGreaterThanOrEqual(3));
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 120));
    });

    // A (pedido 1) → B (pedido 2) → A otra vez (pedido 3, ya recargado): se detiene.
    expect(pedidosDeTurnos()).toHaveLength(3);
    expect(screen.queryByTestId(`turno-barbero-${LUIS.id}`)).toBeNull();
  });

  it('se piden de nuevo al volver a la pantalla y al deslizar para actualizar', async () => {
    await abrir();
    await screen.findByText('Hoy 16:30');
    expect(pedidosDeTurnos()).toHaveLength(1);

    mockEstado.enfocada = false;
    await fireEvent.press(fila(LUIS)); // fuerza un render con la pantalla sin foco
    mockEstado.enfocada = true;
    await fireEvent.press(fila(LUIS)); // vuelve el foco
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(2));

    await act(async () => {
      screen.getByTestId('detalle-barberia').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(3));
  });

  it('crear, reprogramar, cancelar o cambiar el servicio de una cita los invalida', async () => {
    const cliente = crearClienteConsultas();
    await renderConConsultas(<Detalle />, cliente);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByText('Hoy 16:30');
    expect(pedidosDeTurnos()).toHaveLength(1);

    await act(async () => {
      await invalidarDisponibilidadTodasBarberias(cliente);
    });

    await waitFor(() => expect(pedidosDeTurnos()).toHaveLength(2));
  });
});

describe('Elegir barbero en el detalle (D-123)', () => {
  it('ninguno viene marcado; tocar marca, tocar otra vez desmarca, sin navegar y con una sola vibración', async () => {
    await abrir();
    jest.mocked(haptica.toque).mockClear(); // la pestaña también da su toque

    expect(estaMarcado(LUIS)).toBe(false);
    expect(barra().getByText('Desde')).toBeTruthy();

    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(true);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).not.toHaveBeenCalled();

    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(false);
    expect(haptica.toque).toHaveBeenCalledTimes(2);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('marcar a otro barbero cambia la marca', async () => {
    await abrir();

    await fireEvent.press(fila(LUIS));
    await fireEvent.press(fila(MARIO));

    expect(estaMarcado(LUIS)).toBe(false);
    expect(estaMarcado(MARIO)).toBe(true);
  });

  it('solo barbero: la barra dice «Con Luis» sin precio y «Reservar» abre el paso Servicio con sus servicios', async () => {
    await abrir();
    await fireEvent.press(fila(LUIS));

    expect(barra().getByText('Con')).toBeTruthy();
    expect(barra().getByText('Luis')).toBeTruthy();
    expect(barra().queryByText(/\$/)).toBeNull();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID, barberoId: LUIS.id, barberoFijo: '1' },
    });
  });

  it('servicio y barbero: «Corte con Luis» con precio y «Reservar» va directo a Fecha y hora', async () => {
    await abrir();
    await fireEvent.press(fila(LUIS));
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('button', { name: /^Corte/ }));

    expect(barra().getByText('Corte con Luis')).toBeTruthy();
    expect(barra().getByText('$25')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: LUIS.id, sinPasoServicio: '1' },
    });
  });

  it('solo servicio: como en D-122, directo a elegir barbero', async () => {
    await abrir('Servicios');
    await fireEvent.press(screen.getByRole('button', { name: /^Corte/ }));
    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, sinPasoServicio: '1' },
    });
  });

  it('sin nada marcado: «Desde $X» y «Reservar» abre el paso Servicio', async () => {
    await abrir();
    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(barra().getByText('$5')).toBeTruthy();
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('la barra de Reseñas conserva el barbero marcado y las reseñas no la cambian (D-125)', async () => {
    await abrir();
    await fireEvent.press(fila(LUIS));
    await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
    await screen.findByText('Buenísimo');

    expect(barra().getByText('Con')).toBeTruthy();
    expect(barra().getByText('Luis')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
    expect(barra().queryByText('Reservar este corte')).toBeNull();
    await fireEvent.press(screen.getByText('Buenísimo'));
    expect(barra().getByText('Luis')).toBeTruthy();
  });

  it('con un servicio marcado, los barberos que no lo ofrecen salen atenuados con «No ofrece …» y no se eligen', async () => {
    await abrir('Servicios');
    await fireEvent.press(screen.getByRole('button', { name: /^Cejas/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${LUIS.id}`);

    expect(within(fila(LUIS)).getByText('No ofrece Cejas')).toBeTruthy();
    expect(within(fila(MARIO)).getByText('No ofrece Cejas')).toBeTruthy();
    expect(within(fila(NICO)).queryByText(/No ofrece/)).toBeNull();
    expect(plano(`zona-barbero-${LUIS.id}`)).toMatchObject({ opacity: 0.55 });
    expect(within(fila(LUIS)).queryByText('Hoy 16:30')).toBeNull();

    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(false);
    expect(barra().queryByText('Con')).toBeNull();

    // Sus trabajos se pueden ver igual.
    await fireEvent.press(screen.getByTestId(`boton-trabajos-barbero-${LUIS.id}`));
    expect(mockEmpujar).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ perfilId: LUIS.id }) }),
    );

    await fireEvent.press(fila(NICO));
    expect(estaMarcado(NICO)).toBe(true);
    expect(barra().getByText('Cejas con Nico')).toBeTruthy();
  });

  it('elegir un servicio que el barbero marcado no ofrece lo desmarca y lo anuncia una sola vez', async () => {
    const anunciar = espiar(
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
    );
    await abrir();
    await fireEvent.press(fila(LUIS));
    anunciar.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));

    await fireEvent.press(screen.getByRole('button', { name: /^Cejas/ }));

    expect(anunciar).toHaveBeenCalledTimes(1);
    expect(anunciar).toHaveBeenCalledWith(
      'Luis no ofrece Cejas. Quitamos tu elección de barbero. Cejas, $5. Reservar.',
    );
    expect(barra().getByText('Cejas')).toBeTruthy();
    expect(barra().queryByText('Cejas con Luis')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(estaMarcado(LUIS)).toBe(false);
  });

  it('elegir un servicio que el barbero sí ofrece lo conserva', async () => {
    await abrir();
    await fireEvent.press(fila(LUIS));
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));

    await fireEvent.press(screen.getByRole('button', { name: /^Barba/ }));

    expect(barra().getByText('Barba con Luis')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(estaMarcado(LUIS)).toBe(true);
  });

  it('la selección se conserva entre pestañas y la barra la sigue', async () => {
    await abrir();
    await fireEvent.press(fila(LUIS));

    for (const pestana of ['Servicios', 'Horario', 'Reseñas']) {
      await fireEvent.press(screen.getByRole('tab', { name: pestana }));
      expect(barra().getByText('Luis')).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(estaMarcado(LUIS)).toBe(true);
  });

  it('si el barbero desaparece tras una recarga, la selección se limpia', async () => {
    const cliente = crearClienteConsultas();
    await renderConConsultas(<Detalle />, cliente);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    await fireEvent.press(fila(LUIS));
    expect(barra().getByText('Con')).toBeTruthy();

    barberosActuales = [MARIO, NICO];
    await act(async () => {
      await cliente.invalidateQueries();
    });

    await waitFor(() => expect(barra().getByText('Desde')).toBeTruthy());
    expect(screen.queryByTestId(`fila-barbero-${LUIS.id}`)).toBeNull();
  });

  it('invitado: ve los turnos y puede marcar; «Reservar» pide la cuenta', async () => {
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <Detalle />
      </ProveedorPedirCuenta>,
    );
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(await screen.findByText('Hoy 16:30')).toBeTruthy();

    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(screen.getByLabelText('Crea tu cuenta para reservar')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('sin conexión se puede marcar, pero el botón queda deshabilitado', async () => {
    await abrir();
    try {
      await act(async () => onlineManager.setOnline(false));
      await fireEvent.press(fila(LUIS));

      expect(estaMarcado(LUIS)).toBe(true);
      expect(screen.getByTestId('boton-reservar').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await fireEvent.press(screen.getByTestId('boton-reservar'));
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('barbería pausada: no se marca, no se piden turnos y no hay barra', async () => {
    api({ ...BARBERIA, visibleParaClientes: false });
    await abrir();

    expect(fila(LUIS).props.accessibilityState).toBeUndefined();
    await fireEvent.press(fila(LUIS));
    expect(estaMarcado(LUIS)).toBe(false);
    expect(pedidosDeTurnos()).toHaveLength(0);
    expect(screen.queryByTestId(`turno-barbero-${LUIS.id}`)).toBeNull();
    expect(screen.queryByTestId(`esqueleto-turno-${LUIS.id}`)).toBeNull();
    expect(screen.queryByTestId('barra-reserva-barberia')).toBeNull();
    // Los trabajos siguen visibles.
    expect(screen.getByTestId(`boton-trabajos-barbero-${LUIS.id}`)).toBeTruthy();
  });

  it('no existe «Cualquiera disponible» en esta pestaña', async () => {
    await abrir();

    expect(screen.queryByText(/Cualquiera disponible/)).toBeNull();
  });
});

describe('Toda la tarjeta elige al barbero (D-124)', () => {
  it('la tarjeta con borde y relleno es lo que se toca: lleva la marca, el borde y el botón «Trabajos»', async () => {
    await conModo('claro', <Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    const tarjeta = fila(LUIS);

    // La zona con el borde a la vista es la que responde al toque (borde, relleno y espacio vacío
    // junto a «Trabajos» incluidos) y contiene el botón propio.
    expect(plano(`fila-barbero-${LUIS.id}`)).toMatchObject({ borderWidth: 1 });
    expect(tarjeta.props.accessibilityState).toEqual({ selected: false });
    expect(tarjeta.props.accessibilityRole).toBe('button');
    expect(within(tarjeta).getByTestId(`boton-trabajos-barbero-${LUIS.id}`)).toBeTruthy();
    expect(plano(`fila-barbero-${LUIS.id}`).padding).toBe(espaciosPrueba.espacio3 + 1);
  });

  it.each([
    [
      'la tarjeta (borde y espacio vacío)',
      (id: string) => screen.getByTestId(`fila-barbero-${id}`),
    ],
    ['la zona de datos', (id: string) => screen.getByTestId(`zona-barbero-${id}`)],
    ['el nombre', () => screen.getByText('Luis')],
    ['la especialidad', () => screen.getByText('Fade alto y mullet')],
  ])('tocar %s marca al barbero con una sola vibración', async (_nombre, buscar) => {
    await abrir();
    jest.mocked(haptica.toque).mockClear();

    await fireEvent.press(buscar(LUIS.id));

    expect(estaMarcado(LUIS)).toBe(true);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('«Trabajos» no lo marca y da su propia vibración, una sola', async () => {
    await abrir();
    jest.mocked(haptica.toque).mockClear();

    await fireEvent.press(screen.getByTestId(`boton-trabajos-barbero-${LUIS.id}`));

    expect(estaMarcado(LUIS)).toBe(false);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('el lector encuentra una sola vez cada acción: elegir en la tarjeta y «Trabajos» como acción suya', async () => {
    await abrir();
    const tarjeta = fila(LUIS);

    expect(screen.getAllByLabelText(/^Luis, /)).toHaveLength(1);
    expect(screen.queryAllByRole('button', { name: /Trabajos/ })).toHaveLength(0);
    expect(tarjeta.props.accessibilityActions).toEqual([
      { name: 'trabajos', label: 'Trabajos (7)' },
    ]);

    await fireEvent(tarjeta, 'accessibilityAction', { nativeEvent: { actionName: 'trabajos' } });
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/barberos/[perfilId]/trabajos',
      params: { id: ID, perfilId: LUIS.id, nombre: 'Luis' },
    });
    expect(estaMarcado(LUIS)).toBe(false);
  });

  it('un barbero apagado sigue sin poder elegirse, con «Trabajos» como botón aparte', async () => {
    await abrir('Servicios');
    await fireEvent.press(screen.getByRole('button', { name: /^Cejas/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    jest.mocked(haptica.toque).mockClear();

    await fireEvent.press(fila(LUIS));
    await fireEvent.press(screen.getByTestId(`zona-barbero-${LUIS.id}`));

    expect(estaMarcado(LUIS)).toBe(false);
    expect(haptica.toque).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Trabajos (7), Luis' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Trabajos (7), Luis' }));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
  });

  it('barbería pausada: ni la tarjeta ni su borde eligen; «Trabajos» sigue siendo un botón', async () => {
    api({ ...BARBERIA, visibleParaClientes: false });
    await abrir();

    await fireEvent.press(fila(LUIS));

    expect(fila(LUIS).props.accessibilityState).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Trabajos (7), Luis' })).toBeTruthy();
    expect(screen.queryByTestId('barra-reserva-barberia')).toBeNull();
  });
});
