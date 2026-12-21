// E4D.AF (T10.144, D-114): garantiza que PantallaFormulario sin variante mantiene exactamente el
// diseño y comportamiento actual en las pantallas de Acceso.
import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { colores, espacios, tipografia } from '@/tema';
import { textos } from '@/textos';

import IniciarSesion from '../app/(autenticacion)/iniciar-sesion';
import { renderConConsultas } from './utilidades';

const mockVolver = jest.fn();
const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockVolver,
    canGoBack: () => true,
    push: mockEmpujar,
    replace: mockReemplazar,
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'GOOGLE_CANCELADO' },
  entrarConCorreo: jest.fn(),
  entrarConGoogle: jest.fn(),
}));

jest.mock('@/firebase/usar-acceso', () => ({
  useAcceso: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
}));

describe('E4D.AF (T10.144, D-114): PantallaFormulario clásica intacta para Acceso', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('conserva medidas, tipografía, márgenes y navegación de la variante por defecto', async () => {
    await renderConConsultas(
      <PantallaFormulario titulo="Hola de nuevo" subtitulo="Reserva tu corte en minutos.">
        <Text testID="contenido-prueba">Contenido</Text>
      </PantallaFormulario>,
    );

    expect(screen.getByTestId('fondo-barra-estado')).toBeTruthy();
    expect(screen.queryByTestId('titulo-pantalla')).toBeNull();

    const botonVolver = screen.getByTestId('boton-volver');
    const estiloVolver = StyleSheet.flatten(botonVolver.props.style);
    expect(estiloVolver).toMatchObject({
      width: 48,
      height: 48,
      borderRadius: 24,
      borderWidth: 1,
      backgroundColor: colores.claro.colorSuperficie,
      borderColor: colores.claro.colorBorde,
    });
    expect(botonVolver.props.accessibilityLabel).toBe(textos.volver);

    const titulo = screen.getByRole('header', { name: 'Hola de nuevo' });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({
      fontSize: tipografia.tituloGrande.fontSize,
      lineHeight: tipografia.tituloGrande.lineHeight,
      color: colores.claro.colorTinta,
    });

    const subtitulo = screen.getByText('Reserva tu corte en minutos.');
    expect(StyleSheet.flatten(subtitulo.props.style)).toMatchObject({
      fontSize: tipografia.cuerpo.fontSize,
      lineHeight: tipografia.cuerpo.lineHeight,
      color: colores.claro.colorTextoSecundario,
    });

    const arbol = screen.toJSON();
    const buscarNodo = (nodo: unknown): Record<string, unknown> | null => {
      if (!nodo || typeof nodo !== 'object') return null;
      if (Array.isArray(nodo)) {
        for (const item of nodo) {
          const hallado = buscarNodo(item);
          if (hallado) return hallado;
        }
        return null;
      }
      const registro = nodo as { props?: Record<string, unknown>; children?: unknown[] };
      if (registro.props?.keyboardDismissMode === 'on-drag') return registro.props;
      return registro.children ? buscarNodo(registro.children) : null;
    };
    const propsScroll = buscarNodo(arbol);
    expect(propsScroll).not.toBeNull();
    expect(StyleSheet.flatten(propsScroll?.contentContainerStyle as never)).toMatchObject({
      paddingHorizontal: espacios.espacio4,
      paddingTop: espacios.espacio3,
      paddingBottom: 16 + espacios.espacio6,
    });

    await fireEvent.press(botonVolver);
    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(mockReemplazar).not.toHaveBeenCalled();
  });

  it('mantiene ocultarVolver en la variante clásica', async () => {
    await renderConConsultas(
      <PantallaFormulario titulo="Completa tu perfil" subtitulo="Un paso más." ocultarVolver>
        <Text>Campos</Text>
      </PantallaFormulario>,
    );

    expect(screen.queryByTestId('boton-volver')).toBeNull();
    expect(screen.getByRole('header', { name: 'Completa tu perfil' })).toBeTruthy();
  });

  it('IniciarSesion (Acceso) mantiene exactamente el encabezado clásico', async () => {
    await renderConConsultas(<IniciarSesion />);

    expect(screen.queryByTestId('titulo-pantalla')).toBeNull();
    const botonVolver = screen.getByTestId('boton-volver');
    expect(StyleSheet.flatten(botonVolver.props.style)).toMatchObject({
      width: 48,
      height: 48,
      borderWidth: 1,
    });

    const titulo = screen.getByRole('header', { name: textos.inicioSesion.titulo });
    expect(StyleSheet.flatten(titulo.props.style)).toMatchObject({
      fontSize: tipografia.tituloGrande.fontSize,
      lineHeight: tipografia.tituloGrande.lineHeight,
    });

    const subtitulo = screen.getByText(textos.inicioSesion.subtitulo);
    expect(StyleSheet.flatten(subtitulo.props.style)).toMatchObject({
      fontSize: tipografia.cuerpo.fontSize,
      lineHeight: tipografia.cuerpo.lineHeight,
    });

    await fireEvent.press(botonVolver);
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });
});
