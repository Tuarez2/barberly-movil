// D-118, T10.171: línea «★ 4.8 (8) · A 800 m · desde $5», estado («Abre mañana 09:00»), etiqueta
// accesible y barberías únicas por id al unir páginas, en las tarjetas de Explorar, Ver todas,
// Favoritas y la fila.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { BarberiaListada, PerfilUsuario } from '@/api/contrato';
import { EsqueletoFilaBarberia, FilaBarberia } from '@/componentes/fila-barberia';
import { EsqueletoTarjetaBarberia, TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import {
  barberiasUnicas,
  estadoBarberia,
  etiquetaAccesibleBarberia,
  lineasBarberia,
  textoDistancia,
  textoPrecioDesde,
} from '@/explorar/tarjeta';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { reiniciarFiltros } from '../src/explorar/filtros';
import { renderConConsultas } from './utilidades';

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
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
    totalResenas: 8,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '5.00',
    zonaHoraria: 'America/Guayaquil',
    ...cambios,
  };
}

// Martes 2026-12-01 10:00 en Guayaquil (UTC-5).
const AHORA = new Date('2026-12-01T15:00:00.000Z');

describe('D-118: textoDistancia', () => {
  it.each([
    [0.8, 'A 800 m'],
    [0.9, 'A 900 m'],
    [0.1, 'A 100 m'],
    [0, 'A menos de 100 m'],
    [0.04, 'A menos de 100 m'],
    [1, 'A 1 km'],
    [3, 'A 3 km'],
    [2.96, 'A 3 km'],
    [1.2, 'A 1,2 km'],
    [9.9, 'A 9,9 km'],
    [10, 'A 10 km'],
    // D-140: desde 10 km, sin decimales.
    [12.4, 'A 12 km'],
    [201.8, 'A 202 km'],
  ])('%s km → %s', (km, esperado) => {
    expect(textoDistancia(km)).toBe(esperado);
  });

  it('sin distancia no hay texto', () => {
    expect(textoDistancia(null)).toBeNull();
  });
});

describe('D-118: textoPrecioDesde', () => {
  it.each([
    ['5.00', 'desde $5'],
    ['12.00', 'desde $12'],
    ['5.50', 'desde $5.50'],
    ['0.75', 'desde $0.75'],
  ])('%s → %s', (precio, esperado) => {
    expect(textoPrecioDesde(precio)).toBe(esperado);
  });

  it.each(['0.00', '0', '', null, undefined, 'abc'])('«%s» no se muestra', (precio) => {
    expect(textoPrecioDesde(precio)).toBeNull();
  });
});

describe('D-140 (ajusta D-118): las dos líneas bajo el nombre', () => {
  it.each([
    [0.8, 'A 800 m'],
    [1.2, 'A 1,2 km'],
    [0, 'A menos de 100 m'],
    [201.8, 'A 202 km'],
  ])('con distancia %s: estrellas y precio arriba, distancia abajo', (distanciaKm, lugar) => {
    expect(lineasBarberia(barberia({ distanciaKm }))).toEqual({
      calificacion: '★ 4.8 (8) · desde $5',
      lugar,
    });
  });

  it('sin distancia la segunda línea es la dirección, y sin ninguna de las dos queda vacía', () => {
    expect(lineasBarberia(barberia()).lugar).toBe('Av. Principal 1');
    expect(lineasBarberia(barberia({ direccion: '' })).lugar).toBeNull();
  });

  it('sin precio válido solo la calificación, y una barbería nueva dice «Nueva»', () => {
    expect(lineasBarberia(barberia({ precioDesde: '0.00' })).calificacion).toBe('★ 4.8 (8)');
    expect(lineasBarberia(barberia({ totalResenas: 0, precioDesde: '6.00' })).calificacion).toBe(
      'Nueva · desde $6',
    );
  });
});

