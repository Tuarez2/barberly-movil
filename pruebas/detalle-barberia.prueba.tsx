// T2.13, T3.7 y T2.16 (App 2.0): detalle de barbería del cliente (BUS-05 a BUS-08, BUS-10,
// HU-BUS-02, D-26).
// Se simula fetch para comprobar las tres consultas reales: detalle, servicios y barberos.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { BarberoBarberia, DetalleBarberia, ServicioBarberia } from '@/api/contrato';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { urlWhatsappContacto } from '@/utilidades/contacto-barberia';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockAhoraHorario = jest.fn(() => new Date('2026-12-21T18:30:00.000Z'));
let mockAviso: string | undefined;

jest.mock('@/utilidades/usar-ahora-visible', () => ({ useAhoraVisible: () => mockAhoraHorario() }));

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePathname: () => `/barberias/${ID}`,
  usePreventRemove: jest.fn(),
  useNavigation: () => undefined,
  useLocalSearchParams: () => ({ id: ID, aviso: mockAviso }),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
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

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: 'Corte a tijera y máquina',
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

const HORARIO_LUNES = {
  diaSemana: 1,
  horaApertura: '09:00',
  horaCierre: '18:00',
  inicioPausa: '13:00',
  finPausa: '14:00',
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
  precioDesde: '10.50',
  latitud: null,
  longitud: null,
  horarios: [
    HORARIO_LUNES,
    { diaSemana: 6, horaApertura: '10:00', horaCierre: '14:00', inicioPausa: null, finPausa: null },
  ],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
  // 08:00 a 18:00 en America/Guayaquil (UTC-5).
  cierres: [{ iniciaEn: '2026-12-24T13:00:00.000Z', terminaEn: '2026-12-24T23:00:00.000Z' }],
};

const BARBEROS: BarberoBarberia[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombreVisible: 'Luis',
    urlFoto: null,
    servicios: [CORTE.id, BARBA.id],
    calificacionPromedio: '4.80',
    totalResenas: 12,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    nombreVisible: 'Mario',
    urlFoto: 'https://archivos.prueba/mario.jpg',
    servicios: [CORTE.id],
    calificacionPromedio: '0.00',
    totalResenas: 0,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// Responde según la ruta, como haría la API.
function api(detalle: DetalleBarberia = BARBERIA) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, { datos: [BARBA, CORTE], meta: { total: 2 } });
    }
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: BARBEROS, meta: { total: 2 } });
    return respuesta(200, { datos: detalle });
  });
}

function rutasPedidas(): string[] {
  return fetchSimulado.mock.calls.map(([url]) => new URL(url).pathname);
}

describe('T10.57: número de WhatsApp para el contacto público', () => {
  it.each([
    ['099 123-4567', '593991234567'],
    ['+593 99 123 4567', '593991234567'],
    ['00593 99 123 4567', '593991234567'],
    ['593991234567', '593991234567'],
    ['(04) 251-0101', '59342510101'],
    ['+593 (0)4 251-0101', '59342510101'],
    ['+1 (202) 555-0123', '12025550123'],
    ['0034 612 34 56 78', '34612345678'],
  ])('normaliza %s como %s', (telefono, internacional) => {
    expect(urlWhatsappContacto(telefono)).toBe(`https://wa.me/${internacional}`);
  });

  it.each([undefined, '', '   ', '099123', '+59399123', '0991234567 ext. 42', '++593991234567'])(
    'omite el enlace si el número es %s',
    (telefono) => {
      expect(urlWhatsappContacto(telefono)).toBeNull();
    },
  );
});

