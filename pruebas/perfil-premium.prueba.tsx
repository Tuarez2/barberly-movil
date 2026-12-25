// E4D.AF (T10.145, D-114): Perfil Premium (cliente y barbero), partición de nombre, cuadrícula
// adaptable (2 col / fila compacta), tarjeta de rol presionable en latón suave y fila del panel web.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet, useWindowDimensions } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import type { Invitacion, MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { calcularColumnasAccesos } from '@/perfil/cuadricula-accesos';
import { partirNombrePerfil } from '@/perfil/nombre-perfil';
import { TarjetaRol } from '@/perfil/tarjeta-rol';
import { colores, conAlfa, ForzarModo, tipografia } from '@/tema';
import { fuentes } from '@/tema/tipografia';
import { textos } from '@/textos';
import { abrirEnlacePanel } from '@/utilidades/panel-web';

import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { capaVisual, renderConConsultas } from './utilidades';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { metodos, type MetodosSimulados } from './metodos-falsos';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockSalir = jest.fn(async () => undefined);
const mockCambiarConsentimiento = jest.fn();
const mockResetConsentimiento = jest.fn();
let mockSegmentos: string[] = ['(cliente)', '(pestanas)', 'perfil'];
let mockPerfil: PerfilUsuario;
let mockActiva: MembresiaUsuario | null = null;
let mockInvitaciones: Invitacion[] = [];
let mockEstadoConsentimiento: {
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
} = { isPending: false, isSuccess: false, isError: false, error: null };

const BARBERIA_A = '11111111-1111-4111-8111-111111111111';
const BARBERIA_B = '22222222-2222-4222-8222-222222222222';
const BARBERO_1 = '33333333-3333-4333-8333-333333333333';

const MEMBRESIA_BARBERO: MembresiaUsuario = {
  id: 'm-barbero-1',
  rol: 'BARBERO',
  barberoId: BARBERO_1,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA_A, nombre: 'Barbería Central' },
};

const MEMBRESIA_BARBERO_SIN_PERFIL: MembresiaUsuario = {
  ...MEMBRESIA_BARBERO,
  id: 'm-barbero-sin-perfil',
  barberoId: null,
};

const MEMBRESIA_PROPIETARIO_Z: MembresiaUsuario = {
  id: 'm-prop-z',
  rol: 'PROPIETARIO',
  barberoId: null,
  puedeEditarHorario: null,
  barberia: { id: BARBERIA_A, nombre: 'Barbería Zeta' },
};

const MEMBRESIA_PROPIETARIO_A: MembresiaUsuario = {
  id: 'm-prop-a',
  rol: 'PROPIETARIO',
  barberoId: null,
  puedeEditarHorario: null,
  barberia: { id: BARBERIA_B, nombre: 'Barbería Alfa' },
};

function crearPerfil(parcial: Partial<PerfilUsuario> = {}): PerfilUsuario {
  return {
    id: 'u1',
    nombre: 'Andrés Molina',
    correo: 'andres@barlis.test',
    telefono: '+593981000101',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: null,
    pruebasIaRestantes: 6,
    renuevaEn: '2027-01-01T05:00:00.000Z',
    notificacionesNoLeidas: 0,
    membresias: [],
    ...parcial,
  };
}

let mockDimensiones = { width: 390, height: 844, scale: 3, fontScale: 1 };

jest.mock('@/api/metodos-acceso', () => ({ useMetodosAcceso: jest.fn() }));

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.defineProperty(
    Object.create(Object.getPrototypeOf(actual), Object.getOwnPropertyDescriptors(actual)),
    'useWindowDimensions',
    {
      configurable: true,
      enumerable: true,
      value: jest.fn(() => mockDimensiones),
    },
  );
});

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/api/invitaciones', () => ({
  useMisInvitaciones: () => ({ data: mockInvitaciones }),
}));

jest.mock('@/api/asesor', () => ({
  useCambiarConsentimientoIa: () => ({
    mutate: mockCambiarConsentimiento,
    reset: mockResetConsentimiento,
    ...mockEstadoConsentimiento,
  }),
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: mockPerfil,
    activa: mockActiva,
    salir: mockSalir,
  }),
}));

jest.mock('@/utilidades/panel-web', () => ({
  ...jest.requireActual('@/utilidades/panel-web'),
  abrirEnlacePanel: jest.fn(async () => undefined),
}));

