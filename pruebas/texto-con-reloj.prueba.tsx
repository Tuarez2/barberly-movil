// E4D.BJ (D-143): la cuenta regresiva no salta aunque DM Sans no tenga cifras de ancho fijo.
import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { TextoConReloj } from '@/componentes/texto-con-reloj';
import { textos } from '@/textos';

const contador = (reloj: string) => (
  <TextoConReloj
    frase={textos.anticipo.teQuedan}
    reloj={reloj}
    estilo={{ fontSize: 13 }}
    testID="contador"
  />
);

// Lo que ocupa cada sitio del reloj, se vea o no.
const sitios = () =>
  screen
    .getAllByTestId(/^reloj-/, { includeHiddenElements: true })
    .map((sitio) => StyleSheet.flatten(sitio.props.style));
const anchos = () => sitios().map((estilo) => estilo.width);
const visibles = () => sitios().map((estilo) => estilo.opacity !== 0);

function conEscala(fontScale: number) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 360, height: 800, scale: 2, fontScale });
}

afterEach(() => jest.restoreAllMocks());

describe('D-143: contador sin saltos', () => {
  it('da a cada cifra el mismo ancho, sea cual sea la cifra', async () => {
    conEscala(1);
    const { rerender } = await render(contador('11:11'));
    const conUnos = anchos();

    await rerender(contador('00:00'));

    expect(anchos()).toEqual(conUnos);
    // Cuatro celdas de 10 (13 pt) y los dos puntos con su ancho natural.
    expect(conUnos).toEqual([10, 10, undefined, 10, 10]);
  });

  it('de 10:00 a 9:59 conserva el sitio de la primera cifra', async () => {
    conEscala(1);
    const { rerender } = await render(contador('10:00'));
    const antes = anchos();

    await rerender(contador('9:59'));

    expect(anchos()).toEqual(antes);
    expect(visibles()).toEqual([false, true, true, true, true]);
  });

  it('al bajar de una hora conserva también el sitio de la hora', async () => {
    conEscala(1);
    const { rerender } = await render(contador('1:00:00'));
    const antes = anchos();

    await rerender(contador('59:59'));

    expect(anchos()).toEqual(antes);
    expect(visibles()).toEqual([false, false, true, true, true, true, true]);
  });

  it('con letra muy grande las celdas crecen y la frase puede partir entre sus partes', async () => {
    conEscala(2);
    await render(contador('58:23'));

    expect(anchos()).toEqual([19, 19, undefined, 19, 19]);
    expect(StyleSheet.flatten(screen.getByTestId('contador').props.style).flexWrap).toBe('wrap');
  });

  it('se lee como una sola frase y no se anuncia cada segundo', async () => {
    await render(contador('9:05'));

    const frase = screen.getByTestId('contador');
    expect(frase.props.accessible).toBe(true);
    expect(frase.props.accessibilityLabel).toBe('Te quedan 9:05 para pagar');
    expect(frase.props.accessibilityLiveRegion).toBeUndefined();
  });
});
