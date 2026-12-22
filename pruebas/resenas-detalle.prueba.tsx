// E4D.AQ (D-125, T10.197–T10.199): pestaña Reseñas del detalle — resumen con distribución, filtro por
// barbero, fila de reseña con «Reservar este corte» y menú de la reseña propia. Se simula fetch.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import type { DetalleBarberia, Resena, ServicioBarberia } from '@/api/contrato';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { colores, ForzarModo, type ModoTema } from '@/tema';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { pausarRespuestas, renderConConsultas } from './utilidades';

const ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const mockEmpujar = jest.fn();

jest.mock('@/utilidades/usar-ahora-visible', () => ({
  useAhoraVisible: () => new Date('2026-12-21T18:30:00.000Z'),
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePathname: () => `/barberias/${ID}`,
  usePreventRemove: jest.fn(),
  useNavigation: () => undefined,
  useLocalSearchParams: () => ({ id: ID }),
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: jest.fn(), perfil: undefined, invitado: true }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
// Las hojas bajan con una animación de duración real: aquí se sustituyen por una que controla la prueba,
// para comprobar qué se ve mientras la hoja baja y qué pasa cuando termina de bajar. Por defecto la
// salida termina sola; con `mockControl.manual` la prueba decide cuándo con `terminarSalida`.
const mockControl = { manual: false };
const mockSalidas = new Map<string, () => void>();
jest.mock('@/componentes/hoja-inferior', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { useEffect, useState } = require('react');
  const { Pressable, View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    HojaInferior: ({
      visible,
      alCerrar,
      alCerrada,
      etiquetaCerrar,
      children,
      testID = 'hoja-inferior',
    }: {
      visible: boolean;
      alCerrar: () => void;
      alCerrada?: () => void;
      etiquetaCerrar: string;
      children: unknown;
      testID?: string;
    }) => {
      const [montada, setMontada] = useState(visible);
      if (visible && !montada) setMontada(true);
      const terminar = () => {
        setMontada(false);
        alCerrada?.();
      };
      mockSalidas.set(testID, terminar);
      useEffect(() => {
        if (visible || !montada || mockControl.manual) return;
        const temporizador = setTimeout(terminar, 10);
        return () => clearTimeout(temporizador);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [visible, montada]);
      if (!visible && !montada) return null;
      return (
        <View testID={testID} onRequestClose={alCerrar}>
          <Pressable
            accessibilityLabel={etiquetaCerrar}
            disabled={!visible}
            onPress={alCerrar}
            testID={`${testID}-velo`}
          />
          {children}
        </View>
      );
    },
  };
});
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
};
const BARBA: ServicioBarberia = {
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Barba',
  descripcion: null,
  precio: '10.50',
  duracionMinutos: 20,
};
// Servicio que ya no está activo: sus reseñas siguen, pero no ofrecen reservar.
const CEJAS_INACTIVAS = { id: '55555555-5555-4555-8555-555555555555', nombre: 'Cejas' };

const LUIS = { id: '33333333-3333-4333-8333-333333333333', nombreVisible: 'Luis' };
const MARIO = { id: '44444444-4444-4444-8444-444444444444', nombreVisible: 'Mario' };

const BARBERIA_BASE: DetalleBarberia = {
  id: ID,
  nombre: 'Clásica Norte',
  descripcion: 'Barbería de barrio desde 1998.',
  direccion: 'Av. Amazonas 123',
  telefono: '+593991234567',
  urlPortada: null,
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '0.00',
  totalResenas: 0,
  cierraA: null,
  esFavorita: false,
  precioDesde: '10.50',
  latitud: null,
  longitud: null,
  horarios: [
    {
      diaSemana: 1,
      horaApertura: '09:00',
      horaCierre: '18:00',
      inicioPausa: '13:00',
      finPausa: '14:00',
    },
  ],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 30,
    maxCitasActivas: 3,
  },
  cierres: [],
};

let secuencia = 0;
function resena(parcial: Partial<Resena> = {}): Resena {
  secuencia += 1;
  const numero = String(secuencia).padStart(12, '0');
  return {
    id: `00000000-0000-4000-8000-${numero}`,
    citaId: `00000000-0000-4000-8000-c${numero.slice(1)}`,
    calificacion: 5,
    comentario: `Comentario ${secuencia}`,
    autor: 'Mateo V.',
    servicio: { id: CORTE.id, nombre: CORTE.nombre },
    barbero: LUIS,
    creadoEn: '2026-12-15T15:00:00.000Z',
    actualizadoEn: '2026-12-15T15:00:00.000Z',
    esPropia: false,
    editableHastaEn: null,
    ...parcial,
  };
}

function respuesta(status: number, cuerpo?: unknown) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let todas: Resena[] = [];
let barberiaActual: Partial<DetalleBarberia> = {};
let serviciosActuales: ServicioBarberia[] = [CORTE, BARBA];
// Fallas y paginado configurables por prueba.
let fallaFiltro = false;
let fallaEliminar: { status: number; codigo: string } | null = null;
let yaNoExiste = false;
let fallaListado = false;
let limitePagina = 10;
const peticionesResenas: string[] = [];

