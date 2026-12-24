// E4D.BG (D-140): un botón en espera lo dice con indicador y texto, sin cambiar de tamaño.
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { Boton } from '@/componentes/boton';
import { textos } from '@/textos';

const mockRepetir = jest.fn((animacion: unknown) => animacion);
let mockReducir = false;

jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated');
  return {
    ...real,
    __esModule: true,
    default: real.default,
    useReducedMotion: () => mockReducir,
    withRepeat: (animacion: unknown) => mockRepetir(animacion),
  };
});

const nada = () => undefined;
const oculto = { includeHiddenElements: true } as const;
const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

function boton(cargando: boolean, etiquetaEnCurso?: string, etiqueta = 'Guardar cambios') {
  return (
    <Boton
      etiqueta={etiqueta}
      cargando={cargando}
      etiquetaEnCurso={etiquetaEnCurso}
      alPresionar={nada}
      testID="boton"
    />
  );
}

describe('D-140: botón en espera', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReducir = false;
  });

  it('cambia al instante a indicador y texto en curso, y vuelve al normal si falla', async () => {
    const vista = await render(boton(false, textos.enCurso.guardando));
    expect(screen.queryByTestId('indicador-en-curso', oculto)).toBeNull();

    await vista.rerender(boton(true, textos.enCurso.guardando));
    expect(screen.getByRole('button', { name: 'Guardando…' })).toBeBusy();
    expect(screen.getByText('Guardando…')).toBeTruthy();
    expect(screen.getByTestId('indicador-en-curso', oculto)).toBeTruthy();

    await vista.rerender(boton(false, textos.enCurso.guardando));
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).not.toBeBusy();
    expect(screen.getByText('Guardar cambios')).toBeTruthy();
    expect(screen.queryByText('Guardando…')).toBeNull();
    expect(screen.queryByTestId('indicador-en-curso', oculto)).toBeNull();
  });

  // Jest no mide: el tamaño lo sigue dando el contenido normal, oculto, y lo nuevo va encima.
  it('no cambia de tamaño: el texto normal sigue ocupando su sitio y la espera va encima', async () => {
    await render(boton(true, textos.enCurso.guardando));

    const original = screen.getByText('Guardar cambios', oculto);
    expect(StyleSheet.flatten(original.parent?.props.style)).toMatchObject({ opacity: 0 });
    expect(
      StyleSheet.flatten(screen.getByTestId('boton-en-curso', oculto).props.style),
    ).toMatchObject({ position: 'absolute' });
  });

  it('lo anuncia una sola vez por espera', async () => {
    const vista = await render(boton(true, textos.enCurso.guardando));
    await vista.rerender(boton(true, textos.enCurso.guardando));

    expect(anunciar.mock.calls).toEqual([['Guardando…']]);
  });

  it('sin texto en curso muestra el suyo; «Reintentar» dice «Reintentando…»', async () => {
    const vista = await render(boton(true));
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeBusy();
    expect(screen.getByTestId('indicador-en-curso', oculto)).toBeTruthy();

    await vista.rerender(boton(true, undefined, textos.sinConexion.reintentar));
    expect(screen.getByText('Reintentando…')).toBeTruthy();
  });

  it('gira; con «reducir movimiento» queda quieto y el texto cambia igual', async () => {
    const vista = await render(boton(true, textos.enCurso.guardando));
    expect(mockRepetir).toHaveBeenCalled();
    await vista.unmount();

    jest.clearAllMocks();
    mockReducir = true;
    await render(boton(true, textos.enCurso.guardando));
    expect(mockRepetir).not.toHaveBeenCalled();
    expect(screen.getByText('Guardando…')).toBeTruthy();
  });
});
