// E4D.BD «Perfil con vida» (D-138): cabecera, «Tu última visita», accesos con datos, Cuenta y
// bloque final. Las consultas son las reales sobre un fetch simulado.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet, useWindowDimensions } from 'react-native';

import type { CitaResumida, MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { haceCuanto } from '@/perfil/hace-cuanto';
import { colores, conAlfa, ProveedorTema } from '@/tema';

import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { usosDeLaton } from './usos-de-laton';
import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
let mockSegmentos: string[] = ['(cliente)', '(pestanas)', 'perfil'];
let mockPerfil: PerfilUsuario;
let mockActiva: MembresiaUsuario | null = null;
let mockPermiso = 'concedido';
let mockDimensiones = { width: 390, height: 844, scale: 3, fontScale: 1 };

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.defineProperty(
    Object.create(Object.getPrototypeOf(actual), Object.getOwnPropertyDescriptors(actual)),
    'useWindowDimensions',
    { configurable: true, enumerable: true, value: jest.fn(() => mockDimensiones) },
  );
});

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/firebase/acceso', () => ({ tieneProveedorCorreo: jest.fn(() => true) }));

jest.mock('@/notificaciones/usar-permiso-avisos', () => ({
  usePermisoAvisos: () => ({ estado: mockPermiso }),
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, activa: mockActiva, salir: jest.fn() }),
}));

const AHORA = new Date('2026-12-24T15:00:00.000Z');
const PORTADA = 'https://fotos.barberly.test/portada.jpg';

