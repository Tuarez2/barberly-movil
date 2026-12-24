// E4D.BG (D-140): la zona táctil es fija; al presionar solo se encoge la capa visual.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { BotonCircular } from '@/componentes/boton-circular';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Tarjeta } from '@/componentes/tarjeta';
import { movimiento } from '@/tema';

import { capaVisual } from './utilidades';

const nada = () => undefined;

const estilo = (elemento: Parameters<typeof capaVisual>[0]) =>
  (StyleSheet.flatten(elemento.props.style) ?? {}) as { transform?: { scale: number }[] };

const CASOS = [
  ['Boton', <Boton key="a" etiqueta="Guardar" alPresionar={nada} testID="zona" />],
  [
    'BotonCircular',
    <BotonCircular key="b" icono="telefono" etiqueta="Llamar" alPresionar={nada} testID="zona" />,
  ],
  [
    'Chip',
    <Chip key="c" etiqueta="Abierta" seleccionado={false} alPresionar={nada} testID="zona" />,
  ],
  ['FilaOpcion', <FilaOpcion key="d" etiqueta="Ayuda" alPresionar={nada} testID="zona" />],
  [
    'FilaPresionable',
    <FilaPresionable key="e" etiqueta="Cita" alPresionar={nada} testID="zona">
      <Text>Cita</Text>
    </FilaPresionable>,
  ],
  [
    'Tarjeta',
    <Tarjeta key="f" alPresionar={nada} testID="zona">
      <Text>Tarjeta</Text>
    </Tarjeta>,
  ],
] as const;

describe('D-140: área táctil fija', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(CASOS)(
    '%s: al presionar no se escala la zona ni nada que la contenga',
    async (_, caso) => {
      await render(caso);
      const zona = screen.getByTestId('zona');

      await fireEvent(zona, 'pressIn');
      jest.advanceTimersByTime(movimiento.duracionLenta * 4);

      for (let nodo: typeof zona | null = zona; nodo; nodo = nodo.parent) {
        expect(estilo(nodo).transform).toBeUndefined();
      }
      // Lo que se ve sí responde: es una capa dentro de la zona.
      const capa = capaVisual(zona);
      expect(capa).not.toBe(zona);
      expect(estilo(capa).transform).toBeDefined();
    },
  );
});