const conMetodos = (formas: Parameters<typeof metodos>[0]) =>
  jest.mocked(useMetodosAcceso).mockReturnValue(metodos(formas) as unknown as MetodosSimulados);

describe('E4D.AF (T10.145, D-114): partirNombrePerfil', () => {
  it('limpia espacios al inicio, al final y repetidos, y no aplica cursiva a una sola palabra', () => {
    expect(partirNombrePerfil('  Kevin  ')).toEqual(['Kevin']);
    expect(partirNombrePerfil('   ')).toEqual(['']);
  });

  it('pone la última palabra en cursiva sin rojo en nombres de dos o más palabras', () => {
    expect(partirNombrePerfil('  Andrés   Molina  ')).toEqual(['Andrés ', { texto: 'Molina' }]);
    expect(partirNombrePerfil('María   José   de  la   Cruz')).toEqual([
      'María José de la ',
      { texto: 'Cruz' },
    ]);
  });
});

describe('E4D.AF (T10.145, D-114): calcularColumnasAccesos', () => {
  const titulosBarbero = [
    textos.perfil.accesos.disponibilidadTitulo,
    textos.perfil.accesos.enlaceTitulo,
    textos.perfil.accesos.trabajosTitulo,
    textos.perfil.accesos.redesTitulo,
  ];
  const titulosCliente = [
    textos.perfil.accesos.favoritasTitulo,
    textos.perfil.accesos.listaEsperaTitulo,
  ];

  it('respeta exactamente el límite en modo barbero: 371 → 1 columna y 372 → 2 columnas (letra 1,0)', () => {
    expect(calcularColumnasAccesos(371, 1, titulosBarbero)).toBe(1);
    expect(calcularColumnasAccesos(372, 1, titulosBarbero)).toBe(2);
  });

  it.each([
    ['barbero', titulosBarbero, 360, 1.0, 1],
    ['barbero', titulosBarbero, 390, 1.0, 2],
    ['barbero', titulosBarbero, 360, 1.3, 1],
    ['barbero', titulosBarbero, 390, 1.3, 1],
    ['cliente', titulosCliente, 360, 1.0, 2],
    ['cliente', titulosCliente, 390, 1.0, 2],
    ['cliente', titulosCliente, 360, 1.3, 1],
    ['cliente', titulosCliente, 390, 1.3, 1],
  ] as const)(
    '%s con ancho %i y letra %f usa %i columna(s)',
    (_rol, titulos, ancho, escala, esperado) => {
      expect(calcularColumnasAccesos(ancho, escala, titulos)).toBe(esperado);
    },
  );
});