function metaTodas(filtradas: number, pagina: number) {
  const distribucion = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  for (const r of todas) distribucion[String(r.calificacion) as keyof typeof distribucion] += 1;
  const suma = todas.reduce((acumulado, r) => acumulado + r.calificacion, 0);
  const porBarbero = [LUIS, MARIO]
    .map((barbero) => {
      const propias = todas.filter((r) => r.barbero.id === barbero.id);
      const promedio = propias.length
        ? propias.reduce((a, r) => a + r.calificacion, 0) / propias.length
        : 0;
      return {
        barberoId: barbero.id,
        nombreVisible: barbero.nombreVisible,
        promedio: promedio.toFixed(2),
        total: propias.length,
      };
    })
    // El servidor solo manda a quienes tienen reseñas.
    .filter((barbero) => barbero.total > 0);
  return {
    pagina,
    limite: limitePagina,
    total: filtradas,
    promedio: (todas.length ? suma / todas.length : 0).toFixed(2),
    totalResenas: todas.length,
    distribucion,
    porBarbero,
  };
}

function api() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const direccion = new URL(url);
    const ruta = direccion.pathname;
    if (opciones?.method === 'DELETE' && ruta.includes('/resenas/')) {
      const resenaId = ruta.split('/').pop();
      if (fallaEliminar) {
        return respuesta(fallaEliminar.status, {
          error: { codigo: fallaEliminar.codigo, mensaje: 'No se pudo' },
        });
      }
      todas = todas.filter((r) => r.id !== resenaId);
      if (yaNoExiste) {
        return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'Ya no existe' } });
      }
      return respuesta(204);
    }
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, {
        datos: serviciosActuales,
        meta: { total: serviciosActuales.length },
      });
    }
    if (ruta.endsWith('/barberos/proximos-turnos')) return respuesta(200, { datos: [], meta: {} });
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: [], meta: { total: 0 } });
    if (ruta.endsWith('/resenas')) {
      peticionesResenas.push(direccion.search);
      if (fallaListado) {
        return respuesta(500, { error: { codigo: 'ERROR_INTERNO', mensaje: 'Falló' } });
      }
      const barberoId = direccion.searchParams.get('barberoId');
      if (barberoId && fallaFiltro) {
        return respuesta(500, { error: { codigo: 'ERROR_INTERNO', mensaje: 'Falló' } });
      }
      const pagina = Number(direccion.searchParams.get('pagina') ?? '1');
      const filtradas = barberoId ? todas.filter((r) => r.barbero.id === barberoId) : todas;
      const datos = filtradas.slice((pagina - 1) * limitePagina, pagina * limitePagina);
      return respuesta(200, { datos, meta: metaTodas(filtradas.length, pagina) });
    }
    const suma = todas.reduce((acumulado, r) => acumulado + r.calificacion, 0);
    return respuesta(200, {
      datos: {
        ...BARBERIA_BASE,
        calificacionPromedio: (todas.length ? suma / todas.length : 0).toFixed(2),
        totalResenas: todas.length,
        ...barberiaActual,
      },
    });
  });
}

const espias: jest.SpyInstance[] = [];
function espiar<T extends jest.SpyInstance>(espia: T): T {
  espias.push(espia);
  return espia;
}

function conEscala(fontScale: number) {
  return espiar(
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 360, height: 800, scale: 2, fontScale }),
  );
}

function plano(id: string) {
  return StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;
}

async function abrirResenas(opciones: { modo?: ModoTema; invitado?: boolean } = {}) {
  const arbol = <Detalle />;
  const envuelto = opciones.invitado ? (
    <ProveedorPedirCuenta activo>{arbol}</ProveedorPedirCuenta>
  ) : (
    arbol
  );
  const vista = await renderConConsultas(
    opciones.modo ? <ForzarModo modo={opciones.modo}>{envuelto}</ForzarModo> : envuelto,
  );
  await screen.findByText('Clásica Norte');
  await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
  await screen.findByTestId('seccion-resenas');
  await waitFor(() => expect(screen.queryByTestId('esqueleto-resenas')).toBeNull());
  return vista;
}

const barra = () => within(screen.getByTestId('barra-reserva-barberia'));
const filaResena = (r: Resena) => within(screen.getByTestId(`resena-${r.id}`));

beforeEach(() => {
  jest.clearAllMocks();
  mockControl.manual = false;
  mockSalidas.clear();
  secuencia = 0;
  todas = [];
  barberiaActual = {};
  serviciosActuales = [CORTE, BARBA];
  fallaFiltro = false;
  fallaEliminar = null;
  yaNoExiste = false;
  fallaListado = false;
  limitePagina = 10;
  peticionesResenas.length = 0;
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  conEscala(1);
  api();
});
afterEach(() => {
  while (espias.length) espias.pop()?.mockRestore();
});