describe('D-118: estadoBarberia', () => {
  const guayaquil = (iso: string, cambios: Partial<BarberiaListada> = {}) =>
    estadoBarberia(barberia({ abierta: false, abreEn: iso, ...cambios }), AHORA);

  it('sigue el orden: pausada, libre hoy, abierta, abre y cerrada', () => {
    expect(
      estadoBarberia(
        barberia({
          visibleParaClientes: false,
          abierta: false,
          proximoHorarioHoy: AHORA.toISOString(),
        }),
        AHORA,
      ),
    ).toBe('Cerrada temporalmente');
    expect(estadoBarberia(barberia({ proximoHorarioHoy: '2026-12-01T20:30:00.000Z' }), AHORA)).toBe(
      'Libre hoy 15:30',
    );
    expect(estadoBarberia(barberia(), AHORA)).toBe('Abierta');
    expect(estadoBarberia(barberia({ abierta: false }), AHORA)).toBe('Cerrada');
  });

  it('abre hoy, mañana o un día de la semana, en la hora de la barbería', () => {
    expect(guayaquil('2026-12-01T19:00:00.000Z')).toBe('Abre 14:00');
    expect(guayaquil('2026-12-02T14:00:00.000Z')).toBe('Abre mañana 09:00');
    expect(guayaquil('2026-12-04T14:30:00.000Z')).toBe('Abre vie 09:30');
    expect(guayaquil('2026-12-06T14:00:00.000Z')).toBe('Abre dom 09:00');
    expect(guayaquil('2026-12-08T14:00:00.000Z')).toBe('Abre mar 09:00');
  });

  it('el día cambia en la zona de la barbería, no en UTC', () => {
    // 23:30 del martes en Guayaquil ya es miércoles en UTC; la apertura de las 09:00 es «mañana».
    const tarde = new Date('2026-12-02T04:30:00.000Z');
    expect(
      estadoBarberia(barberia({ abierta: false, abreEn: '2026-12-02T14:00:00.000Z' }), tarde),
    ).toBe('Abre mañana 09:00');
    // En Madrid (UTC+1) las 04:30Z son las 05:30 del miércoles y la apertura de las 15:00 es «hoy».
    expect(
      estadoBarberia(
        barberia({
          zonaHoraria: 'Europe/Madrid',
          abierta: false,
          abreEn: '2026-12-02T14:00:00.000Z',
        }),
        tarde,
      ),
    ).toBe('Abre 15:00');
  });

  it('sin abreEn o con una apertura que ya pasó dice «Cerrada»', () => {
    expect(guayaquil(null as unknown as string)).toBe('Cerrada');
    expect(guayaquil('2026-12-01T15:00:00.000Z')).toBe('Cerrada');
    expect(guayaquil('2026-12-01T14:00:00.000Z')).toBe('Cerrada');
    expect(guayaquil('no es una fecha')).toBe('Cerrada');
  });
});

describe('D-118: etiqueta accesible', () => {
  it('incluye estado, calificación, distancia, precio y dirección', () => {
    expect(etiquetaAccesibleBarberia(barberia({ distanciaKm: 0.8 }), 'Abierta')).toBe(
      'Clásica Norte, Abierta, 4.8 de 5, 8 reseñas, A 800 m, desde $5, Av. Principal 1',
    );
  });

  it('omite lo que falta y dice «Nueva» sin reseñas', () => {
    expect(
      etiquetaAccesibleBarberia(
        barberia({ totalResenas: 0, precioDesde: '0.00' }),
        'Abre mañana 09:00',
      ),
    ).toBe('Clásica Norte, Abre mañana 09:00, Nueva, Av. Principal 1');
  });
});

