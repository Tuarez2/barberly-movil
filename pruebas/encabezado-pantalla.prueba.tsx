// E4D.AF (T10.144, D-114): EncabezadoPantalla, icono ajustes, variante premium de
// PantallaFormulario y migración de Mis redes, Mi enlace y Eliminar mi cuenta.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';
import { withTiming } from 'react-native-reanimated';

import { pedir } from '@/api/cliente';
import type { MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { EncabezadoPantalla } from '@/componentes/encabezado-pantalla';
import { Icono } from '@/componentes/icono';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import PantallaEliminarCuenta from '@/perfil/pantalla-eliminar-cuenta';
import { colores, espacios, tipografia } from '@/tema';
import { fuentes } from '@/tema/tipografia';
import { textos } from '@/textos';
import { textosRedesSociales } from '@/textos/redes-sociales';

import EnlaceBarbero from '../app/(barbero)/agenda/perfil/enlace';
import RedesBarbero from '../app/(barbero)/agenda/perfil/redes';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

let mockReducir = false;

jest.mock('@/api/metodos-acceso', () => ({
  useMetodosAcceso: () => jest.requireActual('./metodos-falsos').metodos({ correo: true }),
}));

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReducir,
    withTiming: jest.fn(actual.withTiming),
  };
});

const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockPuedeVolver = jest.fn(() => true);
let mockSegmentos: string[] = ['(cliente)', 'perfil', 'eliminar-cuenta'];

const mockActiva: MembresiaUsuario = {
  id: 'm1',
  rol: 'BARBERO',
  barberoId: '22222222-2222-4222-8222-222222222222',
  puedeEditarHorario: false,
  barberia: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Barbería Centro' },
};

const mockPerfil: PerfilUsuario = {
  id: 'u1',
  nombre: 'Kevin Castillo',
  correo: 'kevin@barlis.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 6,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [mockActiva],
};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: mockPuedeVolver,
  }),
  useSegments: () => mockSegmentos,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    perfil: mockPerfil,
    activa: mockActiva,
    salir: jest.fn(),
  }),
}));

jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  pedir: jest.fn(),
}));

jest.mock('@/api/conexion', () => ({
  useEnLinea: () => true,
}));

jest.mock('@/firebase/acceso', () => ({
  googleNativoDisponible: () => false,
  reautenticarConCorreoParaEliminar: jest.fn(),
  reautenticarConGoogleParaEliminar: jest.fn(),
}));

jest.mock('@/perfil/tarjeta-enlace-barbero', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: Vista } = require('react-native') as typeof import('react-native');
  return {
    TarjetaEnlaceBarbero: () => <Vista testID="tarjeta-enlace-barbero" />,
  };
});

function buscarPropsScroll(nodo: unknown): Record<string, unknown> | null {
  if (!nodo || typeof nodo !== 'object') return null;
  if (Array.isArray(nodo)) {
    for (const item of nodo) {
      const hallado = buscarPropsScroll(item);
      if (hallado) return hallado;
    }
    return null;
  }
  const registro = nodo as { props?: Record<string, unknown>; children?: unknown[] };
  if (registro.props?.keyboardDismissMode === 'on-drag') return registro.props;
  return registro.children ? buscarPropsScroll(registro.children) : null;
}

