// Componentes de la App 2.0 (T2.15, D-26): estados, accesibilidad y respuesta háptica.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { ChipHora } from '@/componentes/chip-hora';
import { EncabezadoPaso, reiniciarAvancePasosParaPruebas } from '@/componentes/encabezado-paso';
import { NavPestanas } from '@/componentes/nav-pestanas';
import { PESTANAS_BARBERO, PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { colores, ForzarModo, movimiento } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { capaVisual } from './utilidades';

let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const claro = colores.claro;

function estiloPlano(elemento: Parameters<typeof capaVisual>[0]) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(capaVisual(elemento).props.style);
}

beforeEach(() => {
  mockReducir = false;
  reiniciarAvancePasosParaPruebas();
  jest.clearAllMocks();
});

describe('App 2.0: Boton (8:77)', () => {
  it('peligro usa el borde y el texto de error', async () => {
    await render(<Boton etiqueta="Cancelar cita" tipo="peligro" alPresionar={jest.fn()} />);

    const boton = screen.getByRole('button', { name: 'Cancelar cita' });
    expect(estiloPlano(boton)).toMatchObject({ borderColor: claro.colorError, borderWidth: 1 });
    expect(estiloPlano(screen.getByText('Cancelar cita'))).toMatchObject({
      color: claro.colorError,
    });
  });
});

describe('App 2.0: Campo (65:189)', () => {
  it('normal tiene borde fino y foco lo cambia a tinta de 2', async () => {
    await render(<CampoTexto etiqueta="Correo electrónico" />);

    expect(estiloPlano(screen.getByTestId('caja-campo'))).toMatchObject({
      borderColor: claro.colorBorde,
      borderWidth: 1,
    });
    await fireEvent(screen.getByLabelText('Correo electrónico'), 'focus');
    expect(estiloPlano(screen.getByTestId('caja-campo'))).toMatchObject({
      borderColor: claro.colorTinta,
      borderWidth: 2,
    });
  });

  it('error pinta el borde en rojo y muestra el mensaje con su alerta', async () => {
    await render(<CampoTexto etiqueta="Correo electrónico" error="Escribe un correo válido" />);

    expect(estiloPlano(screen.getByTestId('caja-campo'))).toMatchObject({
      borderColor: claro.colorError,
      borderWidth: 2,
    });
    expect(screen.getByText('Escribe un correo válido')).toBeTruthy();
    expect(screen.getByTestId('icono-alerta', { includeHiddenElements: true })).toBeTruthy();
  });

  it('bloqueado no se puede editar y muestra el escudo', async () => {
    await render(<CampoTexto etiqueta="Correo electrónico" value="ana@correo.com" bloqueado />);

    const campo = screen.getByLabelText('Correo electrónico');
    expect(campo.props.editable).toBe(false);
    expect(estiloPlano(screen.getByTestId('caja-campo'))).toMatchObject({ borderStyle: 'dashed' });
    expect(screen.getByTestId('icono-candado', { includeHiddenElements: true })).toBeTruthy();
  });

  it('muestra la ayuda cuando no hay error', async () => {
    await render(<CampoTexto etiqueta="Código" ayuda="Vence en 15 minutos." />);

    expect(screen.getByText('Vence en 15 minutos.')).toBeTruthy();
  });
});

