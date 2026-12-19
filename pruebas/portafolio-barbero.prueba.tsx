// T10.24 (E4D.F, D-73, D-74): Perfil del barbero -> "Mis trabajos", subida con camara/galeria,
// chips de estilo, descripcion opcional, consentimiento obligatorio con sugerencia sin rostro,
// contador "N de 30", borrado con confirmacion, cachePolicy="disk" y deshabilitado sin conexion.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { Dimensions } from 'react-native';

import { comprimirFoto } from '@/api/asesor';
import { claveBarberia, claveBarberos, claveServicios } from '@/api/barberias';
import { ErrorApi, pedir } from '@/api/cliente';
import { marcarEnLinea, reportarSinConexion, reiniciarConexionParaPruebas } from '@/api/conexion';
import type { FotoPortafolio } from '@/api/contrato';
import { clavePortafolio } from '@/api/portafolio';
import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';

import MisTrabajos from '../app/(barbero)/agenda/perfil/trabajos';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const PERFIL_ID = '22222222-2222-4222-8222-222222222222';
const DESCRIPCION = 'Laterales con textura';
const FOTO_1: FotoPortafolio = {
  id: '33333333-3333-4333-8333-333333333331',
  perfilBarberoId: PERFIL_ID,
  barberiaId: BARBERIA_ID,
  url: 'https://cdn.test/barberos/p1/portafolio-1.jpg',
  estilo: 'fade',
  descripcion: DESCRIPCION,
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
  jest.useFakeTimers();
  jest.clearAllMocks();
  (pedir as jest.Mock).mockReset();
  reiniciarConexionParaPruebas();
  marcarEnLinea();
  mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
  let fotos = [FOTO_1, FOTO_2];
  (pedir as jest.Mock).mockImplementation(
    async (
      ruta: string,
      opciones?: {
        metodo?: string;
        cuerpo?: Partial<Pick<FotoPortafolio, 'estilo' | 'descripcion'>>;
      },
    ) => {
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
        fotos = fotos.filter((foto) => !ruta.endsWith(foto.id));
        return { datos: undefined };
      }
      if (opciones?.metodo === 'PATCH' && ruta.includes('/portafolio/')) {
        fotos = fotos.map((foto) =>
          ruta.endsWith(foto.id) ? { ...foto, ...opciones.cuerpo } : foto,
        );
        return { datos: fotos.find((foto) => ruta.endsWith(foto.id)) };
      }
      return {
        datos: fotos,
        meta: { total: fotos.length, siguienteCursor: null },
      };
    },
  );
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///tmp/trabajo.jpg' }],
  });
});

afterEach(async () => {
  try {
    // VirtualizedList programa el siguiente lote de celdas con un temporizador.
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
  } finally {
    jest.useRealTimers();
    reiniciarConexionParaPruebas();
  }
});

