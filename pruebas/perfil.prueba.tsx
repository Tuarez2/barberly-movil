// T1.13: editar el perfil en la app (AUT-05). Cambiar la contraseña se retiró con D-40.
import { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import type { PerfilUsuario } from '@/api/contrato';
import { editarPerfil } from '@/api/usuarios';
import { ALTO_MINIMO_NAV } from '@/componentes/nav-pestanas';

import EditarPerfilBarbero from '../app/(barbero)/agenda/perfil/editar';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import EditarPerfil from '../app/(cliente)/perfil/editar';
import { renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
const mockSalir = jest.fn();
let mockSegmentos = ['(cliente)', 'perfil'];

const PERFIL: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-11-30T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/usuarios', () => ({
  editarPerfil: jest.fn(),
  subirFotoPerfil: jest.fn(),
  quitarFotoPerfil: jest.fn(),
  eliminarCuenta: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: PERFIL, salir: mockSalir }),
}));

async function escribir(testID: string, texto: string) {
  await fireEvent.changeText(screen.getByTestId(testID), texto);
}

describe('T1.13: enlaces desde el Perfil', () => {
  beforeEach(() => jest.clearAllMocks());

  it('el cliente abre Editar perfil de su grupo y ya no hay Cambiar contraseña (D-40)', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));

    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/editar');
    expect(screen.queryByTestId('boton-abrir-cambiar-clave')).toBeNull();
  });

  it('§10.5: el barbero reutiliza las pantallas dentro de (barbero)', async () => {
    mockSegmentos = ['(barbero)', 'perfil'];
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-editar-perfil'));

    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/perfil/editar');
    expect(EditarPerfilBarbero).toBe(EditarPerfil);
  });

  it('T10.143 (D-113): el barbero ve Mi disponibilidad y al tocarla abre /(barbero)/agenda/disponibilidad; el cliente no la ve', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    const vistaCliente = await renderConConsultas(<Perfil />);
    expect(screen.queryByTestId('boton-abrir-mi-disponibilidad')).toBeNull();
    await vistaCliente.unmount();

    mockSegmentos = ['(barbero)', 'perfil'];
    await renderConConsultas(<Perfil />);
    const fila = screen.getByTestId('boton-abrir-mi-disponibilidad');
    expect(within(fila).getByText('Mi disponibilidad')).toBeTruthy();

    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/disponibilidad');
  });

  it('C3 (T8.54, T8.66): Perfil muestra el selector de Apariencia a todo el ancho con Claro, Oscuro y Sistema y margen inferior sobre la barra flotante', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    await renderConConsultas(<Perfil />);

    expect(screen.getByTestId('seccion-apariencia')).toBeTruthy();
    const selector = screen.getByTestId('selector-apariencia');
    expect(StyleSheet.flatten(selector.props.style)).toMatchObject({ width: '100%' });
    expect(within(selector).getByText('Claro')).toBeTruthy();
    expect(within(selector).getByText('Oscuro')).toBeTruthy();
    expect(within(selector).getByText('Sistema')).toBeTruthy();
    expect(screen.getByTestId('tema-claro')).toBeTruthy();
    expect(screen.getByTestId('tema-oscuro')).toBeTruthy();
    expect(screen.getByTestId('tema-sistema').props.accessibilityState).toMatchObject({
      selected: true,
      checked: true,
    });

    const scroll = screen.getByTestId('pantalla-perfil');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBeGreaterThan(
      ALTO_MINIMO_NAV,
    );
  });
});

describe('T1.13: Editar perfil', () => {
  beforeEach(() => jest.clearAllMocks());

  it('AUT-05: muestra los datos actuales y el correo no se puede editar', async () => {
    await renderConConsultas(<EditarPerfil />);

    expect(screen.getByTestId('campo-nombre').props.value).toBe('Ana Pérez');
    expect(screen.getByTestId('campo-telefono').props.value).toBe('991234567');
    expect(screen.getByText('+593')).toBeTruthy();
    expect(screen.getByTestId('campo-correo').props.editable).toBe(false);
  });

  it('AUT-05: guarda el teléfono normalizado, invalida GET /usuarios/yo y vuelve', async () => {
    const invalidar = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    jest.mocked(editarPerfil).mockResolvedValueOnce({ ...PERFIL, telefono: '+593987654321' });
    await renderConConsultas(<EditarPerfil />);

    await escribir('campo-telefono', '098 765 4321');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    await waitFor(() => expect(mockVolver).toHaveBeenCalled());
    expect(jest.mocked(editarPerfil).mock.calls[0]?.[0]).toEqual({
      nombre: 'Ana Pérez',
      telefono: '+593987654321',
    });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['perfil'] });
    invalidar.mockRestore();
  });

  it('valida con el esquema del contrato antes de llamar a la API', async () => {
    await renderConConsultas(<EditarPerfil />);

    await escribir('campo-nombre', 'A');
    await escribir('campo-telefono', '12');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    expect(await screen.findByText('Usa entre 2 y 50 caracteres')).toBeTruthy();
    expect(screen.getByText('Escribe 9 dígitos empezando por 9 (sin el 0 inicial)')).toBeTruthy();
    expect(editarPerfil).not.toHaveBeenCalled();
  });

  it('DATOS_INVALIDOS de la API se marca en su campo', async () => {
    jest
      .mocked(editarPerfil)
      .mockRejectedValueOnce(
        new ErrorApi('DATOS_INVALIDOS', 422, 'x', [
          { campo: 'telefono', mensaje: 'El teléfono debe tener de 7 a 15 dígitos' },
        ]),
      );
    await renderConConsultas(<EditarPerfil />);

    expect(screen.getByTestId('boton-guardar-perfil')).toBeDisabled();
    await escribir('campo-nombre', 'Ana Lucía');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    expect(await screen.findByText('El teléfono debe tener de 7 a 15 dígitos')).toBeTruthy();
    expect(screen.queryByTestId('aviso-editar-perfil')).toBeNull();
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('DATOS_INVALIDOS sin un campo de esta pantalla muestra el aviso general', async () => {
    jest
      .mocked(editarPerfil)
      .mockRejectedValueOnce(
        new ErrorApi('DATOS_INVALIDOS', 422, 'x', [{ campo: 'correo', mensaje: 'No permitido' }]),
      );
    await renderConConsultas(<EditarPerfil />);

    await escribir('campo-nombre', 'Ana Lucía');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    expect(await screen.findByTestId('aviso-editar-perfil')).toBeTruthy();
    expect(screen.getByText('Revisa los datos marcados.')).toBeTruthy();
    expect(screen.queryByText('No permitido')).toBeNull();
  });

  it('sin conexión avisa y se queda en la pantalla', async () => {
    jest.mocked(editarPerfil).mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 0, 'x'));
    await renderConConsultas(<EditarPerfil />);

    await escribir('campo-nombre', 'Ana Lucía');
    await fireEvent.press(screen.getByTestId('boton-guardar-perfil'));

    expect(
      await screen.findByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(mockVolver).not.toHaveBeenCalled();
  });
});