describe('App 2.0: EncabezadoPaso (65:314)', () => {
  it('anuncia el paso como barra de progreso y vuelve con un toque', async () => {
    const alVolver = jest.fn();
    await render(<EncabezadoPaso paso={2} total={4} alVolver={alVolver} />);

    const barra = screen.getByRole('progressbar', { name: 'Paso 2 de 4' });
    expect(barra.props.accessibilityValue).toEqual({ min: 1, max: 4, now: 2 });
    expect(screen.getByText('Paso 2 de 4', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(alVolver).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('con reducir movimiento la barra aparece ya en su avance sin animar las rayas', async () => {
    mockReducir = true;
    await render(<EncabezadoPaso paso={3} total={4} deshabilitado alVolver={jest.fn()} />);

    expect(estiloPlano(screen.getByTestId('avance-pasos'))).toMatchObject({ width: '75%' });
    expect(estiloPlano(screen.getByTestId('rayas-pasos'))).toMatchObject({
      transform: [{ translateX: 0 }],
    });
  });

  it('usa el avance guardado solo cuando está a un paso del destino y si no arranca en (paso-1)/total', async () => {
    jest.useFakeTimers();
    try {
      const esperaRespaldo = movimiento.duracionBase + 50;

      // Sin valor guardado: paso 2 de 4 arranca en (2-1)/4 = 25%.
      const vistaPaso2 = await render(<EncabezadoPaso paso={2} total={4} alVolver={jest.fn()} />);
      expect(estiloPlano(screen.getByTestId('avance-pasos'))).toMatchObject({ width: '25%' });
      await act(async () => {
        jest.advanceTimersByTime(esperaRespaldo + movimiento.duracionLenta);
      });
      await vistaPaso2.unmount();

      // Al volver un paso atrás (|0.5 - 0.25| = 1/4): arranca en 50% para encogerse.
      const vistaVolver = await render(<EncabezadoPaso paso={1} total={4} alVolver={jest.fn()} />);
      expect(estiloPlano(screen.getByTestId('avance-pasos'))).toMatchObject({ width: '50%' });
      await vistaVolver.unmount();

      // Al montar el mismo paso guardado (|0.5 - 0.5| = 0 ≠ 1/4): arranca en (2-1)/4 = 25%.
      const vistaMismoPaso = await render(
        <EncabezadoPaso paso={2} total={4} alVolver={jest.fn()} />,
      );
      expect(estiloPlano(screen.getByTestId('avance-pasos'))).toMatchObject({ width: '25%' });
      await vistaMismoPaso.unmount();

      // Tras terminar una reserva en 4 de 4 (guardado = 1), una nueva reserva en 1 de 4
      // (|1 - 0.25| = 0.75 ≠ 1/4) arranca en 0%, no en 100%.
      const vistaFinal = await render(<EncabezadoPaso paso={4} total={4} alVolver={jest.fn()} />);
      await act(async () => {
        jest.advanceTimersByTime(esperaRespaldo + movimiento.duracionLenta);
      });
      await vistaFinal.unmount();

      const vistaNuevaReserva = await render(
        <EncabezadoPaso paso={1} total={4} alVolver={jest.fn()} />,
      );
      expect(estiloPlano(screen.getByTestId('avance-pasos'))).toMatchObject({ width: '0%' });
      await vistaNuevaReserva.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('dibuja las rayas con margen extra cuando conoce el ancho de la barra', async () => {
    await render(<EncabezadoPaso paso={4} total={4} alVolver={jest.fn()} />);

    await fireEvent(screen.getByTestId('indicador-pasos'), 'layout', {
      nativeEvent: { layout: { width: 312, height: 10, x: 0, y: 0 } },
    });
    // (312 + 2 * (2 * 16 + 30)) / 16 redondeado hacia arriba = 28 rayas para cubrir el giro sin huecos.
    expect(screen.getByTestId('rayas-pasos').props.children).toHaveLength(28);
  });
});

describe('App 2.0: OpcionTarjeta (65:332)', () => {
  it('se anuncia como radio con su estado y da un toque al elegir', async () => {
    const alPresionar = jest.fn();
    await render(
      <OpcionTarjeta
        titulo="Corte clásico"
        detalle="Tijera y máquina · 30 min"
        valor="$8,00"
        seleccionada={false}
        alPresionar={alPresionar}
      />,
    );

    const opcion = screen.getByRole('radio', {
      name: 'Corte clásico, Tijera y máquina · 30 min, $8,00',
    });
    expect(opcion.props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(opcion);
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('D-141: seleccionada va en tinta: borde de 2, círculo relleno y ✓', async () => {
    await render(
      <OpcionTarjeta titulo="Andrés" inicial="A" seleccionada alPresionar={jest.fn()} />,
    );

    const opcion = screen.getByRole('radio', { name: 'Andrés' });
    expect(opcion.props.accessibilityState).toMatchObject({ checked: true });
    expect(estiloPlano(opcion)).toMatchObject({ borderColor: claro.colorTinta, borderWidth: 2 });
    expect(estiloPlano(screen.getByTestId('radio-seleccionado'))).toMatchObject({
      backgroundColor: claro.colorTinta,
      borderColor: claro.colorTinta,
    });
    expect(screen.getByTestId('marca-seleccion', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('A')).toBeTruthy();
  });
});

describe('App 2.0: ChipHora (53:37, RES-04)', () => {
  it('libre se elige con un toque', async () => {
    const alPresionar = jest.fn();
    await render(<ChipHora hora="10:30" estado="libre" alPresionar={alPresionar} />);

    await fireEvent.press(screen.getByRole('button', { name: '10:30' }));
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it.each(['claro', 'oscuro'] as const)(
    'la hora seleccionada se distingue en modo %s y lo anuncia',
    async (modo) => {
      await render(
        <ForzarModo modo={modo}>
          <ChipHora hora="10:30" estado="seleccionada" alPresionar={jest.fn()} />
        </ForzarModo>,
      );

      const chip = screen.getByRole('button', { name: '10:30' });
      expect(chip.props.accessibilityState).toMatchObject({ selected: true });
      expect(estiloPlano(chip)).toMatchObject({
        backgroundColor: colores[modo].colorTinta,
        borderColor: colores[modo].colorTinta,
      });
      expect(screen.getByText('10:30')).toHaveStyle({
        color: colores[modo].colorFondo,
      });
    },
  );

  it('ocupada queda tachada y no se puede elegir', async () => {
    const alPresionar = jest.fn();
    await render(<ChipHora hora="09:00" estado="ocupada" alPresionar={alPresionar} />);

    const chip = screen.getByRole('button', { name: '09:00, ocupada' });
    await fireEvent.press(chip);
    expect(alPresionar).not.toHaveBeenCalled();
    expect(chip.props.accessibilityState).toMatchObject({ disabled: true });
    expect(estiloPlano(screen.getByText('09:00'))).toMatchObject({
      textDecorationLine: 'line-through',
    });
  });
});

describe('App 2.0: TarjetaBarberia (53:38, BUS-01)', () => {
  const barberia = {
    id: '6f1c1c56-5a7b-4c55-9d4a-0d8c2b7b2a11',
    nombre: 'Barbería Urdesa',
    direccion: 'Av. Víctor Emilio Estrada 123',
    urlPortada: null,
    abierta: true,
    visibleParaClientes: true,
    fechaRegresoEn: null,
    calificacionPromedio: '0.00',
    totalResenas: 0,
    esFavorita: false,
    distanciaKm: null,
    proximoHorarioHoy: null,
    abreEn: null,
    precioDesde: '8.00',
    zonaHoraria: 'America/Guayaquil',
  };

  it('muestra nombre, línea con calificación y precio y la insignia de abierta', async () => {
    const alPresionar = jest.fn();
    await render(<TarjetaBarberia barberia={barberia} alPresionar={alPresionar} />);

    expect(screen.getByText('Barbería Urdesa')).toBeTruthy();
    // D-140 (ajusta D-118): sin distancia, la dirección va en la segunda línea.
    expect(screen.getByText('Nueva · desde $8')).toBeTruthy();
    expect(screen.getByTestId('lugar-barberia')).toHaveTextContent(/Estrada/);
    expect(screen.getByText('Abierta')).toBeTruthy();
    expect(screen.getByTestId('portada-vacia')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`tarjeta-barberia-${barberia.id}`));
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });
});

describe('App 2.0: NavPestanas (70:842 y 77:1022, D-100)', () => {
  it('el menú del cliente reparte el ancho, muestra todas las etiquetas siempre y cambia de sección', async () => {
    const alElegir = jest.fn();
    await render(<NavPestanas pestanas={PESTANAS_CLIENTE} activa="explorar" alElegir={alElegir} />);

    expect(estiloPlano(screen.getByTestId('nav-flotante'))).toMatchObject({ width: '100%' });

    const tabExplorar = screen.getByRole('tab', { name: 'Explorar' });
    const tabCitas = screen.getByRole('tab', { name: 'Mis citas' });
    expect(tabExplorar.props.accessibilityState).toEqual({ selected: true });
    expect(tabCitas.props.accessibilityState).toEqual({ selected: false });
    expect(estiloPlano(tabExplorar)).toMatchObject({ flex: 1, minHeight: 48 });
    expect(estiloPlano(tabCitas)).toMatchObject({ flex: 1, minHeight: 48 });

    // Todas las pestañas muestran su etiqueta corta siempre.
    expect(screen.getByText('Explorar')).toBeTruthy();
    expect(screen.getByText('Mis citas').props.numberOfLines).toBeUndefined();
    expect(screen.getByText('Asesor')).toBeTruthy();
    expect(screen.getByText('Perfil')).toBeTruthy();

    // La píldora primaria resalta solo el ícono activo.
    expect(estiloPlano(screen.getByTestId('pildora-explorar'))).toMatchObject({
      backgroundColor: claro.colorPrimario,
      opacity: 1,
    });
    expect(estiloPlano(screen.getByTestId('pildora-citas'))).toMatchObject({
      opacity: 0,
    });

    await fireEvent.press(tabCitas);
    expect(alElegir).toHaveBeenCalledWith('citas');
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('el menú no repite la sección activa y respeta reducir movimiento', async () => {
    mockReducir = true;
    const alElegir = jest.fn();
    await render(<NavPestanas pestanas={PESTANAS_CLIENTE} activa="perfil" alElegir={alElegir} />);

    expect(estiloPlano(screen.getByTestId('pildora-perfil'))).toMatchObject({ opacity: 1 });
    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    expect(alElegir).not.toHaveBeenCalled();
    mockReducir = false;
  });

  it('el menú del barbero etiqueta «Agenda» el «+» y lo trata como acción', async () => {
    const alElegir = jest.fn();
    await render(<NavPestanas pestanas={PESTANAS_BARBERO} activa="hoy" alElegir={alElegir} />);

    expect(estiloPlano(screen.getByTestId('nav-flotante'))).toMatchObject({ width: '100%' });
    expect(screen.getByRole('tab', { name: 'Hoy' }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByText('Hoy')).toBeTruthy();
    expect(screen.getByText('Semana')).toBeTruthy();
    expect(screen.queryByText('Bloquear')).toBeNull();
    expect(screen.getByText('Perfil')).toBeTruthy();
    // Como las demás pestañas: ícono y etiqueta visible.
    expect(screen.getByText('Agenda')).toBeTruthy();

    const botonAgregar = screen.getByRole('button', { name: 'Agenda' });
    expect(botonAgregar.props.accessibilityHint).toBe('Acciones de agenda');
    expect(botonAgregar.props.accessibilityState?.selected).toBeUndefined();
    expect(estiloPlano(botonAgregar)).toMatchObject({ flex: 1, minHeight: 48 });
    await fireEvent.press(botonAgregar);
    expect(alElegir).toHaveBeenCalledWith('agregar');
  });
});

describe('T10.93: etiqueta del menú del barbero', () => {
  it('el menú del cliente no cambia', async () => {
    await render(
      <NavPestanas pestanas={PESTANAS_CLIENTE} activa="explorar" alElegir={jest.fn()} />,
    );
    expect(PESTANAS_CLIENTE.map((pestana) => pestana.etiqueta)).toEqual([
      'Explorar',
      'Mis citas',
      'Asesor',
      'Perfil',
    ]);
    expect(screen.queryByText('Agenda')).toBeNull();
  });

  it('las cuatro pestañas del barbero muestran su etiqueta', async () => {
    await render(<NavPestanas pestanas={PESTANAS_BARBERO} activa="semana" alElegir={jest.fn()} />);
    for (const etiqueta of ['Hoy', 'Semana', 'Agenda', 'Perfil']) {
      expect(screen.getByText(etiqueta)).toBeTruthy();
    }
  });
});

describe('App 2.0: TituloDestacado', () => {
  it('se anuncia con el texto completo y pone en cursiva la palabra destacada', async () => {
    await render(<TituloDestacado tramos={['Elige tu ', { texto: 'servicio.' }]} />);

    expect(screen.getByRole('header', { name: 'Elige tu servicio.' })).toBeTruthy();
    expect(estiloPlano(screen.getByText('servicio.'))).toMatchObject({
      fontFamily: 'Fraunces_600SemiBold_Italic',
    });
  });

  it('el tramo resaltado va en rojo barbero', async () => {
    await render(
      <TituloDestacado
        tramos={['¿Qué corte\n', { texto: 'te ' }, { texto: 'haces', resaltado: true }]}
      />,
    );

    expect(estiloPlano(screen.getByText('haces'))).toMatchObject({
      color: claro.colorTextoPrimario,
    });
  });
});
