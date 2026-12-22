// D-117: enlace suelto dentro de un formulario (tinta, subrayado, 44 puntos de área táctil).
import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { EnlaceFormulario } from '@/componentes/enlace-formulario';
import { colores } from '@/tema';

import { renderConConsultas } from './utilidades';

describe('D-117: EnlaceFormulario', () => {
  it('es un botón de tinta, subrayado, de 44 puntos como mínimo y a la derecha', async () => {
    const alPresionar = jest.fn();
    await renderConConsultas(
      <EnlaceFormulario
        etiqueta="¿Olvidaste tu contraseña?"
        alPresionar={alPresionar}
        testID="e"
      />,
    );

    const enlace = screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' });
    expect(StyleSheet.flatten(enlace.props.style)).toMatchObject({
      alignSelf: 'flex-end',
      minHeight: 44,
    });
    expect(
      StyleSheet.flatten(screen.getByText('¿Olvidaste tu contraseña?').props.style),
    ).toMatchObject({
      color: colores.claro.colorTinta,
      textDecorationLine: 'underline',
    });

    await fireEvent.press(enlace);
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no actúa y ocupado se anuncia y se atenúa', async () => {
    const alPresionar = jest.fn();
    await renderConConsultas(
      <EnlaceFormulario
        etiqueta="Enviar"
        alPresionar={alPresionar}
        deshabilitado
        ocupado
        testID="e"
      />,
    );

    const enlace = screen.getByTestId('e');
    expect(enlace.props.accessibilityState).toEqual({ disabled: true, busy: true });
    await fireEvent.press(enlace);
    expect(alPresionar).not.toHaveBeenCalled();
  });
});