describe('Resumen de la pestaña Reseñas (T10.197, D-125)', () => {
  it('0 reseñas: no hay tarjeta, ni filtro, ni nota de verificación; dice que aún no hay', async () => {
    const vista = await abrirResenas();
    expect(screen.getByText('Aún no hay reseñas para esta barbería.')).toBeTruthy();
    expect(screen.queryByTestId('resumen-resenas')).toBeNull();
    expect(screen.queryByTestId('filtro-resenas')).toBeNull();
    expect(screen.queryByTestId('resenas-verificadas')).toBeNull();
    await vista.unmount();
  });

  it.each([1, 2])('%i reseñas: promedio y total, sin barras de distribución', async (cantidad) => {
    todas = Array.from({ length: cantidad }, () => resena({ calificacion: 4 }));
    const vista = await abrirResenas();

    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent(
      cantidad === 1 ? '4.0 · 1 reseña' : '4.0 · 2 reseñas',
    );
    expect(screen.queryByTestId('distribucion-resenas')).toBeNull();
    expect(screen.queryByTestId('barra-resenas-5')).toBeNull();
    // La nota de verificación sale una sola vez.
    expect(screen.getAllByText('Todas son de citas completadas en Barlis')).toHaveLength(1);
    await vista.unmount();
  });

  it('3 reseñas: cinco filas de 5 a 1, con ceros vacíos y barras proporcionales', async () => {
    todas = [resena({ calificacion: 5 }), resena({ calificacion: 5 }), resena({ calificacion: 3 })];
    const vista = await abrirResenas();

    for (const [estrellas, cantidad] of [
      [5, 2],
      [4, 0],
      [3, 1],
      [2, 0],
      [1, 0],
    ] as const) {
      const fila = screen.getByTestId(`distribucion-resenas-${estrellas}`);
      expect(fila.props.accessibilityLabel).toBe(
        `${estrellas === 1 ? '1 estrella' : `${estrellas} estrellas`}, ${
          cantidad === 1 ? '1 reseña' : `${cantidad} reseñas`
        }`,
      );
    }
    // Proporcional al total de la barbería (3): 2 de 3 y 1 de 3.
    expect(plano('barra-resenas-5').width).toBe('67%');
    expect(plano('barra-resenas-3').width).toBe('33%');
    expect(plano('barra-resenas-4').width).toBe('0%');
    expect(plano('barra-resenas-1').width).toBe('0%');
    await vista.unmount();
  });

  it.each(['claro', 'oscuro'] as const)(
    'barra y estrella con tokens de acento (%s)',
    async (modo) => {
      todas = [resena(), resena(), resena({ calificacion: 4 })];
      const vista = await abrirResenas({ modo });
      expect(plano('barra-resenas-5').backgroundColor).toBe(colores[modo].colorAcentoTexto);
      expect(plano('pista-resenas-5').backgroundColor).toBe(colores[modo].colorBorde);
      await vista.unmount();
    },
  );

  it('con letra grande las barras bajan debajo del promedio y nada se corta', async () => {
    conEscala(2);
    todas = [resena(), resena(), resena({ calificacion: 4 })];
    const vista = await abrirResenas();
    expect(screen.getByTestId('distribucion-resenas')).toBeTruthy();
    expect(screen.getByTestId('promedio-resenas').props.numberOfLines).toBeUndefined();
    await vista.unmount();
  });
});

