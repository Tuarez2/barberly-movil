// E4D.BH (D-141, T10.303): el botón apagado se ve gris, sin rojo ni opacidad; en espera, no.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Boton } from '@/componentes/boton';
import { colores, ForzarModo } from '@/tema';

import { capaVisual } from './utilidades';

const nada = () => undefined;
const capa = () => StyleSheet.flatten(capaVisual(screen.getByTestId('b')).props.style);

describe.each(['claro', 'oscuro'] as const)('D-141: Boton en modo %s', (modo) => {
  const paleta = colores[modo];
  const pintar = (props: Partial<Parameters<typeof Boton>[0]>) =>
    render(
      <ForzarModo modo={modo}>
        <Boton etiqueta="Guardar" alPresionar={nada} testID="b" {...props} />
      </ForzarModo>,
    );

  it.each(['primario', 'tinta', 'peligro'] as const)(
    '%s deshabilitado: fondo gris, texto secundario, sin rojo ni opacidad',
    async (tipo) => {
      await pintar({ tipo, deshabilitado: true });

      expect(capa()).toMatchObject({ backgroundColor: paleta.colorBorde });
      expect(capa().opacity).toBeUndefined();
      if (tipo === 'peligro') expect(capa().borderColor).toBe(paleta.colorBorde);
      expect(screen.getByText('Guardar')).toHaveStyle({ color: paleta.colorTextoSecundario });
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    },
  );

  it.each([
    ['primario', 'colorPrimario', 'colorSobrePrimario'],
    ['tinta', 'colorTinta', 'colorFondo'],
    ['peligro', undefined, 'colorError'],
  ] as const)('%s en espera conserva su color', async (tipo, fondo, texto) => {
    await pintar({ tipo, cargando: true });

    expect(capa().backgroundColor).toBe(fondo ? paleta[fondo] : undefined);
    expect(capa().opacity).toBeUndefined();
    for (const nodo of screen.getAllByText('Guardar', { includeHiddenElements: true })) {
      expect(nodo).toHaveStyle({ color: paleta[texto] });
    }
  });

  it.each(['secundario', 'texto'] as const)('%s deshabilitado no cambia', async (tipo) => {
    await pintar({ tipo, deshabilitado: true });

    expect(capa().opacity).toBe(0.5);
  });
});
