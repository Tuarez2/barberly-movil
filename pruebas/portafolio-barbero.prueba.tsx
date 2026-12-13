// T10.24 (E4D.F, D-73, D-74): Perfil del barbero -> "Mis trabajos", subida con camara/galeria,
// chips de estilo, descripcion opcional, consentimiento obligatorio con sugerencia sin rostro,
// contador "N de 30", borrado con confirmacion, cachePolicy="disk" y deshabilitado sin conexion.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';

import { comprimirFoto } from '@/api/asesor';
import { pedir } from '@/api/cliente';
import { marcarEnLinea, reportarSinConexion, reiniciarConexionParaPruebas } from '@/api/conexion';
import type { FotoPortafolio } from '@/api/contrato';

import MisTrabajos from '../app/(barbero)/agenda/perfil/trabajos';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { renderConConsultas } from './utilidades';

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const PERFIL_ID = '22222222-2222-4222-8222-222222222222';
const FOTO_1: FotoPortafolio = {
  id: '33333333-3333-4333-8333-333333333331',
  perfilBarberoId: PERFIL_ID,
  barberiaId: BARBERIA_ID,
  url: 'https://cdn.test/barberos/p1/portafolio-1.jpg',
  estilo: 'fade',
  descripcion: 'Fade clásico',
  creadaEn: '2026-12-07T15:00:00.000Z',
};
const FOTO_2: FotoPortafolio = {
  id: '33333333-3333-4333-8333-333333333332',
  perfilBarberoId: PERFIL_ID,
  barberiaId: BARBERIA_ID,
  url: 'https://cdn.test/barberos/p1/portafolio-2.jpg',
  estilo: 'taper',
  descripcion: null,
  creadaEn: '2026-12-07T14:00:00.000Z',
};

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('@/api/asesor', () => ({
  useCambiarConsentimientoIa: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
  }),
  comprimirFoto: jest.fn(async (uri: string) => ({ uri: `${uri}-comprimida.jpg`, bytes: 1200 })),
  borrarTemporales: jest.fn(),
}));
jest.mock('@/api/invitaciones', () => ({
  useMisInvitaciones: () => ({ data: [] }),
}));
jest.mock('@/firebase/acceso', () => ({
  tieneProveedorCorreo: () => false,
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => {
    const membresia = {
      id: 'm-1',
      rol: 'BARBERO' as const,
      barberoId: '22222222-2222-4222-8222-222222222222',
      puedeEditarHorario: true,
      barberia: { id: '11111111-1111-4111-8111-111111111111', nombre: 'La Navaja' },
    };
    return {
      perfil: {
        id: 'u-barbero',
        nombre: 'Carlos',
        correo: 'carlos@barberly.test',
        telefono: '+593991234567',
        urlFoto: null,
        perfilCompleto: true,
        terminosVigentes: true,
        versionTerminosVigente: '2026-12',
        consentimientoIaEn: null,
        consultasIaRestantes: 5,
        pruebasIaRestantes: 2,
        renuevaEn: '2026-12-08T05:00:00.000Z',
        notificacionesNoLeidas: 0,
        membresias: [membresia],
      },
      activa: membresia,
      salir: jest.fn(),
    };
  },
}));
jest.mock('@/api/cliente', () => {
  const real = jest.requireActual<typeof import('@/api/cliente')>('@/api/cliente');
  return {
    ...real,
    asegurarTokenVigente: jest.fn(async () => undefined),
    pedir: jest.fn(),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarConexionParaPruebas();
  marcarEnLinea();
  mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
  (pedir as jest.Mock).mockImplementation(async (ruta: string, opciones?: { metodo?: string }) => {
    if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
      return {
        datos: {
          estilo: null,
          descripcion: null,
          rostroFrontal: false,
        },
      };
    }
    if (opciones?.metodo === 'POST' && ruta.includes('/portafolio')) {
      return {
        datos: {
          id: '33333333-3333-4333-8333-333333333333',
          perfilBarberoId: PERFIL_ID,
          barberiaId: BARBERIA_ID,
          url: 'https://cdn.test/barberos/p1/portafolio-3.jpg',
          estilo: 'fade-bajo',
          descripcion: 'Corte limpio',
          creadaEn: '2026-12-07T16:00:00.000Z',
        },
      };
    }
    if (opciones?.metodo === 'DELETE' && ruta.includes('/portafolio/')) {
      return { datos: undefined };
    }
    return {
      datos: [FOTO_1, FOTO_2],
      meta: { total: 2, siguienteCursor: null },
    };
  });
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///tmp/trabajo.jpg' }],
  });
});

afterEach(() => {
  reiniciarConexionParaPruebas();
});

