// T10.149 (E4D.AF, BUS-09, NOT-04, D-52, D-58, D-114):
// Favoritas Premium, Ver todas con portadaRecta, Lista de espera Premium y rutaFechaHora.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import type { BarberiaListada, InscripcionEspera } from '@/api/contrato';
import { destinoDeAviso } from '@/notificaciones/push';
import { rutaFechaHora } from '@/reserva/ruta-fecha-hora';
import { colores, ForzarModo, radios } from '@/tema';
import { textos } from '@/textos';

import VerTodasBarberias from '../app/(cliente)/barberias/index';
import BarberiasFavoritas from '../app/(cliente)/perfil/favoritas';
import MiListaEspera from '../app/(cliente)/perfil/lista-espera';
import { capaVisual, renderConConsultas } from './utilidades';

const BARBERIA_1 = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const BARBERIA_2 = '8c1d2f0f-3d5e-4f9b-8a2c-4b6e7d8f9a01';
const SERVICIO_1 = '11111111-1111-4111-8111-111111111111';
const BARBERO_1 = '33333333-3333-4333-8333-333333333333';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockResetNavegador = jest.fn();
let mockEstadoNavegador: unknown = undefined;
// Todos, como en la app: al volver a la pantalla se ejecutan todos sus efectos de enfoque.
const mockEnfoques = new Set<() => void>();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useNavigation: () => ({
    getState: () => mockEstadoNavegador,
    reset: mockResetNavegador,
  }),
  useFocusEffect: (cb: () => void) => {
    mockEnfoques.add(cb);
  },
}));

jest.mock('@/sesion/proveedor-sesion', () => ({ useSesion: () => ({ invitado: false }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function barberia(
  id: string,
  nombre: string,
  cambios: Partial<BarberiaListada> = {},
): BarberiaListada {
  return {
    id,
    nombre,
    direccion: 'Av. Amazonas 123',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '4.80',
    totalResenas: 12,
    esFavorita: true,
    distanciaKm: 1.2,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '12.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

function inscripcion(parcial: Partial<InscripcionEspera> = {}): InscripcionEspera {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    fecha: '2026-12-24',
    barberia: { id: BARBERIA_1, nombre: 'Barbería Central' },
    servicio: { id: SERVICIO_1, nombre: 'Fade clásico' },
    barbero: { id: BARBERO_1, nombreVisible: 'Kevin C.' },
    creadoEn: '2026-12-01T15:00:00.000Z',
    ...parcial,
  };
}

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function crearPromesaControlada<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

function aplanarEstilos(estilo: unknown): Record<string, unknown> {
  return (StyleSheet.flatten(estilo as never) ?? {}) as Record<string, unknown>;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let spyAnunciar: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  mockEstadoNavegador = undefined;
  mockEnfoques.clear();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  spyAnunciar = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  spyAnunciar.mockRestore();
});

describe('T10.149: rutaFechaHora y equivalencia con destinoDeAviso', () => {
  it('incluye barberoId solo si existe y coincide exactamente con destinoDeAviso', () => {
    const conBarbero = rutaFechaHora({
      barberiaId: BARBERIA_1,
      servicioId: SERVICIO_1,
      fecha: '2026-12-24',
      barberoId: BARBERO_1,
    });
    expect(conBarbero).toEqual({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: BARBERIA_1,
        servicioId: SERVICIO_1,
        fecha: '2026-12-24',
        barberoId: BARBERO_1,
      },
    });
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_1,
          servicioId: SERVICIO_1,
          fecha: '2026-12-24',
          barberoId: BARBERO_1,
        },
        false,
      ),
    ).toEqual(conBarbero);

    const sinBarbero = rutaFechaHora({
      barberiaId: BARBERIA_1,
      servicioId: SERVICIO_1,
      fecha: '2026-12-24',
      barberoId: null,
    }) as { pathname: string; params: Record<string, unknown> };
    expect(sinBarbero).toEqual({
      pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
      params: {
        id: BARBERIA_1,
        servicioId: SERVICIO_1,
        fecha: '2026-12-24',
      },
    });
    expect('barberoId' in sinBarbero.params).toBe(false);
    expect(
      destinoDeAviso(
        {
          tipo: 'HORARIO_LIBERADO',
          barberiaId: BARBERIA_1,
          servicioId: SERVICIO_1,
          fecha: '2026-12-24',
        },
        false,
      ),
    ).toEqual(sinBarbero);

    const tocaVolver = rutaFechaHora({
      barberiaId: BARBERIA_1,
      servicioId: SERVICIO_1,
      barberoId: BARBERO_1,
    }) as { pathname: string; params: Record<string, unknown> };
    expect('fecha' in tocaVolver.params).toBe(false);
    expect(
      destinoDeAviso(
        {
          tipo: 'TOCA_VOLVER',
          barberiaId: BARBERIA_1,
          servicioId: SERVICIO_1,
          barberoId: BARBERO_1,
        },
        false,
      ),
    ).toEqual(tocaVolver);
  });
});