const CITA: CitaResumida = {
  id: '00000000-0000-4000-8000-000000000001',
  estado: 'COMPLETADA',
  iniciaEn: '2026-12-02T17:00:00.000Z',
  terminaEn: '2026-12-02T17:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '12.00',
  anticipoVenceEn: null,
  barberia: {
    id: 'b1',
    nombre: 'La Esquina del Corte',
    telefono: '+593991234567',
    urlPortada: PORTADA,
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: { id: 's1', nombre: 'Corte clásico' },
  barbero: { id: 'p1', nombreVisible: 'Kevin', urlFoto: null },
  puedeCancelar: false,
  tieneResena: false,
  puedeResenar: true,
};

const BARBERO: MembresiaUsuario = {
  id: 'm1',
  rol: 'BARBERO',
  barberoId: 'p9',
  puedeEditarHorario: false,
  barberia: { id: 'b1', nombre: 'Barbería Central' },
};

interface Servidor {
  completadas: { cita: CitaResumida | null; total: number };
  favoritas: (string | null)[];
  espera: string[];
  invitaciones: number;
  servicios: { id: string }[];
  falla: string[];
}

let servidor: Servidor;
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

const responder = (status: number, cuerpo: unknown) =>
  ({ ok: status < 400, status, json: () => Promise.resolve(cuerpo) }) as unknown as Response;

const pagina = (datos: unknown[], total = datos.length) => ({
  datos,
  meta: { pagina: 1, limite: 20, total },
});

function simularServidor() {
  fetchSimulado.mockImplementation(async (url) => {
    const { pathname } = new URL(url);
    const ruta = pathname.replace('/api/v1', '');
    if (servidor.falla.includes(ruta)) return responder(500, { error: { codigo: 'INTERNO' } });
    if (ruta === '/citas/mias') {
      const { cita, total } = servidor.completadas;
      return responder(200, pagina(cita ? [cita] : [], total));
    }
    if (ruta === '/barberias') {
      const datos = servidor.favoritas.map((urlPortada, i) => ({
        id: `fav-${i}`,
        nombre: `Barbería ${i}`,
        urlPortada,
        esFavorita: true,
      }));
      return responder(200, pagina(datos));
    }
    if (ruta === '/lista-espera/mias') {
      return responder(200, {
        datos: servidor.espera.map((fecha, i) => ({ id: `e${i}`, fecha })),
      });
    }
    if (ruta === '/invitaciones/mias') {
      return responder(200, {
        datos: Array.from({ length: servidor.invitaciones }, (_, i) => ({ id: `inv-${i}` })),
      });
    }
    if (ruta === '/barberias/b1') return responder(200, { datos: { id: 'b1' } });
    if (ruta === '/barberias/b1/servicios') return responder(200, { datos: servidor.servicios });
    if (ruta === '/barberias/b1/barberos') {
      return responder(200, { datos: [{ id: 'p1', servicios: ['s1'] }] });
    }
    return responder(404, { error: { codigo: 'NO_ENCONTRADO' } });
  });
}

const llamadas = (ruta: string) =>
  fetchSimulado.mock.calls
    .map(([url]) => new URL(url))
    .filter((url) => url.pathname === `/api/v1${ruta}`);

beforeAll(() => {
  jest.useFakeTimers({
    now: AHORA,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  mockSegmentos = ['(cliente)', '(pestanas)', 'perfil'];
  mockActiva = null;
  mockPermiso = 'concedido';
  mockDimensiones = { width: 390, height: 844, scale: 3, fontScale: 1 };
  jest.mocked(useWindowDimensions).mockImplementation(() => mockDimensiones);
  mockPerfil = {
    id: 'u1',
    nombre: 'Andrés Molina',
    correo: 'andres@barlis.test',
    telefono: '+593981000101',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: '2026-12-01T10:00:00.000Z',
    pruebasIaRestantes: 6,
    renuevaEn: '2027-01-01T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias: [],
  };
  servidor = {
    completadas: { cita: CITA, total: 12 },
    favoritas: [PORTADA, `${PORTADA}?2`, `${PORTADA}?3`, `${PORTADA}?4`],
    espera: ['2026-12-25', '2026-12-26'],
    invitaciones: 0,
    servicios: [{ id: 's1' }],
    falla: [],
  };
  fetchSimulado.mockReset();
  simularServidor();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

const estilo = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

async function cargar() {
  await renderConConsultas(<Perfil />);
  await waitFor(() => expect(screen.queryAllByTestId(/^esqueleto-/)).toHaveLength(0));
}

describe('D-138: cabecera y última visita del cliente', () => {
  it('muestra las visitas y la última con una sola consulta, sin correo ni teléfono', async () => {
    await cargar();

    expect(await screen.findByText('12 visitas con Barlis')).toBeTruthy();
    expect(screen.getByText('Tu última visita')).toBeTruthy();
    expect(screen.getByText('Corte clásico')).toBeTruthy();
    expect(screen.getByText('con Kevin · La Esquina del Corte')).toBeTruthy();
    expect(screen.getByText('hace 3 semanas')).toBeTruthy();
    expect(screen.getByTestId('portada-ultima-visita')).toBeTruthy();
    expect(screen.queryByText('andres@barlis.test')).toBeNull();
    expect(screen.queryByText(/981/)).toBeNull();

    const consultas = llamadas('/citas/mias');
    expect(consultas).toHaveLength(1);
    expect(consultas[0]!.search).toBe('?estado=COMPLETADA&pagina=1&limite=1');
  });

  it('el borde de la tarjeta es el único latón de la pantalla, con la tarjeta de rol neutra', async () => {
    mockPerfil = { ...mockPerfil, membresias: [BARBERO] };
    await cargar();
    await screen.findByTestId('tarjeta-ultima-visita');

    expect(estilo('tarjeta-ultima-visita').borderColor).toBe(
      conAlfa(colores.claro.colorAcentoTexto, 0.45),
    );
    expect(estilo('boton-abrir-cambiar-rol').borderColor).toBe(colores.claro.colorBorde);
    expect(usosDeLaton(screen.toJSON(), colores.claro, ['tarjeta-ultima-visita'])).toEqual([]);
  });

  it('abrir el detalle y reservar de nuevo son dos botones separados', async () => {
    await cargar();

    const abrir = await screen.findByTestId('abrir-ultima-visita');
    expect(within(abrir).queryByTestId('boton-reservar-ultima-visita')).toBeNull();
    await fireEvent.press(abrir);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/citas/[id]',
      params: { id: CITA.id },
    });

    mockEmpujar.mockClear();
    await fireEvent.press(screen.getByTestId('boton-reservar-ultima-visita'));
    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(mockEmpujar.mock.calls[0])).toContain('fecha-hora');
  });

  it('si el servicio ya no existe, reservar de nuevo abre el paso Servicio con el aviso', async () => {
    servidor.servicios = [{ id: 'otro' }];
    await cargar();

    await fireEvent.press(await screen.findByTestId('boton-reservar-ultima-visita'));

    await waitFor(() => expect(mockEmpujar).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(mockEmpujar.mock.calls[0])).toContain('servicio-no-disponible');
  });

  it.each([
    ['sin completadas', () => (servidor.completadas = { cita: null, total: 0 })],
    ['si la consulta falla', () => servidor.falla.push('/citas/mias')],
  ])('%s no hay tarjeta ni conteo', async (_caso, preparar) => {
    preparar();
    await cargar();
    await waitFor(() => expect(llamadas('/citas/mias')).toHaveLength(1));

    expect(screen.queryByTestId('tarjeta-ultima-visita')).toBeNull();
    expect(screen.queryByTestId('visitas-perfil')).toBeNull();
  });

  it.each([
    ['2026-12-24T13:00:00.000Z', 'hoy'],
    ['2026-12-23T13:00:00.000Z', 'ayer'],
    ['2026-12-19T13:00:00.000Z', 'hace 5 días'],
    ['2026-12-17T13:00:00.000Z', 'hace 1 semana'],
    ['2026-09-24T13:00:00.000Z', 'hace 3 meses'],
    ['2025-10-01T13:00:00.000Z', 'hace 1 año'],
  ])('%s se cuenta como «%s»', (iso, texto) => {
    expect(haceCuanto(iso, 'America/Guayaquil', AHORA)).toBe(texto);
  });

  it('con letra grande los botones pasan arriba del nombre', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 1.3 };
    await cargar();

    const cabecera = screen.getByTestId('cabecera-perfil');
    expect(cabecera.children).toHaveLength(2);
    expect(estilo('boton-editar-perfil')).toMatchObject({ width: 44, height: 44 });
    expect(screen.getByLabelText('Editar perfil')).toBeTruthy();
  });
});

