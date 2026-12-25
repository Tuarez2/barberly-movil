// T3.7 y T3.10 (App 2.0): reserva pasos 1 y 2 (RES-01, RES-02, RN-23, BUS-10, D-26). El paso 3 se prueba en
// reserva-fecha-hora.prueba.tsx (T3.8).
// Se simula fetch para usar las consultas reales de servicios y barberos de la barbería.
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { Href } from 'expo-router';
import { Dimensions, StyleSheet } from 'react-native';

import type { BarberoBarberia, ServicioBarberia } from '@/api/contrato';
import { claveBarberos, clavePerfilBarberoReserva } from '@/api/barberias';
import { rutaPaso } from '@/reserva/estado-reserva';
import { colores, ForzarModo, tipografia } from '@/tema';

import ReservaBarbero from '../app/(cliente)/barberias/[id]/reserva/barbero';
import ReservaServicio from '../app/(cliente)/barberias/[id]/reserva/servicio';
import {
  capaVisual,
  crearClienteConsultas,
  pausarRespuestas,
  renderConConsultas,
} from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
// T1: goBack del navegador padre (quita la ruta `reserva` entera, sin desmontar lo de abajo).
const mockCerrarFlujo = jest.fn();
let mockParametros: Record<string, string> = {};
let mockPuedeVolver = true;
let mockTienePadre = true;
let mockIndicePadre = 1;

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: Href }) => {
    mockReemplazar(href);
    return null;
  },
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({
    getParent: () =>
      mockTienePadre
        ? {
            canGoBack: () => true,
            getState: () => ({ index: mockIndicePadre }),
            goBack: mockCerrarFlujo,
          }
        : undefined,
  }),
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => mockPuedeVolver,
  }),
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
const CEJAS: ServicioBarberia = {
  id: '55555555-5555-4555-8555-555555555555',
  nombre: 'Cejas',
  descripcion: null,
  precio: '5.00',
  duracionMinutos: 15,
};

const LUIS: BarberoBarberia = {
  id: '33333333-3333-4333-8333-333333333333',
  nombreVisible: 'Luis',
  urlFoto: null,
  servicios: [CORTE.id, BARBA.id],
  calificacionPromedio: '4.80',
  totalResenas: 12,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};
const MARIO: BarberoBarberia = {
  id: '44444444-4444-4444-8444-444444444444',
  nombreVisible: 'Mario',
  urlFoto: null,
  servicios: [CORTE.id],
  calificacionPromedio: '0.00',
  totalResenas: 0,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function api(servicios: ServicioBarberia[] = [CORTE, BARBA, CEJAS], barberos = [LUIS, MARIO]) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) return respuesta(200, { datos: servicios });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: barberos });
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
  });
}

