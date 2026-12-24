import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Boton } from '@/componentes/boton';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Tarjeta } from '@/componentes/tarjeta';
import { sombras } from '@/tema';

import { capaVisual } from './utilidades';

function tieneTipoEnArbol(nodo: unknown, tipoBuscado: string): boolean {
  if (!nodo || typeof nodo !== 'object') return false;
  if (Array.isArray(nodo)) return nodo.some((hijo) => tieneTipoEnArbol(hijo, tipoBuscado));
  const elemento = nodo as { type?: unknown; children?: unknown };
  if (elemento.type === tipoBuscado) return true;
  return tieneTipoEnArbol(elemento.children, tipoBuscado);
}

describe('E4B.N: componentes base del sistema de diseño', () => {
  it('Boton cargando mantiene etiqueta (sin cambiar ancho), anuncia busy y no dispara toques repetidos ni usa ActivityIndicator', async () => {
    const alPresionar = jest.fn();
    const vista = await render(
      <Boton etiqueta="Confirmar cita" cargando alPresionar={alPresionar} testID="btn-carga" />,
    );

    const boton = screen.getByRole('button', { name: 'Confirmar cita' });
    expect(boton.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.getByText('Confirmar cita')).toBeTruthy();
    expect(tieneTipoEnArbol(vista.toJSON(), 'ActivityIndicator')).toBe(false);

    await fireEvent.press(boton);
    await fireEvent.press(boton);
    expect(alPresionar).not.toHaveBeenCalled();
  });

  it('EstadoVacio muestra ícono, mensaje y ejecuta la acción única', async () => {
    const alAccionar = jest.fn();
    await render(
      <EstadoVacio
        icono="calendario"
        titulo="Sin citas"
        mensaje="Aún no tienes citas programadas."
        etiquetaAccion="Explorar barberías"
        alAccionar={alAccionar}
        testID="vacio-citas"
      />,
    );

    expect(screen.getByTestId('vacio-citas')).toBeTruthy();
    expect(screen.getByTestId('icono-calendario', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Sin citas')).toBeTruthy();
    expect(screen.getByText('Aún no tienes citas programadas.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Explorar barberías' }));
    expect(alAccionar).toHaveBeenCalledTimes(1);
  });

  it('EstadoVacio sin acción no renderiza botón', async () => {
    await render(<EstadoVacio icono="buscar" mensaje="No encontramos resultados." />);

    expect(screen.getByText('No encontramos resultados.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('EstadoError anuncia alerta con ícono, texto y botón de reintentar', async () => {
    const alReintentar = jest.fn();
    await render(
      <EstadoError
        mensaje="No pudimos cargar tus citas."
        alReintentar={alReintentar}
        testID="error-citas"
      />,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByTestId('icono-sinConexion', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('No pudimos cargar tus citas.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(alReintentar).toHaveBeenCalledTimes(1);
  });

  it('Tarjeta separa con borde de 1 px sin sombra y soporta pulsación', async () => {
    const alPresionar = jest.fn();
    await render(
      <Tarjeta alPresionar={alPresionar} etiquetaAccesible="Abrir resumen" testID="tarjeta-base">
        <Text>Contenido</Text>
      </Tarjeta>,
    );

    const tarjeta = screen.getByTestId('tarjeta-base');
    const estilo = StyleSheet.flatten(capaVisual(tarjeta).props.style);
    expect(estilo.borderWidth).toBe(1);
    expect(estilo.shadowOpacity).toBeUndefined();
    expect(estilo.elevation).toBeUndefined();

    await fireEvent.press(tarjeta);
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('FilaOpcion muestra ícono, etiqueta, valor, contador y dispara alPresionar', async () => {
    const alPresionar = jest.fn();
    await render(
      <FilaOpcion
        primera
        icono="correo"
        etiqueta="Invitaciones"
        valor="Pendientes"
        contador={3}
        testIDContador="badge-prueba"
        alPresionar={alPresionar}
        testID="fila-invitaciones"
      />,
    );

    expect(screen.getByTestId('icono-correo', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Invitaciones')).toBeTruthy();
    expect(screen.getByText('Pendientes')).toBeTruthy();
    expect(screen.getByTestId('badge-prueba')).toHaveTextContent('3');

    await fireEvent.press(screen.getByTestId('fila-invitaciones'));
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('HojaInferior aplica sombraHoja del tema', async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <HojaInferior visible alCerrar={jest.fn()} etiquetaCerrar="Cerrar" testID="hoja-prueba">
          <Text>Detalle</Text>
        </HojaInferior>
      </SafeAreaProvider>,
    );

    const contenido = screen.getByTestId('hoja-prueba-contenido');
    const estilo = StyleSheet.flatten(contenido.props.style);
    expect(estilo.shadowOpacity).toBe(sombras.sombraHoja.shadowOpacity);
    expect(estilo.shadowRadius).toBe(sombras.sombraHoja.shadowRadius);
    expect(estilo.elevation).toBe(sombras.sombraHoja.elevation);
  });
});
