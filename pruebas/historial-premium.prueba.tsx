// E4D.AM (D-121, RES-08): Historial con precio y acciones claras. Precio solo en las completadas,
// estrella en «Califica tu visita», acciones a izquierda y derecha y estado visible solo con «Todas».
import { fireEvent, screen } from '@testing-library/react-native';
import { processColor, StyleSheet } from 'react-native';

import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { FilaCita } from '@/componentes/fila-cita';
import { colores, ForzarModo, type ModoTema } from '@/tema';

import MisCitas from '../app/(cliente)/(pestanas)/citas';
import { renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function cita(id: string, estado: EstadoCita, cambios: Partial<CitaResumida> = {}): CitaResumida {
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
    estado,
    iniciaEn: '2026-11-21T21:00:00.000Z',
    terminaEn: '2026-11-21T21:30:00.000Z',
    duracionReserva: 30,
    precioReserva: '9.00',
    anticipoVenceEn: null,
    barberia: {
      id: `b-${id}`,
      nombre: `Barbería ${id}`,
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
    },
    servicio: { id: 's1', nombre: 'Fade alto + diseño' },
    barbero: { id: 'p1', nombreVisible: 'Kevin C.', urlFoto: null },
    puedeCancelar: false,
    tieneResena: false,
    puedeResenar: false,
    ...cambios,
  };
}

function conModo(modo: ModoTema, elemento: React.ReactElement) {
  return renderConConsultas(<ForzarModo modo={modo}>{elemento}</ForzarModo>);
}

function plano(id: string) {
  return StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;
}

// La estrella está oculta al lector de pantalla: las consultas deben incluir lo oculto.
const OCULTOS = { includeHiddenElements: true };

interface NodoJson {
  type?: string;
  props?: Record<string, { payload?: unknown } & unknown>;
  children?: NodoJson[] | null;
}

// Los trazos (RNSVGPath) del ícono con ese testID, leídos del árbol completo (incluye lo oculto).
function trazosDe(testID: string): NodoJson[] {
  const encontrados: NodoJson[] = [];
  const recorrer = (nodo: NodoJson | NodoJson[] | null, dentro: boolean) => {
    if (!nodo) return;
    if (Array.isArray(nodo)) {
      nodo.forEach((hijo) => recorrer(hijo, dentro));
      return;
    }
    const aqui = dentro || nodo.props?.testID === testID;
    if (aqui && nodo.type === 'RNSVGPath') encontrados.push(nodo);
    recorrer(nodo.children ?? null, aqui);
  };
  recorrer(screen.toJSON() as NodoJson | NodoJson[] | null, false);
  return encontrados;
}

const LINEA_PRECIO = 'Fade alto + diseño con Kevin C. · $9.00';

describe('Precio en el Historial (D-121)', () => {
  it('COMPLETADA: la línea del servicio termina con el precio y la etiqueta accesible lo incluye', async () => {
    const completada = cita('1', 'COMPLETADA');
    await conModo('claro', <FilaCita cita={completada} alPresionar={jest.fn()} />);

    const linea = screen.getByText(LINEA_PRECIO);
    expect(linea.props.numberOfLines).toBeUndefined();
    expect(screen.getByTestId(`cita-${completada.id}`).props.accessibilityLabel).toBe(
      `Completada, Sábado 21 nov · 16:00, Barbería 1, ${LINEA_PRECIO}`,
    );
  });

  it('el precio sale del dato de la cita, con centavos', async () => {
    await conModo(
      'claro',
      <FilaCita
        cita={cita('1', 'COMPLETADA', { precioReserva: '12.50' })}
        alPresionar={jest.fn()}
      />,
    );

    expect(screen.getByText('Fade alto + diseño con Kevin C. · $12.50')).toBeTruthy();
  });

  it.each(['CANCELADA', 'AUSENTE'] as const)('%s: sin precio', async (estado) => {
    const fila = cita('1', estado);
    await conModo('claro', <FilaCita cita={fila} alPresionar={jest.fn()} />);

    expect(screen.getByText('Fade alto + diseño con Kevin C.')).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(screen.getByTestId(`cita-${fila.id}`).props.accessibilityLabel).not.toContain('$');
  });

  it.each(['PENDIENTE', 'CONFIRMADA'] as const)(
    'Próximas (%s): la línea sigue con la hora, sin precio',
    async (estado) => {
      const fila = cita('1', estado);
      await conModo('claro', <FilaCita cita={fila} conHora alPresionar={jest.fn()} />);

      expect(screen.getByText('Fade alto + diseño con Kevin C. · 16:00')).toBeTruthy();
      expect(screen.queryByText(/\$/)).toBeNull();
    },
  );
});