describe('T10.24 (D-74): Perfil barbero y pantalla Mis trabajos', () => {
  it('en Perfil del barbero muestra "Mis trabajos" y abre /(barbero)/agenda/perfil/trabajos', async () => {
    await renderConConsultas(<Perfil />);
    const fila = screen.getByTestId('boton-abrir-mis-trabajos');
    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/perfil/trabajos');
  });

  it('muestra contador "2 de 30", cuadricula con expo-image cachePolicy="disk" y borra con confirmacion', async () => {
    await renderConConsultas(<MisTrabajos />);

    expect(await screen.findByText('2 de 30')).toBeTruthy();
    const img1 = screen.getByTestId(`imagen-portafolio-${FOTO_1.id}`);
    expect(img1.props.cachePolicy).toBe('disk');

    await fireEvent.press(screen.getByTestId(`boton-borrar-foto-${FOTO_1.id}`));
    expect(await screen.findByTestId('hoja-borrar-trabajo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-borrar-foto'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        `/barberias/${BARBERIA_ID}/portafolio/${FOTO_1.id}`,
        expect.objectContaining({ metodo: 'DELETE', autenticado: true }),
      );
    });
  });

  it('sube foto exigiendo foto + estilo + consentimiento y mostrando sugerencia sin rostro', async () => {
    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    expect(await screen.findByText('Mejor de lado o de espalda, sin rostro')).toBeTruthy();

    // Sin foto/estilo/consentimiento, Publicar esta deshabilitado.
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      true,
    );

    // Elegir foto desde galeria.
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));
    await waitFor(() => expect(comprimirFoto).toHaveBeenCalled());

    // Elegir estilo y escribir descripcion; aun sin consentimiento sigue deshabilitado.
    await fireEvent.press(screen.getByTestId('chip-estilo-fade-bajo'));
    await fireEvent.changeText(screen.getByTestId('campo-descripcion-portafolio'), 'Corte limpio');
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      true,
    );

    // Marcar casilla de consentimiento -> habilita y envia POST multipart con consentimiento="true".
    await fireEvent.press(screen.getByTestId('casilla-consentimiento-portafolio'));
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      false,
    );
    await fireEvent.press(screen.getByTestId('boton-publicar-trabajo'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        `/barberias/${BARBERIA_ID}/barberos/${PERFIL_ID}/portafolio`,
        expect.objectContaining({
          metodo: 'POST',
          autenticado: true,
          cuerpo: expect.any(FormData),
        }),
      );
    });
  });

  it('sin conexion deshabilita Agregar y muestra aviso', async () => {
    reportarSinConexion();
    await renderConConsultas(<MisTrabajos />);

    const botonAgregar = await screen.findByTestId('boton-agregar-trabajo');
    expect(botonAgregar.props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
  });

  it('con 30 fotos deshabilita Agregar y muestra "30 de 30"', async () => {
    (pedir as jest.Mock).mockResolvedValue({
      datos: [FOTO_1],
      meta: { total: 30, siguienteCursor: null },
    });
    await renderConConsultas(<MisTrabajos />);

    expect(await screen.findByText('30 de 30')).toBeTruthy();
    expect(screen.getByTestId('boton-agregar-trabajo').props.accessibilityState?.disabled).toBe(
      true,
    );
  });
});

