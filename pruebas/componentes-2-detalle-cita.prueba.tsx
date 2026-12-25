// Componentes de la App 2.0 para el detalle de una cita y su cancelación (T3.9; RES-09, RES-10,
// HU-RES-02, D-26): HojaInferior, BotonCircular, FotoReferencia, el Aviso de espera y los iconos nuevos.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { BotonCircular } from '@/componentes/boton-circular';
import { FotoReferencia } from '@/componentes/foto-referencia';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { colores, conAlfa, radios } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { capaVisual } from './utilidades';

let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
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
  jest.clearAllMocks();
});

describe('App 2.0: iconos del detalle de una cita', () => {
  it('existen el teléfono y la imagen, ocultos al lector de pantalla', async () => {
    await render(
      <>
        <Icono nombre="telefono" color={claro.colorTinta} />
        <Icono nombre="imagen" color={claro.colorTinta} />
      </>,
    );

    expect(screen.queryByTestId('icono-telefono')).toBeNull();
    expect(screen.getByTestId('icono-telefono', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('icono-imagen', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('App 2.0: HojaInferior (72:681, RES-10)', () => {
  function hoja(visible: boolean, alCerrar = jest.fn()) {
    return (
      <HojaInferior visible={visible} alCerrar={alCerrar} etiquetaCerrar="Mantener cita">
        <Text>¿Cancelar tu cita?</Text>
      </HojaInferior>
    );
  }

  it('cerrada no muestra nada', async () => {
    await render(hoja(false));

    expect(screen.queryByText('¿Cancelar tu cita?')).toBeNull();
  });

  it('abierta muestra el contenido con el asa decorativa y esquinas de 28 px', async () => {
    await render(hoja(true));

    expect(screen.getByText('¿Cancelar tu cita?')).toBeTruthy();
    expect(screen.queryByTestId('hoja-inferior-asa')).toBeNull();
    expect(screen.getByTestId('hoja-inferior-asa', { includeHiddenElements: true })).toBeTruthy();
    expect(estiloPlano(screen.getByTestId('hoja-inferior-contenido'))).toMatchObject({
      backgroundColor: claro.colorFondo,
      borderTopLeftRadius: radios.radioHoja,
      borderTopRightRadius: radios.radioHoja,
    });
  });

  it('el velo es un botón accesible que la cierra', async () => {
    const alCerrar = jest.fn();
    await render(hoja(true, alCerrar));

    const velo = screen.getByRole('button', { name: 'Mantener cita' });
    expect(
      estiloPlano(screen.getByTestId('hoja-inferior-fondo-velo', { includeHiddenElements: true })),
    ).toMatchObject({ backgroundColor: conAlfa(claro.colorVelo, 0.5) });
    await fireEvent.press(velo);
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('el botón atrás de Android y el escape de VoiceOver también la cierran', async () => {
    const alCerrar = jest.fn();
    await render(hoja(true, alCerrar));

    screen.getByTestId('hoja-inferior').props.onRequestClose();
    screen.getByTestId('hoja-inferior-contenido').props.onAccessibilityEscape();
    expect(alCerrar).toHaveBeenCalledTimes(2);
  });

  it('al cerrarse se desmonta después de la salida', async () => {
    const { rerender } = await render(hoja(true));
    expect(screen.getByText('¿Cancelar tu cita?')).toBeTruthy();

    await rerender(hoja(false));
    await waitFor(() => expect(screen.queryByText('¿Cancelar tu cita?')).toBeNull());
  });

  it('con "reducir movimiento" solo se desvanece, sin desplazarse', async () => {
    mockReducir = true;
    await render(hoja(true));

    const estilo = estiloPlano(screen.getByTestId('hoja-inferior-contenido'));
    // D-142: el único desplazamiento es el del dedo en el asa; en reposo es 0.
    expect(estilo.transform).toEqual([{ translateY: 0 }]);
    expect(estilo).toHaveProperty('opacity');
  });
});

describe('App 2.0: BotonCircular (72:668, 72:670)', () => {
  it('mide 40 px, suma 44 de área táctil y da un toque háptico', async () => {
    const alPresionar = jest.fn();
    await render(
      <BotonCircular icono="telefono" etiqueta="Llamar a la barbería" alPresionar={alPresionar} />,
    );

    const boton = screen.getByRole('button', { name: 'Llamar a la barbería' });
    expect(capaVisual(boton)).toHaveStyle({ width: 40, height: 40, borderColor: claro.colorBorde });
    expect(boton.props.hitSlop).toBe(2);
    expect(screen.getByTestId('icono-telefono', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(boton);
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no responde', async () => {
    const alPresionar = jest.fn();
    await render(
      <BotonCircular
        icono="ubicacion"
        etiqueta="Cómo llegar"
        alPresionar={alPresionar}
        deshabilitado
      />,
    );

    const boton = screen.getByRole('button', { name: 'Cómo llegar' });
    expect(boton).toBeDisabled();
    await fireEvent.press(boton);
    expect(alPresionar).not.toHaveBeenCalled();
  });
});

describe('App 2.0: FotoReferencia (72:838)', () => {
  it('es un recuadro punteado que se anuncia como botón', async () => {
    const alPresionar = jest.fn();
    await render(
      <FotoReferencia etiqueta="Agrega una foto de referencia" alPresionar={alPresionar} />,
    );

    const recuadro = screen.getByRole('button', { name: 'Agrega una foto de referencia' });
    expect(recuadro).toHaveStyle({
      borderStyle: 'dashed',
      borderWidth: 1.5,
      borderColor: conAlfa(claro.colorTextoSecundario, 0.6),
    });
    expect(screen.getByTestId('icono-imagen', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(recuadro);
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('mientras sube queda ocupado y no responde', async () => {
    const alPresionar = jest.fn();
    await render(
      <FotoReferencia
        etiqueta="Agrega una foto de referencia"
        alPresionar={alPresionar}
        cargando
      />,
    );

    // D-140: en espera lo dice con texto e indicador.
    const recuadro = screen.getByRole('button', { name: 'Subiendo…' });
    expect(recuadro).toBeBusy();
    expect(screen.getByText('Subiendo…')).toBeTruthy();
    expect(screen.getByTestId('indicador-en-curso', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(recuadro);
    expect(alPresionar).not.toHaveBeenCalled();
  });
});

describe('App 2.0: Aviso de espera (72:743, RES-09)', () => {
  it('va en latón al 12 % con el reloj, alineado arriba', async () => {
    await render(
      <Aviso tipo="espera" mensaje="Ya pasó el límite para cancelar." testID="aviso-espera" />,
    );

    expect(estiloPlano(screen.getByTestId('aviso-espera'))).toMatchObject({
      alignItems: 'flex-start',
      backgroundColor: conAlfa(claro.colorAcento, 0.12),
      borderColor: conAlfa(claro.colorAcento, 0.45),
    });
    expect(screen.getByTestId('icono-reloj', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Ya pasó el límite para cancelar.')).toHaveStyle({
      color: claro.colorTinta,
    });
  });

  it('el informativo de siempre sigue sin icono', async () => {
    await render(<Aviso tipo="informacion" mensaje="Usa el panel web." />);

    expect(screen.queryByTestId('icono-reloj', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('icono-alerta', { includeHiddenElements: true })).toBeNull();
  });
});
