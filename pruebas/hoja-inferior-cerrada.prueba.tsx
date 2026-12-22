// Retoque D-125: HojaInferior avisa cuando ya terminó de bajar, no al pedir cerrarla.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { HojaInferior } from '@/componentes/hoja-inferior';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function Ejemplo({ alCerrada }: { alCerrada: () => void }) {
  const [visible, setVisible] = useState(true);
  return (
    <HojaInferior
      visible={visible}
      alCerrar={() => setVisible(false)}
      alCerrada={alCerrada}
      etiquetaCerrar="Cerrar"
      testID="hoja"
    >
      <View testID="dentro" />
    </HojaInferior>
  );
}

describe('HojaInferior: alCerrada', () => {
  it('no se llama mientras está abierta y se llama una sola vez al terminar de cerrarse', async () => {
    const alCerrada = jest.fn();
    const vista = await render(<Ejemplo alCerrada={alCerrada} />);
    expect(alCerrada).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('hoja-velo'));
    await waitFor(() => expect(alCerrada).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('dentro')).toBeNull());
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 50));
    });
    expect(alCerrada).toHaveBeenCalledTimes(1);
    await vista.unmount();
  });
});
