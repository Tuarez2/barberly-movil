// E4D.AL (D-120, RES-07, RES-08, RN-08): Mis citas premium y un solo sistema de estados. Estados en
// lista, tarjeta destacada y ticket; tarjeta con solo la flecha; etiqueta de días; secciones «Ese
// mismo día» y «Más adelante» por zona de cada barbería; «Reservar otra cita»; «Reservar de nuevo» en
// Historial; recarga solo al deslizar y visor de la foto que no se abre solo.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { CitaConFoto, CitaResumida, EstadoCita } from '@/api/contrato';
import { FilaCita } from '@/componentes/fila-cita';
import { FotoReferenciaGuardada } from '@/componentes/foto-referencia-cita';
import { TarjetaProximaCita } from '@/componentes/tarjeta-proxima-cita';
import { TicketProximaCita } from '@/componentes/ticket-proxima-cita';
import { TicketConfirmado } from '@/reserva/ticket-confirmado';
import { colores, ForzarModo, type ModoTema } from '@/tema';

import MisCitas from '../app/(cliente)/(pestanas)/citas';
import {
  capaVisual,
  crearClienteConsultas,
  pausarRespuestas,
  renderConConsultas,
} from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockEmpujar, back: jest.fn(), replace: mockReemplazar }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

// Domingo 29 nov 2026, 10:00 en Guayaquil.
const AHORA = new Date('2026-11-29T15:00:00.000Z');
const GUAYAQUIL = 'America/Guayaquil';
const TOKIO = 'Asia/Tokyo';

function cita(
  id: string,
  estado: EstadoCita,
  iniciaEn: string,
  cambios: Partial<CitaResumida> = {},
  zona = GUAYAQUIL,
): CitaResumida {
  const inicio = new Date(iniciaEn);
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
    estado,
    iniciaEn: inicio.toISOString(),
    terminaEn: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    anticipoVenceEn: null,
    barberia: {
      id: `b-${id}`,
      nombre: `Barbería ${id}`,
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: zona,
    },
    servicio: { id: 's1', nombre: 'Degradado' },
    barbero: { id: 'p1', nombreVisible: 'Andrés', urlFoto: null },
    puedeCancelar: estado === 'CONFIRMADA',
    tieneResena: false,
    puedeResenar: false,
    ...cambios,
  };
}

const ESTADOS: [EstadoCita, string, keyof (typeof colores)['claro']][] = [
  ['CONFIRMADA', 'Confirmada', 'colorExito'],
  ['PENDIENTE', 'Falta pagar', 'colorAviso'],
  ['CANCELADA', 'Cancelada', 'colorError'],
  ['COMPLETADA', 'Completada', 'colorTextoSecundario'],
  ['AUSENTE', 'Ausente', 'colorTextoSecundario'],
];
const CASOS_ESTADO = ESTADOS.flatMap(([estado, texto, token]) =>
  (['claro', 'oscuro'] as const).map((modo) => [estado, texto, token, modo] as const),
);

function conModo(modo: ModoTema, elemento: React.ReactElement) {
  return renderConConsultas(<ForzarModo modo={modo}>{elemento}</ForzarModo>);
}

function plano(id: string) {
  return StyleSheet.flatten(capaVisual(screen.getByTestId(id)).props.style) as Record<
    string,
    unknown
  >;
}