describe('D-118, D-140: tarjeta y fila', () => {
  const linea = (testID: string) => screen.getByTestId(testID);
  // D-144: la etiqueta de la hora sale de su fecha, así que el reloj es ese mismo día.
  beforeEach(() => jest.useFakeTimers({ now: AHORA }));
  afterEach(() => jest.useRealTimers());

  it.each([
    ['la tarjeta', TarjetaBarberia],
    ['la fila', FilaBarberia],
  ])('%s muestra las dos líneas, cada una de un solo renglón', async (_, Tarjeta) => {
    await render(
      <Tarjeta
        barberia={barberia({ proximoHorarioHoy: '2026-12-01T20:30:00.000Z', distanciaKm: 0.8 })}
        alPresionar={jest.fn()}
      />,
    );

    expect(screen.getByText('Libre hoy 15:30')).toBeTruthy();
    expect(linea('calificacion-barberia')).toHaveTextContent('★ 4.8 (8) · desde $5');
    expect(linea('lugar-barberia')).toHaveTextContent('A 800 m');
    expect(linea('calificacion-barberia').props.numberOfLines).toBe(1);
    expect(linea('lugar-barberia').props.numberOfLines).toBe(1);
    expect(screen.queryByText(/Av. Principal/)).toBeNull();
    expect(
      screen.getByRole('button', { name: /Clásica Norte/ }).props.accessibilityLabel,
    ).toContain('A 800 m, desde $5, Av. Principal 1');
  });

  it('sin distancia se ve la dirección, que el lector dice una sola vez', async () => {
    await render(<TarjetaBarberia barberia={barberia()} alPresionar={jest.fn()} />);

    expect(linea('lugar-barberia')).toHaveTextContent('Av. Principal 1');
    const etiqueta = screen.getByTestId('tarjeta-barberia-b1').props.accessibilityLabel as string;
    expect(etiqueta.split('Av. Principal 1')).toHaveLength(2);
  });

  it('sin distancia ni dirección el renglón queda reservado', async () => {
    await render(
      <TarjetaBarberia barberia={barberia({ direccion: '' })} alPresionar={jest.fn()} />,
    );

    expect(linea('lugar-barberia').props.children).toBe('\u00A0');
  });

  it.each([
    ['la tarjeta', <EsqueletoTarjetaBarberia key="t" />],
    ['la fila', <EsqueletoFilaBarberia key="f" />],
  ])('el esqueleto de %s guarda los tres renglones con su letra', async (_, esqueleto) => {
    await render(esqueleto);

    const renglones = screen.getAllByTestId('renglon-esqueleto', { includeHiddenElements: true });
    const altos = renglones.map(
      (renglon) => (StyleSheet.flatten(renglon.props.style) as { lineHeight: number }).lineHeight,
    );
    expect(altos).toHaveLength(3);
    expect(altos.every((alto) => alto > 0)).toBe(true);
  });
});

describe('D-118: barberías únicas por id', () => {
  it('conserva la primera aparición y el orden', () => {
    const unicas = barberiasUnicas([
      { datos: [barberia({ id: 'a' }), barberia({ id: 'b', nombre: 'B vieja' })] },
      { datos: [barberia({ id: 'b', nombre: 'B nueva' }), barberia({ id: 'c' })] },
    ]);
    expect(unicas.map((fila) => [fila.id, fila.nombre])).toEqual([
      ['a', 'Clásica Norte'],
      ['b', 'B vieja'],
      ['c', 'Clásica Norte'],
    ]);
    expect(barberiasUnicas(undefined)).toEqual([]);
  });

  it('Explorar no repite una barbería que llega en dos páginas', async () => {
    reiniciarFiltros();
    const fetchSimulado = jest.fn(async (url: string) => {
      const pagina = new URL(url).searchParams.get('pagina');
      const datos = url.includes('/citas/mias')
        ? []
        : pagina === '2'
          ? [
              barberia({ id: 'b2', nombre: 'Barbería Dos' }),
              barberia({ id: 'b3', nombre: 'Barbería Tres' }),
            ]
          : [
              barberia({ id: 'b1', nombre: 'Barbería Uno' }),
              barberia({ id: 'b2', nombre: 'Barbería Dos' }),
            ];
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ datos, meta: { pagina: Number(pagina ?? 1), limite: 2, total: 4 } }),
      } as unknown as Response;
    });
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    await renderConConsultas(<Explorar />);
    await screen.findByText('Barbería Uno');

    await fireEvent(screen.getByTestId('lista-barberias'), 'endReached');

    await screen.findByText('Barbería Tres');
    await waitFor(() => expect(screen.getAllByText('Barbería Dos')).toHaveLength(1));
    expect(screen.getAllByTestId(/^tarjeta-barberia-/)).toHaveLength(3);
  });
});