describe('E4D.AF (T10.145, D-114): Perfil Premium (cliente y barbero)', () => {
  const panelOriginal = process.env.EXPO_PUBLIC_URL_PANEL;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSegmentos = ['(cliente)', '(pestanas)', 'perfil'];
    mockPerfil = crearPerfil();
    mockActiva = null;
    mockInvitaciones = [];
    mockEstadoConsentimiento = {
      isPending: false,
      isSuccess: false,
      isError: false,
      error: null,
    };
    mockDimensiones = { width: 390, height: 844, scale: 3, fontScale: 1 };
    jest.mocked(useWindowDimensions).mockImplementation(() => mockDimensiones);
    conMetodos({ correo: false });
    delete process.env.EXPO_PUBLIC_URL_PANEL;
  });

  afterAll(() => {
    if (panelOriginal === undefined) delete process.env.EXPO_PUBLIC_URL_PANEL;
    else process.env.EXPO_PUBLIC_URL_PANEL = panelOriginal;
  });

  it('cliente sin membresía: cabecera abierta (avatar 64, sin campana, nombre completo), accesos con subtítulos y sin tarjeta de rol', async () => {
    mockPerfil = crearPerfil({ notificacionesNoLeidas: 2 });
    await renderConConsultas(<Perfil />);

    const avatar = screen.getByTestId('avatar-perfil-iniciales');
    expect(StyleSheet.flatten(avatar.props.style)).toMatchObject({ width: 64, height: 64 });
    expect(avatar.props).toMatchObject({
      accessible: true,
      accessibilityLabel: 'Foto de perfil de Andrés Molina',
    });
    expect(screen.queryByText('AM')).toBeNull();
    expect(screen.getByText('AM', { includeHiddenElements: true }).props.accessible).toBe(false);

    const nombre = screen.getByTestId('nombre-perfil');
    expect(nombre.props.accessibilityRole).toBe('header');
    expect(nombre.props.accessibilityLabel).toBe('Andrés Molina');
    expect(StyleSheet.flatten(screen.getByText('Molina').props.style).fontFamily).toBe(
      fuentes.fraunces600Cursiva,
    );

    expect(screen.queryByTestId('boton-notificaciones')).toBeNull();

    expect(screen.queryByTestId('boton-abrir-cambiar-rol')).toBeNull();
    expect(screen.queryByTestId('boton-abrir-cambiar-clave')).toBeNull();

    // Los accesos cargan sus datos; sin ellos queda el texto de siempre.
    await screen.findByText('Tus barberías');
    const favoritas = screen.getByTestId('boton-abrir-favoritas');
    expect(favoritas.props.accessibilityLabel).toBe('Favoritas. Tus barberías');
    expect(within(favoritas).getByText('Favoritas')).toBeTruthy();
    expect(within(favoritas).getByText('Tus barberías')).toBeTruthy();
    expect(StyleSheet.flatten(within(favoritas).getByText('Favoritas').props.style)).toMatchObject({
      fontSize: tipografia.enlace.fontSize,
      lineHeight: tipografia.enlace.lineHeight,
    });
    expect(
      StyleSheet.flatten(within(favoritas).getByText('Tus barberías').props.style),
    ).toMatchObject({
      fontSize: tipografia.ayuda.fontSize,
      lineHeight: tipografia.ayuda.lineHeight,
    });

    const listaEspera = screen.getByTestId('boton-abrir-lista-espera');
    expect(listaEspera.props.accessibilityLabel).toBe('Lista de espera. Días que esperas');
    expect(within(listaEspera).getByText('Días que esperas')).toBeTruthy();

    expect(within(screen.getByTestId('seccion-cuenta')).getByText('Avisos')).toBeTruthy();
    expect(
      within(screen.getByTestId('seccion-privacidad')).getByText('Ayuda y privacidad'),
    ).toBeTruthy();
  });

  it('D-142: «Contraseña» ocupa su sitio desde el inicio, con esqueleto y sin tocarse', async () => {
    jest.mocked(useMetodosAcceso).mockReturnValue({
      data: undefined,
      isError: false,
    } as unknown as MetodosSimulados);
    mockPerfil = crearPerfil();
    await renderConConsultas(<Perfil />);

    const fila = screen.getByTestId('fila-contrasena-pendiente');
    expect(within(fila).getByText(textos.perfil.contrasena)).toBeTruthy();
    expect(fila.props.accessibilityRole).not.toBe('button');
    expect(screen.queryByTestId('boton-abrir-cambiar-clave')).toBeNull();
  });

  it('D-142: con solo Google dice «Entras con Google», sin flecha y sin tocarse', async () => {
    conMetodos({ correo: false, google: true });
    mockPerfil = crearPerfil();
    await renderConConsultas(<Perfil />);

    const fila = screen.getByTestId('fila-entra-con-google');
    expect(within(fila).getByText('Entras con Google')).toBeTruthy();
    expect(
      within(fila).queryByTestId('icono-siguiente', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
    await fireEvent.press(fila);
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(screen.queryByTestId('boton-abrir-cambiar-clave')).toBeNull();
  });

  it('D-142: si no se puede saber cómo entra, «Contraseña» se puede tocar', async () => {
    conMetodos('sin-respuesta');
    mockPerfil = crearPerfil();
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-abrir-cambiar-clave'));
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
  });

  it('muestra Contraseña solo con proveedor correo y respeta nombres de una palabra y largos', async () => {
    conMetodos({ correo: true });
    mockPerfil = crearPerfil({ nombre: 'Kevin' });
    const vistaCorta = await renderConConsultas(<Perfil />);

    expect(
      within(screen.getByTestId('boton-abrir-cambiar-clave')).getByText('Contraseña'),
    ).toBeTruthy();
    const nombreCorto = screen.getByTestId('nombre-perfil');
    expect(nombreCorto.props.accessibilityLabel).toBe('Kevin');
    expect(StyleSheet.flatten(nombreCorto.props.style).fontFamily).not.toBe(
      fuentes.fraunces600Cursiva,
    );
    await vistaCorta.unmount();

    mockPerfil = crearPerfil({ nombre: 'Sebastián Alejandro Villavicencio Mendoza' });
    await renderConConsultas(<Perfil />);
    const nombreLargo = screen.getByTestId('nombre-perfil');
    expect(nombreLargo.props.accessibilityLabel).toBe('Sebastián Alejandro Villavicencio Mendoza');
    expect(nombreLargo.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText('Mendoza').props.style).fontFamily).toBe(
      fuentes.fraunces600Cursiva,
    );
  });

  it('cliente que también es barbero muestra la tarjeta de rol presionable completa y abre Cambiar rol', async () => {
    mockPerfil = crearPerfil({ membresias: [MEMBRESIA_BARBERO] });
    await renderConConsultas(<Perfil />);

    const tarjetaRol = screen.getByTestId('boton-abrir-cambiar-rol');
    expect(tarjetaRol.props.accessibilityRole).toBe('button');
    expect(tarjetaRol.props.accessibilityLabel).toBe('Usas Barlis como cliente. Cambiar');
    expect(within(tarjetaRol).getByText('Usas Barlis como')).toBeTruthy();
    expect(within(tarjetaRol).getByText('Cliente')).toBeTruthy();
    expect(within(tarjetaRol).getByText('Cambiar')).toBeTruthy();

    await fireEvent.press(tarjetaRol);
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/cambiar-rol');
  });

  it('barbero con barberoId muestra tarjeta de rol, sin campana y los 4 accesos en orden exacto en 2 columnas (390 / 1,0)', async () => {
    mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
    mockPerfil = crearPerfil({
      membresias: [MEMBRESIA_BARBERO],
      consentimientoIaEn: '2026-12-01T10:00:00.000Z',
    });
    mockActiva = MEMBRESIA_BARBERO;
    await renderConConsultas(<Perfil />);

    const tarjetaRol = screen.getByTestId('boton-abrir-cambiar-rol');
    expect(tarjetaRol.props.accessibilityLabel).toBe(
      'Trabajas como barbero en Barbería Central. Cambiar',
    );
    expect(within(tarjetaRol).getByText('Barbería Central')).toBeTruthy();

    expect(screen.queryByTestId('boton-notificaciones')).toBeNull();

    const idsAccesos = screen
      .getAllByTestId(/^boton-abrir-(mi-disponibilidad|mi-enlace|mis-trabajos|mis-redes)$/)
      .map((nodo) => nodo.props.testID);
    expect(idsAccesos).toEqual([
      'boton-abrir-mi-disponibilidad',
      'boton-abrir-mi-enlace',
      'boton-abrir-mis-trabajos',
      'boton-abrir-mis-redes',
    ]);

    // En 2 columnas con 4 accesos pares, ninguno usa fila compacta (sin flecha siguiente).
    for (const id of idsAccesos) {
      expect(
        within(screen.getByTestId(id)).queryByTestId('icono-siguiente', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
    }
    expect(screen.queryByTestId('boton-abrir-retirar-consentimiento')).toBeNull();
  });

  it('barbero sin barberoId muestra 3 accesos y el último (Mis redes) usa formato compacto a todo el ancho', async () => {
    mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
    mockPerfil = crearPerfil({ membresias: [MEMBRESIA_BARBERO_SIN_PERFIL] });
    mockActiva = MEMBRESIA_BARBERO_SIN_PERFIL;
    await renderConConsultas(<Perfil />);

    expect(screen.queryByTestId('boton-abrir-mi-enlace')).toBeNull();
    const ids = screen
      .getAllByTestId(/^boton-abrir-(mi-disponibilidad|mis-trabajos|mis-redes)$/)
      .map((nodo) => nodo.props.testID);
    expect(ids).toEqual([
      'boton-abrir-mi-disponibilidad',
      'boton-abrir-mis-trabajos',
      'boton-abrir-mis-redes',
    ]);

    const ultimo = screen.getByTestId('boton-abrir-mis-redes');
    expect(StyleSheet.flatten(capaVisual(ultimo).props.style)).toMatchObject({
      flexDirection: 'row',
      minHeight: 64,
    });
    expect(
      within(ultimo).getByTestId('icono-siguiente', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('en 360 (barbero) o con letra 1,3 (cliente y barbero), los accesos pasan a formato compacto de 1 columna', async () => {
    mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
    mockPerfil = crearPerfil({ membresias: [MEMBRESIA_BARBERO] });
    mockActiva = MEMBRESIA_BARBERO;
    mockDimensiones = { width: 360, height: 720, scale: 2, fontScale: 1 };

    const vista = await renderConConsultas(<Perfil />);
    for (const id of [
      'boton-abrir-mi-disponibilidad',
      'boton-abrir-mi-enlace',
      'boton-abrir-mis-trabajos',
      'boton-abrir-mis-redes',
    ]) {
      const acceso = screen.getByTestId(id);
      expect(StyleSheet.flatten(capaVisual(acceso).props.style)).toMatchObject({
        flexDirection: 'row',
        minHeight: 64,
      });
      expect(
        within(acceso).getByTestId('icono-siguiente', { includeHiddenElements: true }),
      ).toBeTruthy();
    }
    await vista.unmount();

    mockSegmentos = ['(cliente)', '(pestanas)', 'perfil'];
    mockPerfil = crearPerfil();
    mockActiva = null;
    mockDimensiones = { width: 390, height: 844, scale: 3, fontScale: 1.3 };
    await renderConConsultas(<Perfil />);
    for (const id of ['boton-abrir-favoritas', 'boton-abrir-lista-espera']) {
      const acceso = screen.getByTestId(id);
      expect(StyleSheet.flatten(capaVisual(acceso).props.style)).toMatchObject({
        flexDirection: 'row',
        minHeight: 64,
      });
    }
  });

  it('fila del panel web cubre los 6 casos (no propietario, propietario de 1 y de varias; con y sin URL) sin reordenar', async () => {
    // 1) No propietario sin URL → no se muestra ni deja una Entrada vacía en el ScrollView.
    mockPerfil = crearPerfil({ membresias: [] });
    let vista = await renderConConsultas(<Perfil />);
    expect(screen.queryByTestId('tarjeta-tengo-barberia')).toBeNull();
    expect(screen.queryByTestId('fila-barberias-propietario')).toBeNull();
    const raizJson = screen.toJSON() as {
      children: { type: string; children?: { children?: { children?: unknown[] }[] }[] }[];
    };
    const scrollJson = raizJson.children.find((nodo) => nodo.type === 'RCTScrollView');
    const hijosContenido = scrollJson?.children?.[0]?.children ?? [];
    expect(hijosContenido.length).toBeGreaterThan(0);
    expect(
      hijosContenido.filter((nodo) => !nodo.children || nodo.children.length === 0),
    ).toHaveLength(0);
    await vista.unmount();

    // 2) No propietario con URL → ¿Tienes una barbería? con enlace.
    process.env.EXPO_PUBLIC_URL_PANEL = 'https://panel.barlis.test';
    vista = await renderConConsultas(<Perfil />);
    const enlaceNoProp = screen.getByTestId('tarjeta-tengo-barberia');
    expect(enlaceNoProp.props.accessibilityRole).toBe('link');
    expect(within(enlaceNoProp).getByText('¿Tienes una barbería?')).toBeTruthy();
    expect(
      StyleSheet.flatten(within(enlaceNoProp).getByText('¿Tienes una barbería?').props.style),
    ).toMatchObject({ fontSize: tipografia.cuerpoFuerte.fontSize });
    expect(
      StyleSheet.flatten(
        within(enlaceNoProp).getByText('Adminístrala desde el panel web.').props.style,
      ),
    ).toMatchObject({ fontSize: tipografia.textoChico.fontSize });
    await fireEvent.press(enlaceNoProp);
    expect(abrirEnlacePanel).toHaveBeenCalledTimes(1);
    await vista.unmount();

    // 3) Propietario de una con URL → «Administra Barbería Zeta» con enlace.
    mockPerfil = crearPerfil({ membresias: [MEMBRESIA_PROPIETARIO_Z] });
    vista = await renderConConsultas(<Perfil />);
    const enlaceUna = screen.getByTestId('tarjeta-tengo-barberia');
    expect(enlaceUna.props.accessibilityRole).toBe('link');
    expect(within(enlaceUna).getByText('Administra Barbería Zeta')).toBeTruthy();
    expect(
      within(enlaceUna).getByTestId('icono-enlaceExterno', { includeHiddenElements: true }),
    ).toBeTruthy();
    await vista.unmount();

    // 4) Propietario de una sin URL → nombre, no presionable, sin icono externo.
    delete process.env.EXPO_PUBLIC_URL_PANEL;
    vista = await renderConConsultas(<Perfil />);
    expect(screen.queryByTestId('tarjeta-tengo-barberia')).toBeNull();
    const filaUna = screen.getByTestId('fila-barberias-propietario');
    expect(filaUna.props.accessibilityRole).toBeUndefined();
    expect(filaUna.props.onPress).toBeUndefined();
    expect(within(filaUna).getByText('Barbería Zeta')).toBeTruthy();
    expect(
      within(filaUna).queryByTestId('icono-enlaceExterno', { includeHiddenElements: true }),
    ).toBeNull();
    await vista.unmount();

    // 5) Propietario de varias con URL → «Tus barberías» y nombres en el orden de la API (Zeta antes que Alfa).
    process.env.EXPO_PUBLIC_URL_PANEL = 'https://panel.barlis.test';
    mockPerfil = crearPerfil({
      membresias: [MEMBRESIA_PROPIETARIO_Z, MEMBRESIA_PROPIETARIO_A],
    });
    vista = await renderConConsultas(<Perfil />);
    const enlaceVarias = screen.getByTestId('tarjeta-tengo-barberia');
    expect(within(enlaceVarias).getByText('Tus barberías')).toBeTruthy();
    expect(within(enlaceVarias).getByText('Barbería Zeta · Barbería Alfa')).toBeTruthy();
    await vista.unmount();

    // 6) Propietario de varias sin URL → «Tus barberías» y nombres, sin enlace ni icono externo.
    delete process.env.EXPO_PUBLIC_URL_PANEL;
    await renderConConsultas(<Perfil />);
    expect(screen.queryByTestId('tarjeta-tengo-barberia')).toBeNull();
    const filaVarias = screen.getByTestId('fila-barberias-propietario');
    expect(filaVarias.props.onPress).toBeUndefined();
    expect(within(filaVarias).getByText('Tus barberías')).toBeTruthy();
    expect(within(filaVarias).getByText('Barbería Zeta · Barbería Alfa')).toBeTruthy();
    expect(
      within(filaVarias).queryByTestId('icono-enlaceExterno', { includeHiddenElements: true }),
    ).toBeNull();
  });

  it.each(['claro', 'oscuro'] as const)(
    'TarjetaRol usa tokens de contraste en modo %s y envuelve nombres largos sin desplazar Cambiar',
    async (modo) => {
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <TarjetaRol
            esBarbero
            nombreBarberia="Barbería Clásica Artesanal del Malecón Simón Bolívar"
            alCambiar={jest.fn()}
          />
        </ForzarModo>,
      );

      const boton = screen.getByTestId('boton-abrir-cambiar-rol');
      expect(StyleSheet.flatten(capaVisual(boton).props.style)).toMatchObject({
        backgroundColor: conAlfa(colores[modo].colorAcento, 0.14),
        borderColor: conAlfa(colores[modo].colorAcento, 0.45),
      });
      const etiquetaSuperior = screen.getByText('Trabajas como barbero en');
      expect(StyleSheet.flatten(etiquetaSuperior.props.style).color).toBe(
        colores[modo].colorAcentoTexto,
      );
      const accionCambiar = screen.getByText('Cambiar');
      expect(StyleSheet.flatten(accionCambiar.props.style)).toMatchObject({
        flexShrink: 0,
        color: colores[modo].colorTinta,
      });
    },
  );

  it('conserva errores dentro de las hojas de retirar consentimiento y cerrar sesión, y aviso-consentimiento-retirado', async () => {
    mockPerfil = crearPerfil({ consentimientoIaEn: '2026-12-01T10:00:00.000Z' });
    mockEstadoConsentimiento = {
      isPending: false,
      isSuccess: false,
      isError: true,
      error: new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'),
    };
    mockSalir.mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'Sin conexión'));

    const vistaErrores = await renderConConsultas(<Perfil />);
    await fireEvent.press(screen.getByTestId('boton-abrir-retirar-consentimiento'));
    expect(screen.getByTestId('aviso-retirar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-mantener-consentimiento'));

    await fireEvent.press(screen.getByTestId('boton-cerrar-sesion'));
    await fireEvent.press(screen.getByTestId('hoja-cerrar-sesion-confirmar'));
    await waitFor(() => expect(screen.getByTestId('hoja-cerrar-sesion-error')).toBeTruthy());
    await vistaErrores.unmount();

    mockPerfil = crearPerfil({ consentimientoIaEn: null });
    mockEstadoConsentimiento = {
      isPending: false,
      isSuccess: true,
      isError: false,
      error: null,
    };
    await renderConConsultas(<Perfil />);
    expect(screen.getByTestId('aviso-consentimiento-retirado')).toBeTruthy();
  });
});
