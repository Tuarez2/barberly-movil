// Componentes de la App 2.0 para el flujo de reserva (T3.10, D-26).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { DiaCalendario, OPACIDAD_BLOQUEADO } from '@/componentes/dia-calendario';
import { FilaDato } from '@/componentes/fila-dato';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { Perforado } from '@/componentes/perforado';
import { colores, conAlfa, ForzarModo, useTema } from '@/tema';
import { fuentes } from '@/tema/tipografia';
import { haptica } from '@/utilidades/haptica';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const claro = colores.claro;

function estiloPlano(elemento: { props: { style?: unknown } }) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(elemento.props.style);
}

beforeEach(() => jest.clearAllMocks());

describe('App 2.0: tema', () => {
  it('conAlfa agrega la transparencia a un token #RRGGBB', () => {
    expect(conAlfa('#9E2A2B', 0.12)).toBe('#9E2A2B1f');
    expect(conAlfa('#9E2A2B', 1)).toBe('#9E2A2Bff');
    expect(conAlfa('#9E2A2B', 0)).toBe('#9E2A2B00');
  });

  it('ForzarModo hace que lo de adentro use los tokens de ese modo', async () => {
    function Muestra() {
      const { modo, colores: actuales } = useTema();
      return <Text testID="muestra">{`${modo} ${actuales.colorFondo}`}</Text>;
    }
    await render(
      <ForzarModo modo="oscuro">
        <Muestra />
      </ForzarModo>,
    );

    expect(screen.getByTestId('muestra').props.children).toBe(
      `oscuro ${colores.oscuro.colorFondo}`,
    );
  });
});

describe('App 2.0: Aviso (69:520)', () => {
  it('el de error se anuncia como alerta, con su alerta y la caja roja suave', async () => {
    await render(<Aviso mensaje="Ese horario ya fue reservado. Elige otro." />);

    const aviso = screen.getByRole('alert');
    expect(estiloPlano(aviso)).toMatchObject({
      backgroundColor: conAlfa(claro.colorError, 0.12),
      borderColor: conAlfa(claro.colorError, 0.45),
    });
    expect(screen.getByTestId('icono-alerta', { includeHiddenElements: true })).toBeTruthy();
  });

  it('el informativo usa el dorado y no lleva alerta', async () => {
    await render(<Aviso tipo="informacion" mensaje="Usa el panel web." />);

    expect(estiloPlano(screen.getByRole('summary'))).toMatchObject({
      backgroundColor: conAlfa(claro.colorAcento, 0.2),
    });
    expect(screen.queryByTestId('icono-alerta', { includeHiddenElements: true })).toBeNull();
  });
});

describe('App 2.0: DiaCalendario (57:148, RES-03)', () => {
  it('el día libre se elige con un toque y el número va en Fraunces', async () => {
    const alPresionar = jest.fn();
    await render(
      <DiaCalendario
        diaSemana="Mar"
        dia="1"
        etiqueta="martes, 1 de diciembre"
        seleccionado={false}
        disponible
        alPresionar={alPresionar}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'martes, 1 de diciembre' }));
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
    expect(estiloPlano(screen.getByText('1'))).toMatchObject({ fontFamily: fuentes.fraunces600 });
  });

  it('el día sin horarios conserva su aspecto apagado, se puede tocar y expone su pista', async () => {
    const alPresionar = jest.fn();
    await render(
      <DiaCalendario
        diaSemana="Dom"
        dia="29"
        etiqueta="domingo, 29 de noviembre, sin horarios libres"
        pista="Sin horarios. Toca para unirte a la lista de espera"
        seleccionado={false}
        disponible={false}
        alPresionar={alPresionar}
      />,
    );

    const dia = screen.getByRole('button');
    expect(dia.props.accessibilityHint).toBe('Sin horarios. Toca para unirte a la lista de espera');
    expect(dia.props.accessibilityState).toEqual({ selected: false });
    expect(estiloPlano(dia)).toMatchObject({ opacity: OPACIDAD_BLOQUEADO });

    await fireEvent.press(dia);
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it.each(['claro', 'oscuro'] as const)('el día elegido se distingue en modo %s', async (modo) => {
    await render(
      <ForzarModo modo={modo}>
        <DiaCalendario
          diaSemana="Mar"
          dia="1"
          etiqueta="martes, 1 de diciembre"
          seleccionado
          disponible
          alPresionar={jest.fn()}
        />
      </ForzarModo>,
    );

    expect(estiloPlano(screen.getByRole('button'))).toMatchObject({
      backgroundColor:
        modo === 'claro' ? conAlfa(claro.colorPrimario, 0.08) : colores.oscuro.colorTinta,
      borderColor: modo === 'claro' ? claro.colorPrimario : colores.oscuro.colorTinta,
    });
    expect(screen.getByText('1')).toHaveStyle({
      color: modo === 'claro' ? claro.colorTextoPrimario : colores.oscuro.colorFondo,
    });
  });
});

describe('App 2.0: ticket del resumen (70:444)', () => {
  it('FilaDato se lee completa y el precio destacado va en Fraunces', async () => {
    await render(
      <View>
        <FilaDato etiqueta="Hora" valor="10:30 – 11:15" />
        <Perforado />
        <FilaDato etiqueta="Precio" valor="$12.00" destacado />
      </View>,
    );

    expect(screen.getByLabelText('Hora: 10:30 – 11:15')).toBeTruthy();
    expect(estiloPlano(screen.getByText('$12.00'))).toMatchObject({
      fontFamily: fuentes.fraunces600,
    });
  });
});

describe('App 2.0: OpcionTarjeta con avatar propio (69:383)', () => {
  it('muestra el avatar que recibe en lugar de la inicial', async () => {
    await render(
      <OpcionTarjeta
        titulo="Cualquiera disponible"
        detalle="Te asignamos uno al confirmar."
        avatar={<View testID="avatar-propio" />}
        seleccionada={false}
        alPresionar={jest.fn()}
      />,
    );

    expect(screen.getByTestId('avatar-propio')).toBeTruthy();
  });
});
