// E4B.H app (D-59, RES-09, RES-10) y D-101: Detalle de cita 72:590 con ticket, plazo, contacto, Cómo llegar,
// Agregar al calendario, Reservar de nuevo y reseña. Se simula fetch y el módulo expo-calendar.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';

import type { CitaConFoto, EstadoCita } from '@/api/contrato';
import { textos } from '@/textos';
import { colores } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';
import { haptica } from '@/utilidades/haptica';
import { cuandoLocal } from '@/utilidades/fechas';

import DetalleCita from '../app/(cliente)/citas/[id]';
import { capaVisual, renderConConsultas } from './utilidades';

const ID = '00000000-0000-4000-8000-000000000001';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const SERVICIO_ID = '00000000-0000-4000-8000-000000000051';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';

const mockEmpujar = jest.fn();
const mockCrearEvento = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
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
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('expo-calendar/legacy', () => ({
  createEventInCalendarAsync: (...argumentos: unknown[]) => mockCrearEvento(...argumentos),
}));

function cita(estado: EstadoCita, cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    id: ID,
    estado,
    iniciaEn: '2026-12-01T15:30:00.000Z',
    terminaEn: '2026-12-01T16:15:00.000Z',
    duracionReserva: 45,
    precioReserva: '18.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
      urlPortada: 'https://ejemplo.test/portada.jpg',
      zonaHoraria: 'America/Guayaquil',
      latitud: -2.17,
      longitud: -79.9,
    },
    servicio: { id: SERVICIO_ID, nombre: 'Degradado' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    cancelableHastaEn: '2026-12-01T13:30:00.000Z',
    anticipoPagado: null,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    ...cambios,
  };
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let citaServidor: CitaConFoto;

function respuesta(datos: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve({ datos }) } as unknown as Response;
}

async function abrir(c: CitaConFoto) {
  citaServidor = c;
  await renderConConsultas(<DetalleCita />);
  await screen.findByTestId('detalle-cita');
}

