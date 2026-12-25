// T10.318 (ajusta D-142): sin destello claro al cambiar de pantalla. La navegación usa los colores de
// la app, el detalle de barbería sigue transparente y en las pestañas la que sale queda opaca.
import { router, Slot, Stack, useTheme } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as SystemUI from 'expo-system-ui';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import * as SecureStore from 'expo-secure-store';

import { TemaNavegacion, temaNavegacion } from '@/componentes/tema-navegacion';
import { aparecer, quieta } from '@/componentes/transicion-pestanas';
import { colores, ProveedorTema, useTema } from '@/tema';

import LayoutBarbero from '../app/(barbero)/agenda/(pestanas)/_layout';
import LayoutCliente from '../app/(cliente)/_layout';
import LayoutCitas from '../app/(cliente)/(pestanas)/_layout';

interface Cuadro {
  enfocada: string;
  interpoladores: Record<string, unknown>;
  animacion: string | undefined;
}
const mockCuadros: Cuadro[] = [];

interface PropiedadesBarra {
  state: { index: number; routes: { key: string; name: string }[] };
  descriptors: Record<string, { options: Record<string, unknown> }>;
}
// Las barras de pestañas se reemplazan por una que anota las opciones de cada dibujado.
function mockAnotar({ state, descriptors }: PropiedadesBarra) {
  const enfocada = state.routes[state.index]!;
  mockCuadros.push({
    enfocada: enfocada.name,
    interpoladores: Object.fromEntries(
      state.routes.map((ruta) => [
        ruta.name,
        descriptors[ruta.key]!.options.sceneStyleInterpolator,
      ]),
    ),
    animacion: descriptors[enfocada.key]!.options.animation as string | undefined,
  });
  return null;
}
jest.mock('@/componentes/marco-nav-flotante', () => ({
  MarcoNavFlotante: (props: PropiedadesBarra) => mockAnotar(props),
  ProveedorAlturaNav: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/agenda/barra-agenda', () => ({
  BarraAgenda: (props: PropiedadesBarra) => mockAnotar(props),
}));
jest.mock('@/notificaciones/consentimiento-volver', () => ({ ConsentimientoVolver: () => null }));
jest.mock('@/sesion/pedir-cuenta', () => ({
  ProveedorPedirCuenta: ({ children }: { children: unknown }) => children,
  usePedirCuenta: () => () => false,
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({ estado: 'sin-sesion', invitado: true, perfil: undefined, activa: undefined }),
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn() }));
// La preferencia guardada es «oscuro» y el teléfono de la prueba está en claro.
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));

const pintarVentana = jest.mocked(SystemUI.setBackgroundColorAsync);

beforeEach(async () => {
  jest.restoreAllMocks();
  mockCuadros.length = 0;
  pintarVentana.mockReset();
  pintarVentana.mockResolvedValue(undefined);
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('oscuro');
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
});

function Muestra() {
  const tema = useTheme();
  const { cambiarPreferencia } = useTema();
  return (
    <Pressable onPress={() => cambiarPreferencia('claro')} testID="muestra">
      <Text testID="fondo">{String(tema.colors.background)}</Text>
    </Pressable>
  );
}

// El primer color de fondo que envuelve al elemento: el de su escena.
function fondoDeEscena(testID: string): unknown {
  let nodo = screen.getByTestId(testID).parent;
  while (nodo) {
    const color = StyleSheet.flatten(nodo.props.style)?.backgroundColor;
    if (color !== undefined) return color;
    nodo = nodo.parent;
  }
  return undefined;
}

function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <ProveedorTema>
      <TemaNavegacion>{children}</TemaNavegacion>
    </ProveedorTema>
  );
}

