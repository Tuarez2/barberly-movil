// D-118, T10.169: en Explorar el rojo es el único acento; el latón queda solo en el ícono del asesor.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, CitaResumida, PerfilUsuario } from '@/api/contrato';
import { Chip } from '@/componentes/chip';
import { NavPestanas } from '@/componentes/nav-pestanas';
import { PESTANAS_BARBERO, PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { TicketProximaCita } from '@/componentes/ticket-proxima-cita';
import { colores, ForzarModo } from '@/tema';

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

function estiloPlano(elemento: { props: { style?: unknown } }) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(elemento.props.style);
}

// Recorre el árbol procesado y reúne los nodos que cumplen la condición.
function buscar(nodo: unknown, condicion: (n: Record<string, unknown>) => boolean): unknown[] {
  if (!nodo || typeof nodo !== 'object') return [];
  if (Array.isArray(nodo)) return nodo.flatMap((hijo) => buscar(hijo, condicion));
  const actual = nodo as Record<string, unknown>;
  return [...(condicion(actual) ? [actual] : []), ...buscar(actual.children, condicion)];
}

const modos = ['claro', 'oscuro'] as const;

describe('D-118: Chip sin variante de acento', () => {
  it.each(modos)('el elegido lleva borde y texto en colorTinta en modo %s', async (modo) => {
    await render(
      <ForzarModo modo={modo}>
        <Chip etiqueta="Cerca de ti" seleccionado alPresionar={jest.fn()} />
        <Chip etiqueta="Favoritas" seleccionado={false} alPresionar={jest.fn()} />
      </ForzarModo>,
    );
    const paleta = colores[modo];

    const elegido = screen.getByRole('button', { name: 'Cerca de ti' });
    expect(estiloPlano(elegido)).toMatchObject({
      backgroundColor: paleta.colorSuperficie,
      borderColor: paleta.colorTinta,
      borderWidth: 1.5,
    });
    expect(estiloPlano(screen.getByText('Cerca de ti')).color).toBe(paleta.colorTinta);
    const libre = screen.getByRole('button', { name: 'Favoritas' });
    expect(estiloPlano(libre)).toMatchObject({ borderColor: paleta.colorBorde, borderWidth: 1 });
    expect(estiloPlano(screen.getByText('Favoritas')).color).toBe(paleta.colorTextoSecundario);
  });

  it('crece con la letra grande en vez de fijar la altura', async () => {
    await render(<Chip etiqueta="Abierta ahora" seleccionado alPresionar={jest.fn()} />);

    const estilo = estiloPlano(screen.getByRole('button', { name: 'Abierta ahora' }));
    expect(estilo.minHeight).toBe(44);
    expect(estilo.height).toBeUndefined();
  });
});

describe('D-118: etiqueta activa del menú', () => {
  const casos = (['cliente', 'barbero'] as const).flatMap((rol) =>
    modos.map((modo) => [rol, modo] as const),
  );

  it.each(casos)('la etiqueta activa del %s va en colorTinta en modo %s', async (rol, modo) => {
    const pestanas = rol === 'cliente' ? PESTANAS_CLIENTE : PESTANAS_BARBERO;
    const activa = rol === 'cliente' ? 'explorar' : 'hoy';
    const nombre = rol === 'cliente' ? 'Explorar' : 'Hoy';
    await render(
      <ForzarModo modo={modo}>
        <NavPestanas pestanas={pestanas} activa={activa} alElegir={jest.fn()} />
      </ForzarModo>,
    );
    const paleta = colores[modo];

    expect(estiloPlano(screen.getByText(nombre)).color).toBe(paleta.colorTinta);
    expect(estiloPlano(screen.getByTestId(`pildora-${activa}`)).backgroundColor).toBe(
      paleta.colorPrimario,
    );
  });
});