// Las horas límite de las citas de prueba son del 1 dic 2026: el reloj se fija antes.
const ANTES_DEL_LIMITE = Date.parse('2026-12-01T12:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: ANTES_DEL_LIMITE, advanceTimers: true });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) return respuesta([{ id: SERVICIO_ID }]);
    if (ruta.endsWith('/barberos')) {
      return respuesta([{ id: BARBERO_ID, nombreVisible: 'Andrés', servicios: [SERVICIO_ID] }]);
    }
    if (ruta.endsWith(`/citas/${ID}`)) return respuesta(citaServidor);
    return respuesta({ id: BARBERIA_ID });
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('E4B.H app: plazo de cancelación', () => {
  it('puedeCancelar: muestra "Puedes cancelar hasta ..." en la zona de la barbería', async () => {
    await abrir(cita('CONFIRMADA'));

    // 13:30Z = 08:30 en Guayaquil.
    expect(screen.getByText('Puedes cancelar hasta el mar 1 dic a las 08:30.')).toBeTruthy();
    expect(screen.getByTestId('boton-cancelar')).toBeTruthy();
    expect(screen.queryByTestId('aviso-fuera-de-plazo')).toBeNull();
    expect(screen.queryByTestId('portada-cita')).toBeNull();
  });

  it('cerca de medianoche usa el día de la zona de la barbería, no el del teléfono', async () => {
    // 15:30Z del 1 dic = 00:30 del 2 dic en Tokio.
    expect(cuandoLocal('2026-12-01T15:30:00.000Z', 'Asia/Tokyo')).toEqual({
      dia: 'mié 2 dic',
      hora: '00:30',
    });
    const base = cita('CONFIRMADA');
    await abrir({
      ...base,
      cancelableHastaEn: '2026-12-01T15:30:00.000Z',
      barberia: { ...base.barberia, zonaHoraria: 'Asia/Tokyo' },
    });

    expect(screen.getByText('Puedes cancelar hasta el mié 2 dic a las 00:30.')).toBeTruthy();
  });

  it('activa con puedeCancelar falso: estado fuera de plazo y ninguna hora límite', async () => {
    await abrir(cita('CONFIRMADA', { puedeCancelar: false }));

    expect(screen.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.queryByTestId('nota-plazo')).toBeNull();
    expect(screen.queryByText(/Puedes cancelar hasta/)).toBeNull();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
  });
});

describe('E4B.H app: plazo vencido con la pantalla abierta', () => {
  it('al llegar la hora límite pasa a fuera de plazo y quita la hora', async () => {
    const limite = new Date(Date.now() + 1000).toISOString();
    await abrir(cita('CONFIRMADA', { cancelableHastaEn: limite }));
    expect(screen.getByTestId('nota-plazo')).toBeTruthy();

    jest.setSystemTime(Date.parse(limite) + 1000);
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(await screen.findByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.queryByTestId('nota-plazo')).toBeNull();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
  });

  it('ya vencida al abrir (puedeCancelar viejo en caché): fuera de plazo', async () => {
    await abrir(cita('CONFIRMADA', { cancelableHastaEn: '2026-12-01T11:00:00.000Z' }));
    expect(screen.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.queryByText(/Puedes cancelar hasta/)).toBeNull();
  });
});

describe('E4B.H app: lugar, llamar y Cómo llegar', () => {
  async function abrirConTelefono(telefono: string, estado: EstadoCita = 'CONFIRMADA') {
    const base = cita(estado);
    await abrir({ ...base, barberia: { ...base.barberia, telefono } });
  }

  it('Cómo llegar abre Google Maps con latitud,longitud', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-como-llegar'));
    expect(abrirUrl).toHaveBeenLastCalledWith(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-2.17,-79.9')}`,
    );
  });

  it('D-101: con celular ofrece WhatsApp y no Llamar', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await abrirConTelefono('099 123 4567');

    expect(screen.queryByTestId('boton-llamar-barberia')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Escribir por WhatsApp a Barbería Urdesa' }),
    );
    expect(abrirUrl).toHaveBeenLastCalledWith('https://wa.me/593991234567');
  });

  it('D-101: con un fijo ofrece Llamar y no WhatsApp', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await abrirConTelefono('04 260 0000');

    expect(screen.queryByTestId('boton-whatsapp-barberia')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-llamar-barberia'));
    expect(abrirUrl).toHaveBeenLastCalledWith('tel:042600000');
  });

  it('sin coordenadas usa la dirección; con teléfono vacío no hay botón de llamar', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const base = cita('CONFIRMADA');
    await abrir({
      ...base,
      barberia: { ...base.barberia, latitud: null, longitud: null, telefono: '   ' },
    });

    expect(screen.queryByTestId('boton-llamar-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp-barberia')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-como-llegar'));
    expect(abrirUrl).toHaveBeenLastCalledWith(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Barbería Urdesa, Av. Víctor Emilio Estrada 123',
      )}`,
    );
  });

  it('teléfono sin dígitos: no ofrece llamar', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const base = cita('CONFIRMADA');
    await abrir({ ...base, barberia: { ...base.barberia, telefono: ' - () ' } });
    expect(screen.queryByTestId('boton-llamar-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp-barberia')).toBeNull();
    expect(abrirUrl).not.toHaveBeenCalled();
  });

  it('el tel: lleva solo dígitos y +', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const base = cita('CONFIRMADA');
    await abrir({ ...base, barberia: { ...base.barberia, telefono: '+593 (4) 260-0000' } });
    await fireEvent.press(screen.getByTestId('boton-llamar-barberia'));
    expect(abrirUrl).toHaveBeenLastCalledWith('tel:+59342600000');
  });

  it('fuera de plazo sin teléfono: dice "Llama a la barbería" sin botones (T8.29)', async () => {
    const base = cita('CONFIRMADA', { puedeCancelar: false });
    await abrir({ ...base, barberia: { ...base.barberia, telefono: '' } });

    expect(screen.getByTestId('aviso-fuera-de-plazo')).toBeTruthy();
    expect(screen.getByText(textos.detalleCita.fueraDePlazo(false))).toBeTruthy();
    expect(screen.queryByTestId('boton-llamar')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
  });

  it('D-101: fuera de plazo con celular deja WhatsApp en la tarjeta y Llamar en la barra', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const base = cita('CONFIRMADA', { puedeCancelar: false });
    await abrir({ ...base, barberia: { ...base.barberia, telefono: '0991234567' } });

    expect(screen.getByText(textos.detalleCita.fueraDePlazo(true))).toBeTruthy();
    expect(screen.queryByText(/0991234567/)).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-llamar'));
    expect(abrirUrl).toHaveBeenLastCalledWith('tel:0991234567');
    await fireEvent.press(screen.getByTestId('boton-whatsapp-barberia'));
    expect(abrirUrl).toHaveBeenLastCalledWith('https://wa.me/593991234567');
  });

  it('T8.29 y T8.59: fuera de plazo con un fijo (04…) usa el ícono de llamar sin duplicarlo ni mostrar WhatsApp', async () => {
    const base = cita('CONFIRMADA', { puedeCancelar: false });
    await abrir({ ...base, barberia: { ...base.barberia, telefono: '04 260 0000' } });

    expect(screen.getByTestId('boton-llamar-barberia')).toBeTruthy();
    expect(screen.queryByTestId('boton-llamar')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
  });
});

describe('E4B.H app: Agregar al calendario', () => {
  it('D-101: es el tercer botón de la tarjeta de la barbería, repartido con los otros', async () => {
    await abrir(cita('CONFIRMADA'));

    const calendario = screen.getByRole('button', { name: 'Agregar al calendario' });
    expect(calendario.props.testID).toBe('boton-agregar-calendario');
    expect(screen.getByText('Calendario')).toBeTruthy();
    const acciones = screen.getByTestId('acciones-barberia-cita');
    expect(acciones).toHaveStyle({ flexDirection: 'row', justifyContent: 'space-evenly' });
    expect(
      within(acciones)
        .getAllByRole('button')
        .map((boton) => boton.props.testID),
    ).toEqual(['boton-como-llegar', 'boton-whatsapp-barberia', 'boton-agregar-calendario']);
    // Sin repetir el nombre de la barbería, que ya va en el ticket.
    const tarjeta = screen.getByTestId('tarjeta-barberia-cita');
    expect(within(tarjeta).queryByText('Barbería Urdesa')).toBeNull();
    expect(within(tarjeta).getByText('Av. Víctor Emilio Estrada 123')).toBeTruthy();
  });

  it('D-101: sin cita activa quedan dos botones, repartidos igual', async () => {
    await abrir(cita('COMPLETADA'));

    const acciones = screen.getByTestId('acciones-barberia-cita');
    expect(acciones).toHaveStyle({ justifyContent: 'space-evenly' });
    expect(within(acciones).getAllByRole('button')).toHaveLength(2);
  });

  it('abre la pantalla del sistema con el evento real de la cita', async () => {
    mockCrearEvento.mockResolvedValue({ action: 'saved', id: 'e1' });
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    await waitFor(() => expect(mockCrearEvento).toHaveBeenCalledTimes(1));
    expect(mockCrearEvento).toHaveBeenCalledWith({
      title: 'Cita en Barbería Urdesa',
      startDate: '2026-12-01T15:30:00.000Z',
      endDate: '2026-12-01T16:15:00.000Z',
      timeZone: 'America/Guayaquil',
      location: 'Av. Víctor Emilio Estrada 123',
      notes: 'Degradado con Andrés',
    });
    expect(screen.queryByTestId('aviso-sin-calendario')).toBeNull();
  });

  it('un segundo toque con la pantalla del sistema abierta no la abre otra vez', async () => {
    let cerrar!: (valor: { action: string }) => void;
    mockCrearEvento.mockReturnValue(new Promise((resolver) => (cerrar = resolver)));
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    expect(mockCrearEvento).toHaveBeenCalledTimes(1);

    cerrar({ action: 'saved' });
    await waitFor(() => expect(mockCrearEvento).toHaveBeenCalledTimes(1));
    mockCrearEvento.mockResolvedValue({ action: 'saved', id: 'e2' });
    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    await waitFor(() => expect(mockCrearEvento).toHaveBeenCalledTimes(2));
  });

  it('cancelado por la persona: sin aviso de error', async () => {
    mockCrearEvento.mockResolvedValue({ action: 'canceled', id: null });
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    await waitFor(() => expect(mockCrearEvento).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('aviso-sin-calendario')).toBeNull();
  });

  it('el sistema no puede abrir el calendario: aviso amable', async () => {
    mockCrearEvento.mockRejectedValue(new Error('no disponible'));
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-agregar-calendario'));
    expect(await screen.findByText('No pudimos abrir el calendario en tu teléfono.')).toBeTruthy();
  });

  it('no se ofrece en una cita cancelada', async () => {
    await abrir(cita('CANCELADA', { puedeCancelar: false, cancelableHastaEn: null }));
    expect(screen.queryByTestId('boton-agregar-calendario')).toBeNull();
  });
});

describe('E4B.H app: utilidad de calendario sin módulo nativo', () => {
  it('módulo no disponible: responde no-disponible sin lanzar', async () => {
    let sinModulo!: typeof agregarAlCalendario;
    // Un registro de módulos aparte: no toca la copia de React de las demás pruebas.
    jest.isolateModules(() => {
      jest.doMock('expo-calendar/legacy', () => {
        throw new Error('Cannot find native module');
      });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sinModulo = (require('@/utilidades/calendario') as typeof import('@/utilidades/calendario'))
        .agregarAlCalendario;
    });
    await expect(
      sinModulo({
        titulo: 't',
        inicia: '2026-12-01T15:30:00.000Z',
        termina: '2026-12-01T16:15:00.000Z',
        zonaHoraria: 'America/Guayaquil',
        ubicacion: 'x',
        notas: 'y',
      }),
    ).resolves.toBe('no-disponible');
  });
});

describe('E4B.H app: Reservar de nuevo y reseña en el detalle', () => {
  it('completada con puedeResenar: "Califica tu visita" y Reservar de nuevo a Fecha y hora', async () => {
    await abrir(
      cita('COMPLETADA', { puedeCancelar: false, cancelableHastaEn: null, puedeResenar: true }),
    );

    await fireEvent.press(screen.getByTestId('boton-calificar-cita'));
    expect(mockEmpujar).toHaveBeenLastCalledWith(`/citas/${ID}/resenar`);
    await fireEvent.press(screen.getByTestId('boton-reservar-de-nuevo'));
    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenLastCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: {
          id: BARBERIA_ID,
          servicioId: SERVICIO_ID,
          barberoId: BARBERO_ID,
          sinPasoServicio: '1',
        },
      }),
    );
  });

  it('con reseña propia: "Ver tu reseña" en lugar de calificar', async () => {
    await abrir(
      cita('COMPLETADA', {
        puedeCancelar: false,
        cancelableHastaEn: null,
        tieneResena: true,
        resena: { id: 'r1' } as unknown as CitaConFoto['resena'],
      }),
    );

    expect(screen.getByTestId('boton-ver-resena')).toBeTruthy();
    expect(screen.queryByTestId('boton-calificar-cita')).toBeNull();
  });
});

// Los testID de la pantalla en el orden en que se dibujan.
function identificadores(nodo: unknown): string[] {
  if (!nodo || typeof nodo !== 'object') return [];
  if (Array.isArray(nodo)) return nodo.flatMap(identificadores);
  const { props, children } = nodo as { props?: { testID?: string }; children?: unknown };
  return [...(props?.testID ? [props.testID] : []), ...identificadores(children)];
}

describe('T10.65: el detalle muestra la cita como un ticket (D-101)', () => {
  it('el ticket es el encabezado de la pantalla y dice estado, fecha, servicio y precio', async () => {
    await abrir(cita('CONFIRMADA'));

    expect(
      screen.getByRole('header', {
        name: 'Confirmada, Martes 1 dic · 10:30, Degradado con Andrés · 45 min, Pagas en la barbería $18.00, En 3 h',
      }),
    ).toBeTruthy();
  });

  it.each([
    ['PENDIENTE', 'Falta pagar'],
    ['CONFIRMADA', 'Confirmada'],
    ['COMPLETADA', 'Completada'],
    ['CANCELADA', 'Cancelada'],
    ['AUSENTE', 'Ausente'],
  ] as const)('%s: sello con el estado real, precio y sin portada', async (estado, texto) => {
    await abrir(cita(estado));

    expect(within(screen.getByTestId('sello-cita')).getByText(texto)).toBeTruthy();
    expect(within(screen.getByTestId('ticket-cita')).getByText('$18.00')).toBeTruthy();
    expect(screen.queryByTestId('portada-cita')).toBeNull();
    expect(screen.queryByTestId('corte-diagonal', { includeHiddenElements: true })).toBeNull();
    expect(haptica.exito).not.toHaveBeenCalled();
  });

  it('solo una cita cancelada lleva la fecha tachada', async () => {
    await abrir(cita('CANCELADA', { puedeCancelar: false, cancelableHastaEn: null }));

    expect(screen.getByTestId('fecha-ticket')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.getByTestId('hora-ticket')).toHaveStyle({ textDecorationLine: 'line-through' });
  });

  it('debajo del ticket van el anticipo, la barbería y "Para tu barbero", en ese orden', async () => {
    const conAnticipo = cita('CONFIRMADA', {
      politicaAnticipo: {
        monto: '4.00',
        venceEn: '2026-12-01T13:00:00.000Z',
        zonaHoraria: 'America/Guayaquil',
        minutosMinCancelacion: 120,
        devolucionHastaEn: '2026-12-01T13:00:00.000Z',
        condiciones: 'Si no llegas pierdes el anticipo.',
      },
    });
    citaServidor = conAnticipo;
    const vista = await renderConConsultas(<DetalleCita />);
    await screen.findByTestId('detalle-cita');

    const orden = identificadores(vista.toJSON()).filter((id) =>
      ['ticket-cita', 'anticipo-cita', 'tarjeta-barberia-cita', 'tarjeta-para-tu-barbero'].includes(
        id,
      ),
    );
    expect(orden).toEqual([
      'ticket-cita',
      'anticipo-cita',
      'tarjeta-barberia-cita',
      'tarjeta-para-tu-barbero',
    ]);
  });
});

describe('T10.65: acciones de la barra (D-101)', () => {
  it('con las dos opciones, "Cambiar cita" abre la hoja y "Cambiar hora" reprograma', async () => {
    await abrir(cita('CONFIRMADA'));
    expect(screen.queryByTestId('boton-cambiar-hora')).toBeNull();
    expect(screen.queryByTestId('boton-cambiar-servicio')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Cambiar cita' }));
    expect(screen.getByTestId('boton-cambiar-servicio')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boton-cambiar-hora'));

    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: expect.objectContaining({ reprogramarCitaId: ID }),
    });
  });

  it('con una sola opción (PENDIENTE), "Cambiar cita" va directo a reprogramar', async () => {
    await abrir(cita('PENDIENTE'));

    await fireEvent.press(screen.getByTestId('boton-cambiar-cita'));

    expect(screen.queryByTestId('boton-cambiar-hora')).toBeNull();
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: expect.objectContaining({ reprogramarCitaId: ID }),
    });
  });

  it('"Cancelar cita" es texto neutro (D-119) y abre la confirmación de siempre', async () => {
    await abrir(cita('CONFIRMADA'));

    expect(screen.getByText('Cancelar cita')).toHaveStyle({
      color: colores.claro.colorTextoSecundario,
    });
    expect(capaVisual(screen.getByTestId('boton-cancelar'))).not.toHaveStyle({ borderWidth: 1 });
    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    expect(screen.getByTestId('campo-motivo')).toBeTruthy();
    expect(screen.getByTestId('boton-confirmar-cancelar')).toBeTruthy();
  });
});

describe('T10.65: tiempo que falta junto a la fecha (D-101, RES-07)', () => {
  // El reloj de la prueba arranca el 1 dic a las 07:00 de Guayaquil.
  it.each([
    // D-143: mañana también se cuenta en horas.
    ['2026-12-02T15:30:00.000Z', 'En 27 h'],
    ['2026-12-04T15:30:00.000Z', 'En 3 días'],
    ['2026-12-01T14:05:00.000Z', 'En 2 h'],
    ['2026-12-01T12:40:30.000Z', 'En 40 min'],
  ])('una cita de %s dice "%s"', async (iniciaEn, texto) => {
    await abrir(cita('CONFIRMADA', { iniciaEn }));

    expect(screen.getByTestId('falta-ticket')).toHaveTextContent(texto);
  });

  it('se actualiza cada minuto', async () => {
    await abrir(cita('CONFIRMADA', { iniciaEn: '2026-12-01T14:05:00.000Z' }));
    expect(screen.getByTestId('falta-ticket')).toHaveTextContent('En 2 h');

    jest.setSystemTime(Date.parse('2026-12-01T13:05:30.000Z'));
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });

    expect(screen.getByTestId('falta-ticket')).toHaveTextContent(/En 5\d min/);
  });

  it('se actualiza al volver a primer plano', async () => {
    await abrir(cita('CONFIRMADA', { iniciaEn: '2026-12-01T14:05:00.000Z' }));
    // El preset de React Native ya simula AppState: se toman los oyentes que registró la pantalla.
    const oyentes = jest.mocked(AppState.addEventListener).mock.calls.map(([, oyente]) => oyente);

    jest.setSystemTime(Date.parse('2026-12-01T13:20:00.000Z'));
    await act(async () => oyentes.forEach((oyente) => oyente('active')));

    expect(screen.getByTestId('falta-ticket')).toHaveTextContent(/En 4\d min/);
  });

  it.each(['COMPLETADA', 'CANCELADA', 'AUSENTE'] as const)('%s: no lo muestra', async (estado) => {
    await abrir(cita(estado, { iniciaEn: '2026-12-04T15:30:00.000Z' }));

    expect(screen.queryByTestId('falta-ticket')).toBeNull();
  });
});

describe('T10.65: tarjeta "Para tu barbero" (D-101)', () => {
  it('activa con notas: las notas y la foto en la misma tarjeta', async () => {
    await abrir(cita('CONFIRMADA', { notas: 'Degradado bajo' }));

    const tarjeta = screen.getByTestId('tarjeta-para-tu-barbero');
    expect(within(tarjeta).getByText('Para tu barbero')).toBeTruthy();
    expect(within(tarjeta).getByText('Degradado bajo')).toBeTruthy();
    expect(within(tarjeta).getByTestId('foto-referencia')).toBeTruthy();
  });

  it('activa sin notas ni foto: solo ofrece agregar la foto', async () => {
    await abrir(cita('CONFIRMADA'));

    expect(
      within(screen.getByTestId('tarjeta-para-tu-barbero')).getByTestId('foto-referencia'),
    ).toBeTruthy();
  });

  it('terminada: solo las notas; sin notas, no hay tarjeta', async () => {
    await abrir(cita('COMPLETADA', { notas: 'Degradado bajo' }));
    expect(screen.getByText('Degradado bajo')).toBeTruthy();
    expect(screen.queryByTestId('foto-referencia')).toBeNull();
  });

  it('cancelada sin notas: no hay tarjeta', async () => {
    await abrir(cita('CANCELADA'));
    expect(screen.queryByTestId('tarjeta-para-tu-barbero')).toBeNull();
  });
});
