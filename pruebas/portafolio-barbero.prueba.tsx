// T10.24 (E4D.F, D-73, D-74): Perfil del barbero -> "Mis trabajos", subida con camara/galeria,
// chips de estilo, descripcion opcional, consentimiento obligatorio con sugerencia sin rostro,
// contador "N de 30", borrado con confirmacion, cachePolicy="disk" y deshabilitado sin conexion.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { BackHandler, Dimensions } from 'react-native';

import { comprimirFoto } from '@/api/asesor';
import { claveBarberia, claveBarberos, claveServicios } from '@/api/barberias';
import { ErrorApi, pedir } from '@/api/cliente';
import { marcarEnLinea, reportarSinConexion, reiniciarConexionParaPruebas } from '@/api/conexion';
import type { FotoPortafolio } from '@/api/contrato';
import { clavePortafolio } from '@/api/portafolio';
import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';

import { HojaEstiloCorte } from '@/componentes/hoja-estilo-corte';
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
const FOTO_3: FotoPortafolio = {
  ...FOTO_2,
  id: '33333333-3333-4333-8333-333333333333',
  estilo: 'mullet',
  url: 'https://cdn.test/barberos/p1/portafolio-3.jpg',
};
const RUTA_BORRADO_MULTIPLE = `/barberias/${BARBERIA_ID}/portafolio/eliminar`;

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockSegmentos = ['(barbero)', 'agenda', '(pestanas)', 'perfil'];
let fotos: FotoPortafolio[];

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
  fotos = [FOTO_1, FOTO_2];
  (pedir as jest.Mock).mockImplementation(
    async (
      ruta: string,
      opciones?: {
        metodo?: string;
        cuerpo?: Partial<Pick<FotoPortafolio, 'estilo' | 'descripcion'>> & { ids?: string[] };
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
      if (opciones?.metodo === 'POST' && ruta === RUTA_BORRADO_MULTIPLE) {
        fotos = fotos.filter((foto) => !opciones.cuerpo?.ids?.includes(foto.id));
        return { datos: undefined };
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

// D-131: el estilo se elige en su hoja; aquí, buscándolo.
async function elegirEstilo(codigo: string, nombre: string) {
  await fireEvent.press(await screen.findByTestId('boton-elegir-estilo'));
  await fireEvent.changeText(await screen.findByTestId('campo-buscar-estilo'), nombre);
  await fireEvent.press(screen.getByTestId(`estilo-busqueda-${codigo}`));
}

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
    await elegirEstilo('fade-bajo', 'Fade bajo');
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

  it('el botón «+» abre la hoja de agregar trabajo y respeta el estado deshabilitado', async () => {
    await renderConConsultas(<MisTrabajos />);
    expect(await screen.findByText('2 de 30')).toBeTruthy();

    const botonMas = screen.getByRole('button', { name: 'Agregar trabajo' });
    expect(botonMas.props.testID).toBe('boton-agregar-trabajo');
    expect(screen.getByTestId('icono-mas', { includeHiddenElements: true })).toBeTruthy();

    // Deshabilitado sin conexión: pulsar no abre la hoja.
    await act(async () => reportarSinConexion());
    expect(screen.getByTestId('boton-agregar-trabajo')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    expect(screen.queryByTestId('hoja-agregar-trabajo')).toBeNull();

    // Al volver la conexión se habilita y abre la hoja de agregar trabajo.
    await act(async () => marcarEnLinea());
    expect(screen.getByTestId('boton-agregar-trabajo')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('boton-agregar-trabajo'));
    expect(await screen.findByTestId('hoja-agregar-trabajo')).toBeTruthy();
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
    await elegirEstilo('mullet', 'Mullet');
    (pedir as jest.Mock).mockRejectedValueOnce(new ErrorApi('INTERNO', 500, 'Fallo de prueba'));
    await fireEvent.press(screen.getByTestId('boton-guardar-trabajo'));
    expect(await screen.findByTestId('error-edicion-portafolio')).toBeTruthy();
    expect(screen.getByTestId('boton-elegir-estilo')).toHaveTextContent('Mullet');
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

  it.each(['PATCH', 'DELETE', 'POST'])(
    'invalida las consultas públicas tras %s',
    async (metodo) => {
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
      if (metodo === 'POST') {
        await fireEvent(await screen.findByTestId(`foto-portafolio-${FOTO_1.id}`), 'longPress');
        await fireEvent.press(screen.getByTestId('boton-eliminar-seleccion'));
        await fireEvent.press(await screen.findByTestId('hoja-borrar-trabajos-confirmar'));
      } else {
        await abrirPrimeraFoto();

        if (metodo === 'PATCH') {
          await fireEvent.press(screen.getByTestId('boton-editar-trabajo'));
          await elegirEstilo('taper', 'Taper');
          await fireEvent.press(screen.getByTestId('boton-guardar-trabajo'));
        } else {
          await fireEvent.press(screen.getByTestId('boton-eliminar-trabajo'));
          await fireEvent.press(await screen.findByTestId('boton-confirmar-borrar-foto'));
        }
      }

      await waitFor(() => {
        for (const clave of claves) expect(cliente.getQueryState(clave)?.isInvalidated).toBe(true);
      });
      expect(cliente.getQueryState(otraBarberia)?.isInvalidated).toBe(false);
    },
  );
});

describe('T10.103 (D-106): selección múltiple', () => {
  const tarjeta = (foto: FotoPortafolio) => `foto-portafolio-${foto.id}`;

  it('entra desde la cabecera, marca y desmarca de forma accesible y permite cancelar sin borrar', async () => {
    await renderConConsultas(<MisTrabajos />);
    await screen.findByTestId(tarjeta(FOTO_1));
    await fireEvent.press(screen.getByTestId('boton-seleccionar-trabajos'));
    const botonEliminar = () => screen.getByTestId('boton-eliminar-seleccion');
    expect(screen.getByText('0 seleccionadas')).toBeTruthy();
    expect(botonEliminar()).toBeDisabled();
    expect(screen.getByText('Eliminar (0)')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(tarjeta(FOTO_1)));
    expect(screen.getByTestId(tarjeta(FOTO_1)).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('1 seleccionada')).toBeTruthy();
    expect(botonEliminar()).toBeEnabled();
    expect(screen.queryByTestId('visor-trabajos')).toBeNull();

    await fireEvent.press(screen.getByTestId(tarjeta(FOTO_1)));
    expect(screen.getByTestId(tarjeta(FOTO_1)).props.accessibilityState.selected).toBe(false);
    expect(botonEliminar()).toBeDisabled();
    await fireEvent.press(screen.getByTestId(tarjeta(FOTO_2)));
    await fireEvent.press(screen.getByTestId('boton-cancelar-seleccion'));
    expect(screen.queryByTestId('boton-eliminar-seleccion')).toBeNull();
    expect(screen.getByText('2 de 30')).toBeTruthy();
    expect(pedir).not.toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, expect.anything());
  });

  it('selecciona por pulsación larga y usa el retroceso de Android para salir sin navegar', async () => {
    let retroceder: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
    const quitar = jest.fn();
    const suscribir = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((evento, accion) => {
        if (evento === 'hardwareBackPress') retroceder = accion;
        return { remove: quitar };
      });
    try {
      await renderConConsultas(<MisTrabajos />);
      await fireEvent(await screen.findByTestId(tarjeta(FOTO_2)), 'longPress');
      expect(screen.getByTestId(tarjeta(FOTO_2)).props.accessibilityState.selected).toBe(true);
      expect(screen.queryByTestId('visor-trabajos')).toBeNull();

      await act(async () => {
        expect(retroceder?.({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true);
      });
      expect(quitar).toHaveBeenCalled();
      expect(mockVolver).not.toHaveBeenCalled();
      expect(screen.queryByTestId('boton-cancelar-seleccion')).toBeNull();
      expect(screen.getByText('2 de 30')).toBeTruthy();
      expect(pedir).not.toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, expect.anything());
    } finally {
      suscribir.mockRestore();
    }
  });

  it('pide confirmación y envía solo las fotos seleccionadas antes de actualizar el contador', async () => {
    fotos.push(FOTO_3);
    await renderConConsultas(
      <ProveedorAvisoBreve>
        <MisTrabajos />
      </ProveedorAvisoBreve>,
    );
    await fireEvent(await screen.findByTestId(tarjeta(FOTO_1)), 'longPress');
    await fireEvent.press(screen.getByTestId(tarjeta(FOTO_3)));
    expect(screen.getByText('2 seleccionadas')).toBeTruthy();
    expect(screen.getByText('Eliminar (2)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-eliminar-seleccion'));
    expect(await screen.findByRole('button', { name: 'Borrar 2 fotos' })).toBeTruthy();
    expect(pedir).not.toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, expect.anything());
    await fireEvent.press(screen.getByTestId('hoja-borrar-trabajos-cancelar'));
    expect(await screen.findByText('2 seleccionadas')).toBeTruthy();
    expect(pedir).not.toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, expect.anything());

    await fireEvent.press(screen.getByTestId('boton-eliminar-seleccion'));
    await fireEvent.press(screen.getByTestId('hoja-borrar-trabajos-confirmar'));
    expect(await screen.findByText('1 de 30')).toBeTruthy();
    expect(screen.getByText('2 fotos eliminadas de tu portafolio.')).toBeTruthy();
    expect(screen.queryByTestId(tarjeta(FOTO_1))).toBeNull();
    expect(screen.queryByTestId(tarjeta(FOTO_3))).toBeNull();
    expect(screen.getByTestId(tarjeta(FOTO_2))).toBeTruthy();
    expect(screen.queryByTestId('boton-eliminar-seleccion')).toBeNull();
    expect(pedir).toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, {
      metodo: 'POST',
      autenticado: true,
      cuerpo: { ids: [FOTO_1.id, FOTO_3.id] },
    });
  });

  it('mantiene la selección ante un error del lote y permite reintentar desde la hoja', async () => {
    await renderConConsultas(<MisTrabajos />);
    await fireEvent(await screen.findByTestId(tarjeta(FOTO_1)), 'longPress');
    await fireEvent.press(screen.getByTestId(tarjeta(FOTO_2)));
    await fireEvent.press(screen.getByTestId('boton-eliminar-seleccion'));
    (pedir as jest.Mock).mockRejectedValueOnce(
      new ErrorApi('NO_ENCONTRADO', 404, 'Fallo de prueba'),
    );
    await fireEvent.press(await screen.findByTestId('hoja-borrar-trabajos-confirmar'));
    expect(await screen.findByTestId('hoja-borrar-trabajos-error')).toBeTruthy();
    expect(screen.getByTestId('hoja-borrar-trabajos-confirmar')).toBeEnabled();

    await fireEvent.press(screen.getByTestId('hoja-borrar-trabajos-cancelar'));
    expect(await screen.findByText('2 seleccionadas')).toBeTruthy();
    expect(screen.getByTestId(tarjeta(FOTO_1)).props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId(tarjeta(FOTO_2)).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('boton-eliminar-seleccion'));
    await fireEvent.press(await screen.findByTestId('hoja-borrar-trabajos-confirmar'));
    expect(await screen.findByText('0 de 30')).toBeTruthy();
  });

  it('mantiene el lote seleccionado pero bloquea eliminar al perder la conexión', async () => {
    await renderConConsultas(<MisTrabajos />);
    await fireEvent(await screen.findByTestId(tarjeta(FOTO_1)), 'longPress');
    await act(async () => reportarSinConexion());
    expect(screen.getByText('1 seleccionada')).toBeTruthy();
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-eliminar-seleccion')).toBeDisabled();
    expect(screen.queryByTestId('hoja-borrar-trabajos')).toBeNull();
    expect(pedir).not.toHaveBeenCalledWith(RUTA_BORRADO_MULTIPLE, expect.anything());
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
      expect(screen.getByTestId('boton-elegir-estilo')).toHaveTextContent('Taper');
      expect(screen.getByTestId('campo-descripcion-portafolio').props.value).toBe(
        'Taper limpio en sienes con textura superior.',
      );
    });

    // El barbero puede cambiar el estilo y la descripcion antes de publicar.
    await elegirEstilo('fade', 'Fade medio');
    await fireEvent.changeText(
      screen.getByTestId('campo-descripcion-portafolio'),
      'Fade editado manualmente',
    );
    expect(screen.getByTestId('boton-elegir-estilo')).toHaveTextContent('Fade medio');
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

    await elegirEstilo('fade', 'Fade medio');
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

    await elegirEstilo('fade', 'Fade medio');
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
    await elegirEstilo('fade', 'Fade medio');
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

describe('D-131: la hoja para elegir el estilo del trabajo', () => {
  const abrir = async (
    sugerido: 'taper' | null = null,
    alElegir: (codigo: string) => void = () => undefined,
  ) => {
    await renderConConsultas(
      <HojaEstiloCorte
        visible
        elegido={null}
        sugerido={sugerido}
        alElegir={alElegir}
        alCerrar={() => undefined}
      />,
    );
  };

  it('pone primero lo que sugiere la IA y luego los más pedidos, con las familias plegadas', async () => {
    await abrir('taper');

    expect(screen.getByRole('header', { name: 'Sugerido por la IA' })).toBeTruthy();
    expect(screen.getByTestId('estilo-sugerido-taper')).toBeTruthy();
    expect(screen.getByTestId('estilo-popular-fade-bajo')).toBeTruthy();
    expect(screen.queryByTestId('estilo-familia-fade-bajo')).toBeNull();

    await fireEvent.press(screen.getByTestId('familia-estilo-0'));

    expect(screen.getByTestId('estilo-familia-fade-bajo')).toBeTruthy();
  });

  it('sin sugerencia no hay esa sección; busca sin tildes y elige uno', async () => {
    const alElegir = jest.fn();
    await abrir(null, alElegir);
    expect(screen.queryByText('Sugerido por la IA')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('campo-buscar-estilo'), 'zzz');
    expect(screen.getByText('No hay cortes con ese nombre.')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('campo-buscar-estilo'), 'CESAR');
    expect(screen.queryByTestId('estilo-popular-fade-bajo')).toBeNull();
    await fireEvent.press(screen.getByTestId('estilo-busqueda-cesar'));

    expect(alElegir).toHaveBeenCalledWith('cesar');
  });
});
