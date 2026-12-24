// Pruebas de reseñas en la app móvil (E4B.F, T8.16, D-57, RN-RES-A a RN-RES-C):
// - Formato de estrellas en tarjetas y detalle ("★ 4.8 (12)" vs "Nueva", sin estrellas ni "0.0").
// - Pantalla de reseñar: crear, validar enlaces sin borrar el texto, editar, solo lectura tras 7 días,
//   borrar con advertencia de 30 días, y citas no reseñables.
// - Pestaña Reseñas en Detalle de barbería con resumen, badge "Tu reseña" y paginación "Cargar más".
import { AccessibilityInfo } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { textos } from '@/textos';
import type {
  BarberiaListada,
  BarberoBarberia,
  CitaConFoto,
  DetalleBarberia as TipoDetalleBarberia,
  Resena,
  ServicioBarberia,
} from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { FilaBarberia } from '@/componentes/fila-barberia';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';

import DetalleBarberia from '../app/(cliente)/barberias/[id]/index';
import PantallaResenar from '../app/(cliente)/citas/[id]/resenar';
import { renderConConsultas } from './utilidades';

const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const CITA_ID = '00000000-0000-4000-8000-0000000000c1';
const RESENA_ID = '00000000-0000-4000-8000-0000000000e1';

let mockParametros: { id: string } = { id: CITA_ID };
const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    back: mockBack,
    canGoBack: mockCanGoBack,
    replace: mockReplace,
    push: mockPush,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const fetchOriginal = globalThis.fetch;

function crearCita(cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    id: CITA_ID,
    estado: 'COMPLETADA',
    iniciaEn: '2026-12-01T15:00:00.000Z',
    terminaEn: '2026-12-01T15:30:00.000Z',
    duracionReserva: 30,
    precioReserva: '12.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
      nombre: 'Barbería Centro',
      direccion: 'Av. 9 de Octubre 100',
      telefono: '0991234567',
    },
    servicio: { id: 's1', nombre: 'Corte clásico' },
    barbero: { id: 'p1', nombreVisible: 'Carlos', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: false,
    tieneResena: false,
    puedeResenar: true,
    resena: null,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    ...cambios,
  };
}

function crearResena(cambios: Partial<Resena> = {}): Resena {
  return {
    id: RESENA_ID,
    citaId: CITA_ID,
    calificacion: 5,
    comentario: 'Excelente atención y corte limpio.',
    autor: 'Mateo V.',
    servicio: { id: 's1', nombre: 'Corte clásico' },
    barbero: { id: 'p1', nombreVisible: 'Carlos' },
    creadoEn: '2026-12-02T15:00:00.000Z',
    actualizadoEn: '2026-12-02T15:00:00.000Z',
    esPropia: true,
    editableHastaEn: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    ...cambios,
  };
}

const DETALLE_BARBERIA: TipoDetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
  descripcion: 'Barbería clásica.',
  direccion: 'Av. 9 de Octubre 100',
  telefono: '0991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '4.80',
  totalResenas: 12,
  cierraA: null,
  esFavorita: false,
  precioDesde: '8.00',
  latitud: null,
  longitud: null,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
};

const SERVICIOS: ServicioBarberia[] = [
  { id: 's1', nombre: 'Corte clásico', descripcion: null, precio: '12.00', duracionMinutos: 30 },
];

