import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { Href } from 'expo-router';

import PerfilBarbero from '../app/(cliente)/barberias/[id]/barberos/[perfilId]/index';
import { ErrorApi, pedir } from '@/api/cliente';
import type { FotoPortafolio, PerfilBarberoReserva } from '@/api/contrato';

import { textos } from '@/textos';

import { renderConConsultas } from './utilidades';

const BARBERIA = 'a1111111-1111-4111-8111-111111111111';
const BARBERO = 'a2222222-2222-4222-8222-222222222222';
const RUTA = `/barberias/${BARBERIA}/barberos/${BARBERO}`;
const PERFIL: PerfilBarberoReserva = {
  nombreVisible: 'Mateo',
  urlFoto: null,
  barberia: { id: BARBERIA, nombre: 'Clásica Norte' },
  aceptaReservas: true,
  servicios: [{ id: '33333333-3333-4333-8333-333333333333', nombre: 'Corte' }],
};
const FOTO: FotoPortafolio = {
  id: '44444444-4444-4444-8444-444444444444',
  barberiaId: BARBERIA,
  perfilBarberoId: BARBERO,
  creadaEn: '2026-12-19T12:00:00.000Z',
  descripcion: 'Degradado limpio',
  estilo: 'fade',
  url: 'https://imagenes.example/trabajo.jpg',
};
let mockPerfilId = BARBERO;
let mockBarberiaId = BARBERIA;
const mockRedirigir = jest.fn<void, [Href]>();
const mockAbrir = jest.fn<void, [Href]>();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: mockBarberiaId, perfilId: mockPerfilId }),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: () => true,
    replace: jest.fn(),
    push: mockAbrir,
  }),
  Redirect: ({ href }: { href: Href }) => {
    mockRedirigir(href);
    return null;
  },
}));

