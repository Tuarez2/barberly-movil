// D-118, T10.169: en Explorar el rojo es el único acento; el latón queda solo en el ícono del asesor.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { BarberiaListada, CitaResumida, PerfilUsuario } from '@/api/contrato';
import { Chip } from '@/componentes/chip';
import { NavPestanas } from '@/componentes/nav-pestanas';
import { PESTANAS_BARBERO, PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { TicketProximaCita } from '@/componentes/ticket-proxima-cita';
import { conAlfa, colores, ForzarModo } from '@/tema';

import Explorar from '../app/(cliente)/(pestanas)/explorar';
import { cambiarFiltros, reiniciarFiltros } from '../src/explorar/filtros';
import { capaVisual, renderConConsultas } from './utilidades';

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

function estiloPlano(elemento: Parameters<typeof capaVisual>[0]) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(capaVisual(elemento).props.style);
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

describe('D-137: tarjeta del asesor', () => {
  it.each(modos)('lleva el latón en el ícono y en el borde en modo %s', async (modo) => {
    await render(
      <ForzarModo modo={modo}>
        <TarjetaAsesor alAbrir={jest.fn()} />
      </ForzarModo>,
    );
    const paleta = colores[modo];

    const tarjeta = screen.getByTestId('tarjeta-asesor');
    expect(estiloPlano(tarjeta)).toMatchObject({
      backgroundColor: paleta.colorSuperficie,
      borderColor: conAlfa(paleta.colorAcentoTexto, 0.45),
    });
    // Sin degradado dorado de fondo.
    expect(buscar(tarjeta.props.children ?? [], (n) => n.type === 'RNSVGLinearGradient')).toEqual(
      [],
    );
    const json = JSON.stringify(screen.toJSON());
    expect(json).not.toContain('RNSVGLinearGradient');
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

describe('D-118, D-137: ticket de próxima cita', () => {
  it.each(modos)(
    '«PRÓXIMA CITA» va en gris y la cuenta regresiva en latón en modo %s',
    async (modo) => {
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
      expect(estiloPlano(screen.getByText('en 2 h')).color).toBe(paleta.colorAcentoTexto);
    },
  );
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

  it('D-144: el número del ícono cuenta los filtros puestos, no el orden', async () => {
    await renderConConsultas(<Explorar />);
    await screen.findByText('Clásica Norte');

    expect(screen.getByTestId('boton-filtros').props.accessibilityLabel).toBe('Abrir filtros');
    expect(screen.queryByTestId('contador-filtros')).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-abierta'));
    await waitFor(() => expect(screen.getByTestId('contador-filtros')).toHaveTextContent('1'));
    expect(estiloPlano(screen.getByTestId('contador-filtros')).backgroundColor).toBe(
      colores.claro.colorPrimario,
    );
    expect(screen.getByTestId('boton-filtros').props.accessibilityLabel).toBe(
      'Abrir filtros, 1 filtro activo',
    );

    await fireEvent.press(screen.getByTestId('chip-cuatro-mas'));
    expect(screen.getByTestId('contador-filtros')).toHaveTextContent('2');
    expect(screen.getByTestId('boton-filtros').props.accessibilityLabel).toBe(
      'Abrir filtros, 2 filtros activos',
    );

    await act(async () => cambiarFiltros({ orden: 'valoracion' }));
    expect(screen.getByTestId('contador-filtros')).toHaveTextContent('2');

    await fireEvent.press(screen.getByTestId('chip-todo'));
    await waitFor(() => expect(screen.queryByTestId('contador-filtros')).toBeNull());
  });
});