describe('T10.149: Favoritas Premium', () => {
  it('usa EncabezadoPantalla sin rojo, portadaRecta en carga y tarjetas, y mantiene un solo error a la vez', async () => {
    const primeraCarga = crearPromesaControlada<Response>();
    fetchSimulado.mockReturnValueOnce(primeraCarga.promesa);

    await renderConConsultas(<BarberiasFavoritas />);

    // 1. Carga inicial con esqueletos portadaRecta (radioTicket) y sin errores.
    expect(screen.getByTestId('boton-volver')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Tus favoritas.' })).toBeTruthy();
    const esqueletos = screen.getAllByTestId('esqueleto-tarjeta-barberia');
    expect(esqueletos.length).toBeGreaterThan(0);
    expect(aplanarEstilos(esqueletos[0]!.props.style).borderRadius).toBe(radios.radioTicket);
    expect(screen.queryByTestId('error-favoritas')).toBeNull();
    expect(screen.queryByTestId('error-refresco')).toBeNull();
    expect(screen.queryByTestId('error-mas')).toBeNull();

    // 2. Error inicial: solo error-favoritas (ni error-refresco ni error-mas).
    await act(async () => {
      primeraCarga.rechazar(new TypeError('Network request failed'));
    });
    expect(await screen.findByTestId('error-favoritas')).toBeTruthy();
    expect(screen.queryByTestId('error-refresco')).toBeNull();
    expect(screen.queryByTestId('error-mas')).toBeNull();

    // 3. Reintentar carga página 1 con total 2 (hay página 2).
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [barberia(BARBERIA_1, 'Fades del Malecón')],
        meta: { pagina: 1, limite: 1, total: 2 },
      }),
    );
    await fireEvent.press(screen.getByTestId('boton-reintentar'));
    const tarjeta = await screen.findByTestId(`tarjeta-barberia-${BARBERIA_1}`);
    expect(aplanarEstilos(capaVisual(tarjeta).props.style).borderRadius).toBe(radios.radioTicket);
    expect(screen.queryByTestId('error-favoritas')).toBeNull();

    // 4. Error de refresco con datos visibles: solo error-refresco y conserva la tarjeta.
    fetchSimulado.mockResolvedValueOnce(
      respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'x' } }),
    );
    await act(async () => {
      const lista = screen.getByTestId('lista-favoritas');
      lista.props.refreshControl.props.onRefresh();
    });
    expect(await screen.findByTestId('error-refresco')).toBeTruthy();
    expect(screen.getByTestId(`tarjeta-barberia-${BARBERIA_1}`)).toBeTruthy();
    expect(screen.queryByTestId('error-favoritas')).toBeNull();
    expect(screen.queryByTestId('error-mas')).toBeNull();

    // 5. Falla al cargar página 2: solo error-mas; bajar otra vez no reintenta solo.
    fetchSimulado.mockResolvedValueOnce(
      respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'x' } }),
    );
    await fireEvent(screen.getByTestId('lista-favoritas'), 'endReached');
    expect(await screen.findByTestId('error-mas')).toBeTruthy();
    expect(screen.queryByTestId('error-favoritas')).toBeNull();
    expect(screen.queryByTestId('error-refresco')).toBeNull();

    const llamadasAntesDeBajar = fetchSimulado.mock.calls.length;
    await fireEvent(screen.getByTestId('lista-favoritas'), 'endReached');
    expect(fetchSimulado.mock.calls.length).toBe(llamadasAntesDeBajar);

    // 6. Reintentar página 2: muestra esqueleto portadaRecta mientras carga y luego añade la 2.a tarjeta.
    const segundaPagina = crearPromesaControlada<Response>();
    fetchSimulado.mockReturnValueOnce(segundaPagina.promesa);
    await fireEvent.press(screen.getByTestId('boton-reintentar-mas'));
    const esqueletoPie = await screen.findByTestId('esqueleto-tarjeta-barberia');
    expect(aplanarEstilos(esqueletoPie.props.style).borderRadius).toBe(radios.radioTicket);
    expect(screen.queryByTestId('error-mas')).toBeNull();

    await act(async () => {
      segundaPagina.resolver(
        respuesta(200, {
          datos: [barberia(BARBERIA_2, 'Barbería Central')],
          meta: { pagina: 2, limite: 1, total: 2 },
        }),
      );
    });
    expect(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_2}`)).toBeTruthy();
  });

  it('corazón con error muestra aviso-favorita; vacío evita doble toque en «Explorar barberías»', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      if (url.includes('/favorito')) {
        return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } });
      }
      return respuesta(200, {
        datos: [barberia(BARBERIA_1, 'Fades del Malecón')],
        meta: { pagina: 1, limite: 10, total: 1 },
      });
    });

    const primera = await renderConConsultas(<BarberiasFavoritas />);
    await fireEvent.press(await screen.findByLabelText('Quitar de favoritas'));
    expect(await screen.findByTestId('aviso-favorita')).toBeTruthy();
    await primera.unmount();

    fetchSimulado.mockResolvedValue(
      respuesta(200, { datos: [], meta: { pagina: 1, limite: 10, total: 0 } }),
    );
    await renderConConsultas(<BarberiasFavoritas />);
    const botonExplorar = await screen.findByTestId('boton-explorar');
    await fireEvent.press(botonExplorar);
    await fireEvent.press(botonExplorar);
    expect(mockReemplazar).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
  });
});

describe('T10.149: Ver todas (barberias/index.tsx) solo aplica portadaRecta', () => {
  it('esqueletos iniciales, tarjetas y esqueleto de cargar más usan portadaRecta conservando encabezado', async () => {
    const cargaInicial = crearPromesaControlada<Response>();
    fetchSimulado.mockReturnValueOnce(cargaInicial.promesa);

    await renderConConsultas(<VerTodasBarberias />);
    expect(screen.getByTestId('boton-atras')).toBeTruthy();
    const esqueletosIniciales = screen.getAllByTestId('esqueleto-tarjeta-barberia');
    expect(aplanarEstilos(esqueletosIniciales[0]!.props.style).borderRadius).toBe(
      radios.radioTicket,
    );

    await act(async () => {
      cargaInicial.resolver(
        respuesta(200, {
          datos: [barberia(BARBERIA_1, 'Fades del Malecón')],
          meta: { pagina: 1, limite: 1, total: 2 },
        }),
      );
    });
    const tarjeta = await screen.findByTestId(`tarjeta-barberia-${BARBERIA_1}`);
    expect(aplanarEstilos(capaVisual(tarjeta).props.style).borderRadius).toBe(radios.radioTicket);

    const cargaMas = crearPromesaControlada<Response>();
    fetchSimulado.mockReturnValueOnce(cargaMas.promesa);
    await fireEvent(screen.getByTestId('todas-barberias'), 'endReached');
    const esqueletoMas = await screen.findByTestId('esqueleto-tarjeta-barberia');
    expect(aplanarEstilos(esqueletoMas.props.style).borderRadius).toBe(radios.radioTicket);

    await act(async () => {
      cargaMas.resolver(
        respuesta(200, {
          datos: [barberia(BARBERIA_2, 'Barbería Central')],
          meta: { pagina: 2, limite: 1, total: 2 },
        }),
      );
    });
  });
});

describe('T10.149: Lista de espera Premium', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date('2026-12-20T02:00:00.000Z'), // 2026-12-19 21:00 en America/Guayaquil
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

  afterEach(() => {
    jest.useRealTimers();
  });

  it('muestra fecha exacta sin desfase en America/Guayaquil, año cuando es otro, separador oculto y accesibilidad separada', async () => {
    const spyIntl = jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/Guayaquil',
    } as Intl.ResolvedDateTimeFormatOptions);
    const actual = inscripcion({
      id: '11111111-1111-4111-8111-1111111111a1',
      fecha: '2026-12-24',
    });
    const otroAnio = inscripcion({
      id: '22222222-2222-4222-8222-2222222222b2',
      fecha: '2027-01-05',
      barberia: { id: BARBERIA_2, nombre: 'Fades del Malecón' },
      servicio: { id: SERVICIO_1, nombre: 'Corte y barba' },
      barbero: null,
    });
    fetchSimulado.mockResolvedValue(respuesta(200, { datos: [actual, otroAnio] }));

    try {
      await renderConConsultas(<MiListaEspera />);
      expect(await screen.findByTestId(`inscripcion-${actual.id}`)).toBeTruthy();
      expect(screen.getByRole('header', { name: 'Tu lista de espera.' })).toBeTruthy();

      // Fecha 2026-12-24 es jueves 24 dic (nunca día 23).
      const bloqueFecha1 = screen.getByTestId(`inscripcion-fecha-${actual.id}`);
      expect(aplanarEstilos(bloqueFecha1.props.style)).toMatchObject({ minWidth: 56 });
      expect(aplanarEstilos(bloqueFecha1.props.style).width).toBeUndefined();
      expect(screen.getByText('JUE')).toBeTruthy();
      expect(screen.getByText('24')).toBeTruthy();
      expect(screen.getByText('dic')).toBeTruthy();
      expect(screen.queryByText('2026')).toBeNull();

      // Fecha 2027-01-05 es de otro año: muestra 2027.
      expect(screen.getByText('MAR')).toBeTruthy();
      expect(screen.getByText('5')).toBeTruthy();
      expect(screen.getByText('ene')).toBeTruthy();
      expect(screen.getByText('2027')).toBeTruthy();
      expect(screen.getByText('con Kevin C.')).toBeTruthy();
      expect(screen.getByText('con cualquiera disponible')).toBeTruthy();

      // Separador vertical punteado oculto al lector.
      const separador = screen.getByTestId(`inscripcion-separador-${actual.id}`, {
        includeHiddenElements: true,
      });
      expect(separador.props['aria-hidden']).toBe(true);
      expect(separador.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(aplanarEstilos(separador.props.style)).toMatchObject({ width: 1, overflow: 'hidden' });

      // Bloque informativo accessible separado de los botones con barbería y fecha.
      const info = screen.getByTestId(`inscripcion-info-${actual.id}`);
      expect(info.props.accessible).toBe(true);
      expect(info.props.accessibilityLabel).toContain('Barbería Central');
      expect(info.props.accessibilityLabel).toContain('24 de diciembre');

      const botonSalir = screen.getByTestId(`boton-salir-${actual.id}`);
      const botonHorarios = screen.getByTestId(`boton-ver-horarios-${actual.id}`);
      expect(botonSalir.props.accessibilityLabel).toContain('Barbería Central');
      expect(botonSalir.props.accessibilityLabel).toContain('24 de diciembre');
      expect(botonHorarios.props.accessibilityLabel).toContain('Barbería Central');
      expect(botonHorarios.props.accessibilityLabel).toContain('24 de diciembre');
      expect(aplanarEstilos(botonSalir.props.style).minHeight).toBe(50);
      expect(aplanarEstilos(botonHorarios.props.style).minHeight).toBe(50);
    } finally {
      spyIntl.mockRestore();
    }
  });

  it('freno de doble toque en «Ver horarios» (se libera al re-enfocar) y bloqueo de ambos botones mientras confirma salir', async () => {
    const item = inscripcion();
    const borrado = crearPromesaControlada<Response>();
    fetchSimulado.mockImplementation(async (_url, init) => {
      if (init.method === 'DELETE') return borrado.promesa;
      return respuesta(200, { datos: [item] });
    });

    await renderConConsultas(<MiListaEspera />);
    const botonHorarios = await screen.findByTestId(`boton-ver-horarios-${item.id}`);

    // Doble toque en Ver horarios -> una sola llamada a push.
    await fireEvent.press(botonHorarios);
    await fireEvent.press(botonHorarios);
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith(
      rutaFechaHora({
        barberiaId: item.barberia.id,
        servicioId: item.servicio.id,
        fecha: item.fecha,
        barberoId: item.barbero?.id,
      }),
    );

    // Al volver a enfocar la pantalla se libera el freno.
    await act(async () => {
      mockEnfoques.forEach((enfocar) => enfocar());
    });
    await fireEvent.press(botonHorarios);
    expect(mockEmpujar).toHaveBeenCalledTimes(2);

    // Abrir hoja de salir y confirmar: mientras está en curso ambos botones quedan deshabilitados.
    await fireEvent.press(screen.getByTestId(`boton-salir-${item.id}`));
    await fireEvent.press(screen.getByTestId('hoja-salir-lista-espera-confirmar'));
    await waitFor(() =>
      expect(
        screen.getByTestId(`boton-ver-horarios-${item.id}`).props.accessibilityState.disabled,
      ).toBe(true),
    );
    expect(screen.getByTestId(`boton-salir-${item.id}`).props.accessibilityState.disabled).toBe(
      true,
    );

    // Al resolver: primero se cierra la hoja y luego se anuncia con useAvisoBreve.
    await act(async () => {
      borrado.resolver(respuesta(204));
    });
    await waitFor(() => expect(screen.queryByTestId('hoja-salir-lista-espera')).toBeNull());
    expect(spyAnunciar).toHaveBeenCalledWith(textos.listaEspera.salio(item.barberia.nombre));
  });

  it('vacío muestra «Explorar barberías» con freno de doble toque y soporta 360 con letra 1,3 en claro y oscuro', async () => {
    const spyDim = jest.spyOn(Dimensions, 'get').mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1.3,
    });
    fetchSimulado.mockResolvedValue(respuesta(200, { datos: [] }));

    try {
      const vistaVacio = await renderConConsultas(<MiListaEspera />);
      const botonExplorar = await screen.findByTestId('boton-explorar');
      await fireEvent.press(botonExplorar);
      await fireEvent.press(botonExplorar);
      expect(mockReemplazar).toHaveBeenCalledTimes(1);
      await vistaVacio.unmount();

      fetchSimulado.mockResolvedValue(respuesta(200, { datos: [inscripcion()] }));
      const claro = await renderConConsultas(
        <ForzarModo modo="claro">
          <MiListaEspera />
        </ForzarModo>,
      );
      const tarjetaClaro = await screen.findByTestId(
        'inscripcion-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      );
      expect(aplanarEstilos(tarjetaClaro.props.style)).toMatchObject({
        backgroundColor: colores.claro.colorSuperficie,
        borderColor: colores.claro.colorBorde,
      });
      await claro.unmount();

      await renderConConsultas(
        <ForzarModo modo="oscuro">
          <MiListaEspera />
        </ForzarModo>,
      );
      const tarjetaOscuro = await screen.findByTestId(
        'inscripcion-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      );
      expect(aplanarEstilos(tarjetaOscuro.props.style)).toMatchObject({
        backgroundColor: colores.oscuro.colorSuperficie,
        borderColor: colores.oscuro.colorBorde,
      });
    } finally {
      spyDim.mockRestore();
    }
  });
});

it('T10.152: Ver todas conserva la tarjeta y distingue el error de refresco del de paginación', async () => {
  fetchSimulado.mockResolvedValueOnce(
    respuesta(200, {
      datos: [barberia(BARBERIA_1, 'Barbería Central')],
      meta: { pagina: 1, limite: 1, total: 2 },
    }),
  );
  await renderConConsultas(<VerTodasBarberias />);
  expect(await screen.findByTestId(`tarjeta-barberia-${BARBERIA_1}`)).toBeTruthy();

  const fallo = respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error' } });
  fetchSimulado.mockResolvedValueOnce(fallo);
  await act(async () => {
    screen.getByTestId('todas-barberias').props.refreshControl.props.onRefresh();
  });
  expect(await screen.findByTestId('error-refresco')).toBeTruthy();
  expect(screen.getByTestId(`tarjeta-barberia-${BARBERIA_1}`)).toBeTruthy();
  expect(screen.queryByTestId('error-todas')).toBeNull();
  expect(screen.queryByTestId('error-mas')).toBeNull();

  fetchSimulado.mockResolvedValueOnce(fallo);
  await fireEvent(screen.getByTestId('todas-barberias'), 'endReached');
  expect(await screen.findByTestId('error-mas')).toBeTruthy();
  expect(screen.queryByTestId('error-refresco')).toBeNull();
});

it('T10.152: sin filas Ver todas muestra solo el error de lista vacía', async () => {
  fetchSimulado.mockResolvedValueOnce(
    respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error' } }),
  );
  await renderConConsultas(<VerTodasBarberias />);
  expect(await screen.findByTestId('error-todas')).toBeTruthy();
  expect(screen.queryByTestId('error-refresco')).toBeNull();
  expect(screen.queryByTestId('error-mas')).toBeNull();
});

describe('D-118: el círculo de actualizar solo sale al deslizar (Ver todas)', () => {
  const refrescando = () =>
    screen.getByTestId('todas-barberias').props.refreshControl.props.refreshing;

  it.each([
    ['con éxito', false],
    ['con error', true],
  ])('aparece al deslizar y se oculta al terminar la recarga %s', async (_nombre, falla) => {
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [barberia(BARBERIA_1, 'Barbería Central')],
        meta: { pagina: 1, limite: 10, total: 1 },
      }),
    );
    await renderConConsultas(<VerTodasBarberias />);
    await screen.findByTestId(`tarjeta-barberia-${BARBERIA_1}`);
    expect(refrescando()).toBe(false);

    let terminar: (() => void) | undefined;
    fetchSimulado.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          terminar = () =>
            resolver(
              falla
                ? respuesta(500, { error: { codigo: 'INTERNO', mensaje: 'Error' } })
                : respuesta(200, {
                    datos: [barberia(BARBERIA_1, 'Barbería Central')],
                    meta: { pagina: 1, limite: 10, total: 1 },
                  }),
            );
        }),
    );
    await act(async () => {
      screen.getByTestId('todas-barberias').props.refreshControl.props.onRefresh();
    });
    expect(refrescando()).toBe(true);

    await act(async () => terminar?.());
    await waitFor(() => expect(refrescando()).toBe(false));
  });
});
