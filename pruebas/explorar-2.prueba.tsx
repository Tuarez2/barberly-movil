// T8.20 (Explorar 2.0): ubicación solo al tocar "Cerca de ti" (RN-BUS-A, BUS-04), favorita optimista
// con reversión (BUS-09) y "Libre hoy HH:MM" en la hora de la barbería (D-58). fetch simulado.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { aplicarFavorita, redondearCoordenada } from '@/api/barberias';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { obtenerUbicacion } from '@/utilidades/ubicacion';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { reiniciarFiltros } from '../src/explorar/filtros';
import { renderConConsultas } from './utilidades';

const mockPermiso = jest.fn();
const mockPosicion = jest.fn();

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: (...argumentos: unknown[]) => mockPermiso(...argumentos),
  getCurrentPositionAsync: (...argumentos: unknown[]) => mockPosicion(...argumentos),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: {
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
    } satisfies PerfilUsuario,
  }),
}));

function barberia(cambios: Partial<BarberiaListada> = {}): BarberiaListada {
  return {
    id: 'b1',
    nombre: 'Clásica Norte',
    direccion: 'Av. Principal 1',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '4.80',
    totalResenas: 12,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '8.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function listado(datos: BarberiaListada[]) {
  return respuesta(200, { datos, meta: { pagina: 1, limite: 10, total: datos.length } });
}

function consultasBarberias(): URLSearchParams[] {
  return fetchSimulado.mock.calls
    .filter(([url]) => url.includes('/barberias?'))
    .map(([url]) => new URL(url).searchParams);
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarFiltros();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('RN-BUS-A, BUS-04: ubicación de "Cerca de ti"', () => {
  beforeEach(() => {
    fetchSimulado.mockImplementation(async (url) =>
      url.includes('/citas/mias') ? listado([]) : listado([barberia()]),
    );
  });

  it('no pide el permiso al abrir Explorar, solo al tocar "Cerca de ti"', async () => {
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    expect(mockPermiso).not.toHaveBeenCalled();
    expect(consultasBarberias().every((c) => !c.has('lat') && !c.has('lng'))).toBe(true);
  });

  it('con permiso, limita a 25 km y manda lat y lng a 3 decimales', async () => {
    mockPermiso.mockResolvedValue({ status: 'granted' });
    mockPosicion.mockResolvedValue({ coords: { latitude: -2.170998, longitude: -79.922359 } });
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('chip-cerca'));

    await waitFor(() => expect(consultasBarberias().at(-1)?.get('radioKm')).toBe('25'));
    expect(consultasBarberias().at(-1)?.get('lat')).toBe('-2.171');
    expect(consultasBarberias().at(-1)?.get('lng')).toBe('-79.922');
    expect(screen.getByTestId('chip-cerca').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('con permiso negado muestra un mensaje amable y no manda coordenadas', async () => {
    mockPermiso.mockResolvedValue({ status: 'denied' });
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('chip-cerca'));

    expect(await screen.findByTestId('aviso-ubicacion')).toBeTruthy();
    expect(screen.getByText(/Sin tu ubicación no podemos mostrarte las cercanas/)).toBeTruthy();
    expect(mockPosicion).not.toHaveBeenCalled();
    expect(consultasBarberias().every((c) => !c.has('lat') && !c.has('radioKm'))).toBe(true);
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
  });

  it('si el módulo nativo falla al usarse, avisa sin cerrar la app', async () => {
    mockPermiso.mockRejectedValue(new Error('Cannot find native module ExpoLocation'));
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('chip-cerca'));

    expect(
      await screen.findByText(/Esta versión de la app aún no puede usar tu ubicación/),
    ).toBeTruthy();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
  });
});

describe('Cerca de ti: solicitud en curso y tiempo límite', () => {
  function respuestaTardia() {
    let liberar!: () => void;
    mockPermiso.mockImplementation(
      () =>
        new Promise((resolver) => {
          liberar = () => resolver({ status: 'granted' });
        }),
    );
    mockPosicion.mockResolvedValue({ coords: { latitude: -2.17, longitude: -79.92 } });
    return () => liberar();
  }

  it('D-140: un segundo toque mientras busca cancela la búsqueda', async () => {
    fetchSimulado.mockImplementation(async (url) =>
      url.includes('/citas/mias') ? listado([]) : listado([barberia()]),
    );
    const liberar = respuestaTardia();
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('chip-cerca'));
    expect(screen.getByText('Buscando tu ubicación')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chip-cerca'));
    expect(screen.queryByText('Buscando tu ubicación')).toBeNull();
    await act(async () => liberar());

    expect(mockPermiso).toHaveBeenCalledTimes(1);
    expect(consultasBarberias().every((consulta) => !consulta.has('radioKm'))).toBe(true);
    expect(screen.queryByTestId('aviso-ubicacion')).toBeNull();
  });

  it('si el usuario quita los filtros antes de que llegue la ubicación, la descarta', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      if (url.includes('/citas/mias')) return listado([]);
      return listado(url.includes('q=zzz') ? [] : [barberia()]);
    });
    const liberar = respuestaTardia();
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByTestId('chip-cerca'));
    await fireEvent.changeText(screen.getByTestId('campo-buscar'), 'zzz');
    await fireEvent.press(await screen.findByTestId('boton-quitar-filtros'));
    await act(async () => liberar());

    await screen.findByText('Clásica Norte');
    expect(consultasBarberias().every((c) => !c.has('lat') && !c.has('radioKm'))).toBe(true);
    expect(screen.getByTestId('chip-cerca').props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it('si la posición tarda más de 10 s, avisa con amabilidad', async () => {
    jest.useFakeTimers();
    try {
      mockPermiso.mockResolvedValue({ status: 'granted' });
      mockPosicion.mockReturnValue(new Promise(() => undefined));
      const pendiente = obtenerUbicacion();
      await jest.advanceTimersByTimeAsync(10_000);

      await expect(pendiente).resolves.toEqual({ estado: 'tiempo-agotado' });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('T8.30: degradado a la derecha de los chips de filtros', () => {
  beforeEach(() => {
    fetchSimulado.mockImplementation(async (url) =>
      url.includes('/citas/mias') ? listado([]) : listado([barberia()]),
    );
  });

  it('aparece si quedan chips por ver, no recibe toques y se va al llegar al final', async () => {
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');
    const fila = screen.getByTestId('fila-chips');

    // Sin medidas (o si todo cabe) no hay degradado.
    expect(screen.queryByTestId('fila-chips-degradado')).toBeNull();

    await fireEvent(fila, 'layout', { nativeEvent: { layout: { width: 320, height: 40 } } });
    await fireEvent(fila, 'contentSizeChange', 600, 40);
    const degradado = screen.getByTestId('fila-chips-degradado');
    expect(degradado.props.pointerEvents).toBe('none');
    // Con el degradado encima, los chips siguen respondiendo.
    await fireEvent.press(screen.getByTestId('chip-abierta'));
    expect(screen.getByTestId('chip-abierta').props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.scroll(fila, {
      nativeEvent: {
        contentOffset: { x: 280, y: 0 },
        contentSize: { width: 600, height: 40 },
        layoutMeasurement: { width: 320, height: 40 },
      },
    });
    expect(screen.queryByTestId('fila-chips-degradado')).toBeNull();
  });
});

describe('obtenerUbicacion', () => {
  it('redondea la posición a 3 decimales', async () => {
    mockPermiso.mockResolvedValue({ status: 'granted' });
    mockPosicion.mockResolvedValue({ coords: { latitude: -2.1709984, longitude: 79.9223596 } });

    await expect(obtenerUbicacion()).resolves.toEqual({
      estado: 'ok',
      coordenadas: { lat: -2.171, lng: 79.922 },
    });
    expect(redondearCoordenada(-0.0004)).toBeCloseTo(0, 5);
  });

  it('sin posición (GPS apagado) da error', async () => {
    mockPermiso.mockResolvedValue({ status: 'granted' });
    mockPosicion.mockRejectedValue(new Error('Location unavailable'));

    await expect(obtenerUbicacion()).resolves.toEqual({ estado: 'error' });
  });
});

describe('BUS-09: corazón de favorita', () => {
  function servidor(opciones: { fallaFavorito: boolean }) {
    let favoritaEnServidor = false;
    let liberar!: () => void;
    const decision = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    fetchSimulado.mockImplementation(async (url, init) => {
      if (url.includes('/citas/mias')) return listado([]);
      if (url.includes('/favorito')) {
        await decision;
        if (opciones.fallaFavorito) return respuesta(500, { error: { codigo: 'INTERNO' } });
        favoritaEnServidor = init.method === 'PUT';
        return respuesta(204);
      }
      return listado([barberia({ esFavorita: favoritaEnServidor })]);
    });
    return liberar;
  }

  it('tiene la etiqueta "Agregar a favoritas" y cambia a "Quitar de favoritas" al instante', async () => {
    const liberar = servidor({ fallaFavorito: false });
    await renderConConsultas(<Explorar />);
    const corazon = await screen.findByLabelText('Agregar a favoritas');

    await fireEvent.press(corazon);

    // Optimista: cambia antes de que la API responda.
    expect(await screen.findByLabelText('Quitar de favoritas')).toBeTruthy();
    expect(screen.queryByLabelText('Agregar a favoritas')).toBeNull();

    await act(async () => liberar());
    await waitFor(() =>
      expect(
        fetchSimulado.mock.calls.some(
          ([url, init]) => url.includes('/favorito') && init.method === 'PUT',
        ),
      ).toBe(true),
    );
    // Se vuelve a pedir el listado para sincronizar Explorar, Ver todas y Favoritas.
    await waitFor(() => expect(consultasBarberias().length).toBeGreaterThanOrEqual(2));
    expect(screen.getByLabelText('Quitar de favoritas')).toBeTruthy();
  });

  it('si la API falla, revierte el corazón y avisa', async () => {
    const liberar = servidor({ fallaFavorito: true });
    await renderConConsultas(<Explorar />);
    await fireEvent.press(await screen.findByLabelText('Agregar a favoritas'));
    expect(await screen.findByLabelText('Quitar de favoritas')).toBeTruthy();

    await act(async () => liberar());

    expect(await screen.findByLabelText('Agregar a favoritas')).toBeTruthy();
    expect(screen.queryByLabelText('Quitar de favoritas')).toBeNull();
    expect(await screen.findByTestId('aviso-favorita')).toBeTruthy();
  });

  it('aplicarFavorita cambia solo la barbería indicada, en listas y en el detalle', () => {
    const lista = {
      pages: [
        { datos: [barberia(), barberia({ id: 'b2' })], meta: { pagina: 1, limite: 10, total: 2 } },
      ],
      pageParams: [1],
    };
    const nueva = aplicarFavorita(lista, 'b1', true) as typeof lista;
    expect(nueva.pages[0]?.datos.map((b) => b.esFavorita)).toEqual([true, false]);

    expect(aplicarFavorita({ id: 'b1', esFavorita: false }, 'b1', true)).toEqual({
      id: 'b1',
      esFavorita: true,
    });
    const servicios = [{ id: 's1' }];
    expect(aplicarFavorita(servicios, 'b1', true)).toBe(servicios);
  });
});

describe('D-58: "Libre hoy HH:MM" en la zona de la barbería', () => {
  const libre = barberia({ proximoHorarioHoy: '2026-12-04T20:30:00.000Z' });
  // D-144: la etiqueta sale de la fecha de la hora, así que el reloj es ese mismo día.
  const ahora = new Date('2026-12-04T15:00:00.000Z');

  it('en America/Guayaquil, 20:30 UTC es 15:30', async () => {
    await renderConConsultas(
      <TarjetaBarberia barberia={libre} ahora={ahora} alPresionar={jest.fn()} />,
    );

    expect(screen.getByText('Libre hoy 15:30')).toBeTruthy();
  });

  it('con la zona de la barbería muestra su hora local', async () => {
    await renderConConsultas(
      <TarjetaBarberia
        barberia={{ ...libre, zonaHoraria: 'Europe/Madrid' }}
        ahora={ahora}
        alPresionar={jest.fn()}
      />,
    );

    expect(screen.getByText('Libre hoy 21:30')).toBeTruthy();
  });

  it('sin hueco hoy muestra el estado y, sin distancia, estrellas con precio y la dirección', async () => {
    await renderConConsultas(<TarjetaBarberia barberia={barberia()} alPresionar={jest.fn()} />);

    expect(screen.getByText('Abierta')).toBeTruthy();
    expect(screen.getByText('★ 4.8 (12) · desde $8')).toBeTruthy();
    expect(screen.getByTestId('lugar-barberia')).toHaveTextContent(/Av. Principal/);
  });

  it('con distancia la muestra bajo las estrellas y el precio, sin la dirección', async () => {
    await renderConConsultas(
      <TarjetaBarberia barberia={barberia({ distanciaKm: 1.2 })} alPresionar={jest.fn()} />,
    );

    expect(screen.getByText('★ 4.8 (12) · desde $8')).toBeTruthy();
    expect(screen.getByTestId('lugar-barberia')).toHaveTextContent('A 1,2 km');
    expect(screen.queryByText(/Av. Principal/)).toBeNull();
  });

  it('el corazón de la tarjeta avisa a quien la usa y no existe sin esa función', async () => {
    const alAlternar = jest.fn();
    await renderConConsultas(
      <TarjetaBarberia
        barberia={barberia({ esFavorita: true })}
        alPresionar={jest.fn()}
        alAlternarFavorita={alAlternar}
      />,
    );

    await fireEvent.press(screen.getByLabelText('Quitar de favoritas'));
    expect(alAlternar).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
  });
});
