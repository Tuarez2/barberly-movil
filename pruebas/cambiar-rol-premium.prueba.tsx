// D-114, AUT-09: presentación, freno síncrono y recuperación al guardar la elección.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import type { MembresiaUsuario, PerfilUsuario } from '@/api/contrato';
import { colores, ForzarModo } from '@/tema';

import CambiarRol from '../app/(cliente)/perfil/cambiar-rol';
import { renderConConsultas } from './utilidades';

const BARBERO: MembresiaUsuario = {
  id: 'm-barbero',
  rol: 'BARBERO',
  puedeEditarHorario: false,
  barberoId: 'barbero',
  barberia: { id: 'barberia', nombre: 'Barbería Centro' },
};
const PROPIETARIO: MembresiaUsuario = {
  ...BARBERO,
  id: 'm-propietario',
  rol: 'PROPIETARIO',
  barberoId: null,
};

const mockElegir = jest.fn<Promise<void>, [string | null]>();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockActiva: MembresiaUsuario | null;
let mockGrupo: string;
let mockPerfil: Pick<PerfilUsuario, 'membresias'>;

jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: mockVolver, replace: mockReemplazar }),
  useSegments: () => [mockGrupo, 'perfil', 'cambiar-rol'],
  useNavigation: () => undefined,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: mockPerfil, activa: mockActiva, elegirActiva: mockElegir }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockElegir.mockResolvedValue(undefined);
  mockPerfil = { membresias: [BARBERO, PROPIETARIO] };
  mockActiva = BARBERO;
  mockGrupo = '(barbero)';
});

it.each(['claro', 'oscuro'] as const)(
  'muestra las dos secciones a 360 y 1,3 en %s',
  async (modo) => {
    const dimensiones = jest.spyOn(Dimensions, 'get').mockImplementation(() => ({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1.3,
    }));
    try {
      await renderConConsultas(
        <ForzarModo modo={modo}>
          <CambiarRol />
        </ForzarModo>,
      );
      expect(screen.getByRole('header', { name: '¿Cómo entras ahora?' })).toBeTruthy();
      expect(screen.getByText('Puedes volver a cambiar cuando quieras.')).toBeTruthy();
      expect(screen.getByLabelText('Modo de uso').props.accessibilityRole).toBe('radiogroup');
      expect(screen.getByRole('header', { name: 'Trabajar como barbero' })).toBeTruthy();
      expect(screen.getByRole('header', { name: 'Reservar para ti' })).toBeTruthy();
      expect(
        screen.getByRole('radio', {
          name: 'Barbería Centro, Tu agenda en esta barbería',
          checked: true,
        }),
      ).toBeTruthy();
      expect(
        screen.getByRole('radio', {
          name: 'Cliente, Reserva y gestiona tus propias citas',
          checked: false,
        }),
      ).toBeTruthy();
      expect(StyleSheet.flatten(screen.getByText('Reservar para ti').props.style).color).toBe(
        colores[modo].colorTinta,
      );
      expect(screen.getByTestId('aviso-panel')).toBeTruthy();
    } finally {
      dimensiones.mockRestore();
    }
  },
);

it('omite Trabajar como barbero sin membresías elegibles', async () => {
  mockPerfil = { membresias: [PROPIETARIO] };
  mockActiva = null;
  mockGrupo = '(cliente)';
  await renderConConsultas(<CambiarRol />);
  expect(screen.queryByRole('header', { name: 'Trabajar como barbero' })).toBeNull();
  expect(screen.getAllByRole('radio')).toHaveLength(1);
  expect(screen.getByTestId('aviso-panel')).toBeTruthy();
});

it('si la opción activa es cliente pero el grupo es barbero, abre Explorar sin guardar', async () => {
  mockActiva = null;
  await renderConConsultas(<CambiarRol />);
  await fireEvent.press(screen.getByTestId('opcion-rol-cliente'));
  expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
  expect(mockVolver).not.toHaveBeenCalled();
  expect(mockElegir).not.toHaveBeenCalled();
});

it('un doble toque guarda una vez, bloquea las opciones y permite reintentar tras el error', async () => {
  let rechazar!: (error: Error) => void;
  mockElegir.mockReturnValueOnce(
    new Promise<void>((_resolver, fallo) => {
      rechazar = fallo;
    }),
  );
  await renderConConsultas(<CambiarRol />);
  const boton = screen.getByTestId('opcion-rol-cliente');
  const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
  await act(async () => {
    boton.props.onClick(evento);
    boton.props.onClick(evento);
  });
  expect(mockElegir).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByTestId('opcion-rol-cliente')).toBeDisabled());
  expect(screen.getByTestId('opcion-rol-m-barbero')).toBeDisabled();
  await act(async () => {
    rechazar(new Error('Almacenamiento'));
  });
  expect(await screen.findByTestId('aviso-cambiar-rol')).toBeTruthy();
  expect(mockReemplazar).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('opcion-rol-cliente'));
  expect(mockElegir).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(mockReemplazar).toHaveBeenCalledWith('/explorar'));
});