describe('T8.47 (E4B.M, D-77): Sugerencia con IA en Mis trabajos', () => {
  it('preselecciona estilo y descripcion sugeridos y permite cambiarlos antes de subir', async () => {
    (pedir as jest.Mock).mockImplementation(
      async (ruta: string, opciones?: { metodo?: string }) => {
        if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
          return {
            datos: {
              estilo: 'taper',
              descripcion: 'Taper limpio en sienes con textura superior.',
              rostroFrontal: false,
            },
          };
        }
        if (opciones?.metodo === 'POST' && ruta.includes('/portafolio')) {
          return { datos: FOTO_1 };
        }
        return { datos: [FOTO_1, FOTO_2], meta: { total: 2, siguienteCursor: null } };
      },
    );

    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));

    await waitFor(() => {
      expect(screen.getByTestId('chip-estilo-taper').props.accessibilityState?.selected).toBe(true);
      expect(screen.getByTestId('campo-descripcion-portafolio').props.value).toBe(
        'Taper limpio en sienes con textura superior.',
      );
    });

    // El barbero puede cambiar el estilo y la descripcion antes de publicar.
    await fireEvent.press(screen.getByTestId('chip-estilo-fade'));
    await fireEvent.changeText(
      screen.getByTestId('campo-descripcion-portafolio'),
      'Fade editado manualmente',
    );
    expect(screen.getByTestId('chip-estilo-fade').props.accessibilityState?.selected).toBe(true);
    expect(screen.getByTestId('campo-descripcion-portafolio').props.value).toBe(
      'Fade editado manualmente',
    );
    // El consentimiento sigue siendo obligatorio.
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      true,
    );
  });

  it('si la IA falla, no bloquea el flujo y permite publicar normalmente', async () => {
    (pedir as jest.Mock).mockImplementation(
      async (ruta: string, opciones?: { metodo?: string }) => {
        if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
          throw new Error('IA_NO_DISPONIBLE');
        }
        if (opciones?.metodo === 'POST' && ruta.includes('/portafolio')) {
          return { datos: FOTO_1 };
        }
        return { datos: [FOTO_1, FOTO_2], meta: { total: 2, siguienteCursor: null } };
      },
    );

    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));

    await waitFor(() => expect(screen.getByTestId('vista-previa-trabajo')).toBeTruthy());
    expect(screen.queryByTestId('error-subida-portafolio')).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-estilo-fade'));
    await fireEvent.press(screen.getByTestId('casilla-consentimiento-portafolio'));
    await fireEvent.press(screen.getByTestId('boton-publicar-trabajo'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        `/barberias/${BARBERIA_ID}/barberos/${PERFIL_ID}/portafolio`,
        expect.objectContaining({ metodo: 'POST', autenticado: true }),
      );
    });
  });

  it('la subida nunca espera a la IA: cancela el analisis en curso y publica al instante', async () => {
    let senalAnalisis: AbortSignal | undefined;
    (pedir as jest.Mock).mockImplementation(
      (ruta: string, opciones?: { metodo?: string; senal?: AbortSignal }) => {
        if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
          senalAnalisis = opciones.senal;
          // Nunca resuelve por si sola (simula IA lenta).
          return new Promise(() => undefined);
        }
        if (opciones?.metodo === 'POST' && ruta.includes('/portafolio')) {
          return Promise.resolve({ datos: FOTO_1 });
        }
        return Promise.resolve({
          datos: [FOTO_1, FOTO_2],
          meta: { total: 2, siguienteCursor: null },
        });
      },
    );

    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));
    await waitFor(() => expect(screen.getByTestId('estado-analizando-portafolio')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('chip-estilo-fade'));
    await fireEvent.press(screen.getByTestId('casilla-consentimiento-portafolio'));
    await fireEvent.press(screen.getByTestId('boton-publicar-trabajo'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        `/barberias/${BARBERIA_ID}/barberos/${PERFIL_ID}/portafolio`,
        expect.objectContaining({ metodo: 'POST', autenticado: true }),
      );
    });
    expect(senalAnalisis?.aborted).toBe(true);
  });
});

describe('T8.48 (E4B.M, D-77): Aviso de rostro frontal en Mis trabajos', () => {
  it('muestra "Se ve la cara: mejor de lado o de espalda" sin bloquear y manteniendo el consentimiento obligatorio', async () => {
    (pedir as jest.Mock).mockImplementation(
      async (ruta: string, opciones?: { metodo?: string }) => {
        if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
          return {
            datos: {
              estilo: null,
              descripcion: null,
              rostroFrontal: true,
            },
          };
        }
        if (opciones?.metodo === 'POST' && ruta.includes('/portafolio')) {
          return { datos: FOTO_1 };
        }
        return { datos: [FOTO_1, FOTO_2], meta: { total: 2, siguienteCursor: null } };
      },
    );

    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));

    expect(await screen.findByText('Se ve la cara: mejor de lado o de espalda')).toBeTruthy();

    // Con estilo pero sin consentimiento, publicar sigue bloqueado por el consentimiento obligatorio.
    await fireEvent.press(screen.getByTestId('chip-estilo-fade'));
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      true,
    );

    // Con consentimiento marcado, el aviso de rostro no bloquea la publicacion.
    await fireEvent.press(screen.getByTestId('casilla-consentimiento-portafolio'));
    expect(screen.getByTestId('boton-publicar-trabajo').props.accessibilityState?.disabled).toBe(
      false,
    );
    await fireEvent.press(screen.getByTestId('boton-publicar-trabajo'));

    await waitFor(() => {
      expect(pedir).toHaveBeenCalledWith(
        `/barberias/${BARBERIA_ID}/barberos/${PERFIL_ID}/portafolio`,
        expect.objectContaining({ metodo: 'POST', autenticado: true }),
      );
    });
  });

  it('limpia el aviso de rostro si el barbero elige otra foto sin rostro frontal', async () => {
    let llamadasAnalisis = 0;
    (pedir as jest.Mock).mockImplementation(
      async (ruta: string, opciones?: { metodo?: string }) => {
        if (opciones?.metodo === 'POST' && ruta.endsWith('/portafolio/analizar')) {
          llamadasAnalisis += 1;
          return {
            datos: {
              estilo: 'fade',
              descripcion: 'Fade limpio.',
              rostroFrontal: llamadasAnalisis === 1,
            },
          };
        }
        return { datos: [FOTO_1, FOTO_2], meta: { total: 2, siguienteCursor: null } };
      },
    );

    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));
    expect(await screen.findByTestId('aviso-rostro-frontal-portafolio')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-foto-galeria'));
    await waitFor(() => {
      expect(screen.queryByTestId('aviso-rostro-frontal-portafolio')).toBeNull();
    });
  });
});