describe('Un solo sistema de estados (D-120)', () => {
  it.each(CASOS_ESTADO)(
    'lista: %s lleva su texto «%s» en %s (%s)',
    async (estado, texto, token, modo) => {
      await conModo(
        modo,
        <FilaCita cita={cita('1', estado, '2026-12-12T21:00:00Z')} alPresionar={jest.fn()} />,
      );

      expect(screen.getByText(texto)).toHaveStyle({ color: colores[modo][token] });
    },
  );

  it.each(CASOS_ESTADO)(
    'tarjeta destacada: %s lleva su texto «%s» en %s (%s)',
    async (estado, texto, token, modo) => {
      await conModo(
        modo,
        <TarjetaProximaCita
          cita={cita('1', estado, '2026-12-12T21:00:00Z')}
          alVer={jest.fn()}
          ahora={AHORA}
        />,
      );

      expect(screen.getByText(texto)).toHaveStyle({ color: colores[modo][token] });
    },
  );

  it.each(CASOS_ESTADO)(
    'ticket del detalle: %s lleva su texto «%s» en %s (%s)',
    async (estado, texto, token, modo) => {
      await conModo(
        modo,
        <TicketConfirmado
          cita={cita('1', estado, '2026-12-12T21:00:00Z') as unknown as CitaConFoto}
          zona={GUAYAQUIL}
          variante="detalle"
        />,
      );

      expect(screen.getByText(texto)).toHaveStyle({ color: colores[modo][token] });
      expect(plano('sello-cita').borderColor).toBe(colores[modo][token]);
    },
  );

  it.each(['claro', 'oscuro'] as const)(
    '«Cita lista» (%s): RESERVADO no es un estado y conserva el rojo de marca, no la tabla',
    async (modo) => {
      await conModo(
        modo,
        <TicketConfirmado
          cita={cita('1', 'CONFIRMADA', '2026-12-12T21:00:00Z') as unknown as CitaConFoto}
          zona={GUAYAQUIL}
        />,
      );

      expect(plano('sello-cita').borderColor).toBe(colores[modo].colorPrimario);
      expect(plano('sello-cita').borderColor).not.toBe(colores[modo].colorExito);
      expect(screen.getByText('RESERVADO')).toHaveStyle({
        color: colores[modo].colorTextoPrimario,
      });
    },
  );
});

describe('Tarjeta destacada de Próximas (D-120)', () => {
  it('sin «Ver cita»: solo la flecha, el relleno inferior igual al lateral y un solo botón', async () => {
    const proxima = cita('1', 'CONFIRMADA', '2026-12-01T15:30:00Z');
    const alVer = jest.fn();
    await conModo('claro', <TarjetaProximaCita cita={proxima} alVer={alVer} ahora={AHORA} />);

    expect(screen.queryByText('Ver cita')).toBeNull();
    expect(screen.getByTestId(`ver-cita-${proxima.id}`)).toBeTruthy();
    expect(plano('cuerpo-cita')).toMatchObject({
      padding: 16,
      alignItems: 'center',
      flexDirection: 'row',
    });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button').props.accessibilityLabel).not.toMatch(/Ver cita/);
    await fireEvent.press(screen.getByRole('button'));
    expect(alVer).toHaveBeenCalledTimes(1);
  });

  it('la fecha usa el día completo y puede pasar a dos líneas', async () => {
    await conModo(
      'claro',
      <TarjetaProximaCita
        cita={cita('1', 'CONFIRMADA', '2026-12-22T14:00:00Z')}
        alVer={jest.fn()}
        ahora={AHORA}
      />,
    );

    const fecha = screen.getByText('Martes 22 dic · 09:00');
    expect(fecha.props.numberOfLines).toBeUndefined();
    expect(screen.getByRole('button').props.accessibilityLabel).toContain('Martes 22 dic · 09:00');
  });

  it.each([
    ['2026-11-29T20:00:00Z', 'Hoy', true],
    ['2026-11-30T15:00:00Z', 'Mañana', true],
    ['2026-12-06T15:00:00Z', 'En 7 días', false],
  ] as const)('etiqueta de días de %s: «%s», roja=%s', async (iniciaEn, texto, roja) => {
    await conModo(
      'claro',
      <TarjetaProximaCita
        cita={cita('1', 'CONFIRMADA', iniciaEn)}
        alVer={jest.fn()}
        ahora={AHORA}
      />,
    );

    const tema = colores.claro;
    expect(screen.getByText(texto)).toHaveStyle({
      color: roja ? tema.colorSobrePrimario : tema.colorTinta,
    });
    expect(plano('etiqueta-faltan')).toMatchObject(
      roja
        ? { backgroundColor: tema.colorPrimario }
        : { backgroundColor: tema.colorSuperficie, borderColor: tema.colorBorde, borderWidth: 1 },
    );
  });

  it('la etiqueta neutra también se lee en oscuro', async () => {
    await conModo(
      'oscuro',
      <TarjetaProximaCita
        cita={cita('1', 'CONFIRMADA', '2026-12-06T15:00:00Z')}
        alVer={jest.fn()}
        ahora={AHORA}
      />,
    );

    expect(screen.getByText('En 7 días')).toHaveStyle({ color: colores.oscuro.colorTinta });
    expect(plano('etiqueta-faltan')).toMatchObject({
      backgroundColor: colores.oscuro.colorSuperficie,
      borderColor: colores.oscuro.colorBorde,
    });
  });

  it('el ticket de Explorar también usa el día completo', async () => {
    await conModo(
      'claro',
      <TicketProximaCita
        cita={cita('1', 'CONFIRMADA', '2026-12-22T14:00:00Z')}
        alAbrir={jest.fn()}
        ahora={AHORA}
      />,
    );

    expect(screen.getByText('Martes 22 dic · 09:00')).toBeTruthy();
    expect(screen.getByRole('button').props.accessibilityLabel).toContain('Martes 22 dic · 09:00');
  });
});