describe('T2.13: Detalle de barbería', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAviso = undefined;
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('D-109: informa del barbero que ya no atiende si la barbería acepta reservas', async () => {
    mockAviso = 'barbero-no-disponible';
    api();
    await renderConConsultas(<Detalle />);

    expect(await screen.findByText('Este barbero ya no atiende aquí')).toBeTruthy();
  });

  it('D-109: muestra el aviso de pausa de la barbería sin atribuirla al barbero', async () => {
    mockAviso = 'barbero-no-disponible';
    api({ ...BARBERIA, visibleParaClientes: false });
    await renderConConsultas(<Detalle />);

    expect(await screen.findByTestId('aviso-barberia-pausada')).toBeTruthy();
    expect(screen.queryByTestId('aviso-barbero-no-disponible')).toBeNull();
  });

  it('BUS-05: muestra esqueletos y luego datos, estado, horario, cierres, servicios y barberos', async () => {
    api();
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Detalle />);

    expect(screen.getByTestId('esqueleto-detalle')).toBeTruthy();
    await responder();
    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-detalle')).toBeNull();

    // Las tres consultas salen en paralelo.
    expect(rutasPedidas().sort()).toEqual(
      [
        `/api/v1/barberias/${ID}`,
        `/api/v1/barberias/${ID}/barberos`,
        `/api/v1/barberias/${ID}/servicios`,
      ].sort(),
    );

    expect(screen.getByText('Abierto')).toBeTruthy();
    expect(screen.getByText('Av. Amazonas 123')).toBeTruthy();
    expect(screen.queryByText('099 123 4567')).toBeNull();
    expect(screen.getByText('Barbería de barrio desde 1998.')).toBeTruthy();
    expect(screen.getByTestId('portada-vacia')).toBeTruthy();
    // D-122: el asesor va debajo de la lista de servicios y solo en esa pestaña.
    expect(screen.getAllByText('Descubre tu estilo')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(screen.queryByText('Descubre tu estilo')).toBeNull();
  });

  it('BUS-08: el horario semanal muestra la pausa, los días sin fila cerrados y los cierres sin motivo', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    const lunes = within(screen.getByTestId('horario-1'));
    expect(lunes.getByText('Lunes (hoy)')).toBeTruthy();
    expect(lunes.getByText('09:00 a 18:00')).toBeTruthy();
    expect(lunes.getByText('pausa 13:00 a 14:00')).toBeTruthy();
    // D-124: ya no hay tarjeta «Hoy» aparte.
    expect(screen.queryByTestId('horario-hoy')).toBeNull();

    const sabado = within(screen.getByTestId('horario-6'));
    expect(sabado.getByText('Sábado')).toBeTruthy();
    expect(sabado.getByText('10:00 a 14:00')).toBeTruthy();
    expect(sabado.queryByText(/pausa/i)).toBeNull();

    expect(within(screen.getByTestId('horario-0')).getByText('Cerrado')).toBeTruthy();
    const diasCerrados = within(screen.getByTestId('horario-2'));
    expect(diasCerrados.getByText('Martes a viernes')).toBeTruthy();
    expect(diasCerrados.getByText('Cerrado')).toBeTruthy();

    const cierres = within(screen.getByTestId('seccion-cierres'));
    expect(cierres.getByText('Cerrado el jue 24 dic')).toBeTruthy();
  });

  it('T10.86: muestra la pausa habitual y anota solo las excepciones', async () => {
    api({
      ...BARBERIA,
      horarios: [
        HORARIO_LUNES,
        { ...HORARIO_LUNES, diaSemana: 2, horaCierre: '20:00' },
        { ...HORARIO_LUNES, diaSemana: 3, horaCierre: '20:00' },
        { ...HORARIO_LUNES, diaSemana: 4, finPausa: '15:00' },
        { ...HORARIO_LUNES, diaSemana: 5, inicioPausa: null, finPausa: null },
      ],
    });
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    // D-124: la pausa común es la última fila de la tabla, sin la palabra «habitual».
    expect(screen.queryByText(/habitual/i)).toBeNull();
    const pausaComun = within(screen.getByTestId('horario-pausa'));
    expect(pausaComun.getByText('Pausa')).toBeTruthy();
    expect(pausaComun.getByText('13:00 a 14:00')).toBeTruthy();
    expect(within(screen.getByTestId('horario-1')).queryByText(/pausa/i)).toBeNull();
    expect(within(screen.getByTestId('horario-2')).queryByText(/pausa/i)).toBeNull();
    expect(within(screen.getByTestId('horario-4')).getByText('pausa 13:00 a 15:00')).toBeTruthy();
    expect(within(screen.getByTestId('horario-5')).getByText('sin pausa')).toBeTruthy();
  });

  it('IA-05: Descubre tu estilo abre el asesor de la barbería actual', async () => {
    api();
    await renderConConsultas(<Detalle />);

    const acceso = await screen.findByTestId('boton-abrir-asesor');
    expect(within(acceso).getByText('Descubre tu estilo')).toBeTruthy();
    expect(within(acceso).getByText('Un asesor con IA que te recomienda cortes.')).toBeTruthy();

    await fireEvent.press(acceso);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/asesor',
      params: { id: ID },
    });
  });

  it('sin cierres próximos no muestra esa sección', async () => {
    api({ ...BARBERIA, cierres: [], urlPortada: 'https://archivos.prueba/norte.jpg' });
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    expect(screen.queryByTestId('seccion-cierres')).toBeNull();
    expect(screen.getByTestId('portada-barberia')).toBeTruthy();
  });

  it('T10.57: la portada muestra el nombre completo y avisa si no se puede abrir el mapa', async () => {
    const nombre = 'Barbería Raíces y Corona del Centro Histórico de Guayaquil';
    api({ ...BARBERIA, nombre, urlPortada: 'https://archivos.prueba/portada.jpg' });
    const abrir = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('Sin aplicación'));
    try {
      await renderConConsultas(<Detalle />);
      const titulo = await screen.findByRole('header', { name: nombre });
      expect(titulo.props.numberOfLines).toBeUndefined();
      expect(
        within(screen.getByTestId('marco-portada-barberia')).getByTestId('portada-barberia'),
      ).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-como-llegar'));
      expect(abrir).toHaveBeenCalledWith(
        expect.stringContaining('https://www.google.com/maps/search/'),
      );
      expect(await screen.findByTestId('aviso-sin-app')).toBeTruthy();
    } finally {
      abrir.mockRestore();
    }
  });

  it('T10.57: usa el teléfono del local para abrir el chat y permite reintentar ante un error', async () => {
    api({ ...BARBERIA, telefono: '(04) 251-0101' });
    const abrir = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('Enlace no disponible'))
      .mockResolvedValueOnce(undefined);
    try {
      await renderConConsultas(<Detalle />);
      const whatsapp = await screen.findByRole('button', { name: 'WhatsApp' });
      expect(screen.queryByText(/251.0101/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Llamar' })).toBeNull();

      await fireEvent.press(whatsapp);
      expect(abrir).toHaveBeenCalledWith('https://wa.me/59342510101');
      expect(await screen.findByText('No pudimos abrir WhatsApp en tu teléfono.')).toBeTruthy();

      await fireEvent.press(whatsapp);
      expect(abrir).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('aviso-sin-app')).toBeNull();
    } finally {
      abrir.mockRestore();
    }
  });

  it.each(['', '+59399123'])(
    'T10.57: conserva Cómo llegar sin WhatsApp si el número es %s',
    async (telefono) => {
      api({ ...BARBERIA, telefono });
      await renderConConsultas(<Detalle />);
      expect(await screen.findByTestId('boton-como-llegar')).toBeTruthy();
      expect(screen.queryByTestId('boton-whatsapp-detalle')).toBeNull();
    },
  );

  it('HU-BUS-02 y BUS-07: lista servicios con duración y precio, y barberos con foto o inicial y sus servicios', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    const corte = within(screen.getByTestId(`fila-servicio-${CORTE.id}`));
    expect(corte.getByText('Corte')).toBeTruthy();
    expect(corte.getByText('$25.00')).toBeTruthy();
    expect(corte.getByText('30 min')).toBeTruthy();
    expect(corte.queryByText('Reservar')).toBeNull();
    expect(corte.getByText('Corte a tijera y máquina')).toBeTruthy();
    expect(screen.getByLabelText('Barba, $10.50, 20 min')).toBeTruthy();
    // El precio desde es el del servicio más barato.
    expect(screen.getByText('Desde')).toBeTruthy();
    expect(within(screen.getByTestId('barra-reserva-barberia')).getByText('$10.50')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));

    const filaLuis = screen.getByTestId(`fila-barbero-${BARBEROS[0]?.id}`);
    const luis = within(filaLuis);
    expect(luis.getByText('Luis')).toBeTruthy();
    expect(luis.getByTestId('calificacion-barbero')).toHaveTextContent('4.8 (12)');
    // D-123: la fila ya no lista los servicios que ofrece.
    expect(luis.queryByText('Corte · Barba')).toBeNull();
    expect(luis.getByTestId('inicial-barbero')).toBeTruthy();
    expect(luis.getByText('L')).toBeTruthy();
    expect(filaLuis.props.accessibilityLabel).toBe('Luis, 4.8 de 5 estrellas, 12 reseñas');

    const filaMario = screen.getByTestId(`fila-barbero-${BARBEROS[1]?.id}`);
    const mario = within(filaMario);
    expect(mario.getByTestId('foto-barbero')).toBeTruthy();
    expect(mario.getByTestId('calificacion-barbero')).toHaveTextContent('Nuevo');
    expect(mario.queryByText('Corte')).toBeNull();
    expect(filaMario.props.accessibilityLabel).toBe('Mario, Nuevo');
  });

  it('NO_ENCONTRADO muestra que la barbería no está disponible y Volver regresa', async () => {
    fetchSimulado.mockImplementation(async () =>
      respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } }),
    );
    await renderConConsultas(<Detalle />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
    expect(screen.getByText('Esta barbería no está disponible')).toBeTruthy();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();

    await fireEvent.press(
      within(screen.getByTestId('barberia-no-disponible')).getByRole('button', { name: 'Volver' }),
    );
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('un error de red muestra el mensaje y Reintentar vuelve a pedir solo lo que falló', async () => {
    api();
    fetchSimulado.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await renderConConsultas(<Detalle />);

    expect(await screen.findByTestId('error-detalle')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-reservar')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-reintentar'));

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.queryByTestId('error-detalle')).toBeNull();
    expect(fetchSimulado).toHaveBeenCalledTimes(4);
  });

  it('si falla un refresco con datos ya cargados, conserva el detalle y muestra la banda sin conexión', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    fetchSimulado.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    const desplazable = screen.getByTestId('detalle-barberia');
    await act(() => desplazable.props.refreshControl.props.onRefresh());

    expect(await screen.findByTestId('banda-sin-conexion')).toBeTruthy();
    expect(screen.queryByTestId('error-detalle')).toBeNull();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar')).toBeTruthy();
  });

  it('BUS-08: cada día del horario se anuncia completo', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    expect(screen.getByTestId('horario-1').props.accessibilityLabel).toBe(
      'Lunes, hoy, de 09:00 a 18:00, pausa de 13:00 a 14:00',
    );
    expect(screen.getByTestId('horario-6').props.accessibilityLabel).toBe(
      'Sábado, de 10:00 a 14:00',
    );
    expect(screen.getByTestId('horario-0').props.accessibilityLabel).toBe('Domingo, cerrado');
    expect(screen.getByTestId('horario-2').props.accessibilityLabel).toBe(
      'Martes a viernes, cerrado',
    );
  });

  it('T3.7: los cierres se muestran en la zona horaria de la barbería', async () => {
    // En Madrid ya es 25 de diciembre cuando empieza. El cierre termina a medianoche local.
    api({
      ...BARBERIA,
      zonaHoraria: 'Europe/Madrid',
      cierres: [
        { iniciaEn: '2026-12-24T23:00:00.000Z', terminaEn: '2026-12-25T23:00:00.000Z' },
        { iniciaEn: '2027-02-01T05:00:00.000Z', terminaEn: '2027-02-02T05:00:00.000Z' },
      ],
    });
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));

    const cierres = within(screen.getByTestId('seccion-cierres'));
    expect(cierres.getByText('Cerrado el vie 25 dic')).toBeTruthy();
    expect(cierres.queryByText(/feb/)).toBeNull();
  });

  it('BUS-10 (T3.7): Reservar abre el paso 1 de la reserva', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
    expect(screen.queryByText('Pronto podrás reservar aquí.')).toBeNull();
  });

  it('BUS-10 (T3.7, D-122): marcar un servicio no navega; «Reservar» abre directo el paso 2 con él', async () => {
    api();
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(
      screen.getByRole('button', { name: 'Corte, Corte a tijera y máquina, $25.00, 30 min' }),
    );
    expect(mockEmpujar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, sinPasoServicio: '1' },
    });
  });
});

describe('D-115: Detalle de barbería sin cuenta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAviso = undefined;
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  const renderComoInvitado = () =>
    renderConConsultas(
      <ProveedorPedirCuenta activo>
        <Detalle />
      </ProveedorPedirCuenta>,
    );

  it('Reservar, el asesor y la favorita piden la cuenta y no abren nada ni llaman a la API', async () => {
    api();
    await renderComoInvitado();
    await screen.findByText('Clásica Norte');
    const llamadas = fetchSimulado.mock.calls.length;

    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(screen.getByLabelText('Crea tu cuenta para reservar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));

    await fireEvent.press(screen.getByTestId('boton-abrir-asesor'));
    expect(screen.getByLabelText('Crea tu cuenta para usar el asesor')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hoja-pedir-cuenta-velo'));

    await fireEvent.press(screen.getByTestId('boton-favorita'));
    expect(screen.getByLabelText('Crea tu cuenta para guardar favoritas')).toBeTruthy();

    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(fetchSimulado.mock.calls).toHaveLength(llamadas);
  });
});