describe('D-138: favoritas y lista de espera', () => {
  it('cuenta las favoritas y enseña hasta tres portadas', async () => {
    await cargar();

    const fila = screen.getByTestId('boton-abrir-favoritas');
    expect(await within(fila).findByText('4 barberías')).toBeTruthy();
    const portadas = screen.getByTestId('portadas-boton-abrir-favoritas', {
      includeHiddenElements: true,
    });
    expect(portadas.children).toHaveLength(3);
    expect(fila.props.accessibilityLabel).toBe('Favoritas. 4 barberías');
  });

  it('sin favoritas invita a guardarlas', async () => {
    servidor.favoritas = [];
    await cargar();

    expect(await screen.findByText('Guarda las que te gusten')).toBeTruthy();
  });

  it.each([
    [[], 'Sin días en espera', null],
    [['2026-12-25', '2026-12-25'], '1 día', 'vie 25'],
    [['2026-12-26', '2026-12-25', '2026-12-26'], '2 días', 'vie 25 y sáb 26'],
    [['2026-12-25', '2026-12-26', '2026-12-28', '2026-12-29'], '4 días', 'vie 25, sáb 26 y 2 más'],
  ])('lista de espera %j', async (fechas, total, detalle) => {
    servidor.espera = fechas;
    await cargar();

    const fila = screen.getByTestId('boton-abrir-lista-espera');
    expect(await within(fila).findByText(total)).toBeTruthy();
    if (detalle) expect(within(fila).getByText(detalle)).toBeTruthy();
  });

  it('cargando enseña un esqueleto', async () => {
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Perfil />);

    expect(screen.getByTestId('esqueleto-boton-abrir-favoritas')).toBeTruthy();
    expect(screen.getByTestId('esqueleto-boton-abrir-lista-espera')).toBeTruthy();
    await liberar();
  });

  it('si fallan queda el texto de siempre, sin error', async () => {
    servidor.falla.push('/barberias', '/lista-espera/mias');
    await cargar();

    expect(await screen.findByText('Tus barberías')).toBeTruthy();
    expect(screen.getByText('Días que esperas')).toBeTruthy();
    expect(screen.queryByTestId(/^error/)).toBeNull();
  });
});

