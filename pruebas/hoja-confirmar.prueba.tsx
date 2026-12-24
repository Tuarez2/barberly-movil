// T10.98, D-105: HojaConfirmar. Se confirma lo que no se puede deshacer, lo que avisa a otra persona
// o lo que borra datos. El botón principal nombra la acción; la carga y el error se ven dentro de la hoja.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { textos } from '@/textos';
import { colores } from '@/tema';

import { capaVisual } from './utilidades';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => true,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function hoja(propiedades: Partial<React.ComponentProps<typeof HojaConfirmar>> = {}) {
  return (
    <HojaConfirmar
      visible
      titulo={['Salir de la ', 'lista.']}
      texto="Dejarás de recibir avisos."
      etiquetaConfirmar="Salir de la lista"
      etiquetaCancelar="Volver"
      alConfirmar={jest.fn()}
      alCerrar={jest.fn()}
      {...propiedades}
    />
  );
}

describe('HojaConfirmar', () => {
  it('cerrada no muestra nada', async () => {
    await render(hoja({ visible: false }));

    expect(screen.queryByTestId('hoja-confirmar-texto')).toBeNull();
  });

  it('abierta muestra título, texto y los dos botones con el nombre de la acción', async () => {
    await render(hoja());

    expect(screen.getByText('lista.')).toBeTruthy();
    expect(screen.getByTestId('hoja-confirmar-texto')).toHaveTextContent(
      'Dejarás de recibir avisos.',
    );
    expect(screen.getByRole('button', { name: 'Salir de la lista' })).toBeTruthy();
    // El velo y el botón comparten el nombre «Volver».
    expect(screen.getAllByRole('button', { name: 'Volver' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^(Sí|Aceptar)/ })).toBeNull();
  });

  it('Volver cierra sin confirmar', async () => {
    const alConfirmar = jest.fn();
    const alCerrar = jest.fn();
    await render(hoja({ alConfirmar, alCerrar }));

    await fireEvent.press(screen.getByTestId('hoja-confirmar-cancelar'));

    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(alConfirmar).not.toHaveBeenCalled();
  });

  it('confirmar llama a la acción una sola vez', async () => {
    const alConfirmar = jest.fn();
    await render(hoja({ alConfirmar }));

    await fireEvent.press(screen.getByTestId('hoja-confirmar-confirmar'));

    expect(alConfirmar).toHaveBeenCalledTimes(1);
  });

  it('un segundo toque mientras la acción sigue en curso no la repite', async () => {
    let terminar = () => {};
    const alConfirmar = jest.fn(
      () =>
        new Promise<void>((resolver) => {
          terminar = resolver;
        }),
    );
    await render(hoja({ alConfirmar }));

    await fireEvent.press(screen.getByTestId('hoja-confirmar-confirmar'));
    await fireEvent.press(screen.getByTestId('hoja-confirmar-confirmar'));
    expect(alConfirmar).toHaveBeenCalledTimes(1);

    await act(async () => terminar());
    await fireEvent.press(screen.getByTestId('hoja-confirmar-confirmar'));
    await waitFor(() => expect(alConfirmar).toHaveBeenCalledTimes(2));
  });

  it('con la acción en curso muestra la carga y no deja volver ni cerrar', async () => {
    const alConfirmar = jest.fn();
    const alCerrar = jest.fn();
    await render(hoja({ cargando: true, alConfirmar, alCerrar }));

    await fireEvent.press(screen.getByTestId('hoja-confirmar-confirmar'));
    await fireEvent.press(screen.getByTestId('hoja-confirmar-cancelar'));

    expect(screen.getByTestId('hoja-confirmar-confirmar').props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true,
    });
    expect(alConfirmar).not.toHaveBeenCalled();
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it('el error se ve dentro de la hoja y los botones siguen disponibles', async () => {
    await render(hoja({ error: 'No pudimos salir de la lista.' }));

    expect(screen.getByTestId('hoja-confirmar-error')).toHaveTextContent(
      'No pudimos salir de la lista.',
    );
    expect(screen.getByTestId('hoja-confirmar-confirmar')).toBeEnabled();
  });

  it('el tono destructivo solo se usa si se pide', async () => {
    await render(hoja());
    const normal = StyleSheet.flatten(
      capaVisual(screen.getByTestId('hoja-confirmar-confirmar')).props.style,
    ) as { backgroundColor?: string };
    await screen.unmount();

    await render(hoja({ destructiva: true }));
    const peligro = StyleSheet.flatten(
      capaVisual(screen.getByTestId('hoja-confirmar-confirmar')).props.style,
    ) as { backgroundColor?: string };

    expect(normal.backgroundColor).toBe(colores.claro.colorPrimario);
    expect(peligro.backgroundColor).not.toBe(colores.claro.colorPrimario);
  });

  it('D-105: los botones de las hojas migradas nombran la acción, sin «Sí»', () => {
    const confirmaciones = [
      textos.portafolio.hojaBorrar.confirmar,
      textos.resenar.hojaBorrar.confirmar,
      textos.disponibilidad.hojaQuitar.confirmar,
      textos.perfil.hojaRetirar.confirmar,
    ];

    expect(confirmaciones).toEqual([
      'Borrar foto',
      'Borrar reseña',
      'Quitar bloqueo',
      'Retirar consentimiento',
    ]);
  });
});
