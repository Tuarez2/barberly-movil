// E4D.BI (D-142, T10.308): las hojas inferiores se cierran arrastrando el asa hacia abajo.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { HojaInferior } from '@/componentes/hoja-inferior';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const toque = (pageY: number, timestamp: number) => ({ nativeEvent: { pageY, timestamp } });
const zona = (testID = 'hoja-inferior') =>
  screen.getByTestId(`${testID}-zona-asa`, { includeHiddenElements: true });

async function arrastrar(dy: number, duracion: number, testID?: string) {
  await fireEvent(zona(testID), 'responderGrant', toque(400, 0));
  await fireEvent(zona(testID), 'responderMove', toque(400 + dy, duracion));
  await fireEvent(zona(testID), 'responderRelease', toque(400 + dy, duracion));
}

async function montar(alCerrar: () => void, visible = true) {
  await render(
    <HojaInferior visible={visible} alCerrar={alCerrar} etiquetaCerrar="Cerrar">
      <Text>Contenido</Text>
    </HojaInferior>,
  );
}

describe('D-142: cerrar una hoja deslizando desde el asa', () => {
  it('la zona del asa mide 44 puntos de alto y va fuera del contenido que se desplaza', async () => {
    await montar(jest.fn());

    expect(StyleSheet.flatten(zona().props.style).height).toBe(44);
    expect(zona().props.onStartShouldSetResponder()).toBe(true);
    expect(zona().props.onResponderTerminationRequest()).toBe(false);
  });

  it('cierra al arrastrar lo suficiente', async () => {
    const alCerrar = jest.fn();
    await montar(alCerrar);

    await arrastrar(160, 600);

    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('cierra con un tirón corto y rápido', async () => {
    const alCerrar = jest.fn();
    await montar(alCerrar);

    await arrastrar(60, 50);

    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('soltada antes de tiempo no se cierra, y un toque en el asa tampoco', async () => {
    const alCerrar = jest.fn();
    await montar(alCerrar);

    await arrastrar(60, 600);
    await arrastrar(0, 10);
    await arrastrar(-200, 50);

    expect(alCerrar).not.toHaveBeenCalled();
    expect(screen.getByText('Contenido')).toBeTruthy();
  });

  it.each([
    [false, 1],
    [true, 0],
  ])('con la hoja guardando = %s, el gesto la cierra %s veces', async (cargando, veces) => {
    const alCerrar = jest.fn();
    await render(
      <HojaConfirmar
        visible
        cargando={cargando}
        titulo={['¿Cancelar', 'tu cita?']}
        texto="Se libera el horario."
        etiquetaConfirmar="Cancelar cita"
        etiquetaCancelar="Mantener cita"
        alConfirmar={jest.fn()}
        alCerrar={alCerrar}
      />,
    );

    await arrastrar(200, 600, 'hoja-confirmar');

    expect(alCerrar).toHaveBeenCalledTimes(veces);
  });
});