describe('FilaCita (D-120)', () => {
  it('el mes va en gris, el bloque conserva las abreviaturas y lleva la flecha a la derecha', async () => {
    await conModo(
      'claro',
      <FilaCita cita={cita('1', 'CONFIRMADA', '2026-12-12T21:00:00Z')} alPresionar={jest.fn()} />,
    );

    expect(screen.getByText('dic')).toHaveStyle({ color: colores.claro.colorTextoSecundario });
    expect(screen.getByText('Sáb')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByRole('button').props.accessibilityLabel).toContain('Sábado 12 dic · 16:00');
  });

  it.each(['claro', 'oscuro'] as const)(
    'Historial (%s): «Reservar de nuevo» en tinta; «Califica tu visita» y «Ver tu reseña» en gris; 44 de alto y sin hitSlop',
    async (modo) => {
      const calificar = cita('1', 'COMPLETADA', '2026-11-20T15:00:00Z', { puedeResenar: true });
      const resena = cita('2', 'COMPLETADA', '2026-11-19T15:00:00Z', { tieneResena: true });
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

      expect(screen.getByText('Reservar de nuevo')).toHaveStyle({ color: tema.colorTinta });
      expect(screen.getByText('Califica tu visita')).toHaveStyle({
        color: tema.colorTextoSecundario,
      });
      expect(screen.getByText('Ver tu reseña')).toHaveStyle({ color: tema.colorTextoSecundario });
      for (const nombre of ['Reservar de nuevo', 'Califica tu visita', 'Ver tu reseña']) {
        expect(screen.getByText(nombre)).toHaveStyle({ fontFamily: 'DMSans_600SemiBold' });
        const boton = screen.getByText(nombre).parent;
        expect(StyleSheet.flatten(boton?.props.style).minHeight).toBe(44);
        expect(boton?.props.hitSlop).toBeUndefined();
      }
      expect(screen.getByRole('button', { name: 'Reservar de nuevo en Barbería 1' })).toBeTruthy();
    },
  );
});

