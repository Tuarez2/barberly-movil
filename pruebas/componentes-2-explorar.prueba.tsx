// Componentes de la App 2.0 para Explorar y el detalle (T2.16, D-26).
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { processColor, Text } from 'react-native';

import { BarraAgenda } from '@/agenda/barra-agenda';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import {
  MarcoNavFlotante,
  ProveedorAlturaNav,
  useMargenNavFlotante,
  useOcultarMenu,
  usePestanaPrevia,
} from '@/componentes/marco-nav-flotante';
import { Pestanas } from '@/componentes/pestanas';
import { PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { colores, ForzarModo, sombras } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { capaVisual } from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, replace: mockReemplazar }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const claro = colores.claro;

function estiloPlano(elemento: Parameters<typeof capaVisual>[0]) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(capaVisual(elemento).props.style);
}

// Color opaco del último tramo del velo, leído del degradado SVG ya procesado.
function colorFinalDelVelo(nodo: unknown): number | undefined {
  if (!nodo || typeof nodo !== 'object') return undefined;
  if (Array.isArray(nodo)) return nodo.map(colorFinalDelVelo).find((color) => color !== undefined);
  const { type, props, children } = nodo as {
    type?: unknown;
    props?: { gradient?: number[] };
    children?: unknown;
  };
  if (type === 'RNSVGLinearGradient') return Number(props?.gradient?.at(-1)) >>> 0;
  return colorFinalDelVelo(children);
}

beforeEach(() => jest.clearAllMocks());

describe('App 2.0: Chip (3:25 y 3:27)', () => {
  it('el activo lleva borde de tinta sobre la superficie', async () => {
    await render(<Chip etiqueta="Abierta ahora" seleccionado alPresionar={jest.fn()} />);

    expect(estiloPlano(screen.getByRole('button', { name: 'Abierta ahora' }))).toMatchObject({
      backgroundColor: claro.colorSuperficie,
      borderColor: claro.colorTinta,
      borderWidth: 1.5,
    });
  });
});