describe('T3.7: reserva, pasos 1 y 2', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID };
    mockPuedeVolver = true;
    mockTienePadre = true;
    mockIndicePadre = 1;
  });

  it('RES-01: el paso 1 lista los servicios activos; se elige uno y Continuar abre el paso 2 con él', async () => {
    api();
    const responder = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<ReservaServicio />);

    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    await responder();
    expect(await screen.findByText('Corte')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 4' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Elige tu servicio.' })).toBeTruthy();
    expect(screen.getByText('Barba')).toBeTruthy();
    expect(screen.getByText('Cejas')).toBeTruthy();
    expect(new URL(fetchSimulado.mock.calls[0]?.[0] ?? '').pathname).toBe(
      `/api/v1/barberias/${ID}/servicios`,
    );

    // Sin elección, Continuar está deshabilitado.
    expect(screen.getByTestId('boton-continuar').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    await fireEvent.press(screen.getByRole('radio', { name: 'Barba, $10.50, 20 min' }));
    expect(
      screen.getByRole('radio', { name: 'Barba, $10.50, 20 min' }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    });
    expect(mockEmpujar).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });
  });

  it('T8.59: si llega al paso 1 con servicio ya elegido, salta directo al paso de barbero con 3 pasos', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c1' };
    api();
    await renderConConsultas(<ReservaServicio />);

    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, consultaEstiloId: 'c1', sinPasoServicio: '1' },
    });
  });

  it('D-109: desde un perfil ofrece solo sus servicios y salta a Fecha y hora', async () => {
    mockParametros = { id: ID, barberoId: MARIO.id, barberoFijo: '1' };
    api();
    const apiNormal = fetchSimulado.getMockImplementation()!;
    fetchSimulado.mockImplementation((url, opciones) => {
      if (new URL(url).pathname === `/api/v1/barberias/${ID}/barberos/${MARIO.id}`) {
        return Promise.resolve(
          respuesta(200, {
            datos: {
              nombreVisible: MARIO.nombreVisible,
              urlFoto: null,
              barberia: { id: ID, nombre: 'Clásica Norte' },
              aceptaReservas: true,
              servicios: [{ id: CORTE.id, nombre: CORTE.nombre }],
            },
          }),
        );
      }
      return apiNormal(url, opciones);
    });
    await renderConConsultas(<ReservaServicio />);

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Corte, Corte a tijera y máquina, $25, 30 min' }),
    );
    expect(screen.queryByText('Barba')).toBeNull();
    expect(screen.queryByText('Cejas')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 3' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: MARIO.id, barberoFijo: '1' },
    });
  });

  it('D-109: una reserva normal tras otra desde el perfil no arrastra al barbero fijado', async () => {
    api();
    const cliente = crearClienteConsultas();
    // Quedan en la caché los datos de la reserva anterior hecha desde el perfil de Mario.
    cliente.setQueryData(clavePerfilBarberoReserva(ID, MARIO.id), {
      nombreVisible: MARIO.nombreVisible,
      urlFoto: null,
      barberia: { id: ID, nombre: 'Clásica Norte' },
      aceptaReservas: true,
      servicios: [{ id: CORTE.id, nombre: CORTE.nombre }],
    });
    // Los parámetros salen del mismo armado de ruta que usa el botón Reservar del detalle.
    mockParametros = rutaPaso('servicio', {
      barberiaId: ID,
      servicioId: null,
      barberoId: null,
    }).params as Record<string, string>;
    await renderConConsultas(<ReservaServicio />, cliente);

    expect(await screen.findByText('Corte')).toBeTruthy();
    expect(screen.getByText('Barba')).toBeTruthy();
    expect(screen.getByText('Cejas')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Paso 1 de 4' })).toBeTruthy();
    expect(
      fetchSimulado.mock.calls.some(([url]) => new URL(url).pathname.includes('/barberos/')),
    ).toBe(false);

    await fireEvent.press(screen.getByRole('radio', { name: 'Barba, $10.50, 20 min' }));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });

    // El paso Barbero se muestra: no redirige a Servicio y lista a los barberos.
    mockParametros = { id: ID, servicioId: BARBA.id };
    mockReemplazar.mockClear();
    await renderConConsultas(<ReservaBarbero />, cliente);
    expect(await screen.findByText('Luis')).toBeTruthy();
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('D-109: sin conexión desde un perfil avisa y no deja continuar', async () => {
    mockParametros = { id: ID, barberoId: MARIO.id, barberoFijo: '1' };
    api();
    onlineManager.setOnline(false);
    try {
      await renderConConsultas(<ReservaServicio />);

      expect(await screen.findByText(/Sin conexión/)).toBeTruthy();
      expect(screen.queryByRole('radio')).toBeNull();
      expect(screen.queryByTestId('boton-continuar')).toBeNull();
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('D-109: una ruta directa al selector regresa a Servicio si el barbero está fijado', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, barberoId: MARIO.id, barberoFijo: '1' };
    await renderConConsultas(<ReservaBarbero />);

    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID, barberoId: MARIO.id, barberoFijo: '1' },
    });
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('RES-13: al elegir otro servicio cuando volvió por aviso, la consulta del asesor se descarta', async () => {
    mockParametros = {
      id: ID,
      servicioId: CORTE.id,
      consultaEstiloId: 'c1',
      aviso: 'servicio-no-disponible',
    };
    api();
    await renderConConsultas(<ReservaServicio />);

    await fireEvent.press(await screen.findByRole('radio', { name: 'Barba, $10.50, 20 min' }));
    await fireEvent.press(screen.getByTestId('boton-continuar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: BARBA.id },
    });
  });

  it('el paso 1 sin servicios muestra el vacío', async () => {
    api([]);
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('sin-servicios')).toBeTruthy();
    expect(screen.getByText('Esta barbería aún no publica servicios.')).toBeTruthy();
  });

  it('un error de red en el paso 1 se muestra con Reintentar', async () => {
    fetchSimulado.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('error-reserva')).toBeTruthy();
    api();
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    expect(await screen.findByText('Corte')).toBeTruthy();
  });

  it('Volver del paso 1 regresa al detalle', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('RN-23: el paso 2 solo muestra los barberos que ofrecen el servicio, más Cualquiera disponible', async () => {
    mockParametros = { id: ID, servicioId: BARBA.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    const carrusel = await screen.findByTestId('carrusel-barberos');
    expect(carrusel.props.horizontal).toBe(true);
    expect(carrusel.props.scrollEnabled).toBe(false);
    expect(screen.queryByTestId('posicion-carrusel-barberos')).toBeNull();
    expect(within(carrusel).getByText('Luis')).toBeTruthy();
    expect(within(carrusel).queryByText('Mario')).toBeNull();
    expect(within(carrusel).queryByTestId('fila-cualquiera')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 4' })).toBeTruthy();
    expect(screen.getByRole('header', { name: '¿Quién te atiende?' })).toBeTruthy();
    expect(screen.getByText('Barba · 20 min')).toBeTruthy();
    expect(screen.getByTestId('fila-cualquiera')).toBeTruthy();
    const rutas = fetchSimulado.mock.calls.map(([url]) => new URL(url));
    expect(rutas.map(({ pathname }) => pathname).sort()).toEqual([
      `/api/v1/barberias/${ID}/barberos`,
      `/api/v1/barberias/${ID}/servicios`,
    ]);
    expect(
      rutas.find(({ pathname }) => pathname.endsWith('/barberos'))?.searchParams.get('servicioId'),
    ).toBe(BARBA.id);
  });

  it.each([
    { width: 360, height: 780, modo: 'oscuro', anchoTarjeta: 259, asoma: 65 },
    { width: 412, height: 917, modo: 'claro', anchoTarjeta: 302, asoma: 74 },
  ] as const)(
    'muestra una tarjeta completa y parte de la siguiente a $width dp en tema $modo',
    async ({ width, height, modo, anchoTarjeta, asoma }) => {
      const dimension = jest.spyOn(Dimensions, 'get').mockReturnValue({
        width,
        height,
        scale: 3,
        fontScale: 1,
      });
      try {
        mockParametros = { id: ID, servicioId: CORTE.id };
        const nombre = 'Luis Alejandro Montenegro Villavicencio';
        const fotos = [1, 2, 3].map((numero) => ({
          id: `00000000-0000-4000-8000-00000000000${numero}`,
          url: `https://archivos.prueba/trabajo-${numero}.jpg`,
          estilo: 'taper' as const,
        }));
        api(undefined, [
          {
            ...LUIS,
            nombreVisible: nombre,
            urlFoto: fotos[0]?.url ?? null,
            miniaturasPortafolio: fotos,
          },
          MARIO,
        ]);
        await renderConConsultas(
          <ForzarModo modo={modo}>
            <ReservaBarbero />
          </ForzarModo>,
        );

        const carrusel = await screen.findByTestId('carrusel-barberos');
        const posicion = screen.getByTestId('posicion-carrusel-barberos');
        const paso = anchoTarjeta + 12;
        const margenes = StyleSheet.flatten(carrusel.props.contentContainerStyle);
        expect(carrusel.props.snapToOffsets).toEqual([0, paso]);
        expect(margenes.paddingLeft).toBe(24);
        expect(width - margenes.paddingLeft - paso).toBe(asoma);
        expect(margenes.paddingLeft + anchoTarjeta * 2 + 12 + margenes.paddingRight - width).toBe(
          paso,
        );
        expect(posicion).toHaveTextContent('1 / 2');

        await fireEvent.scroll(carrusel, {
          nativeEvent: {
            contentOffset: { x: paso, y: 0 },
            contentSize: { width: width + paso, height: 300 },
            layoutMeasurement: { width, height: 300 },
          },
        });
        expect(posicion).toHaveTextContent('2 / 2');
        // D-141: «Cualquiera disponible» ya viene marcada.
        expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();

        const tarjeta = screen.getByTestId(`fila-barbero-${LUIS.id}`);
        const titulo = within(tarjeta).getByText(nombre);
        expect(titulo).toHaveStyle(tipografia.tituloTarjeta);
        expect(titulo.props.numberOfLines).toBeUndefined();
        expect(within(tarjeta).getByTestId('calificacion-barbero')).toHaveStyle({
          color: colores[modo].colorAcentoTexto,
        });
        const miniaturas = fotos.map((foto) =>
          StyleSheet.flatten(
            within(tarjeta).getByTestId(`miniatura-barbero-${foto.id}`).props.style,
          ),
        );
        for (const miniatura of miniaturas) {
          expect(miniatura.aspectRatio).toBe(1);
          expect(miniatura.width).toBeCloseTo((anchoTarjeta - 26 - 12) / 3);
        }
        await fireEvent.press(tarjeta);
        expect(capaVisual(tarjeta)).toHaveStyle({ borderColor: colores[modo].colorTinta });
        expect(
          within(tarjeta).getByTestId('marca-seleccion', { includeHiddenElements: true }),
        ).toBeTruthy();
        const cualquiera = screen.getByTestId('fila-cualquiera');
        expect(capaVisual(cualquiera)).toHaveStyle({ minHeight: 76 });
        expect(within(cualquiera).getByText('Cualquiera disponible')).toHaveStyle(
          tipografia.cuerpoFuerte,
        );
      } finally {
        dimension.mockRestore();
      }
    },
  );

  it('D-141: al entrar, «Cualquiera disponible» va encima de los barberos y sale marcada', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    const cualquiera = await screen.findByTestId('fila-cualquiera');
    expect(cualquiera).toBeChecked();
    const orden = screen
      .getAllByTestId(/^(fila-cualquiera|carrusel-barberos)$/)
      .map((elemento) => elemento.props.testID as string);
    expect(orden).toEqual(['fila-cualquiera', 'carrusel-barberos']);
    expect(
      within(screen.getByTestId('barra-barbero')).getByText('Cualquiera disponible'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  it.each([
    ['con un barbero ya elegido', { barberoId: MARIO.id }],
    ['al volver con «Cambiar» el barbero', { barberoId: MARIO.id, cambiar: 'barbero' }],
    ['al volver con «Cambiar» el servicio', { cambiar: 'servicio' }],
    ['con el aviso de barbero no disponible', { aviso: 'barbero-no-disponible' }],
  ])('D-141: %s, «Cualquiera» no se marca', async (_, parametros) => {
    mockParametros = { id: ID, servicioId: CORTE.id, ...parametros };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('fila-cualquiera')).not.toBeChecked();
  });

  it('D-141: al volver a cambiar de barbero con «Cualquiera» elegida, sigue marcada', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, cambiar: 'barbero' };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('fila-cualquiera')).toBeChecked();
  });

  it('D-141: «Sus trabajos» sale sobre las miniaturas, y solo si las hay', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    const foto = {
      id: '00000000-0000-4000-8000-000000000001',
      url: 'https://archivos.prueba/trabajo-1.jpg',
      estilo: 'taper' as const,
    };
    api(undefined, [{ ...LUIS, miniaturasPortafolio: [foto] }, MARIO]);
    await renderConConsultas(<ReservaBarbero />);

    const conFotos = await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    expect(within(conFotos).getByText('Sus trabajos')).toHaveStyle({
      color: colores.claro.colorTextoSecundario,
    });
    expect(
      within(screen.getByTestId(`fila-barbero-${MARIO.id}`)).queryByText('Sus trabajos'),
    ).toBeNull();
    // Tocar la tarjeta, también sobre las miniaturas, elige al barbero.
    await fireEvent.press(within(conFotos).getByTestId(`miniatura-barbero-${foto.id}`));
    expect(screen.getByTestId(`fila-barbero-${LUIS.id}`)).toBeChecked();
  });

  it('RN-23: ignora el barbero de un enlace si no ofrece el servicio', async () => {
    mockParametros = { id: ID, servicioId: BARBA.id, barberoId: MARIO.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    const luis = await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    const continuar = screen.getByRole('button', { name: 'Continuar' });
    expect(luis).not.toBeSelected();
    expect(continuar).toBeDisabled();
    await fireEvent.press(continuar);
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('D-74: mantiene el orden del asesor entre los barberos que ofrecen el servicio', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id, estilo: 'taper' };
    api(undefined, [
      { ...MARIO, id: '77777777-7777-4777-8777-777777777777', servicios: [BARBA.id] },
      { ...MARIO, cantidadTrabajosEstilo: 2 },
      { ...LUIS, cantidadTrabajosEstilo: 1 },
    ]);
    await renderConConsultas(<ReservaBarbero />);

    const carrusel = await screen.findByTestId('carrusel-barberos');
    const opciones = within(carrusel).getAllByRole('radio');
    expect(opciones.map((opcion) => opcion.props.testID)).toEqual([
      `fila-barbero-${MARIO.id}`,
      `fila-barbero-${LUIS.id}`,
    ]);
    const mario = within(carrusel).getByTestId(`fila-barbero-${MARIO.id}`);
    expect(within(mario).getByTestId(`trabajos-estilo-${MARIO.id}`)).toBeTruthy();
    const consultaBarberos = fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .find(({ pathname }) => pathname.endsWith('/barberos'));
    expect(consultaBarberos?.searchParams.get('estilo')).toBe('taper');
    expect(consultaBarberos?.searchParams.get('servicioId')).toBe(CORTE.id);
  });

  it('cambiar de servicio muestra el portafolio correcto y conserva el orden de la API', async () => {
    const trabajos = {
      corte: [
        { id: 'corte-antiguo', estilo: 'taper' as const, url: 'https://archivos.prueba/corte.jpg' },
        { id: 'corte-reciente', estilo: 'fade' as const, url: 'https://archivos.prueba/fade.jpg' },
      ],
      barba: [
        { id: 'barba', estilo: 'undercut' as const, url: 'https://archivos.prueba/barba.jpg' },
      ],
    };
    fetchSimulado.mockImplementation(async (url) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith('/servicios')) return respuesta(200, { datos: [CORTE, BARBA] });
      const miniaturasPortafolio =
        searchParams.get('servicioId') === BARBA.id ? trabajos.barba : trabajos.corte;
      return respuesta(200, { datos: [{ ...LUIS, miniaturasPortafolio }] });
    });
    const cliente = crearClienteConsultas();
    mockParametros = { id: ID, servicioId: CORTE.id };
    const { rerender } = await renderConConsultas(<ReservaBarbero />, cliente);

    const portafolio = await screen.findByTestId(`miniaturas-barbero-${LUIS.id}`);
    expect(
      portafolio.children.map((hijo) => (typeof hijo === 'string' ? hijo : hijo.props.testID)),
    ).toEqual(['miniatura-barbero-corte-antiguo', 'miniatura-barbero-corte-reciente']);

    const responder = pausarRespuestas(fetchSimulado);
    mockParametros = { id: ID, servicioId: BARBA.id };
    await rerender(
      <QueryClientProvider client={cliente}>
        <ReservaBarbero />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('esqueleto-reserva')).toBeTruthy();
    expect(screen.queryByTestId('miniatura-barbero-corte-antiguo')).toBeNull();

    await responder();
    expect(await screen.findByTestId('miniatura-barbero-barba')).toBeTruthy();
    expect(cliente.getQueryData(claveBarberos(ID, undefined, CORTE.id))).toEqual([
      expect.objectContaining({ miniaturasPortafolio: trabajos.corte }),
    ]);
    expect(cliente.getQueryData(claveBarberos(ID, undefined, BARBA.id))).toEqual([
      expect.objectContaining({ miniaturasPortafolio: trabajos.barba }),
    ]);
  });

  it('RN-23 y T10.5: con Corte aparecen los dos barberos con su promedio o Nuevo', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    const filaLuis = await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    expect(within(filaLuis).getByText('Luis')).toBeTruthy();
    expect(within(filaLuis).getByTestId('calificacion-barbero')).toHaveTextContent('★ 4.8 (12)');
    expect(filaLuis.props.accessibilityLabel).toBe('Luis, ★ 4.8 (12)');

    const filaMario = screen.getByTestId(`fila-barbero-${MARIO.id}`);
    expect(within(filaMario).getByText('Mario')).toBeTruthy();
    expect(within(filaMario).getByTestId('calificacion-barbero')).toHaveTextContent('Nuevo');
    expect(filaMario.props.accessibilityLabel).toBe('Mario, Nuevo');
  });

  it.each([
    [0, 'Nuevo'],
    [1, '1 reseña'],
    [2, '2 reseñas'],
    [3, '★ 4.8 (3)'],
  ])('D-123: en el carrusel un barbero con %i reseñas dice «%s»', async (total, texto) => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    const respuestaOriginal = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation(async (url, opciones) => {
      if (new URL(url).pathname === `/api/v1/barberias/${ID}/barberos`) {
        return respuesta(200, {
          datos: [{ ...LUIS, calificacionPromedio: total ? '4.80' : '0.00', totalResenas: total }],
        });
      }
      return respuestaOriginal!(url, opciones);
    });
    await renderConConsultas(<ReservaBarbero />);

    const fila = await screen.findByTestId(`fila-barbero-${LUIS.id}`);
    expect(within(fila).getByTestId('calificacion-barbero')).toHaveTextContent(texto);
  });

  it('RES-02: se elige un barbero y Continuar abre el paso 3 con servicio y barbero', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Mario');

    await fireEvent.press(screen.getByTestId(`fila-barbero-${MARIO.id}`));
    expect(within(screen.getByTestId('barra-barbero')).getByText('Mario')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id, barberoId: MARIO.id },
    });
  });

  it('RES-02: Cualquiera disponible abre el paso 3 sin barberoId', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    await fireEvent.press(
      await screen.findByRole('radio', {
        name: 'Cualquiera disponible, Te asignamos uno al confirmar.',
      }),
    );
    await fireEvent.press(screen.getByTestId('boton-continuar'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: { id: ID, servicioId: CORTE.id },
    });
  });

  it('RN-23: si ningún barbero ofrece el servicio, no hay Cualquiera y se puede elegir otro', async () => {
    mockParametros = { id: ID, servicioId: CEJAS.id };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('sin-barberos')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro servicio' }));
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('un servicio que ya no está activo pide elegir otro', async () => {
    mockParametros = { id: ID, servicioId: '99999999-9999-4999-8999-999999999999' };
    api();
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('servicio-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('fila-cualquiera')).toBeNull();
  });

  it('NO_ENCONTRADO en el paso 2 avisa que la barbería no está disponible', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    fetchSimulado.mockImplementation(async () =>
      respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } }),
    );
    await renderConConsultas(<ReservaBarbero />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
  });

  it('Volver sin historial (enlace directo) reemplaza por el detalle de la barbería', async () => {
    mockPuedeVolver = false;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('DATOS_INVALIDOS (id mal formado) se muestra como no disponible, sin Reintentar', async () => {
    mockParametros = { id: 'no-es-un-uuid' };
    fetchSimulado.mockImplementation(async () =>
      respuesta(400, { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Inválido' } }),
    );
    await renderConConsultas(<ReservaServicio />);

    expect(await screen.findByTestId('barberia-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar')).toBeNull();
  });
});

describe('E4D.G T1: Cerrar (X) sale de toda la reserva', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    mockParametros = { id: ID };
    mockPuedeVolver = true;
    mockTienePadre = true;
    mockIndicePadre = 1;
  });

  it('sin haber elegido nada cierra directo, sin pedir confirmación', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(screen.queryByTestId('boton-confirmar-salir')).toBeNull();
    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
    // Sale del flujo entero (navegador padre), no retrocede un paso.
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('con un servicio elegido pide confirmar; "Seguir reservando" no cierra y "Salir" sí', async () => {
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');
    await fireEvent.press(screen.getByRole('radio', { name: 'Barba, $10.50, 20 min' }));

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    expect(await screen.findByText('Perderás lo que elegiste hasta ahora.')).toBeTruthy();
    expect(mockCerrarFlujo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-seguir-reservando'));
    expect(mockCerrarFlujo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));
    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
  });

  it('en el paso 2 con el servicio ya elegido también pide confirmación', async () => {
    mockParametros = { id: ID, servicioId: CORTE.id };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Luis');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));

    expect(mockCerrarFlujo).toHaveBeenCalledTimes(1);
  });

  it('sin navegador padre (enlace directo) vuelve al detalle de la barbería', async () => {
    mockTienePadre = false;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(mockCerrarFlujo).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('padre sin pantalla debajo (abierta desde una notificación): no sube de navegador y vuelve al detalle', async () => {
    mockIndicePadre = 0;
    api();
    await renderConConsultas(<ReservaServicio />);
    await screen.findByText('Corte');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));

    expect(mockCerrarFlujo).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: ID },
    });
  });

  it('sin navegador padre al reprogramar vuelve al detalle de la cita', async () => {
    mockTienePadre = false;
    const CITA = '99999999-9999-4999-8999-999999999999';
    mockParametros = { id: ID, servicioId: CORTE.id, reprogramarCitaId: CITA };
    api();
    await renderConConsultas(<ReservaBarbero />);
    await screen.findByText('Luis');

    await fireEvent.press(screen.getByTestId('boton-cerrar-reserva'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-salir'));

    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/citas/[id]',
      params: { id: CITA },
    });
  });
});
