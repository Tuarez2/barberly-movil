// T2.12 y T2.16 (App 2.0): Explorar del cliente (BUS-01, BUS-02, BUS-03, HU-BUS-01, HU-BUS-03, D-26).
// Se simula fetch para comprobar la consulta real que llega a GET /barberias.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { reiniciarFiltros } from '../src/explorar/filtros';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();

const PERFIL: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: PERFIL }),
}));

function barberia(numero: number, cambios: Partial<BarberiaListada> = {}): BarberiaListada {
  return {
    id: `b${numero}`,
    nombre: `Barbería ${String(numero).padStart(2, '0')}`,
    direccion: `Av. Principal ${numero}`,
    urlPortada: null,
    abierta: false,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '0.00',
    totalResenas: 0,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '8.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

const CLASICA = barberia(1, { nombre: 'Clásica Norte', abierta: true });
const SUR = barberia(2, { nombre: 'Barber Sur', urlPortada: 'https://archivos.prueba/sur.jpg' });

function exito(datos: BarberiaListada[], pagina: number, total: number) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve({ datos, meta: { pagina, limite: 10, total } }),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

// Responde según la consulta, como haría la API (búsqueda sin tildes ni mayúsculas, BUS-02).
function api(barberias: BarberiaListada[]) {
  fetchSimulado.mockImplementation(async (url) => {
    // T8.20: Explorar también pide la próxima cita; aquí el cliente no tiene ninguna.
    if (url.includes('/citas/mias')) return exito([], 1, 0);
    const parametros = new URL(url).searchParams;
    const q = parametros.get('q');
    const pagina = Number(parametros.get('pagina'));
    const normalizar = (texto: string) =>
      texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const filtradas = barberias.filter(
      (b) =>
        (!q || normalizar(b.nombre).includes(normalizar(q))) &&
        (parametros.get('abierta') !== 'true' || b.abierta),
    );
    return exito(filtradas.slice((pagina - 1) * 10, pagina * 10), pagina, filtradas.length);
  });
}

function consultas(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}

// Hace fallar una vez la próxima consulta de barberías (la de citas no cuenta) y sigue con la respuesta previa.
function fallarUnaVez() {
  const previa = fetchSimulado.getMockImplementation();
  let hecho = false;
  fetchSimulado.mockImplementation(async (url, init) => {
    if (!hecho && url.includes('/barberias?')) {
      hecho = true;
      throw new TypeError('Network request failed');
    }
    return previa ? previa(url, init) : exito([], 1, 0);
  });
}

describe('T2.12: Explorar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    reiniciarFiltros();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('BUS-01: muestra esqueletos y luego nombre, dirección, portada y estado de cada barbería', async () => {
    api([CLASICA, SUR]);
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Explorar />);

    expect(screen.getByTestId('esqueleto-barberias')).toBeTruthy();
    await responder();
    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-barberias')).toBeNull();
    expect(screen.getAllByText('Nueva · desde $8')).toHaveLength(2);
    expect(screen.getByText('Abierta')).toBeTruthy();
    expect(screen.getByText('Cerrada')).toBeTruthy();
    expect(screen.getAllByTestId('portada-vacia')).toHaveLength(1);
    expect(screen.getAllByTestId('portada-barberia')).toHaveLength(1);

    const [primera] = consultas();
    expect(fetchSimulado.mock.calls.some(([url]) => /\/barberias\?/.test(url))).toBe(true);
    expect(primera?.get('pagina')).toBe('1');
    expect(primera?.get('limite')).toBe('10');
    expect(primera?.has('q')).toBe(false);
  });

  it('HU-BUS-03: busca con q 300 ms después de la última tecla, sin tildes ni mayúsculas', async () => {
    api([CLASICA, SUR]);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barber Sur');

    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'c');
    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'CL');
    await fireEvent.changeText(screen.getByTestId('campo-buscar'), ' CLÁS ');

    await waitFor(() => expect(consultas().some((c) => c.has('q'))).toBe(true));
    const conBusqueda = consultas().filter((c) => c.has('q'));
    expect(conBusqueda).toHaveLength(1);
    expect(conBusqueda[0]?.get('q')).toBe('CLÁS');
    // Se espera el estado final (la lista ya con el resultado), no solo que Sur desaparezca: mientras
    // carga la búsqueda tampoco hay tarjetas y la comprobación pasaba antes de tiempo.
    await waitFor(() => {
      expect(screen.getByText('Clásica Norte')).toBeTruthy();
      expect(screen.queryByText('Barber Sur')).toBeNull();
    });
  });

  it('BUS-03: el acceso rápido y la hoja de filtros filtran por abierta ahora y por servicio', async () => {
    api([CLASICA, SUR]);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barber Sur');

    await fireEvent.press(screen.getByTestId('chip-abierta'));
    await waitFor(() => expect(consultas().at(-1)?.get('abierta')).toBe('true'));
    await waitFor(() => expect(screen.queryByText('Barber Sur')).toBeNull());
    expect(screen.getByTestId('chip-abierta').props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByTestId('boton-filtros'));
    await fireEvent.press(screen.getByTestId('filtro-servicio-Corte'));
    await waitFor(() => expect(consultas().at(-1)?.get('servicio')).toBe('Corte'));
    expect(consultas().at(-1)?.get('abierta')).toBe('true');

    await fireEvent.press(screen.getByTestId('filtro-servicio-Corte'));
    await waitFor(() => expect(consultas().at(-1)?.has('servicio')).toBe(false));
  });

  it('HU-BUS-03: sin coincidencias muestra el estado sin resultados y permite quitar filtros', async () => {
    api([CLASICA, SUR]);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barber Sur');

    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'zzz');

    expect(await screen.findByTestId('sin-resultados')).toBeTruthy();
    // T8.3: el estado vacío vive fuera del carrusel horizontal, a ancho completo y con icono pequeño.
    expect(screen.queryByTestId('lista-barberias')).toBeNull();
    expect(screen.getByTestId('sin-resultados').props.style).toMatchObject({ width: '100%' });
    const estiloIcono = screen.getByTestId('icono-sin-resultados').props.style;
    expect(Array.isArray(estiloIcono) ? estiloIcono[0] : estiloIcono).toMatchObject({
      width: 56,
      height: 56,
    });
    expect(screen.getByText(/Ninguna barbería ni servicio coincide con «zzz»/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-quitar-filtros'));

    expect(await screen.findByText('Barber Sur')).toBeTruthy();
    expect(screen.getByTestId('campo-buscar').props.value).toBe('');
  });

  it('sin barberías y sin filtros no ofrece quitar filtros', async () => {
    api([]);
    await renderConConsultas(<Explorar />);

    expect(await screen.findByTestId('sin-resultados')).toBeTruthy();
    expect(screen.getByText('Aún no hay barberías para reservar. Vuelve pronto.')).toBeTruthy();
    expect(screen.queryByTestId('boton-quitar-filtros')).toBeNull();
  });

  it('sin conexión y sin datos muestra la banda y el vacío corto sin pantalla de error (D-73)', async () => {
    fallarUnaVez();
    await renderConConsultas(<Explorar />);

    expect(await screen.findByTestId('banda-sin-conexion')).toBeTruthy();
    expect(await screen.findByTestId('explorar-sin-conexion')).toHaveTextContent(
      'Las barberías aparecerán cuando vuelva la conexión',
    );
    expect(screen.queryByTestId('error-explorar')).toBeNull();
  });

  it('un error del servidor muestra el mensaje y Reintentar vuelve a pedir la lista', async () => {
    let fallo = false;
    fetchSimulado.mockImplementation(async (url) => {
      if (url.includes('/citas/mias')) return exito([], 1, 0);
      if (!fallo) {
        fallo = true;
        return {
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: { codigo: 'INTERNO', mensaje: '' } }),
        } as unknown as Response;
      }
      return exito([CLASICA], 1, 1);
    });
    await renderConConsultas(<Explorar />);

    expect(await screen.findByTestId('error-explorar')).toBeTruthy();
    expect(screen.getByText('Algo salió mal de nuestro lado. Intenta de nuevo.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reintentar'));

    expect(await screen.findByText('Clásica Norte')).toBeTruthy();
    expect(screen.queryByTestId('error-explorar')).toBeNull();
    expect(consultas()).toHaveLength(2);
  });

  it('HU-BUS-01: con 12 barberías pide la página 2 al llegar al final y no pide una tercera', async () => {
    const doce = Array.from({ length: 12 }, (_, indice) => barberia(indice + 1));
    api(doce);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barbería 01');

    await fireEvent(screen.getByTestId('lista-barberias'), 'onEndReached');

    // FlatList virtualiza: en Jest solo pinta las 10 primeras filas, así que se mira la consulta.
    await waitFor(() => expect(consultas().map((c) => c.get('pagina'))).toEqual(['1', '2']));
    await waitFor(() => expect(screen.queryByTestId('esqueleto-mas-barberias')).toBeNull());

    await fireEvent(screen.getByTestId('lista-barberias'), 'onEndReached');
    expect(consultas()).toHaveLength(2);
  });

  it('si falla la página siguiente, conserva la lista y permite reintentar', async () => {
    const doce = Array.from({ length: 12 }, (_, indice) => barberia(indice + 1));
    api(doce);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barbería 01');

    fallarUnaVez();
    await fireEvent(screen.getByTestId('lista-barberias'), 'onEndReached');

    expect(await screen.findByTestId('error-mas')).toBeTruthy();
    expect(screen.getByText('Barbería 01')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reintentar-mas'));
    await waitFor(() => expect(screen.queryByTestId('error-mas')).toBeNull());
    expect(consultas().map((c) => c.get('pagina'))).toEqual(['1', '2', '2']);
    expect(screen.getByText('Barbería 01')).toBeTruthy();
  });

  it('si falla el refresco por red, conserva la lista y muestra la banda sin conexión', async () => {
    api([CLASICA]);
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    fallarUnaVez();
    const desplazable = screen.getByTestId('explorar');
    await act(() => desplazable.props.refreshControl.props.onRefresh());

    expect(await screen.findByTestId('banda-sin-conexion')).toBeTruthy();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
  });

  it('tocar una tarjeta abre el detalle de la barbería', async () => {
    api([CLASICA]);
    await renderConConsultas(<Explorar />);

    await fireEvent.press(await screen.findByTestId('tarjeta-barberia-b1'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: 'b1' },
    });
  });

  it('muestra el saludo y anuncia la tarjeta completa', async () => {
    api([CLASICA]);
    await renderConConsultas(<Explorar />);

    expect(
      await screen.findByRole('button', {
        name: 'Clásica Norte, Abierta, Nueva, desde $8, Av. Principal 1',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Hola, Ana')).toBeTruthy();
  });
});