describe('Mis citas: secciones, «Reservar otra cita» y Historial (D-120)', () => {
  const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

  // Responde por `estado` y paginado de a `porPagina`, como la API.
  function api(citas: CitaResumida[], porPagina = 20) {
    fetchSimulado.mockImplementation(async (url) => {
      const consulta = new URL(url);
      const ruta = consulta.pathname;
      if (/\/barberias\/[^/]+\/servicios$/.test(ruta)) return respuesta([{ id: 's1' }]);
      if (/\/barberias\/[^/]+\/barberos$/.test(ruta)) {
        return respuesta([{ id: 'p1', nombreVisible: 'Andrés', urlFoto: null, servicios: ['s1'] }]);
      }
      if (/\/barberias\/[^/]+$/.test(ruta)) return respuesta({ id: 'b' });
      const estados = consulta.searchParams.get('estado')?.split(',') ?? [];
      const pagina = Number(consulta.searchParams.get('pagina') ?? '1');
      const todas = citas.filter((c) => estados.includes(c.estado));
      const datos = todas.slice((pagina - 1) * porPagina, pagina * porPagina);
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ datos, meta: { pagina, limite: porPagina, total: todas.length } }),
      } as unknown as Response;
    });
  }

  function respuesta(datos: unknown): Response {
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ datos, meta: { pagina: 1, limite: 20, total: 1 } }),
    } as unknown as Response;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    jest.useFakeTimers({
      now: AHORA,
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

  // Orden de la lista (ascendente por inicio): la destacada, otra del mismo día y una de otra fecha.
  const DESTACADA = cita('1', 'CONFIRMADA', '2026-12-01T15:30:00Z');
  const MISMO_DIA = cita('2', 'PENDIENTE', '2026-12-01T22:00:00Z');
  const OTRO_DIA = cita('3', 'CONFIRMADA', '2026-12-12T21:00:00Z');

  // Solo los títulos de sección: la pantalla tiene otros encabezados (título, meses).
  function encabezados(): string[] {
    return screen
      .queryAllByRole('header')
      .map((nodo) => String(nodo.props.children))
      .filter((texto) => texto === 'Ese mismo día' || texto === 'Más adelante');
  }

  it('dos citas el mismo día y otra en otra fecha: «Ese mismo día» y «Más adelante» en ese orden', async () => {
    api([DESTACADA, MISMO_DIA, OTRO_DIA]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-destacada-${DESTACADA.id}`);
    expect(encabezados()).toEqual(['Ese mismo día', 'Más adelante']);
    const filas = screen.getAllByTestId(/^cita-0/).map((nodo) => nodo.props.testID);
    expect(filas).toEqual([`cita-${MISMO_DIA.id}`, `cita-${OTRO_DIA.id}`]);
  });

  it('solo citas del mismo día: no hay sección «Más adelante»', async () => {
    api([DESTACADA, MISMO_DIA]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${MISMO_DIA.id}`);
    expect(encabezados()).toEqual(['Ese mismo día']);
  });

  it('solo citas de otras fechas: no hay sección «Ese mismo día»', async () => {
    api([DESTACADA, OTRO_DIA]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${OTRO_DIA.id}`);
    expect(encabezados()).toEqual(['Más adelante']);
  });

  it('una sola cita: sin secciones', async () => {
    api([DESTACADA]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-destacada-${DESTACADA.id}`);
    expect(encabezados()).toEqual([]);
  });

  it('cada fecha se calcula con la zona de su barbería, no con la del teléfono ni la de UTC', async () => {
    // Las tres son el 1 dic en UTC y en Guayaquil, pero la de Tokio ya es el 2 dic allá (01:00).
    const guayaquil = cita('1', 'CONFIRMADA', '2026-12-01T15:30:00Z');
    const tokio = cita('2', 'CONFIRMADA', '2026-12-01T16:00:00Z', {}, TOKIO);
    const mismoDiaLocal = cita('3', 'CONFIRMADA', '2026-12-01T22:00:00Z');
    api([guayaquil, tokio, mismoDiaLocal]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${tokio.id}`);
    expect(encabezados()).toEqual(['Ese mismo día', 'Más adelante']);
    const filas = screen.getAllByTestId(/^cita-0/).map((nodo) => nodo.props.testID);
    expect(filas).toEqual([`cita-${mismoDiaLocal.id}`, `cita-${tokio.id}`]);
  });

  it('la zona también cuenta para la destacada: la de Tokio se compara con sus vecinas de Tokio', async () => {
    const destacada = cita('1', 'CONFIRMADA', '2026-12-01T16:00:00Z', {}, TOKIO); // 2 dic 01:00 Tokio
    const guayaquil = cita('2', 'CONFIRMADA', '2026-12-01T22:00:00Z'); // 1 dic 17:00 Guayaquil
    const tokioDespues = cita('3', 'CONFIRMADA', '2026-12-01T20:00:00Z', {}, TOKIO); // 2 dic 05:00 Tokio
    api([destacada, tokioDespues, guayaquil]);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${guayaquil.id}`);
    expect(encabezados()).toEqual(['Ese mismo día', 'Más adelante']);
    const filas = screen.getAllByTestId(/^cita-0/).map((nodo) => nodo.props.testID);
    expect(filas).toEqual([`cita-${tokioDespues.id}`, `cita-${guayaquil.id}`]);
  });

  it('al cargar más páginas el reparto es el mismo y el botón final sale solo en la última', async () => {
    api([DESTACADA, OTRO_DIA, MISMO_DIA], 2);
    await renderConConsultas(<MisCitas />);

    await screen.findByTestId(`cita-${OTRO_DIA.id}`);
    expect(encabezados()).toEqual(['Más adelante']);
    expect(screen.queryByTestId('boton-reservar-otra-cita')).toBeNull();

    await fireEvent(screen.getByTestId('mis-citas'), 'endReached');

    await screen.findByTestId(`cita-${MISMO_DIA.id}`);
    expect(encabezados()).toEqual(['Ese mismo día', 'Más adelante']);
    expect(await screen.findByTestId('boton-reservar-otra-cita')).toBeTruthy();
  });

  it('«Reservar otra cita» con una cita y sin páginas pendientes lleva a Explorar', async () => {
    api([DESTACADA]);
    await renderConConsultas(<MisCitas />);

    const boton = await screen.findByTestId('boton-reservar-otra-cita');
    expect(screen.getByText('Reservar otra cita')).toBeTruthy();
    await fireEvent.press(boton);
    expect(mockReemplazar).toHaveBeenCalledWith('/explorar');
  });

  it('«Reservar otra cita» no sale vacío, ni en Historial, ni si falló cargar más', async () => {
    api([]);
    await renderConConsultas(<MisCitas />);
    await screen.findByTestId('sin-citas');
    expect(screen.queryByTestId('boton-reservar-otra-cita')).toBeNull();
    expect(screen.getByTestId('boton-explorar')).toBeTruthy();
  });

  it('«Reservar otra cita» no sale en Historial', async () => {
    api([cita('4', 'COMPLETADA', '2026-11-21T15:00:00Z')]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByText('Historial'));

    await screen.findByTestId(`cita-00000000-0000-4000-8000-000000000004`);
    expect(screen.queryByTestId('boton-reservar-otra-cita')).toBeNull();
  });

  it('«Reservar otra cita» no sale si falló la página siguiente', async () => {
    api([DESTACADA, OTRO_DIA, MISMO_DIA], 2);
    await renderConConsultas(<MisCitas />);
    await screen.findByTestId(`cita-${OTRO_DIA.id}`);
    const respuestaNormal = fetchSimulado.getMockImplementation();
    fetchSimulado.mockImplementation((url, opciones) =>
      new URL(url).searchParams.get('pagina') === '2'
        ? Promise.reject(new TypeError('sin red'))
        : (respuestaNormal?.(url, opciones) as Promise<Response>),
    );
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await fireEvent(screen.getByTestId('mis-citas'), 'endReached');

    expect(await screen.findByTestId('error-mas')).toBeTruthy();
    expect(screen.queryByTestId('boton-reservar-otra-cita')).toBeNull();
    aviso.mockRestore();
  });

  it.each([
    ['COMPLETADA', true],
    ['CANCELADA', true],
    ['AUSENTE', false],
  ] as const)('Historial: «Reservar de nuevo» en %s = %s', async (estado, sale) => {
    const fila = cita('4', estado, '2026-11-21T15:00:00Z');
    api([fila]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByText('Historial'));

    await screen.findByTestId(`cita-${fila.id}`);
    const boton = screen.queryByTestId(`reservar-de-nuevo-${fila.id}`);
    expect(Boolean(boton)).toBe(sale);
    expect(screen.queryByText('Reservar otra vez')).toBeNull();
    if (sale) {
      expect(screen.getByRole('button', { name: 'Reservar de nuevo en Barbería 4' })).toBeTruthy();
    }
  });

  it('«Reservar de nuevo» en una cancelada usa el mismo flujo que en una completada', async () => {
    const cancelada = cita('4', 'CANCELADA', '2026-11-21T15:00:00Z');
    api([cancelada]);
    await renderConConsultas(<MisCitas />);
    await fireEvent.press(await screen.findByText('Historial'));

    await fireEvent.press(await screen.findByTestId(`reservar-de-nuevo-${cancelada.id}`));

    await waitFor(() =>
      expect(mockEmpujar).toHaveBeenCalledWith(
        expect.objectContaining({ pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora' }),
      ),
    );
  });

  function refrescando(): boolean {
    return screen.getByTestId('mis-citas').props.refreshControl.props.refreshing as boolean;
  }

  it('una recarga de fondo no muestra el indicador; deslizar sí, y se oculta al terminar', async () => {
    api([DESTACADA]);
    const cliente = crearClienteConsultas();
    await renderConConsultas(<MisCitas />, cliente);
    await screen.findByTestId(`cita-destacada-${DESTACADA.id}`);
    expect(refrescando()).toBe(false);

    const responder = pausarRespuestas(fetchSimulado);
    await act(async () => {
      void cliente.invalidateQueries();
      // React Query avisa del cambio en el siguiente turno: se espera a que la pantalla lo vea.
      await new Promise((resolver) => setTimeout(resolver, 30));
    });
    expect(cliente.isFetching()).toBe(1);
    expect(refrescando()).toBe(false);
    await responder();
    expect(refrescando()).toBe(false);

    const liberar = pausarRespuestas(fetchSimulado);
    await act(async () => {
      screen.getByTestId('mis-citas').props.refreshControl.props.onRefresh();
    });
    expect(refrescando()).toBe(true);
    await liberar();
    await waitFor(() => expect(refrescando()).toBe(false));
  });

  it('si la recarga que pidió la persona falla, el indicador también se oculta', async () => {
    api([DESTACADA]);
    await renderConConsultas(<MisCitas />);
    await screen.findByTestId(`cita-destacada-${DESTACADA.id}`);
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchSimulado.mockImplementation(() => Promise.reject(new TypeError('sin red')));

    await act(async () => {
      screen.getByTestId('mis-citas').props.refreshControl.props.onRefresh();
    });

    await waitFor(() => expect(refrescando()).toBe(false));
    aviso.mockRestore();
  });
});

describe('Visor de la foto de referencia: no se abre solo (D-120)', () => {
  const CITA_ID = '00000000-0000-4000-8000-000000000001';
  const URL_A = 'https://almacen.prueba/citas/1/ref.jpg?firma=1';
  const URL_B = 'https://almacen.prueba/citas/1/ref.jpg?firma=2';

  function foto(url: string | null, cliente: ReturnType<typeof crearClienteConsultas>) {
    return (
      <QueryClientProvider client={cliente}>
        <FotoReferenciaGuardada citaId={CITA_ID} url={url} />
      </QueryClientProvider>
    );
  }

  it('al desaparecer la foto el visor se cierra y no reaparece cuando llega otra', async () => {
    const cliente = crearClienteConsultas();
    const vista = await renderConConsultas(
      <FotoReferenciaGuardada citaId={CITA_ID} url={URL_A} />,
      cliente,
    );
    await fireEvent.press(screen.getByLabelText('Ver foto completa'));
    expect(await screen.findByTestId('visor-foto-referencia')).toBeTruthy();

    await vista.rerender(foto(null, cliente));
    await waitFor(() => expect(screen.queryByTestId('visor-foto-referencia')).toBeNull());

    await vista.rerender(foto(URL_B, cliente));
    expect(screen.getByTestId('foto-referencia-miniatura')).toBeTruthy();
    expect(screen.queryByTestId('visor-foto-referencia')).toBeNull();
  });
});
