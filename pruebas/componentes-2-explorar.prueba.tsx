// Componentes de la App 2.0 para Explorar y el detalle (T2.16, D-26).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { MarcoNavCliente } from '@/componentes/marco-nav-cliente';
import { Pestanas } from '@/componentes/pestanas';
import { colores } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, replace: mockReemplazar }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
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

describe('App 2.0: Chip (3:25 y 3:27)', () => {
  it('el activo lleva borde de tinta sobre la superficie', async () => {
    await render(<Chip etiqueta="Abierta ahora" seleccionado alPresionar={jest.fn()} />);

    expect(estiloPlano(screen.getByRole('button', { name: 'Abierta ahora' }))).toMatchObject({
      backgroundColor: claro.colorSuperficie,
      borderColor: claro.colorTinta,
      borderWidth: 1.5,
    });
  });
});

describe('App 2.0: Pestanas (56:155)', () => {
  const opciones = [
    { clave: 'servicios', etiqueta: 'Servicios' },
    { clave: 'barberos', etiqueta: 'Barberos' },
  ] as const;

  it('marca la activa y cambia con un toque háptico', async () => {
    const alElegir = jest.fn();
    await render(<Pestanas opciones={opciones} activa="servicios" alElegir={alElegir} />);

    expect(screen.getByRole('tab', { name: 'Servicios' }).props.accessibilityState).toEqual({
      selected: true,
    });
    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(alElegir).toHaveBeenCalledWith('barberos');
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('tocar la activa no hace nada', async () => {
    const alElegir = jest.fn();
    await render(<Pestanas opciones={opciones} activa="servicios" alElegir={alElegir} />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    expect(alElegir).not.toHaveBeenCalled();
  });
});

describe('App 2.0: BarraInferior (56:184)', () => {
  it('muestra el dato y la acción', async () => {
    const alPresionar = jest.fn();
    await render(
      <BarraInferior etiqueta="Desde" valor="$8.00">
        <Boton etiqueta="Reservar" alPresionar={alPresionar} />
      </BarraInferior>,
    );

    expect(screen.getByText('Desde')).toBeTruthy();
    expect(screen.getByText('$8.00')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('sin valor deja el botón solo', async () => {
    await render(
      <BarraInferior>
        <Boton etiqueta="Confirmar cita" alPresionar={jest.fn()} />
      </BarraInferior>,
    );

    expect(screen.queryByText('Desde')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  });
});

describe('App 2.0: MarcoNavCliente (70:842)', () => {
  it('Mis citas y Asesor reemplazan la pantalla; Perfil se abre encima', async () => {
    await render(
      <MarcoNavCliente seccion="explorar">
        <Text>Contenido</Text>
      </MarcoNavCliente>,
    );

    expect(screen.getByText('Contenido')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Mis citas' }));
    expect(mockReemplazar).toHaveBeenCalledWith('/(cliente)/citas');
    await fireEvent.press(screen.getByRole('tab', { name: 'Asesor' }));
    expect(mockReemplazar).toHaveBeenCalledWith('/(cliente)/asesor');
    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil');
  });
});