describe('Estrella de «Califica tu visita» (D-121)', () => {
  it.each(['claro', 'oscuro'] as const)(
    'solo «Califica tu visita» lleva la estrella rellena, oculta al lector y del color de las demás (%s)',
    async (modo) => {
      const calificar = cita('1', 'COMPLETADA', { puedeResenar: true });
      const resena = cita('2', 'COMPLETADA', { tieneResena: true });
      await conModo(
        modo,
        <>
          <FilaCita
            cita={calificar}
            alPresionar={jest.fn()}
            alReservarDeNuevo={jest.fn()}
            alResenar={jest.fn()}
          />
          <FilaCita cita={resena} alPresionar={jest.fn()} alResenar={jest.fn()} />
        </>,
      );
      const tema = colores[modo];

      const estrella = screen.getByTestId(`estrella-calificar-${calificar.id}`, OCULTOS);
      // react-native-svg entrega los colores ya procesados: se comparan con el color del token.
      const trazos = trazosDe(`estrella-calificar-${calificar.id}`);
      expect(trazos.length).toBeGreaterThan(0);
      for (const trazo of trazos) {
        expect((trazo.props?.fill as { payload?: unknown }).payload).toBe(
          processColor(tema.colorAcentoTexto),
        );
        expect((trazo.props?.stroke as { payload?: unknown }).payload).toBe(
          processColor(tema.colorAcentoTexto),
        );
      }
      expect(estrella.props['aria-hidden']).toBe(true);
      expect(screen.getAllByTestId(/^estrella-/, OCULTOS)).toHaveLength(1);
      expect(screen.queryByTestId(`estrella-calificar-${resena.id}`, OCULTOS)).toBeNull();
      expect(screen.getByText('Califica tu visita')).toHaveStyle({
        color: tema.colorTextoSecundario,
      });
      expect(screen.getByText('Ver tu reseña')).toHaveStyle({ color: tema.colorTextoSecundario });
      // El nombre accesible del botón no incluye nada de la estrella.
      expect(screen.getByRole('button', { name: 'Califica tu visita a Barbería 1' })).toBeTruthy();
    },
  );

  it('«Reservar de nuevo» no lleva estrella', async () => {
    const fila = cita('1', 'CANCELADA');
    await conModo(
      'claro',
      <FilaCita cita={fila} alPresionar={jest.fn()} alReservarDeNuevo={jest.fn()} />,
    );

    expect(screen.queryByTestId(/^estrella-/, OCULTOS)).toBeNull();
  });
});

describe('Acciones de la tarjeta (D-121)', () => {
  it('con dos acciones: «Reservar de nuevo» primero, reseña a la derecha, 44 de alto y 16 de separación', async () => {
    const fila = cita('1', 'COMPLETADA', { puedeResenar: true });
    await conModo(
      'claro',
      <FilaCita
        cita={fila}
        alPresionar={jest.fn()}
        alReservarDeNuevo={jest.fn()}
        alResenar={jest.fn()}
      />,
    );

    const acciones = plano(`acciones-cita-${fila.id}`);
    expect(acciones).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    });
    expect(acciones.columnGap as number).toBeGreaterThanOrEqual(16);
    const orden = screen
      .getByTestId(`acciones-cita-${fila.id}`)
      .children.map((hijo) => (typeof hijo === 'object' ? hijo.props.testID : ''));
    expect(orden).toEqual([`reservar-de-nuevo-${fila.id}`, `calificar-cita-${fila.id}`]);
    for (const id of [`reservar-de-nuevo-${fila.id}`, `calificar-cita-${fila.id}`]) {
      expect(plano(id).minHeight).toBe(44);
    }
  });

  it('con una sola acción (la reseña) no hay «Reservar de nuevo» y va a la izquierda', async () => {
    const fila = cita('1', 'COMPLETADA', { tieneResena: true });
    await conModo('claro', <FilaCita cita={fila} alPresionar={jest.fn()} alResenar={jest.fn()} />);

    expect(screen.queryByTestId(`reservar-de-nuevo-${fila.id}`)).toBeNull();
    expect(screen.getByTestId(`ver-resena-${fila.id}`)).toBeTruthy();
    expect(screen.getByTestId(`acciones-cita-${fila.id}`).children).toHaveLength(1);
  });

  it('con una sola acción (reservar de nuevo) y sin ninguna', async () => {
    const sola = cita('1', 'CANCELADA');
    const ninguna = cita('2', 'AUSENTE');
    await conModo(
      'claro',
      <>
        <FilaCita cita={sola} alPresionar={jest.fn()} alReservarDeNuevo={jest.fn()} />
        <FilaCita cita={ninguna} alPresionar={jest.fn()} />
      </>,
    );

    expect(screen.getByTestId(`acciones-cita-${sola.id}`).children).toHaveLength(1);
    expect(screen.queryByTestId(`acciones-cita-${ninguna.id}`)).toBeNull();
  });
});