describe('Filtro por barbero (T10.197, D-125)', () => {
  it('con reseñas de un solo barbero no hay filtro', async () => {
    todas = [resena({ barbero: LUIS }), resena({ barbero: LUIS })];
    const vista = await abrirResenas();
    expect(screen.queryByTestId('filtro-resenas')).toBeNull();
    await vista.unmount();
  });

  it('con varios barberos ofrece «Todas» y cada barbero; filtrar usa el endpoint y no el teléfono', async () => {
    const deLuis = resena({ barbero: LUIS, comentario: 'De Luis' });
    const deMario = resena({ barbero: MARIO, comentario: 'De Mario' });
    todas = [deLuis, deMario];
    const vista = await abrirResenas();

    expect(screen.getByTestId('filtro-resenas-todas')).toBeTruthy();
    expect(screen.getByTestId(`filtro-resenas-${LUIS.id}`)).toBeTruthy();
    expect(screen.getByTestId(`filtro-resenas-${MARIO.id}`)).toBeTruthy();
    expect(screen.getByText('De Luis')).toBeTruthy();
    expect(screen.getByText('De Mario')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    expect(await screen.findByText('De Mario')).toBeTruthy();
    expect(screen.queryByText('De Luis')).toBeNull();
    expect(peticionesResenas.some((p) => p.includes(`barberoId=${MARIO.id}`))).toBe(true);
    expect(screen.getByTestId(`filtro-resenas-${MARIO.id}`).props.accessibilityState).toMatchObject(
      {
        selected: true,
      },
    );

    await fireEvent.press(screen.getByTestId('filtro-resenas-todas'));
    expect(await screen.findByText('De Luis')).toBeTruthy();
    await vista.unmount();
  });

  it('el resumen es siempre el de toda la barbería: no cambia al filtrar ni desaparece mientras carga', async () => {
    todas = [
      resena({ barbero: LUIS, calificacion: 5 }),
      resena({ barbero: LUIS, calificacion: 5 }),
      resena({ barbero: MARIO, calificacion: 1 }),
    ];
    const vista = await abrirResenas();
    const antes = screen.getByTestId('promedio-resenas').props.children;
    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('3.7 · 3 reseñas');

    const liberar = pausarRespuestas(fetchSimulado);
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    // Mientras carga: solo la lista muestra el esqueleto; el resumen y el filtro siguen.
    expect(screen.getByTestId('esqueleto-resenas')).toBeTruthy();
    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('3.7 · 3 reseñas');
    expect(screen.getByTestId('distribucion-resenas')).toBeTruthy();
    expect(screen.getByTestId('filtro-resenas')).toBeTruthy();
    await liberar();
    await waitFor(() => expect(screen.queryByTestId('esqueleto-resenas')).toBeNull());
    expect(screen.getByTestId('promedio-resenas').props.children).toEqual(antes);
    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('3.7 · 3 reseñas');
    await vista.unmount();
  });

  it('pagina el filtro con su propia consulta: «Cargar más» pide la página siguiente del barbero', async () => {
    limitePagina = 2;
    todas = [
      resena({ barbero: MARIO, comentario: 'M1' }),
      resena({ barbero: MARIO, comentario: 'M2' }),
      resena({ barbero: MARIO, comentario: 'M3' }),
      resena({ barbero: LUIS, comentario: 'L1' }),
    ];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    await screen.findByText('M1');
    expect(screen.queryByText('M3')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-cargar-mas-resenas'));
    expect(await screen.findByText('M3')).toBeTruthy();
    expect(screen.queryByText('L1')).toBeNull();
    expect(screen.queryByTestId('boton-cargar-mas-resenas')).toBeNull();
    expect(
      peticionesResenas.some((p) => p.includes('pagina=2') && p.includes(`barberoId=${MARIO.id}`)),
    ).toBe(true);
    await vista.unmount();
  });

  it('si el filtro falla, el error sale en la lista con reintento y el resumen sigue', async () => {
    todas = [resena({ barbero: LUIS }), resena({ barbero: MARIO })];
    const vista = await abrirResenas();
    fallaFiltro = true;
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));

    expect(await screen.findByTestId('error-resenas')).toBeTruthy();
    expect(screen.getByTestId('resumen-resenas')).toBeTruthy();
    expect(screen.getByTestId('filtro-resenas')).toBeTruthy();

    fallaFiltro = false;
    await fireEvent.press(screen.getByTestId('boton-reintentar-resenas'));
    await waitFor(() => expect(screen.queryByTestId('error-resenas')).toBeNull());
    expect(screen.getByTestId('lista-resenas')).toBeTruthy();
    await vista.unmount();
  });

  it('el filtro se conserva al cambiar de pestaña y volver', async () => {
    todas = [
      resena({ barbero: LUIS, comentario: 'De Luis' }),
      resena({ barbero: MARIO, comentario: 'De Mario' }),
    ];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    await waitFor(() => expect(screen.queryByText('De Luis')).toBeNull());

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
    await screen.findByText('De Mario');
    expect(screen.queryByText('De Luis')).toBeNull();
    expect(screen.getByTestId(`filtro-resenas-${MARIO.id}`).props.accessibilityState).toMatchObject(
      {
        selected: true,
      },
    );
    await vista.unmount();
  });

  it('si el barbero filtrado se queda sin reseñas, vuelve a «Todas»', async () => {
    const deMario = resena({ barbero: MARIO, comentario: 'De Mario', esPropia: true });
    todas = [resena({ barbero: LUIS, comentario: 'De Luis' }), deMario];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    await screen.findByText('De Mario');

    // Se elimina su única reseña desde el menú; el filtro de Mario ya no existe.
    await fireEvent.press(screen.getByTestId(`opciones-resena-${deMario.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));

    expect(await screen.findByText('De Luis')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('filtro-resenas')).toBeNull());
    expect(screen.queryByText('De Mario')).toBeNull();
    await vista.unmount();
  });
});

describe('Fila de reseña (T10.198, D-125)', () => {
  it('muestra inicial, nombre, fecha, estrellas, «servicio · barbero» y comentario como un solo elemento', async () => {
    const r = resena({ autor: 'Sofía R.', comentario: 'Muy bien', calificacion: 4 });
    todas = [r];
    const vista = await abrirResenas();

    expect(within(screen.getByTestId(`avatar-resena-${r.id}`)).getByText('S')).toBeTruthy();
    expect(plano(`avatar-resena-${r.id}`)).toMatchObject({ width: 40, height: 40 });
    expect(filaResena(r).getByText('Sofía R.')).toBeTruthy();
    expect(screen.getByTestId(`fecha-resena-${r.id}`)).toHaveTextContent('hace 6 días');
    expect(filaResena(r).getByText('Corte · Luis')).toBeTruthy();
    expect(filaResena(r).getByText('Muy bien')).toBeTruthy();
    const contenido = screen.getByTestId(`contenido-resena-${r.id}`);
    expect(contenido.props.accessible).toBe(true);
    expect(contenido.props.accessibilityLabel).toContain('Reseña de Sofía R., 4 estrellas');
    expect(contenido.props.accessibilityLabel).toContain('Corte con Luis');
    expect(contenido.props.accessibilityLabel).toContain('Muy bien');
    // Las acciones son botones aparte, no parte de la lectura de la reseña.
    expect(contenido.props.accessibilityLabel).not.toContain('Reservar este corte');
    await vista.unmount();
  });

  it('cuenta eliminada: «Cliente de Barlis» con icono neutro en lugar de inicial', async () => {
    const r = resena({ autor: 'Cliente de Barlis' });
    todas = [r];
    const vista = await abrirResenas();
    const avatar = within(screen.getByTestId(`avatar-resena-${r.id}`));
    expect(avatar.queryByText('C')).toBeNull();
    expect(screen.getByTestId(`avatar-resena-${r.id}`).children.length).toBe(1);
    expect(filaResena(r).getByText('Cliente de Barlis')).toBeTruthy();
    await vista.unmount();
  });

  it('«Tu reseña» va en gris, con borde secundario, sin rojo', async () => {
    const r = resena({ esPropia: true });
    todas = [r];
    const vista = await abrirResenas({ modo: 'claro' });
    expect(plano(`badge-tu-resena-${r.id}`)).toMatchObject({
      borderColor: colores.claro.colorBordeSecundario,
    });
    const texto = within(screen.getByTestId(`badge-tu-resena-${r.id}`)).getByText('Tu reseña');
    expect(StyleSheet.flatten(texto.props.style)).toMatchObject({
      color: colores.claro.colorTextoSecundario,
    });
    await vista.unmount();
  });

  it.each([
    ['2026-12-21T17:00:00.000Z', 'Hoy'],
    ['2026-12-20T17:00:00.000Z', 'Ayer'],
    ['2026-11-21T17:00:00.000Z', 'hace 30 días'],
    ['2026-11-20T17:00:00.000Z', '20 nov'],
    ['2025-11-15T17:00:00.000Z', '15 nov 2025'],
    // Fecha futura por desfase del reloj: Hoy.
    ['2026-12-25T17:00:00.000Z', 'Hoy'],
  ])('la fecha %s se ve como «%s»', async (iso, esperado) => {
    const r = resena({ creadoEn: iso });
    todas = [r];
    const vista = await abrirResenas();
    expect(screen.getByTestId(`fecha-resena-${r.id}`)).toHaveTextContent(esperado);
    await vista.unmount();
  });

  it('la fecha cuenta días en la zona de la barbería, no en la del teléfono', async () => {
    barberiaActual = { zonaHoraria: 'Asia/Tokyo' };
    // En Tokio son las 03:30 del 22; esta reseña es del 21 a las 12:00 locales de Tokio: ayer.
    const r = resena({ creadoEn: '2026-12-21T03:00:00.000Z' });
    todas = [r];
    const vista = await abrirResenas();
    expect(screen.getByTestId(`fecha-resena-${r.id}`)).toHaveTextContent('Ayer');
    await vista.unmount();
  });

  it('la reseña ya no se toca: ni instrucción, ni selección, ni anuncio; la barra no cambia', async () => {
    const anunciar = espiar(
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
    );
    const r = resena({ comentario: 'Buenísimo' });
    todas = [r];
    const vista = await abrirResenas();
    anunciar.mockClear();

    expect(screen.queryByText(/Toca una reseña/)).toBeNull();
    await fireEvent.press(screen.getByText('Buenísimo'));
    expect(anunciar).not.toHaveBeenCalled();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(barra().getByText('Desde')).toBeTruthy();
    expect(barra().queryByText('Reservar este corte')).toBeNull();
    expect(screen.getByTestId(`contenido-resena-${r.id}`).props.accessibilityState).toBeUndefined();
    await vista.unmount();
  });
});

describe('«Reservar este corte» (T10.198, D-125)', () => {
  it('lleva directo a Fecha y hora con el servicio y el barbero de la reseña, saltando esos pasos', async () => {
    const r = resena({ servicio: { id: BARBA.id, nombre: 'Barba' }, barbero: MARIO });
    todas = [r];
    const vista = await abrirResenas();
    const boton = screen.getByTestId(`reservar-resena-${r.id}`);
    expect(boton.props.accessibilityLabel).toBe('Reservar este corte, Barba con Mario');
    expect(within(boton).getByText('Reservar este corte')).toBeTruthy();

    await fireEvent.press(boton);
    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora',
        params: expect.objectContaining({
          id: ID,
          servicioId: BARBA.id,
          barberoId: MARIO.id,
          sinPasoServicio: '1',
          desdeResena: '1',
        }),
      }),
    );
    await vista.unmount();
  });

  it('cada reseña con servicio activo tiene el suyo', async () => {
    const a = resena();
    const b = resena({ servicio: { id: BARBA.id, nombre: 'Barba' } });
    todas = [a, b];
    const vista = await abrirResenas();
    expect(screen.getByTestId(`reservar-resena-${a.id}`)).toBeTruthy();
    expect(screen.getByTestId(`reservar-resena-${b.id}`)).toBeTruthy();
    await vista.unmount();
  });

  it('con el servicio inactivo la reseña se lee pero no ofrece reservar', async () => {
    const r = resena({ servicio: CEJAS_INACTIVAS, comentario: 'Cejas bien' });
    todas = [r];
    const vista = await abrirResenas();
    expect(screen.getByText('Cejas bien')).toBeTruthy();
    expect(screen.queryByTestId(`reservar-resena-${r.id}`)).toBeNull();
    await vista.unmount();
  });

  it('con la barbería pausada ninguna reseña ofrece reservar', async () => {
    barberiaActual = { visibleParaClientes: false };
    const r = resena({ comentario: 'Buena' });
    todas = [r];
    const vista = await abrirResenas();
    expect(screen.getByText('Buena')).toBeTruthy();
    expect(screen.queryByTestId(`reservar-resena-${r.id}`)).toBeNull();
    await vista.unmount();
  });

  it('invitado: pide la cuenta y no navega', async () => {
    const r = resena();
    todas = [r];
    const vista = await abrirResenas({ invitado: true });
    await fireEvent.press(screen.getByTestId(`reservar-resena-${r.id}`));
    expect(screen.getByLabelText('Crea tu cuenta para reservar')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
    await vista.unmount();
  });

  it('sin conexión queda visible pero deshabilitado', async () => {
    const r = resena();
    todas = [r];
    const vista = await abrirResenas();
    try {
      await act(async () => onlineManager.setOnline(false));
      const boton = screen.getByTestId(`reservar-resena-${r.id}`);
      expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(boton);
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
    await vista.unmount();
  });

  it('la barra conserva lo marcado en otras pestañas al pasar por Reseñas', async () => {
    todas = [resena()];
    const vista = await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('button', { name: /^Barba/ }));
    expect(barra().getByText('Barba')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
    await screen.findByTestId('seccion-resenas');
    expect(barra().getByText('Barba')).toBeTruthy();
    expect(barra().queryByText('Desde')).toBeNull();
    expect(barra().queryByText('Reservar este corte')).toBeNull();
    await vista.unmount();
  });
});

describe('Menú de tu reseña (T10.199, D-125)', () => {
  it('solo la reseña propia tiene el botón de opciones, de 44 y con su nombre', async () => {
    const propia = resena({ esPropia: true });
    const ajena = resena();
    todas = [propia, ajena];
    const vista = await abrirResenas();

    const boton = screen.getByTestId(`opciones-resena-${propia.id}`);
    expect(boton.props.accessibilityLabel).toBe('Opciones de tu reseña');
    expect(plano(`opciones-resena-${propia.id}`)).toMatchObject({ width: 44, height: 44 });
    expect(screen.queryByTestId(`opciones-resena-${ajena.id}`)).toBeNull();
    await vista.unmount();
  });

  it('dentro del plazo ofrece «Editar reseña» y abre la pantalla de reseñar de esa cita', async () => {
    const propia = resena({ esPropia: true, editableHastaEn: '2099-01-01T00:00:00.000Z' });
    todas = [propia];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));

    expect(await screen.findByTestId('opcion-editar-resena')).toBeTruthy();
    expect(screen.getByTestId('opcion-eliminar-resena')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('opcion-editar-resena'));
    expect(mockEmpujar).toHaveBeenCalledWith(`/citas/${propia.citaId}/resenar`);
    await waitFor(() => expect(screen.queryByTestId('opcion-editar-resena')).toBeNull());
    await vista.unmount();
  });

  it('fuera del plazo (o sin plazo) solo ofrece «Eliminar reseña»', async () => {
    const vencida = resena({ esPropia: true, editableHastaEn: '2000-01-01T00:00:00.000Z' });
    const sinPlazo = resena({ esPropia: true, editableHastaEn: null });
    todas = [vencida, sinPlazo];
    const vista = await abrirResenas();

    for (const r of [vencida, sinPlazo]) {
      await fireEvent.press(screen.getByTestId(`opciones-resena-${r.id}`));
      expect(await screen.findByTestId('opcion-eliminar-resena')).toBeTruthy();
      expect(screen.queryByTestId('opcion-editar-resena')).toBeNull();
      await fireEvent.press(screen.getByLabelText('Cerrar'));
      await waitFor(() => expect(screen.queryByTestId('opcion-eliminar-resena')).toBeNull());
    }
    await vista.unmount();
  });

  it('eliminar pide confirmar, avisa que no se puede deshacer y «Mantener reseña» cancela sin borrar', async () => {
    const propia = resena({ esPropia: true });
    todas = [propia];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));

    expect(await screen.findByTestId('hoja-eliminar-resena-texto')).toHaveTextContent(
      'Se borrará de la barbería y no se puede deshacer.',
    );
    await fireEvent.press(screen.getByTestId('hoja-eliminar-resena-cancelar'));
    await waitFor(() => expect(screen.queryByTestId('hoja-eliminar-resena-texto')).toBeNull());
    expect(screen.getByTestId(`resena-${propia.id}`)).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([, o]) => o?.method === 'DELETE')).toBe(false);
    await vista.unmount();
  });

  it('eliminar borra la reseña y deja al día lista, resumen, distribución y calificación del encabezado', async () => {
    const anunciar = espiar(
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
    );
    const propia = resena({ esPropia: true, calificacion: 1, comentario: 'Mal' });
    todas = [
      propia,
      resena({ calificacion: 5, comentario: 'A' }),
      resena({ calificacion: 5, comentario: 'B' }),
      resena({ calificacion: 5, comentario: 'C' }),
    ];
    const vista = await abrirResenas();
    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('4.0 · 4 reseñas');
    expect(screen.getByTestId('calificacion-barberia-detalle')).toHaveTextContent('4.0 (4)');

    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));

    await waitFor(() => expect(screen.queryByText('Mal')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('5.0 · 3 reseñas'),
    );
    expect(plano('barra-resenas-5').width).toBe('100%');
    expect(plano('barra-resenas-1').width).toBe('0%');
    await waitFor(() =>
      expect(screen.getByTestId('calificacion-barberia-detalle')).toHaveTextContent('5.0 (3)'),
    );
    // La pantalla no se vació: la lista sigue ahí y se anunció el resultado.
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-resenas')).toBeNull();
    expect(anunciar).toHaveBeenCalledWith('Reseña eliminada.');
    await waitFor(() => expect(screen.queryByTestId('hoja-eliminar-resena-texto')).toBeNull());
    await vista.unmount();
  });

  it('mientras elimina no hay segundo toque: se envía un solo DELETE', async () => {
    const propia = resena({ esPropia: true });
    todas = [propia];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));
    const confirmar = await screen.findByTestId('hoja-eliminar-resena-confirmar');

    const liberar = pausarRespuestas(fetchSimulado);
    await fireEvent.press(confirmar);
    await fireEvent.press(screen.getByTestId('hoja-eliminar-resena-confirmar'));
    await liberar();
    await waitFor(() => expect(screen.queryByTestId(`resena-${propia.id}`)).toBeNull());
    expect(fetchSimulado.mock.calls.filter(([, o]) => o?.method === 'DELETE')).toHaveLength(1);
    await vista.unmount();
  });

  it('si falla, la hoja sigue abierta con el error y la reseña queda', async () => {
    const propia = resena({ esPropia: true, comentario: 'Se queda' });
    todas = [propia];
    fallaEliminar = { status: 500, codigo: 'ERROR_INTERNO' };
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));

    expect(await screen.findByTestId('hoja-eliminar-resena-error')).toBeTruthy();
    expect(screen.getByTestId('hoja-eliminar-resena-confirmar')).toBeTruthy();
    expect(screen.getByText('Se queda')).toBeTruthy();

    // Se puede reintentar.
    fallaEliminar = null;
    await fireEvent.press(screen.getByTestId('hoja-eliminar-resena-confirmar'));
    await waitFor(() => expect(screen.queryByText('Se queda')).toBeNull());
    await vista.unmount();
  });

  it('si la reseña ya no existe, cierra la hoja y recarga la lista', async () => {
    const propia = resena({ esPropia: true, comentario: 'Ya borrada' });
    todas = [propia, resena({ comentario: 'Otra' })];
    yaNoExiste = true;
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await fireEvent.press(await screen.findByTestId('opcion-eliminar-resena'));
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));

    await waitFor(() => expect(screen.queryByTestId('hoja-eliminar-resena-texto')).toBeNull());
    await waitFor(() => expect(screen.queryByText('Ya borrada')).toBeNull());
    expect(screen.queryByTestId('hoja-eliminar-resena-error')).toBeNull();
    expect(screen.getByText('Otra')).toBeTruthy();
    await vista.unmount();
  });
});

const hojaVisible = (id: string) => screen.queryByTestId(`${id}-velo`) !== null;
const terminarSalida = (id: string) =>
  act(async () => {
    mockSalidas.get(id)?.();
  });
const recargarDeslizando = () =>
  act(async () => {
    screen.getByTestId('detalle-barberia').props.refreshControl.props.onRefresh();
  });
const refrescando = () =>
  screen.getByTestId('detalle-barberia').props.refreshControl.props.refreshing as boolean;

describe('Deslizar para actualizar con Reseñas (retoque D-125)', () => {
  it('recarga la lista completa y el círculo dura hasta que terminan todas', async () => {
    todas = [resena({ comentario: 'Antes' })];
    const vista = await abrirResenas();
    peticionesResenas.length = 0;
    fetchSimulado.mockClear();

    todas = [resena({ comentario: 'Antes' }), resena({ comentario: 'Nueva' })];
    const liberar = pausarRespuestas(fetchSimulado);
    await recargarDeslizando();
    expect(refrescando()).toBe(true);
    await liberar();
    await waitFor(() => expect(refrescando()).toBe(false));

    expect(peticionesResenas.length).toBeGreaterThan(0);
    expect(await screen.findByText('Nueva')).toBeTruthy();
    expect(screen.getByTestId('promedio-resenas')).toHaveTextContent('5.0 · 2 reseñas');
    await vista.unmount();
  });

  it('con un filtro activo recarga también la lista filtrada', async () => {
    todas = [resena({ barbero: LUIS }), resena({ barbero: MARIO, comentario: 'De Mario' })];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));
    await screen.findByText('De Mario');
    peticionesResenas.length = 0;

    await recargarDeslizando();
    await waitFor(() => expect(refrescando()).toBe(false));

    expect(peticionesResenas.some((p) => p.includes(`barberoId=${MARIO.id}`))).toBe(true);
    expect(peticionesResenas.some((p) => !p.includes('barberoId='))).toBe(true);
    await vista.unmount();
  });

  it('si la recarga falla, se conservan los datos visibles y el círculo termina', async () => {
    todas = [resena({ comentario: 'Se queda' }), resena(), resena()];
    const vista = await abrirResenas();

    fallaListado = true;
    await recargarDeslizando();
    await waitFor(() => expect(refrescando()).toBe(false));
    await waitFor(() => expect(peticionesResenas.length).toBeGreaterThan(1));

    expect(screen.getByText('Se queda')).toBeTruthy();
    expect(screen.getByTestId('resumen-resenas')).toBeTruthy();
    expect(screen.queryByTestId('error-resenas')).toBeNull();
    await vista.unmount();
  });

  it('fuera de la pestaña Reseñas no pide reseñas', async () => {
    todas = [resena()];
    const vista = await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');

    await recargarDeslizando();
    await waitFor(() => expect(refrescando()).toBe(false));
    expect(peticionesResenas).toHaveLength(0);
    await vista.unmount();
  });
});

describe('Una sola hoja visible (retoque D-125)', () => {
  beforeEach(() => {
    mockControl.manual = true;
  });

  async function abrirMenu(parcial: Partial<Resena> = {}) {
    const propia = resena({
      esPropia: true,
      editableHastaEn: '2099-01-01T00:00:00.000Z',
      ...parcial,
    });
    todas = [propia, resena({ comentario: 'Otra' })];
    const vista = await abrirResenas();
    await fireEvent.press(screen.getByTestId(`opciones-resena-${propia.id}`));
    await screen.findByTestId('opcion-eliminar-resena');
    return { vista, propia };
  }

  it('«Eliminar reseña» cierra el menú y la confirmación sube cuando ya no está: nunca dos velos', async () => {
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));

    // El menú está bajando y la confirmación todavía no existe.
    expect(hojaVisible('hoja-opciones-resena')).toBe(true);
    expect(hojaVisible('hoja-eliminar-resena')).toBe(false);

    await terminarSalida('hoja-opciones-resena');
    expect(hojaVisible('hoja-opciones-resena')).toBe(false);
    expect(await screen.findByTestId('hoja-eliminar-resena-texto')).toBeTruthy();
    await vista.unmount();
  });

  it('«Mantener reseña» cierra todo y vuelve a la lista, no al menú', async () => {
    const { vista, propia } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));
    await terminarSalida('hoja-opciones-resena');
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-cancelar'));
    await terminarSalida('hoja-eliminar-resena');

    expect(hojaVisible('hoja-eliminar-resena')).toBe(false);
    expect(hojaVisible('hoja-opciones-resena')).toBe(false);
    expect(screen.getByTestId(`resena-${propia.id}`)).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([, o]) => o?.method === 'DELETE')).toBe(false);
    await vista.unmount();
  });

  it.each([
    ['el velo', () => fireEvent.press(screen.getByTestId('hoja-eliminar-resena-velo'))],
    ['atrás', () => fireEvent(screen.getByTestId('hoja-eliminar-resena'), 'requestClose')],
  ])('%s de la confirmación cierra todo y vuelve a la lista', async (_nombre, cerrar) => {
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));
    await terminarSalida('hoja-opciones-resena');
    await screen.findByTestId('hoja-eliminar-resena-texto');
    await cerrar();
    await terminarSalida('hoja-eliminar-resena');

    expect(hojaVisible('hoja-eliminar-resena')).toBe(false);
    expect(hojaVisible('hoja-opciones-resena')).toBe(false);
    await vista.unmount();
  });

  it('el menú no cambia mientras baja: «Editar reseña» sigue hasta que termina la salida', async () => {
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('hoja-opciones-resena-velo'));

    // Ya se pidió cerrar, pero la hoja sigue bajando con el mismo contenido.
    expect(screen.getByTestId('opcion-editar-resena')).toBeTruthy();
    expect(screen.getByTestId('opcion-eliminar-resena')).toBeTruthy();
    await terminarSalida('hoja-opciones-resena');
    expect(screen.queryByTestId('opcion-editar-resena')).toBeNull();
    await vista.unmount();
  });

  it('la confirmación conserva su error mientras baja', async () => {
    fallaEliminar = { status: 500, codigo: 'ERROR_INTERNO' };
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));
    await terminarSalida('hoja-opciones-resena');
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));
    await screen.findByTestId('hoja-eliminar-resena-error');

    await fireEvent.press(screen.getByTestId('hoja-eliminar-resena-cancelar'));
    expect(screen.getByTestId('hoja-eliminar-resena-error')).toBeTruthy();
    await terminarSalida('hoja-eliminar-resena');
    expect(hojaVisible('hoja-eliminar-resena')).toBe(false);
    await vista.unmount();
  });

  it('el foco del lector se devuelve cuando la hoja ya se cerró, no antes', async () => {
    const enviar = espiar(
      jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined),
    );
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));
    await terminarSalida('hoja-opciones-resena');
    // Cancelar: la hoja baja y el foco no se mueve hasta que termina.
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-cancelar'));
    expect(enviar).not.toHaveBeenCalled();
    await terminarSalida('hoja-eliminar-resena');
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenLastCalledWith(expect.anything(), 'focus');
    await vista.unmount();
  });

  it('tras eliminar, el foco se devuelve solo cuando la confirmación terminó de bajar', async () => {
    const enviar = espiar(
      jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined),
    );
    const { vista } = await abrirMenu();
    await fireEvent.press(screen.getByTestId('opcion-eliminar-resena'));
    await terminarSalida('hoja-opciones-resena');
    await fireEvent.press(await screen.findByTestId('hoja-eliminar-resena-confirmar'));

    await waitFor(() =>
      expect(fetchSimulado.mock.calls.some(([, o]) => o?.method === 'DELETE')).toBe(true),
    );
    await waitFor(() => expect(hojaVisible('hoja-eliminar-resena')).toBe(true));
    // La hoja ya se pidió cerrar pero sigue bajando: aún no hay foco.
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 30));
    });
    expect(enviar).not.toHaveBeenCalled();
    await terminarSalida('hoja-eliminar-resena');
    expect(enviar).toHaveBeenCalledWith(expect.anything(), 'focus');
    expect(hojaVisible('hoja-eliminar-resena')).toBe(false);
    await vista.unmount();
  });
});

describe('Sin conexión en Reseñas (retoque D-125)', () => {
  it('sin red y sin datos muestra el estado sin conexión y no el esqueleto; al volver la red carga sola', async () => {
    todas = [resena({ comentario: 'Cuando vuelva' }), resena(), resena()];
    const vista = await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
    try {
      await act(async () => onlineManager.setOnline(false));
      await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));

      expect(await screen.findByTestId('sin-conexion-resenas')).toBeTruthy();
      expect(screen.queryByTestId('esqueleto-resenas')).toBeNull();
      // El resumen (con los datos de la barbería) sigue.
      expect(screen.getByTestId('seccion-resenas')).toBeTruthy();

      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByText('Cuando vuelva')).toBeTruthy();
      expect(screen.queryByTestId('sin-conexion-resenas')).toBeNull();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
    await vista.unmount();
  });

  it('con datos ya cargados, perder la red los conserva y no muestra el estado sin conexión', async () => {
    todas = [resena({ comentario: 'Ya cargada' }), resena(), resena()];
    const vista = await abrirResenas();
    try {
      await act(async () => onlineManager.setOnline(false));
      expect(screen.getByText('Ya cargada')).toBeTruthy();
      expect(screen.queryByTestId('sin-conexion-resenas')).toBeNull();
      expect(screen.getByTestId('resumen-resenas')).toBeTruthy();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
    await vista.unmount();
  });

  it('filtrar sin red deja el resumen y el filtro, y solo la lista muestra el estado sin conexión', async () => {
    todas = [resena({ barbero: LUIS }), resena({ barbero: MARIO }), resena({ barbero: MARIO })];
    const vista = await abrirResenas();
    try {
      await act(async () => onlineManager.setOnline(false));
      await fireEvent.press(screen.getByTestId(`filtro-resenas-${MARIO.id}`));

      expect(await screen.findByTestId('sin-conexion-resenas')).toBeTruthy();
      expect(screen.queryByTestId('esqueleto-resenas')).toBeNull();
      expect(screen.getByTestId('resumen-resenas')).toBeTruthy();
      expect(screen.getByTestId('filtro-resenas')).toBeTruthy();

      await act(async () => onlineManager.setOnline(true));
      await waitFor(() => expect(screen.queryByTestId('sin-conexion-resenas')).toBeNull());
      expect(screen.getByTestId('lista-resenas')).toBeTruthy();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
    await vista.unmount();
  });
});