describe('T10.318: el tema de la navegación', () => {
  it.each(['claro', 'oscuro'] as const)('en %s usa los colores de la app', (modo) => {
    const tema = temaNavegacion(modo, colores[modo]);

    expect(tema.dark).toBe(modo === 'oscuro');
    expect(tema.colors).toEqual({
      primary: colores[modo].colorPrimario,
      background: colores[modo].colorFondo,
      card: colores[modo].colorSuperficie,
      text: colores[modo].colorTinta,
      border: colores[modo].colorBorde,
      notification: colores[modo].colorAviso,
    });
  });

  async function abrirPilas() {
    await renderRouter(
      {
        _layout: () => (
          <Raiz>
            <Slot />
          </Raiz>
        ),
        '(cliente)/_layout': LayoutCliente,
        '(cliente)/explorar': Muestra,
        '(cliente)/barberias/[id]/index': () => <Text testID="detalle">Detalle</Text>,
        '(auth)/_layout': () => <Stack />,
        '(auth)/bienvenida': () => <Text>Bienvenida</Text>,
      },
      { initialUrl: '/explorar' },
    );
    // La preferencia guardada (oscuro) se lee al arrancar.
    await waitFor(() =>
      expect(screen.getByTestId('fondo')).toHaveTextContent(colores.oscuro.colorFondo),
    );
  }

  it('las pilas sin fondo propio y la ventana siguen el modo al instante', async () => {
    await abrirPilas();
    expect(screen.getByTestId('fondo')).toHaveTextContent(colores.oscuro.colorFondo);
    expect(fondoDeEscena('muestra')).toBe(colores.oscuro.colorFondo);
    expect(pintarVentana).toHaveBeenLastCalledWith(colores.oscuro.colorFondo);

    await fireEvent.press(screen.getByTestId('muestra'));

    expect(screen.getByTestId('fondo')).toHaveTextContent(colores.claro.colorFondo);
    expect(fondoDeEscena('muestra')).toBe(colores.claro.colorFondo);
    expect(pintarVentana).toHaveBeenLastCalledWith(colores.claro.colorFondo);
  });

  it('si la ventana no se puede pintar, la app sigue', async () => {
    pintarVentana.mockRejectedValue(new Error('sin módulo'));

    await abrirPilas();

    expect(screen.getByTestId('fondo')).toHaveTextContent(colores.oscuro.colorFondo);
  });

  it('el detalle de barbería sigue transparente', async () => {
    await abrirPilas();

    await act(async () => router.push('/barberias/11111111-1111-4111-8111-111111111111'));

    expect(fondoDeEscena('detalle')).toBe('transparent');
  });
});

describe('T10.318: las pestañas', () => {
  const pantalla = () => <Text>Pestaña</Text>;
  const CASOS: {
    quien: string;
    rutas: Parameters<typeof renderRouter>[0];
    inicio: string;
    recorrido: string[];
  }[] = [
    {
      quien: 'del cliente',
      rutas: {
        '(cliente)/(pestanas)/_layout': LayoutCitas,
        '(cliente)/(pestanas)/explorar': pantalla,
        '(cliente)/(pestanas)/citas': pantalla,
        '(cliente)/(pestanas)/asesor': pantalla,
        '(cliente)/(pestanas)/perfil': pantalla,
      },
      inicio: '/citas',
      // De una pestaña posterior a una anterior, como en el video.
      recorrido: ['/explorar', '/perfil', '/citas'],
    },
    {
      quien: 'del barbero',
      rutas: {
        '(barbero)/agenda/(pestanas)/_layout': LayoutBarbero,
        '(barbero)/agenda/(pestanas)/hoy': pantalla,
        '(barbero)/agenda/(pestanas)/semana': pantalla,
        '(barbero)/agenda/(pestanas)/perfil': pantalla,
      },
      inicio: '/agenda/semana',
      recorrido: ['/agenda/hoy', '/agenda/perfil'],
    },
  ];

  async function recorrer({ rutas, inicio, recorrido }: (typeof CASOS)[number]) {
    await renderRouter(rutas, { initialUrl: inicio });
    for (const destino of recorrido) {
      await act(async () => router.navigate(destino as never));
    }
  }

  it.each(CASOS)(
    '$quien: en cada dibujado entra la enfocada y las demás no bajan su opacidad',
    async (caso) => {
      await recorrer(caso);

      expect(new Set(mockCuadros.map((c) => c.enfocada)).size).toBeGreaterThan(2);
      for (const cuadro of mockCuadros) {
        expect(cuadro.animacion).toBe('fade');
        for (const [nombre, interpolador] of Object.entries(cuadro.interpoladores)) {
          expect(interpolador).toBe(nombre === cuadro.enfocada ? aparecer : quieta);
        }
      }
    },
  );

  it.each(CASOS)('$quien: con «reducir movimiento» no hay animación', async (caso) => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);

    await recorrer(caso);

    for (const cuadro of mockCuadros) {
      expect(cuadro.animacion).toBe('none');
      expect(Object.values(cuadro.interpoladores).every((i) => i === undefined)).toBe(true);
    }
  });

  it('la que sale queda opaca en todo el recorrido; la que entra va de 0 a 1', () => {
    const opacidad = (interpolador: typeof quieta, progreso: number) =>
      (
        interpolador({ current: { progress: new Animated.Value(progreso) } }).sceneStyle
          .opacity as unknown as { __getValue: () => number }
      ).__getValue();

    for (const progreso of [-1, -0.5, 0, 0.5, 1]) expect(opacidad(quieta, progreso)).toBe(1);
    expect([-1, -0.5, 0, 0.5, 1].map((p) => opacidad(aparecer, p))).toEqual([0, 0.5, 1, 0.5, 0]);
  });
});