describe('E4D.AF (T10.144, D-114): EncabezadoPantalla, icono ajustes y variante premium', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPuedeVolver.mockReturnValue(true);
    mockSegmentos = ['(cliente)', 'perfil', 'eliminar-cuenta'];
    mockReducir = false;
    jest.mocked(pedir).mockResolvedValue({
      datos: { enlaces: { instagram: '', facebook: '', tiktok: '' }, publicar: true },
    });
  });

  it('EncabezadoPantalla aplica tituloDetalle (32/36), cursiva sin rojo, botón de 44, subtítulo y acción derecha', async () => {
    await renderConConsultas(
      <EncabezadoPantalla
        tramos={['Tus ', { texto: 'notificaciones.' }]}
        subtitulo="Llegan a tu teléfono y a tu bandeja."
        accionDerecha={<View testID="accion-derecha" />}
        respaldoVolver="/(cliente)/(pestanas)/perfil"
      />,
    );

    const boton = screen.getByTestId('boton-volver');
    const estiloBoton = StyleSheet.flatten(boton.props.style);
    expect(estiloBoton).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colores.claro.colorSuperficie,
    });
    expect(estiloBoton.borderWidth).toBeUndefined();
    expect(boton.props.accessibilityLabel).toBe(textos.volver);
    expect(screen.getByTestId('accion-derecha')).toBeTruthy();

    const titulo = screen.getByRole('header', { name: 'Tus notificaciones.' });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({
      fontSize: tipografia.tituloDetalle.fontSize,
      lineHeight: 36,
      color: colores.claro.colorTinta,
    });

    const tramoCursivo = screen.getByText('notificaciones.');
    const estiloCursiva = StyleSheet.flatten(tramoCursivo.props.style);
    expect(estiloCursiva.fontFamily).toBe(fuentes.fraunces600Cursiva);
    expect(estiloCursiva.color).toBeUndefined();

    const subtitulo = screen.getByText('Llegan a tu teléfono y a tu bandeja.');
    expect(StyleSheet.flatten(subtitulo.props.style)).toMatchObject({
      fontSize: tipografia.cuerpoMedio.fontSize,
      lineHeight: tipografia.cuerpoMedio.lineHeight,
      color: colores.claro.colorTextoSecundario,
    });
  });

  it('EncabezadoPantalla omite subtítulo cuando no se entrega y respeta reducir movimiento', async () => {
    mockReducir = true;

    await renderConConsultas(
      <EncabezadoPantalla
        tramos={['Tus ', { texto: 'favoritas.' }]}
        respaldoVolver="/(cliente)/(pestanas)/perfil"
      />,
    );

    expect(screen.getByRole('header', { name: 'Tus favoritas.' })).toBeTruthy();
    expect(screen.queryByTestId('accion-derecha')).toBeNull();
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('EncabezadoPantalla vuelve con router.back() si hay historial y con router.replace(respaldoVolver) si no hay', async () => {
    const { rerender } = await renderConConsultas(
      <EncabezadoPantalla
        tramos={['Mi ', { texto: 'enlace.' }]}
        respaldoVolver="/(barbero)/agenda/(pestanas)/perfil"
      />,
    );

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).not.toHaveBeenCalled();

    mockPuedeVolver.mockReturnValue(false);
    await rerender(
      <EncabezadoPantalla
        tramos={['Mi ', { texto: 'enlace.' }]}
        respaldoVolver="/(barbero)/agenda/(pestanas)/perfil"
      />,
    );
    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil');
  });

  it('Icono admite el icono ajustes (SlidersHorizontal)', async () => {
    await renderConConsultas(<Icono nombre="ajustes" color={colores.claro.colorTinta} />);
    expect(screen.getByTestId('icono-ajustes', { includeHiddenElements: true })).toBeTruthy();
  });

  it('PantallaFormulario usa paddingTop espacio5, margen espacio5 y separación de 28', async () => {
    await renderConConsultas(
      <PantallaFormulario
        titulo={['Mis ', { texto: 'redes.' }]}
        subtitulo="Descripción breve."
        respaldoVolver="/(barbero)/agenda/(pestanas)/perfil"
      >
        <Text testID="hijo-premium">Campos</Text>
      </PantallaFormulario>,
    );

    expect(screen.getByTestId('fondo-barra-estado')).toBeTruthy();
    expect(screen.getByTestId('hijo-premium')).toBeTruthy();

    const propsScroll = buscarPropsScroll(screen.toJSON());
    expect(propsScroll).not.toBeNull();
    expect(StyleSheet.flatten(propsScroll?.contentContainerStyle as never)).toMatchObject({
      paddingHorizontal: espacios.espacio5,
      paddingTop: espacios.espacio5,
      paddingBottom: 16 + espacios.espacio6,
      gap: 28,
    });
  });

  it('Mis redes usa encabezado premium con «Mis redes.» (32/36) sin alterar su contenido', async () => {
    mockPuedeVolver.mockReturnValue(false);
    await renderConConsultas(<RedesBarbero />);

    const titulo = screen.getByRole('header', { name: 'Mis redes.' });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({ lineHeight: 36 });
    expect(StyleSheet.flatten(screen.getByText('redes.').props.style).fontFamily).toBe(
      fuentes.fraunces600Cursiva,
    );
    expect(screen.getByText(textosRedesSociales.descripcion)).toBeTruthy();
    expect(await screen.findByText('Instagram')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil');
  });

  it('Mi enlace usa encabezado premium con «Mi enlace.» (32/36) sin alterar su contenido', async () => {
    mockPuedeVolver.mockReturnValue(false);
    await renderConConsultas(<EnlaceBarbero />);

    const titulo = screen.getByRole('header', { name: 'Mi enlace.' });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({ lineHeight: 36 });
    expect(StyleSheet.flatten(screen.getByText('enlace.').props.style).fontFamily).toBe(
      fuentes.fraunces600Cursiva,
    );
    expect(screen.getByText(textos.enlaceBarbero.descripcion)).toBeTruthy();
    expect(screen.getByTestId('tarjeta-enlace-barbero')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil');
  });

  it('Eliminar mi cuenta usa encabezado premium con «Eliminar mi cuenta.» (32/36) y respaldo por grupo', async () => {
    mockPuedeVolver.mockReturnValue(false);
    mockSegmentos = ['(barbero)', 'agenda', 'perfil', 'eliminar-cuenta'];
    await renderConConsultas(<PantallaEliminarCuenta />);

    const titulo = screen.getByRole('header', { name: 'Eliminar mi cuenta.' });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({ lineHeight: 36 });
    expect(StyleSheet.flatten(screen.getByText('cuenta.').props.style).fontFamily).toBe(
      fuentes.fraunces600Cursiva,
    );
    expect(screen.getByText(textos.eliminarCuenta.subtitulo)).toBeTruthy();
    expect(screen.getByTestId('campo-confirmacion-eliminar')).toBeTruthy();
    expect(screen.getByTestId('campo-clave-eliminar')).toBeTruthy();
    expect(screen.getByTestId('boton-confirmar-eliminar-correo')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-volver'));
    expect(mockReemplazar).toHaveBeenCalledWith('/(barbero)/agenda/(pestanas)/perfil');
  });
});

it('T10.152: Mis redes conserva la edición al fallar el refresco', async () => {
  const cliente = crearClienteConsultas();
  jest.mocked(pedir).mockResolvedValueOnce({
    datos: { enlaces: { instagram: '', facebook: '', tiktok: '' }, publicar: true },
  });
  await renderConConsultas(<RedesBarbero />, cliente);
  const enlace = 'https://www.instagram.com/barberia-editada';
  await fireEvent.changeText(await screen.findByLabelText('Instagram'), enlace);

  jest.mocked(pedir).mockRejectedValueOnce(new Error('Sin conexión'));
  await act(async () => {
    await cliente.invalidateQueries({ queryKey: ['mis-redes'] });
  });

  expect(await screen.findByTestId('error-refresco-redes')).toBeTruthy();
  expect(screen.getByLabelText('Instagram')).toHaveDisplayValue(enlace);
  expect(screen.getByRole('button', { name: textosRedesSociales.guardar })).toBeEnabled();
});