describe('App 2.0: Pestanas (56:155)', () => {
  const opciones = [
    { clave: 'servicios', etiqueta: 'Servicios' },
    { clave: 'barberos', etiqueta: 'Barberos' },
  ] as const;

  it('marca la activa y cambia con un toque háptico', async () => {
    const alElegir = jest.fn();
    await render(<Pestanas opciones={opciones} activa="servicios" alElegir={alElegir} />);

    expect(screen.getByRole('tab', { name: 'Servicios' }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByRole('tab', { name: 'Servicios' })).toHaveStyle({
      backgroundColor: claro.colorTinta,
      borderColor: claro.colorTinta,
    });
    expect(screen.getByText('Servicios')).toHaveStyle({ color: claro.colorFondo });
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(alElegir).toHaveBeenCalledWith('barberos');
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('tocar la activa no hace nada', async () => {
    const alElegir = jest.fn();
    await render(<Pestanas opciones={opciones} activa="servicios" alElegir={alElegir} />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    expect(alElegir).not.toHaveBeenCalled();
  });
});

describe('App 2.0: BarraInferior (56:184)', () => {
  it('muestra el dato y la acción', async () => {
    const alPresionar = jest.fn();
    await render(
      <BarraInferior etiqueta="Desde" valor="$8.00">
        <Boton etiqueta="Reservar" alPresionar={alPresionar} />
      </BarraInferior>,
    );

    expect(screen.getByText('Desde')).toBeTruthy();
    expect(screen.getByText('$8.00')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('sin valor deja el botón solo', async () => {
    await render(
      <BarraInferior>
        <Boton etiqueta="Confirmar cita" alPresionar={jest.fn()} />
      </BarraInferior>,
    );

    expect(screen.queryByText('Desde')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  });
});

describe('T10.60: marco flotante compartido (70:842 y 77:1022)', () => {
  function propsBarra(rutas: string[], index: number) {
    const emit = jest.fn(() => ({ defaultPrevented: false }));
    const navigateToTab = jest.fn();
    const props = {
      state: {
        index,
        routes: rutas.map((name) => ({ key: `${name}-1`, name })),
      },
      emitter: { emit },
      navigateToTab,
    } as unknown as BottomTabBarProps;
    return { props, emit, navigateToTab };
  }

  it('cambia entre las pestañas del cliente y re-emite tabPress en la activa', async () => {
    const { props, emit, navigateToTab } = propsBarra(['explorar', 'citas', 'asesor', 'perfil'], 0);
    await render(<MarcoNavFlotante {...props} pestanas={PESTANAS_CLIENTE} />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Explorar' }));
    expect(emit).toHaveBeenLastCalledWith({
      type: 'tabPress',
      target: 'explorar-1',
      canPreventDefault: true,
    });
    expect(navigateToTab).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('tab', { name: 'Mis citas' }));
    expect(navigateToTab).toHaveBeenCalledWith('citas-1');
    await fireEvent.press(screen.getByRole('tab', { name: 'Asesor' }));
    expect(navigateToTab).toHaveBeenCalledWith('asesor-1');
    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    expect(navigateToTab).toHaveBeenCalledWith('perfil-1');
  });

  it.each(['claro', 'oscuro'] as const)(
    'usa la misma geometría, sombra y colores en ambos roles en modo %s',
    async (modo) => {
      const { props } = propsBarra(['explorar', 'citas', 'asesor', 'perfil'], 0);
      const vista = await render(
        <ForzarModo modo={modo}>
          <MarcoNavFlotante {...props} pestanas={PESTANAS_CLIENTE} />
        </ForzarModo>,
      );
      const paleta = colores[modo];
      const barra = estiloPlano(screen.getByTestId('nav-flotante'));
      expect(barra).toMatchObject({
        backgroundColor: modo === 'claro' ? paleta.colorSuperficie : paleta.colorFondo,
        borderColor: paleta.colorBorde,
        borderWidth: 1,
        minHeight: 68,
        shadowOpacity: modo === 'claro' ? sombras.sombraNavClara.shadowOpacity : 0.28,
      });
      expect(estiloPlano(screen.getByText('Mis citas')).color).toBe(paleta.colorTextoSecundario);
      expect(estiloPlano(screen.getByTestId('pildora-explorar')).backgroundColor).toBe(
        paleta.colorPrimario,
      );

      await vista.rerender(
        <ForzarModo modo={modo}>
          <BarraAgenda {...propsBarra(['hoy', 'semana', 'perfil'], 1).props} />
        </ForzarModo>,
      );
      expect(estiloPlano(screen.getByTestId('nav-flotante'))).toEqual(barra);
      expect(screen.getByRole('tab', { name: 'Semana' })).toBeSelected();
      expect(estiloPlano(screen.getByTestId('pildora-semana')).backgroundColor).toBe(
        paleta.colorPrimario,
      );
      expect(screen.getByRole('button', { name: 'Agenda' })).toBeOnTheScreen();
    },
  );

  it('D-127: el menú se oculta solo en el Asesor a pantalla completa y vuelve después', async () => {
    const rutas = ['explorar', 'citas', 'asesor', 'perfil'];
    function Pantalla({ completa }: { completa: boolean }) {
      useOcultarMenu(completa);
      return null;
    }
    const marco = (index: number, completa: boolean) => (
      <ProveedorAlturaNav>
        <Pantalla completa={completa} />
        <MarcoNavFlotante {...propsBarra(rutas, index).props} pestanas={PESTANAS_CLIENTE} />
      </ProveedorAlturaNav>
    );
    const vista = await render(marco(2, false));

    for (const [index, completa, oculto] of [
      [2, false, false],
      [2, true, true],
      [0, true, false],
      [2, false, false],
    ] as const) {
      await vista.rerender(marco(index, completa));
      const menu = screen.getByTestId('menu-flotante', { includeHiddenElements: true });
      expect(menu.props.accessibilityElementsHidden).toBe(oculto);
      expect(menu.props.pointerEvents).toBe(oculto ? 'none' : 'box-none');
      expect(screen.queryByTestId('nav-flotante') === null).toBe(oculto);
      // Siempre con los colores de la app: ya no se oscurece con la cámara.
      expect(
        estiloPlano(screen.getByTestId('nav-flotante', { includeHiddenElements: true })),
      ).toMatchObject({ backgroundColor: claro.colorSuperficie });
      if (!oculto) {
        expect(colorFinalDelVelo(vista.toJSON())).toBe(
          Number(processColor(claro.colorFondo)) >>> 0,
        );
      }
    }
  });

  it('D-127: recuerda la pestaña en la que se estaba antes de entrar al Asesor', async () => {
    const rutas = ['explorar', 'citas', 'asesor', 'perfil'];
    let previa: () => string | null = () => null;
    function Leer() {
      previa = usePestanaPrevia();
      return null;
    }
    const marco = (index: number) => (
      <ProveedorAlturaNav>
        <Leer />
        <MarcoNavFlotante {...propsBarra(rutas, index).props} pestanas={PESTANAS_CLIENTE} />
      </ProveedorAlturaNav>
    );
    const vista = await render(marco(2));
    expect(previa()).toBeNull();

    for (const [index, esperada] of [
      [1, 'citas'],
      [2, 'citas'],
      [3, 'perfil'],
      [2, 'perfil'],
      [0, 'explorar'],
    ] as const) {
      await vista.rerender(marco(index));
      expect(previa()).toBe(esperada);
    }
  });

  it('aumenta el margen reservado cuando crece la altura medida de la barra', async () => {
    function MedirContenido() {
      return <Text testID="margen-del-contenido">{useMargenNavFlotante()}</Text>;
    }

    const { props } = propsBarra(['explorar', 'citas', 'asesor', 'perfil'], 0);
    await render(
      <ProveedorAlturaNav>
        <MedirContenido />
        <MarcoNavFlotante {...props} pestanas={PESTANAS_CLIENTE} />
      </ProveedorAlturaNav>,
    );
    const barra = screen.getByTestId('medida-nav-flotante');
    await fireEvent(barra, 'layout', { nativeEvent: { layout: { height: 68 } } });
    const margen = Number(screen.getByTestId('margen-del-contenido').props.children);
    await fireEvent(barra, 'layout', { nativeEvent: { layout: { height: 95 } } });
    expect(screen.getByTestId('margen-del-contenido')).toHaveTextContent(String(margen + 27));
  });

  it('navega entre las pestañas del barbero y abre Bloquear horario desde el botón «+»', async () => {
    const { props, navigateToTab } = propsBarra(['hoy', 'semana', 'perfil'], 0);
    await render(<BarraAgenda {...props} />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Semana' }));
    expect(navigateToTab).toHaveBeenCalledWith('semana-1');
    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    expect(navigateToTab).toHaveBeenCalledWith('perfil-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Agenda' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Bloquear horario' }));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/bloquear',
      params: {},
    });
  });

  it('D-107: «Registrar cita» del menú abre el flujo con la fecha que se ve en Hoy', async () => {
    const { props } = propsBarra(['hoy', 'semana', 'perfil'], 0);
    const conFecha = {
      ...props,
      state: {
        ...props.state,
        routes: props.state.routes.map((ruta) =>
          ruta.name === 'hoy' ? { ...ruta, params: { fecha: '2026-12-01' } } : ruta,
        ),
      },
    } as BottomTabBarProps;
    const { unmount } = await render(<BarraAgenda {...conFecha} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Agenda' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Registrar cita' }));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/citas/nueva',
      params: { fecha: '2026-12-01' },
    });
    unmount();

    // En Hoy sin otra fecha abierta, el flujo parte de hoy.
    await render(<BarraAgenda {...props} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Agenda' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Registrar cita' }));
    expect(mockEmpujar).toHaveBeenLastCalledWith({
      pathname: '/(barbero)/agenda/citas/nueva',
      params: {},
    });
  });
});