describe('T10.24 (D-74): Perfil barbero y pantalla Mis trabajos', () => {
  it('en Perfil del barbero muestra "Mis trabajos" y abre /(barbero)/agenda/perfil/trabajos', async () => {
    await renderConConsultas(<Perfil />);
    const fila = screen.getByTestId('boton-abrir-mis-trabajos');
    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/perfil/trabajos');
  });

  it('muestra el contador y la cuadrícula con expo-image cachePolicy="disk"', async () => {
    await renderConConsultas(<MisTrabajos />);

    expect(await screen.findByText('2 de 30')).toBeTruthy();
    const img1 = screen.getByTestId(`imagen-portafolio-${FOTO_1.id}`);
    expect(img1.props.cachePolicy).toBe('disk');
    expect(screen.getByText(DESCRIPCION)).toBeTruthy();
    expect(screen.queryByTestId(`boton-borrar-foto-${FOTO_1.id}`)).toBeNull();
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

describe('T10.102 (D-106): visor, edición y borrado individual', () => {
  async function abrirPrimeraFoto() {
    await fireEvent.press(await screen.findByTestId(`foto-portafolio-${FOTO_1.id}`));
    await screen.findByTestId('visor-trabajos');
  }

  it('muestra los datos de la foto y permite pasar a la siguiente con un deslizamiento', async () => {
    await renderConConsultas(<MisTrabajos />);
    await abrirPrimeraFoto();
    expect(screen.getByText('Foto 1 de 2')).toBeTruthy();
    expect(screen.getByText(DESCRIPCION)).toBeTruthy();
    expect(screen.getByText('7 de diciembre de 2026')).toBeTruthy();
    const paginas = screen.getByTestId('paginas-visor-trabajo');
    expect(paginas.props.horizontal).toBe(true);
    expect(paginas.props.pagingEnabled).toBe(true);

    await fireEvent(paginas, 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: Dimensions.get('window').width, y: 0 } },
    });
    expect(screen.getByText('Foto 2 de 2')).toBeTruthy();
    expect(screen.queryByText(DESCRIPCION)).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-cerrar-visor-trabajo'));
    expect(screen.queryByTestId('visor-trabajos')).toBeNull();
    expect(screen.getByText(DESCRIPCION)).toBeTruthy();
  });

  it('edita la foto fija sin repetir consentimiento, activa Guardar con cambios y refresca el visor', async () => {
    await renderConConsultas(
      <ProveedorAvisoBreve>
        <MisTrabajos />
      </ProveedorAvisoBreve>,
    );
    await abrirPrimeraFoto();
    await fireEvent.press(screen.getByTestId('boton-editar-trabajo'));
    expect(await screen.findByTestId('foto-fija-editar-trabajo')).toBeTruthy();
    expect(screen.queryByTestId('casilla-consentimiento-portafolio')).toBeNull();
    expect(screen.queryByTestId('boton-foto-camara')).toBeNull();
    expect(screen.getByText(`${DESCRIPCION.length}/120`)).toBeTruthy();
    const guardar = () => screen.getByTestId('boton-guardar-trabajo');
    expect(guardar().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(
      screen.getByTestId('campo-descripcion-portafolio'),
      ` ${DESCRIPCION} `,
    );
    expect(guardar().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('campo-descripcion-portafolio'), '');
    expect(guardar().props.accessibilityState.disabled).toBe(false);

    await fireEvent.press(guardar());
    expect(await screen.findByText('Cambios guardados.')).toBeTruthy();
    expect(pedir).toHaveBeenCalledWith(`/barberias/${BARBERIA_ID}/portafolio/${FOTO_1.id}`, {
      metodo: 'PATCH',
      autenticado: true,
      cuerpo: { descripcion: null },
    });
    await waitFor(() => expect(screen.queryByText(DESCRIPCION)).toBeNull());
    await fireEvent.press(await screen.findByTestId('boton-cerrar-visor-trabajo'));
    expect(screen.queryByText(DESCRIPCION)).toBeNull();
  });

  it('confirma el DELETE, avanza a la foto siguiente y regresa a la cuadrícula al borrar la última', async () => {
    await renderConConsultas(
      <ProveedorAvisoBreve>
        <MisTrabajos />
      </ProveedorAvisoBreve>,
    );
    await abrirPrimeraFoto();
    for (const foto of [FOTO_1, FOTO_2]) {
      await fireEvent.press(await screen.findByTestId('boton-eliminar-trabajo'));
      expect(await screen.findByTestId('hoja-borrar-trabajo')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-confirmar-borrar-foto'));
      await waitFor(() =>
        expect(pedir).toHaveBeenCalledWith(`/barberias/${BARBERIA_ID}/portafolio/${foto.id}`, {
          metodo: 'DELETE',
          autenticado: true,
        }),
      );
      if (foto.id === FOTO_1.id) {
        expect(await screen.findByText('Foto 1 de 1')).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId('hoja-borrar-trabajo')).toBeNull());
      }
    }
    expect(await screen.findByText('0 de 30')).toBeTruthy();
    expect(screen.getByText('Foto eliminada de tu portafolio.')).toBeTruthy();
    expect(screen.queryByTestId('visor-trabajos')).toBeNull();
  });

  it('muestra el error de borrar dentro de la confirmación y permite reintentar', async () => {
    await renderConConsultas(<MisTrabajos />);
    await abrirPrimeraFoto();
    await fireEvent.press(screen.getByTestId('boton-eliminar-trabajo'));
    (pedir as jest.Mock).mockRejectedValueOnce(new ErrorApi('INTERNO', 500, 'Fallo de prueba'));
    await fireEvent.press(await screen.findByTestId('boton-confirmar-borrar-foto'));
    expect(await screen.findByTestId('hoja-borrar-trabajo-error')).toBeTruthy();
    expect(screen.getByTestId('hoja-borrar-trabajo')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-confirmar-borrar-foto'));
    expect(await screen.findByText('Foto 1 de 1')).toBeTruthy();
  });

  it('mantiene la hoja y los cambios frente a un error de edición', async () => {
    await renderConConsultas(<MisTrabajos />);
    await abrirPrimeraFoto();
    await fireEvent.press(screen.getByTestId('boton-editar-trabajo'));
    await fireEvent.press(await screen.findByTestId('chip-estilo-mullet'));
    (pedir as jest.Mock).mockRejectedValueOnce(new ErrorApi('INTERNO', 500, 'Fallo de prueba'));
    await fireEvent.press(screen.getByTestId('boton-guardar-trabajo'));
    expect(await screen.findByTestId('error-edicion-portafolio')).toBeTruthy();
    expect(screen.getByTestId('chip-estilo-mullet').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('boton-guardar-trabajo').props.accessibilityState.disabled).toBe(
      false,
    );
  });

  it('deja ver la foto sin conexión y deshabilita Editar y Eliminar', async () => {
    await renderConConsultas(<MisTrabajos />);
    await abrirPrimeraFoto();
    await act(async () => reportarSinConexion());
    expect(await screen.findByTestId('aviso-visor-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-editar-trabajo').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('boton-eliminar-trabajo').props.accessibilityState.disabled).toBe(
      true,
    );
  });

  it.each(['PATCH', 'DELETE'])('invalida las consultas públicas tras %s', async (metodo) => {
    const cliente = crearClienteConsultas();
    const claves = [
      claveBarberia(BARBERIA_ID),
      claveServicios(BARBERIA_ID),
      claveBarberos(BARBERIA_ID),
      claveBarberos(BARBERIA_ID, 'fade'),
      claveBarberos(BARBERIA_ID, undefined, 'servicio'),
      clavePortafolio(BARBERIA_ID, PERFIL_ID, 'fade'),
      ['asesor', 'barberias', 'fade'],
    ];
    for (const clave of claves) cliente.setQueryData(clave, []);
    const otraBarberia = claveBarberos('otra-barberia');
    cliente.setQueryData(otraBarberia, []);
    await renderConConsultas(<MisTrabajos />, cliente);
    await abrirPrimeraFoto();

    if (metodo === 'PATCH') {
      await fireEvent.press(screen.getByTestId('boton-editar-trabajo'));
      await fireEvent.press(await screen.findByTestId('chip-estilo-taper'));
      await fireEvent.press(screen.getByTestId('boton-guardar-trabajo'));
    } else {
      await fireEvent.press(screen.getByTestId('boton-eliminar-trabajo'));
      await fireEvent.press(await screen.findByTestId('boton-confirmar-borrar-foto'));
    }

    await waitFor(() => {
      for (const clave of claves) expect(cliente.getQueryState(clave)?.isInvalidated).toBe(true);
    });
    expect(cliente.getQueryState(otraBarberia)?.isInvalidated).toBe(false);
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