describe('Estado visible solo con «Todas» (D-121)', () => {
  const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
  const COMPLETADA = cita('1', 'COMPLETADA');
  const CANCELADA = cita('2', 'CANCELADA');
  const AUSENTE = cita('3', 'AUSENTE');
  const PROXIMA = cita('4', 'CONFIRMADA', { iniciaEn: '2026-12-01T15:30:00.000Z' });
  const PENDIENTE = cita('5', 'PENDIENTE', { iniciaEn: '2026-12-12T21:00:00.000Z' });

  function api(citas: CitaResumida[]) {
    fetchSimulado.mockImplementation(async (url) => {
      const estados = new URL(url).searchParams.get('estado')?.split(',') ?? [];
      const datos = citas.filter((c) => estados.includes(c.estado));
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ datos, meta: { pagina: 1, limite: 20, total: datos.length } }),
      } as unknown as Response;
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    jest.useFakeTimers({
      now: new Date('2026-11-29T15:00:00.000Z'),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
        'hrtime',
      ],
    });
  });

  afterEach(() => jest.useRealTimers());

  const etiqueta = (fila: CitaResumida) =>
    screen.getByTestId(`cita-${fila.id}`).props.accessibilityLabel as string;

  it('Próximas siempre muestra el estado', async () => {
    api([PROXIMA, PENDIENTE]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${PENDIENTE.id}`);
    expect(screen.getByText('Confirmada')).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();
  });

  it('con «Todas» cada tarjeta lleva su etiqueta de estado y el precio solo la completada', async () => {
    api([COMPLETADA, CANCELADA, AUSENTE]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByText('Historial'));

    await screen.findByTestId(`cita-${AUSENTE.id}`);
    expect(screen.getByText('Completada')).toBeTruthy();
    expect(screen.getByText('Cancelada')).toBeTruthy();
    expect(screen.getByText('Ausente')).toBeTruthy();
    expect(screen.getAllByText(/\$9\.00/)).toHaveLength(1);
  });

  it.each([
    ['chip-completadas', COMPLETADA, 'Completada'],
    ['chip-canceladas', CANCELADA, 'Cancelada'],
    ['chip-ausencias', AUSENTE, 'Ausente'],
  ] as const)(
    'con %s el estado se oculta pero la etiqueta accesible lo sigue diciendo',
    async (chip, fila, texto) => {
      api([COMPLETADA, CANCELADA, AUSENTE]);
      await renderConConsultas(<MisCitas />);
      await fireEvent.press(await screen.findByText('Historial'));
      await screen.findByTestId(`cita-${COMPLETADA.id}`);

      await fireEvent.press(screen.getByTestId(chip));

      await screen.findByTestId(`cita-${fila.id}`);
      expect(screen.queryByText(texto)).toBeNull();
      expect(etiqueta(fila).startsWith(`${texto}, `)).toBe(true);
    },
  );

  it('al volver a «Todas» el estado reaparece', async () => {
    api([COMPLETADA, CANCELADA]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByText('Historial'));
    await fireEvent.press(await screen.findByTestId('chip-canceladas'));
    await screen.findByTestId(`cita-${CANCELADA.id}`);
    expect(screen.queryByText('Cancelada')).toBeNull();

    await fireEvent.press(screen.getByTestId('chip-todas'));

    await screen.findByTestId(`cita-${COMPLETADA.id}`);
    expect(screen.getByText('Cancelada')).toBeTruthy();
    expect(screen.getByText('Completada')).toBeTruthy();
  });
});