jest.mock('@/api/cliente', () => ({
  ...jest.requireActual('@/api/cliente'),
  pedir: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const api = pedir as jest.Mock<Promise<unknown>, [string]>;

describe('T10.115 (D-109): perfil desde el enlace', () => {
  beforeEach(() => {
    mockPerfilId = BARBERO;
    mockBarberiaId = BARBERIA;
    mockRedirigir.mockClear();
    mockAbrir.mockClear();
    api.mockReset();
    onlineManager.setOnline(true);
  });

  afterEach(async () => {
    await act(async () => onlineManager.setOnline(true));
  });

  function responderPerfil(datos: PerfilBarberoReserva) {
    api.mockImplementation(async (ruta) => {
      if (ruta === RUTA) return { datos };
      if (ruta.startsWith(`${RUTA}/portafolio?`)) {
        return { datos: [FOTO], meta: { total: 1, siguienteCursor: null } };
      }
      throw new Error(`Consulta inesperada: ${ruta}`);
    });
  }

  it('pide solo el perfil y su portafolio y abre un visor sin acciones de edición', async () => {
    responderPerfil(PERFIL);
    await renderConConsultas(<PerfilBarbero />);

    expect(await screen.findByText('Mateo')).toBeTruthy();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
    expect(screen.getByText('Corte')).toBeTruthy();
    fireEvent.press(await screen.findByRole('button', { name: /^Ver trabajo de / }));
    expect(await screen.findByText('Degradado limpio')).toBeTruthy();
    expect(screen.queryByTestId('boton-editar-trabajo')).toBeNull();
    expect(screen.queryByTestId('boton-eliminar-trabajo')).toBeNull();
    expect(api.mock.calls.map(([ruta]) => ruta)).toEqual([
      RUTA,
      expect.stringMatching(`${RUTA}/portafolio\\?limite=`),
    ]);
  });

  it('muestra un perfil activo con trabajos y sin servicios activos', async () => {
    responderPerfil({ ...PERFIL, servicios: [] });
    await renderConConsultas(<PerfilBarbero />);

    expect(
      await screen.findByText('Por ahora no tiene servicios disponibles para reservar.'),
    ).toBeTruthy();
    expect(screen.getByText('Mateo')).toBeTruthy();
    expect(screen.getByText('Clásica Norte')).toBeTruthy();
    expect(await screen.findByRole('button', { name: /^Ver trabajo de / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reservar con Mateo' })).toBeNull();
    // Activo y sin servicios no es «ya no atiende»: no se redirige ni se muestra ese aviso.
    expect(screen.queryByText('Este barbero ya no atiende aquí')).toBeNull();
    expect(mockRedirigir).not.toHaveBeenCalled();
  });

  it('en la vista previa de una barbería sin publicar (aceptaReservas: false) muestra el perfil sin Reservar y sin el aviso de baja', async () => {
    responderPerfil({ ...PERFIL, aceptaReservas: false });
    await renderConConsultas(<PerfilBarbero />);

    expect(await screen.findByText('Este perfil no acepta reservas por ahora.')).toBeTruthy();
    expect(screen.getByText('Mateo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reservar con Mateo' })).toBeNull();
    expect(screen.queryByText('Este barbero ya no atiende aquí')).toBeNull();
    expect(mockRedirigir).not.toHaveBeenCalled();
  });

  it('un error que no es NO_ENCONTRADO no se toma por un barbero que ya no atiende', async () => {
    api.mockRejectedValue(new ErrorApi('ERROR_INTERNO', 500, 'Algo salió mal'));
    await renderConConsultas(<PerfilBarbero />);

    expect(await screen.findByText(textos.sinConexion.reintentar)).toBeTruthy();
    expect(mockRedirigir).not.toHaveBeenCalled();
    expect(screen.queryByText('Este barbero ya no atiende aquí')).toBeNull();
  });

  it('T10.116: Reservar con Mateo abre Servicio con su perfil elegido aunque el enlace use mayúsculas', async () => {
    mockBarberiaId = BARBERIA.toUpperCase();
    mockPerfilId = BARBERO.toUpperCase();
    responderPerfil(PERFIL);
    await renderConConsultas(<PerfilBarbero />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Reservar con Mateo' }));
    expect(mockAbrir).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: BARBERIA, barberoId: BARBERO, barberoFijo: '1' },
    });
  });

  it('T10.116: sin conexión Reservar con Mateo queda deshabilitado y no abre la reserva', async () => {
    responderPerfil(PERFIL);
    await renderConConsultas(<PerfilBarbero />);
    const boton = await screen.findByRole('button', { name: 'Reservar con Mateo' });
    await act(async () => onlineManager.setOnline(false));

    await fireEvent.press(boton);
    expect(mockAbrir).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Reservar con Mateo' })).toBeDisabled();
  });

  it('si el perfil no es visible abre el detalle con el aviso y no consulta el portafolio', async () => {
    api.mockRejectedValue(new ErrorApi('NO_ENCONTRADO', 404, 'No encontramos ese barbero'));
    await renderConConsultas(<PerfilBarbero />);

    await waitFor(() =>
      expect(mockRedirigir).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]',
        params: { id: BARBERIA, aviso: 'barbero-no-disponible' },
      }),
    );
    expect(api.mock.calls.map(([ruta]) => ruta)).toEqual([RUTA]);
  });

  it('sin conexión ni datos en caché muestra el estado de red sin confundirlo con un 404', async () => {
    onlineManager.setOnline(false);
    const { unmount } = await renderConConsultas(<PerfilBarbero />);

    expect(await screen.findByText('Sin conexión')).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
    expect(mockRedirigir).not.toHaveBeenCalled();
    await unmount();
  });

  it('un perfil con UUID inválido vuelve al detalle antes de consultar', async () => {
    mockPerfilId = 'invalido';
    await renderConConsultas(<PerfilBarbero />);

    expect(mockRedirigir).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]',
      params: { id: BARBERIA },
    });
    expect(api).not.toHaveBeenCalled();
  });
});
