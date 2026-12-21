// Componentes de la App 2.0 para el flujo de reserva (T3.10, D-26).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { ALTO_CHIP_HORA, ChipHora } from '@/componentes/chip-hora';
import {
  DiaCalendario,
  OPACIDAD_BLOQUEADO,
  puntosDeDisponibilidad,
} from '@/componentes/dia-calendario';
import { FilaDato } from '@/componentes/fila-dato';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { Perforado } from '@/componentes/perforado';
import { MarcoPantallaPaso } from '@/reserva/pantalla-paso';
import { colores, conAlfa, ForzarModo, useTema } from '@/tema';
import { fuentes } from '@/tema/tipografia';
import { haptica } from '@/utilidades/haptica';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, bottom: 16, left: 0, right: 0 }),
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

  it('D-110: puntosDeDisponibilidad cumple los umbrales 0, 1–2, 3–7 y ≥8', () => {
    expect(puntosDeDisponibilidad(0)).toBe(0);
    expect(puntosDeDisponibilidad(1)).toBe(1);
    expect(puntosDeDisponibilidad(2)).toBe(1);
    expect(puntosDeDisponibilidad(3)).toBe(2);
    expect(puntosDeDisponibilidad(7)).toBe(2);
    expect(puntosDeDisponibilidad(8)).toBe(3);
    expect(puntosDeDisponibilidad(14)).toBe(3);
  });

  it.each([
    { libres: 8, esperados: 3, colorClaro: claro.colorTinta },
    { libres: 5, esperados: 2, colorClaro: claro.colorTinta },
    { libres: 2, esperados: 1, colorClaro: claro.colorAcentoTexto },
    { libres: 1, esperados: 1, colorClaro: claro.colorAcentoTexto },
  ])(
    'D-110: variante premium con $libres libres muestra $esperados punto(s)',
    async ({ libres, esperados, colorClaro }) => {
      await render(
        <DiaCalendario
          variante="premium"
          diaSemana="MAR"
          dia="22"
          etiqueta={`martes 22 de diciembre, ${libres} horas libres`}
          seleccionado={false}
          disponible
          libres={libres}
          alPresionar={jest.fn()}
          testID="dia-p"
        />,
      );

      for (let i = 0; i < esperados; i++) {
        expect(estiloPlano(screen.getByTestId(`dia-p-punto-${i}`))).toMatchObject({
          backgroundColor: colorClaro,
        });
      }
      expect(screen.queryByTestId(`dia-p-punto-${esperados}`)).toBeNull();
    },
  );

  it('D-110: variante premium con 1 punto usa colorAcento en oscuro y el color de contenido al seleccionarlo', async () => {
    await render(
      <ForzarModo modo="oscuro">
        <DiaCalendario
          variante="premium"
          diaSemana="JUE"
          dia="24"
          etiqueta="jueves 24 de diciembre, 1 hora libre"
          seleccionado={false}
          disponible
          libres={1}
          alPresionar={jest.fn()}
          testID="dia-oscuro"
        />
        <DiaCalendario
          variante="premium"
          diaSemana="JUE"
          dia="24"
          etiqueta="jueves 24 de diciembre, 1 hora libre seleccionado"
          seleccionado
          disponible
          libres={1}
          alPresionar={jest.fn()}
          testID="dia-oscuro-sel"
        />
      </ForzarModo>,
    );

    expect(estiloPlano(screen.getByTestId('dia-oscuro-punto-0'))).toMatchObject({
      backgroundColor: colores.oscuro.colorAcento,
    });
    expect(estiloPlano(screen.getByTestId('dia-oscuro-sel-punto-0'))).toMatchObject({
      backgroundColor: colores.oscuro.colorFondo,
    });
  });

  it('D-110: variante premium muestra Lleno seleccionable con 0 libres y Cerrado deshabilitado', async () => {
    const alTocarLleno = jest.fn();
    const alTocarCerrado = jest.fn();
    await render(
      <>
        <DiaCalendario
          variante="premium"
          diaSemana="LUN"
          dia="21"
          etiqueta="lunes 21 de diciembre, sin horas libres"
          pista="Sin horarios. Toca para unirte a la lista de espera"
          seleccionado={false}
          disponible={false}
          libres={0}
          cerrado={false}
          alPresionar={alTocarLleno}
          testID="dia-lleno"
        />
        <DiaCalendario
          variante="premium"
          diaSemana="VIE"
          dia="25"
          etiqueta="viernes 25 de diciembre, cerrado"
          seleccionado={false}
          disponible={false}
          libres={0}
          cerrado
          alPresionar={alTocarCerrado}
          testID="dia-cerrado"
        />
      </>,
    );

    const lleno = screen.getByTestId('dia-lleno');
    const cerrado = screen.getByTestId('dia-cerrado');
    expect(screen.getByText('Lleno')).toBeTruthy();
    expect(screen.getByText('Cerrado')).toBeTruthy();
    expect(lleno.props.accessibilityState).toEqual({ selected: false, disabled: false });
    expect(cerrado.props.accessibilityState).toEqual({ selected: false, disabled: true });
    expect(cerrado.props.accessibilityHint).toBeUndefined();

    await fireEvent.press(lleno);
    await fireEvent.press(cerrado);
    expect(alTocarLleno).toHaveBeenCalledTimes(1);
    expect(alTocarCerrado).not.toHaveBeenCalled();
  });

  it('D-112: DiaCalendario premium con soloCruzaConTusCitas muestra Tu cita en lugar de Lleno y es tocable', async () => {
    const alPresionar = jest.fn();
    await render(
      <DiaCalendario
        variante="premium"
        diaSemana="MIÉ"
        dia="2"
        etiqueta="miércoles 2 de diciembre, ya tienes una cita"
        pista="Muestra los horarios que se cruzan con tus citas"
        seleccionado={false}
        disponible={false}
        libres={0}
        cerrado={false}
        soloCruzaConTusCitas
        alPresionar={alPresionar}
        testID="dia-tu-cita"
      />,
    );

    const dia = screen.getByRole('button', {
      name: 'miércoles 2 de diciembre, ya tienes una cita',
    });
    expect(screen.getByText('Tu cita')).toBeTruthy();
    expect(screen.queryByText('Lleno')).toBeNull();
    expect(dia.props.accessibilityState).toEqual({ selected: false, disabled: false });

    await fireEvent.press(dia);
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('T10.123: ChipHora estado actual se deshabilita, anuncia tu hora actual y estira con la fila', async () => {
    const alPresionar = jest.fn();
    await render(
      <ChipHora hora="09:30" estado="actual" alPresionar={alPresionar} testID="chip-actual" />,
    );

    const chip = screen.getByRole('button', { name: '09:30, tu hora actual' });
    expect(screen.getByText('09:30')).toBeTruthy();
    expect(screen.getByText('Actual')).toBeTruthy();
    expect(chip.props.accessibilityState).toEqual({ selected: false, disabled: true });
    expect(estiloPlano(chip)).toMatchObject({ flex: 1, minHeight: ALTO_CHIP_HORA });

    await fireEvent.press(chip);
    expect(alPresionar).not.toHaveBeenCalled();
    expect(haptica.toque).not.toHaveBeenCalled();
  });

  it('D-112: ChipHora estado tu-cita se deshabilita, muestra Tu cita, anuncia cruce y conserva altura uniforme', async () => {
    const alPresionar = jest.fn();
    await render(
      <ChipHora hora="11:45" estado="tu-cita" alPresionar={alPresionar} testID="chip-tu-cita" />,
    );

    const chip = screen.getByRole('button', { name: '11:45, ya tienes una cita a esa hora' });
    expect(screen.getByText('11:45')).toBeTruthy();
    expect(screen.getByText('Tu cita')).toBeTruthy();
    expect(chip.props.accessibilityState).toEqual({ selected: false, disabled: true });
    expect(estiloPlano(chip)).toMatchObject({ flex: 1, minHeight: ALTO_CHIP_HORA });

    await fireEvent.press(chip);
    expect(alPresionar).not.toHaveBeenCalled();
    expect(haptica.toque).not.toHaveBeenCalled();
  });

  it.each(['claro', 'oscuro'] as const)(
    'T10.124: FondoBarraEstado y MarcoPantallaPaso cubren el inset superior con colorFondo en modo %s',
    async (modo) => {
      const primero = await render(
        <ForzarModo modo={modo}>
          <FondoBarraEstado />
        </ForzarModo>,
      );
      expect(estiloPlano(screen.getByTestId('fondo-barra-estado'))).toMatchObject({
        height: 32,
        backgroundColor: colores[modo].colorFondo,
      });
      await primero.unmount();

      await render(
        <ForzarModo modo={modo}>
          <MarcoPantallaPaso
            paso={3}
            titulo={['Elige ', { texto: 'hora.' }]}
            alVolver={jest.fn()}
            testID="paso-prueba"
          >
            <Text>Contenido</Text>
          </MarcoPantallaPaso>
        </ForzarModo>,
      );
      expect(estiloPlano(screen.getByTestId('fondo-barra-estado'))).toMatchObject({
        height: 32,
        backgroundColor: colores[modo].colorFondo,
      });
    },
  );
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