describe('D-138: Cuenta, permiso del asesor y bloque final', () => {
  it.each([
    ['concedido', 'Activados'],
    ['se-puede-pedir', 'Desactivados'],
    ['solo-ajustes', 'Desactivados'],
    ['desconocido', null],
  ])('permiso de avisos %s', async (permiso, texto) => {
    mockPermiso = permiso;
    await cargar();

    const fila = screen.getByTestId('boton-abrir-preferencias-notificaciones');
    expect(fila.props.accessibilityLabel).toBe(texto ? `Avisos, ${texto}` : 'Avisos');
  });

  it('las invitaciones salen solo si hay pendientes, en color de aviso y sin globo', async () => {
    await cargar();
    expect(screen.queryByTestId('boton-abrir-invitaciones')).toBeNull();
    await screen.unmount();

    servidor.invitaciones = 2;
    await cargar();
    expect(await screen.findByText('2 pendientes')).toHaveStyle({
      color: colores.claro.colorAviso,
    });
    expect(screen.queryByTestId('badge-invitaciones')).toBeNull();
  });

  it('Apariencia abre la hoja, aplica lo elegido y la cierra', async () => {
    await renderConConsultas(
      <ProveedorTema>
        <Perfil />
      </ProveedorTema>,
    );

    await fireEvent.press(screen.getByTestId('boton-abrir-apariencia'));
    await fireEvent.press(screen.getByTestId('tema-oscuro'));

    await waitFor(() => expect(screen.queryByTestId('tema-oscuro')).toBeNull());
    const fila = screen.getByTestId('boton-abrir-apariencia');
    expect(fila.props.accessibilityLabel).toBe('Apariencia, Oscuro');
  });

  it('el permiso del asesor dice «Activado» y el bloque final cierra la pantalla', async () => {
    await cargar();

    expect(screen.getByTestId('boton-abrir-retirar-consentimiento').props.accessibilityLabel).toBe(
      'Permiso del asesor, Activado',
    );
    expect(screen.getByTestId('boton-abrir-eliminar-cuenta')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-cerrar-sesion'));
    expect(screen.getByTestId('hoja-cerrar-sesion')).toBeTruthy();
  });
});

describe('D-138: barbero', () => {
  it('sin visitas, conteo ni consultas del cliente; con sus accesos y su latón', async () => {
    mockSegmentos = ['(barbero)', 'agenda', 'perfil'];
    mockPerfil = { ...mockPerfil, membresias: [BARBERO] };
    mockActiva = BARBERO;
    await cargar();

    expect(screen.queryByTestId('visitas-perfil')).toBeNull();
    expect(screen.queryByTestId('tarjeta-ultima-visita')).toBeNull();
    expect(screen.queryByTestId('boton-abrir-favoritas')).toBeNull();
    for (const acceso of ['mi-disponibilidad', 'mi-enlace', 'mis-trabajos', 'mis-redes']) {
      expect(screen.getByTestId(`boton-abrir-${acceso}`)).toBeTruthy();
    }
    expect(estilo('boton-abrir-cambiar-rol').borderColor).toBe(
      conAlfa(colores.claro.colorAcento, 0.45),
    );
    expect(llamadas('/citas/mias')).toHaveLength(0);
    expect(llamadas('/barberias')).toHaveLength(0);
    expect(llamadas('/lista-espera/mias')).toHaveLength(0);
  });
});

describe('D-138: sin conexión', () => {
  afterEach(() => act(() => onlineManager.setOnline(true)));

  it('se ven los datos ya cargados', async () => {
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(<Perfil />, cliente);
    await screen.findByTestId('tarjeta-ultima-visita');
    await screen.findByText('4 barberías');
    await vista.unmount();

    await act(async () => onlineManager.setOnline(false));
    await renderConConsultas(<Perfil />, cliente);

    expect(screen.getByTestId('tarjeta-ultima-visita')).toBeTruthy();
    expect(screen.getByText('12 visitas con Barlis')).toBeTruthy();
    expect(screen.getByText('4 barberías')).toBeTruthy();
    expect(screen.getByText('2 días')).toBeTruthy();
  });

  it('sin datos guardados queda el texto de siempre, sin esqueleto eterno', async () => {
    await act(async () => onlineManager.setOnline(false));
    await renderConConsultas(<Perfil />);

    expect(screen.getByText('Tus barberías')).toBeTruthy();
    expect(screen.getByText('Días que esperas')).toBeTruthy();
    expect(screen.queryAllByTestId(/^esqueleto-/)).toHaveLength(0);
    expect(screen.queryByTestId('tarjeta-ultima-visita')).toBeNull();
  });
});