const BARBEROS: BarberoBarberia[] = [
  {
    id: 'p1',
    nombreVisible: 'Carlos',
    urlFoto: null,
    servicios: ['s1'],
    calificacionPromedio: '0.00',
    totalResenas: 0,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = { id: CITA_ID };
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

describe('Formato de calificación en tarjetas (E4B.F)', () => {
  it('muestra "Nueva" cuando totalResenas es 0 (sin estrellas ni "0.0") y "★ 4.8 (12)" con reseñas', async () => {
    expect(resumenCalificacion('0.00', 0)).toEqual({
      esNueva: true,
      texto: 'Nueva',
      promedioCorto: null,
    });
    expect(resumenCalificacion('4.83', 12)).toEqual({
      esNueva: false,
      texto: '★ 4.8 (12)',
      promedioCorto: '4.8',
    });

    const nueva: BarberiaListada = {
      id: 'b-nueva',
      nombre: 'Barbería Nueva',
      direccion: 'Av. Norte 1',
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
    const conResenas: BarberiaListada = {
      ...nueva,
      id: 'b-top',
      nombre: 'Barbería Top',
      calificacionPromedio: '4.80',
      totalResenas: 12,
      esFavorita: false,
      distanciaKm: null,
      proximoHorarioHoy: null,
      abreEn: null,
      precioDesde: '8.00',
      zonaHoraria: 'America/Guayaquil',
    };

    const vista1 = await renderConConsultas(
      <TarjetaBarberia barberia={nueva} alPresionar={jest.fn()} />,
    );
    expect(vista1.getByTestId('calificacion-barberia').props.children.replace(/\u00A0/g, ' ')).toBe(
      'Nueva · desde $8',
    );
    expect(vista1.queryByText(/0\.0/)).toBeNull();
    await vista1.unmount();

    const vista2 = await renderConConsultas(
      <FilaBarberia barberia={conResenas} alPresionar={jest.fn()} />,
    );
    expect(vista2.getByTestId('calificacion-barberia').props.children.replace(/\u00A0/g, ' ')).toBe(
      '★ 4.8 (12) · desde $8',
    );
  });
});

describe('PantallaResenar (T8.16)', () => {
  it('crea una reseña, rechaza enlaces en cliente sin borrar lo escrito y envía POST /citas/:id/resena', async () => {
    const cita = crearCita();
    const creada = crearResena({
      calificacion: 4,
      comentario: 'Excelente corte. Me cobraron 5.50',
    });
    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === `/api/v1/citas/${CITA_ID}` && (!init?.method || init.method === 'GET')) {
        return respuesta(200, { datos: cita });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}/resena` && init?.method === 'POST') {
        return respuesta(201, { datos: creada });
      }
      return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontrado' } });
    });

    await renderConConsultas(<PantallaResenar />);

    await waitFor(() => expect(screen.getByTestId('pantalla-resenar')).toBeTruthy());

    // Accesibilidad: 5 botones con etiqueta "N de 5 estrellas".
    for (let n = 1; n <= 5; n++) {
      expect(screen.getByLabelText(`${n} de 5 estrellas`)).toBeTruthy();
    }

    await fireEvent.press(screen.getByTestId('estrella-4'));

    // Comentario con enlace ("bien.me gustó"): muestra error junto al campo y conserva el texto.
    await fireEvent.changeText(screen.getByTestId('campo-comentario'), 'bien.me gustó mucho');
    await fireEvent.press(screen.getByTestId('boton-guardar-resena'));

    expect(screen.getByText('No se permiten enlaces en el comentario')).toBeTruthy();
    expect(screen.getByTestId('campo-comentario').props.value).toBe('bien.me gustó mucho');
    expect(fetchSimulado).toHaveBeenCalledTimes(1); // Solo el GET inicial.

    // Corrige el texto y envía.
    await fireEvent.changeText(
      screen.getByTestId('campo-comentario'),
      'Excelente corte. Me cobraron 5.50',
    );
    await fireEvent.press(screen.getByTestId('boton-guardar-resena'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.resenaPublicada);
    const llamadaPost = fetchSimulado.mock.calls.find(
      ([u, i]) => new URL(u).pathname === `/api/v1/citas/${CITA_ID}/resena` && i?.method === 'POST',
    );
    expect(llamadaPost).toBeDefined();
    expect(JSON.parse(String(llamadaPost?.[1].body))).toEqual({
      calificacion: 4,
      comentario: 'Excelente corte. Me cobraron 5.50',
    });
  });

  it('en modo edición actualiza con PATCH y permite borrar con advertencia de 30 días', async () => {
    const resena = crearResena();
    const cita = crearCita({ tieneResena: true, puedeResenar: false, resena });
    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === `/api/v1/citas/${CITA_ID}`) return respuesta(200, { datos: cita });
      if (ruta === `/api/v1/resenas/${RESENA_ID}` && init?.method === 'PATCH') {
        return respuesta(200, { datos: { ...resena, calificacion: 3 } });
      }
      if (ruta === `/api/v1/resenas/${RESENA_ID}` && init?.method === 'DELETE') {
        return respuesta(204);
      }
      return respuesta(404, {});
    });

    await renderConConsultas(<PantallaResenar />);
    await waitFor(() =>
      expect(screen.getByTestId('campo-comentario').props.value).toBe(resena.comentario),
    );

    await fireEvent.press(screen.getByTestId('estrella-3'));
    await fireEvent.press(screen.getByTestId('boton-guardar-resena'));
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.resenaGuardada);

    // Borrar abre la hoja con advertencia de 30 días y llama DELETE /resenas/:id.
    await fireEvent.press(screen.getByTestId('boton-borrar-resena'));
    expect(
      screen.getByText('Si ya pasaron 30 días desde tu visita, no podrás volver a calificarla.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-confirmar-borrado'));
    await waitFor(() =>
      expect(
        fetchSimulado.mock.calls.some(
          ([u, i]) =>
            new URL(u).pathname === `/api/v1/resenas/${RESENA_ID}` && i?.method === 'DELETE',
        ),
      ).toBe(true),
    );
    await waitFor(() => expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.resenaBorrada));
  });

  it('D-140: si el borrado falla, el error sale dentro de la hoja y se puede reintentar', async () => {
    const resena = crearResena();
    const cita = crearCita({ tieneResena: true, puedeResenar: false, resena });
    fetchSimulado.mockImplementation(async (url, init) => {
      if (new URL(url).pathname === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: cita });
      }
      if (init?.method === 'DELETE') return respuesta(500, {});
      return respuesta(404, {});
    });

    await renderConConsultas(<PantallaResenar />);
    await fireEvent.press(await screen.findByTestId('boton-borrar-resena'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-borrado'));

    expect(await screen.findByTestId('hoja-borrar-resena-error')).toBeTruthy();
    expect(screen.getByTestId('boton-confirmar-borrado')).not.toBeBusy();
    expect(anunciar).not.toHaveBeenCalledWith(textos.confirmaciones.resenaBorrada);
  });

  it('si editableHastaEn ya venció, muestra modo solo lectura sin botón guardar pero con Borrar reseña', async () => {
    const resenaVencida = crearResena({
      editableHastaEn: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    });
    const cita = crearCita({ tieneResena: true, puedeResenar: false, resena: resenaVencida });
    fetchSimulado.mockResolvedValue(respuesta(200, { datos: cita }));

    await renderConConsultas(<PantallaResenar />);
    await waitFor(() => expect(screen.getByTestId('aviso-solo-lectura')).toBeTruthy());

    expect(screen.queryByTestId('boton-guardar-resena')).toBeNull();
    expect(screen.queryByTestId('campo-comentario')).toBeNull();
    expect(screen.getByTestId('comentario-solo-lectura')).toBeTruthy();
    expect(screen.getByTestId('boton-borrar-resena')).toBeTruthy();
  });

  it('si la API indica puedeResenar: false y sin reseña, muestra aviso no-puede-resenar', async () => {
    const cita = crearCita({ puedeResenar: false, tieneResena: false, resena: null });
    fetchSimulado.mockResolvedValue(respuesta(200, { datos: cita }));

    await renderConConsultas(<PantallaResenar />);
    await waitFor(() => expect(screen.getByTestId('no-puede-resenar')).toBeTruthy());
  });
});

describe('DetalleBarberia — cabecera y pestaña Reseñas (T8.16)', () => {
  it('muestra 4.8 (12) con icono de estrella y conserva el resumen, "Tu reseña" y "Cargar más"', async () => {
    mockParametros = { id: BARBERIA_ID };
    const r1 = crearResena({ id: 'r1', esPropia: true, autor: 'Mateo V.' });
    const r2 = crearResena({
      id: 'r2',
      esPropia: false,
      autor: 'Sofía R.',
      calificacion: 4,
      comentario: 'Muy puntuales.',
      editableHastaEn: null,
    });

    fetchSimulado.mockImplementation(async (url) => {
      const u = new URL(url);
      if (u.pathname === `/api/v1/barberias/${BARBERIA_ID}`) {
        return respuesta(200, { datos: DETALLE_BARBERIA });
      }
      if (u.pathname === `/api/v1/barberias/${BARBERIA_ID}/servicios`) {
        return respuesta(200, { datos: SERVICIOS });
      }
      if (u.pathname === `/api/v1/barberias/${BARBERIA_ID}/barberos`) {
        return respuesta(200, { datos: BARBEROS });
      }
      if (u.pathname === `/api/v1/barberias/${BARBERIA_ID}/resenas`) {
        const pagina = Number(u.searchParams.get('pagina') ?? '1');
        return respuesta(200, {
          datos: pagina === 1 ? [r1] : [r2],
          meta: { pagina, limite: 1, total: 2, promedio: '4.80', totalResenas: 12 },
        });
      }
      return respuesta(404, {});
    });

    await renderConConsultas(<DetalleBarberia />);
    await waitFor(() => expect(screen.getByTestId('detalle-barberia')).toBeTruthy());

    const calificacion = screen.getByTestId('calificacion-barberia-detalle');
    expect(calificacion).toHaveTextContent('4.8 (12)');
    expect(
      within(calificacion).getByTestId('icono-estrella', { includeHiddenElements: true }),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId('calificacion-barberia-detalle'));

    await waitFor(() => expect(screen.getByTestId('badge-tu-resena-r1')).toBeTruthy());
    expect(screen.getByTestId('resumen-resenas')).toBeTruthy();
    expect(screen.getByText('4.8 · 12 reseñas')).toBeTruthy();
    expect(screen.getByText('Mateo V.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-cargar-mas-resenas'));
    await waitFor(() => expect(screen.getByText('Sofía R.')).toBeTruthy());
  });
});