describe('D-118: tarjeta del asesor neutra', () => {
  it.each(modos)('solo el ícono lleva el latón en modo %s', async (modo) => {
    await render(
      <ForzarModo modo={modo}>
        <TarjetaAsesor alAbrir={jest.fn()} />
      </ForzarModo>,
    );
    const paleta = colores[modo];

    const tarjeta = screen.getByTestId('tarjeta-asesor');
    expect(estiloPlano(tarjeta)).toMatchObject({
      backgroundColor: paleta.colorSuperficie,
      borderColor: paleta.colorBorde,
    });
    // Sin degradado dorado de fondo.
    expect(buscar(tarjeta.props.children ?? [], (n) => n.type === 'RNSVGLinearGradient')).toEqual(
      [],
    );
    const json = JSON.stringify(screen.toJSON());
    expect(json).not.toContain('RNSVGLinearGradient');
    // El latón aparece una sola vez: el color del ícono del asesor.
    const apariciones = json.split(paleta.colorAcentoTexto.toLowerCase()).length - 1;
    const aparicionesMayus = json.split(paleta.colorAcentoTexto).length - 1;
    expect(Math.max(apariciones, aparicionesMayus)).toBeLessThanOrEqual(1);
  });
});

const CITA: CitaResumida = {
  id: '00000000-0000-4000-8000-000000000001',
  estado: 'CONFIRMADA',
  iniciaEn: '2026-12-06T17:00:00.000Z',
  terminaEn: '2026-12-06T17:30:00.000Z',
  duracionReserva: 30,
  precioReserva: '12.00',
  anticipoVenceEn: null,
  barberia: {
    id: 'b1',
    nombre: 'La Esquina del Corte',
    telefono: '+593991234567',
    urlPortada: null,
    zonaHoraria: 'America/Guayaquil',
  },
  servicio: { id: 's1', nombre: 'Corte clásico' },
  barbero: { id: 'p1', nombreVisible: 'Luis', urlFoto: null },
  puedeCancelar: true,
  tieneResena: false,
  puedeResenar: false,
};

describe('D-118: ticket de próxima cita en gris', () => {
  it.each(modos)('«PRÓXIMA CITA» y su línea son colorTextoSecundario en modo %s', async (modo) => {
    await render(
      <ForzarModo modo={modo}>
        <TicketProximaCita
          cita={CITA}
          alAbrir={jest.fn()}
          ahora={new Date('2026-12-06T15:00:00Z')}
        />
      </ForzarModo>,
    );
    const paleta = colores[modo];

    expect(estiloPlano(screen.getByText('Próxima cita')).color).toBe(paleta.colorTextoSecundario);
    expect(estiloPlano(screen.getByText('en 2 h')).color).toBe(paleta.colorTextoPrimario);
    const json = JSON.stringify(screen.toJSON()).toLowerCase();
    expect(json).not.toContain(paleta.colorAcentoTexto.toLowerCase());
  });
});

describe('D-118: Explorar, enlace y filtros', () => {
  const barberia: BarberiaListada = {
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
  };
  const fetchSimulado = jest.fn();

  beforeEach(() => {
    reiniciarFiltros();
    fetchSimulado.mockReset();
    fetchSimulado.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          datos: url.includes('/citas/mias') ? [] : [barberia],
          meta: { pagina: 1, limite: 10, total: 1 },
        }),
    }));
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('«Ver todas» va en colorTextoSecundario y el ícono de filtros en colorTinta, sin círculo', async () => {
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    const claro = colores.claro;
    expect(estiloPlano(screen.getByText('Ver todas')).color).toBe(claro.colorTextoSecundario);
    const filtros = screen.getByTestId('boton-filtros');
    const estilo = estiloPlano(filtros);
    expect(estilo).toMatchObject({ height: 44, width: 44 });
    expect(estilo.borderWidth).toBeUndefined();
    expect(estilo.backgroundColor).toBeUndefined();
  });

  it('el punto rojo y la etiqueta accesible aparecen solo con servicio o «Abierta ahora»', async () => {
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    expect(screen.getByTestId('boton-filtros').props.accessibilityLabel).toBe('Abrir filtros');
    expect(screen.queryByTestId('punto-filtros')).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-abierta'));
    await waitFor(() => expect(screen.getByTestId('punto-filtros')).toBeTruthy());
    expect(estiloPlano(screen.getByTestId('punto-filtros')).backgroundColor).toBe(
      colores.claro.colorPrimario,
    );
    expect(screen.getByTestId('boton-filtros').props.accessibilityLabel).toBe(
      'Abrir filtros, hay filtros activos',
    );

    await fireEvent.press(screen.getByTestId('chip-abierta'));
    await waitFor(() => expect(screen.queryByTestId('punto-filtros')).toBeNull());
  });
});
