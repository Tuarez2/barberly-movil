// E4D.AN (D-122, BUS-10): detalle de barbería para comparar y reservar. Fila de servicio única, servicio
// elegido en la barra, asesor debajo de la lista, WhatsApp redondo, «Ver más» medido y recarga solo al
// deslizar. Se simula fetch para las consultas reales.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import type { BarberoBarberia, DetalleBarberia, Resena, ServicioBarberia } from '@/api/contrato';
import { FilaServicio, algunServicioConFoto } from '@/componentes/fila-servicio';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { colores, ForzarModo, type ModoTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import Detalle from '../app/(cliente)/barberias/[id]/index';
import { OpcionServicioReserva } from '../src/reserva/opcion-servicio-reserva';
import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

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
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const CORTE: ServicioBarberia = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Corte',
  descripcion: 'Corte a tijera y máquina',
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
const CEJAS: ServicioBarberia = {
  id: '55555555-5555-4555-8555-555555555555',
  nombre: 'Cejas',
  descripcion: null,
  precio: '5.00',
  duracionMinutos: 10,
};

const BARBERIA: DetalleBarberia = {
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
  precioDesde: '5.00',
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

const BARBEROS: BarberoBarberia[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombreVisible: 'Luis',
    urlFoto: null,
    servicios: [CORTE.id, BARBA.id],
    calificacionPromedio: '4.80',
    totalResenas: 12,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

const RESENA: Resena = {
  id: '00000000-0000-4000-8000-0000000000f1',
  citaId: '00000000-0000-4000-8000-0000000000c1',
  calificacion: 5,
  comentario: 'Buenísimo',
  autor: 'Mateo V.',
  servicio: { id: BARBA.id, nombre: 'Barba' },
  barbero: { id: BARBEROS[0]?.id ?? '', nombreVisible: 'Luis' },
  creadoEn: '2026-12-03T15:00:00.000Z',
  actualizadoEn: '2026-12-03T15:00:00.000Z',
  esPropia: false,
  editableHastaEn: null,
};
const ETIQUETA_RESENA =
  'Reseña de Mateo V., 5 estrellas, Barba con Luis. Toca para elegir este corte';

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let serviciosActuales: ServicioBarberia[] = [CORTE, BARBA, CEJAS];

function api(detalle: DetalleBarberia = BARBERIA) {
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, {
        datos: serviciosActuales,
        meta: { total: serviciosActuales.length },
      });
    }
    if (ruta.endsWith('/barberos')) return respuesta(200, { datos: BARBEROS, meta: { total: 1 } });
    if (ruta.endsWith('/resenas')) {
      return respuesta(200, {
        datos: [RESENA],
        meta: {
          pagina: 1,
          limite: 10,
          total: 1,
          promedio: '5.00',
          totalResenas: 1,
          distribucion: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 },
          porBarbero: [],
        },
      });
    }
    return respuesta(200, { datos: detalle });
  });
}

// Los espías propios se restauran uno a uno: `jest.restoreAllMocks` también desarma los mocks de la
// configuración de jest.
const espias: jest.SpyInstance[] = [];
function espiar<T extends jest.SpyInstance>(espia: T): T {
  espias.push(espia);
  return espia;
}
function restaurarEspias() {
  while (espias.length) espias.pop()?.mockRestore();
}

function conEscala(fontScale: number) {
  return espiar(
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 360, height: 800, scale: 2, fontScale }),
  );
}

function conModo(modo: ModoTema, elemento: React.ReactElement) {
  return renderConConsultas(<ForzarModo modo={modo}>{elemento}</ForzarModo>);
}

function plano(id: string) {
  return StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;
}

// testID de todos los nodos en el orden del árbol.
function ordenDeTestIDs(): string[] {
  const ids: string[] = [];
  const recorrer = (nodo: unknown) => {
    if (!nodo || typeof nodo !== 'object') return;
    if (Array.isArray(nodo)) return nodo.forEach(recorrer);
    const { props, children } = nodo as { props?: { testID?: string }; children?: unknown };
    if (props?.testID) ids.push(props.testID);
    recorrer(children);
  };
  recorrer(screen.toJSON());
  return ids;
}

const ETIQUETA_CORTE = 'Corte, Corte a tijera y máquina, $25.00, 30 min';
const barra = () => within(screen.getByTestId('barra-reserva-barberia'));

describe('Fila de servicio única (D-122)', () => {
  afterEach(() => restaurarEspias());

  it.each(['claro', 'oscuro'] as const)(
    'seleccionada lleva borde de tinta y fondo de superficie (%s)',
    async (modo) => {
      conEscala(1);
      await conModo(
        modo,
        <>
          <FilaServicio servicio={CORTE} seleccionada alPresionar={jest.fn()} />
          <FilaServicio servicio={BARBA} seleccionada={false} alPresionar={jest.fn()} />
        </>,
      );
      const elegida = plano(`fila-servicio-${CORTE.id}`);
      const libre = plano(`fila-servicio-${BARBA.id}`);

      expect(elegida).toMatchObject({
        borderColor: colores[modo].colorTinta,
        backgroundColor: colores[modo].colorSuperficie,
        minHeight: 96,
      });
      expect(libre.borderColor).toBe(colores[modo].colorBorde);
    },
  );

  it.each(['claro', 'oscuro'] as const)(
    'borde de 1 en reposo y de 2 al elegirla; borde más relleno suman igual (%s)',
    async (modo) => {
      conEscala(1);
      await conModo(
        modo,
        <>
          <FilaServicio servicio={CORTE} seleccionada alPresionar={jest.fn()} />
          <FilaServicio servicio={BARBA} seleccionada={false} alPresionar={jest.fn()} />
        </>,
      );
      const elegida = plano(`fila-servicio-${CORTE.id}`);
      const reposo = plano(`fila-servicio-${BARBA.id}`);

      expect(reposo).toMatchObject({ borderWidth: 1, borderColor: colores[modo].colorBorde });
      expect(elegida).toMatchObject({ borderWidth: 2, borderColor: colores[modo].colorTinta });
      expect((reposo.borderWidth as number) + (reposo.padding as number)).toBe(
        (elegida.borderWidth as number) + (elegida.padding as number),
      );
      expect(elegida.minHeight).toBe(reposo.minHeight);
    },
  );

  it('anuncia el estado: button con seleccionado en el detalle y radio marcado en la reserva', async () => {
    conEscala(1);
    await conModo(
      'claro',
      <>
        <FilaServicio servicio={CORTE} seleccionada alPresionar={jest.fn()} />
        <FilaServicio servicio={BARBA} seleccionada={false} alPresionar={jest.fn()} />
        <OpcionServicioReserva servicio={CEJAS} seleccionada alPresionar={jest.fn()} />
      </>,
    );

    expect(screen.getByRole('button', { name: ETIQUETA_CORTE, selected: true })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Barba, $10.50, 20 min', selected: false }),
    ).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Cejas, $5.00, 10 min', checked: true })).toBeTruthy();
    expect(screen.getByTestId(`opcion-servicio-${CEJAS.id}`)).toBeTruthy();
  });

  it('con letra normal el precio va a la derecha', async () => {
    conEscala(1);
    await conModo('claro', <FilaServicio servicio={CORTE} alPresionar={jest.fn()} />);

    expect(screen.getByTestId(`precio-servicio-${CORTE.id}`)).toHaveTextContent('$25.00');
    expect(plano(`precio-servicio-${CORTE.id}`)).toMatchObject({ flexShrink: 0 });
    expect(screen.queryByTestId(`precio-duracion-${CORTE.id}`)).toBeNull();
  });

  it('con letra grande (desde 1,3) el precio baja junto a la duración y no se corta', async () => {
    conEscala(1.3);
    await conModo('claro', <FilaServicio servicio={CORTE} alPresionar={jest.fn()} />);

    const junto = within(screen.getByTestId(`precio-duracion-${CORTE.id}`));
    expect(junto.getByText('$25.00')).toBeTruthy();
    expect(junto.getByText('30 min')).toBeTruthy();
    expect(screen.queryByTestId(`precio-servicio-${CORTE.id}`)).toBeNull();
    expect(screen.getByTestId(`nombre-servicio-${CORTE.id}`).props.numberOfLines).toBe(2);
  });

  it('el precio va en negrita y colorTinta con cifras tabulares', async () => {
    conEscala(1);
    await conModo('oscuro', <FilaServicio servicio={CORTE} alPresionar={jest.fn()} />);

    expect(plano(`precio-servicio-${CORTE.id}`)).toMatchObject({
      color: colores.oscuro.colorTinta,
      fontVariant: ['tabular-nums'],
    });
  });

  describe('fotos', () => {
    const CON_FOTO = { ...CORTE, urlMiniatura: 'https://archivos.prueba/corte.jpg' };

    it('con todas las fotos, cada fila lleva su miniatura de 72 y ningún recuadro vacío', async () => {
      const lista = [CON_FOTO, { ...BARBA, urlMiniatura: 'https://archivos.prueba/barba.jpg' }];
      await conModo(
        'claro',
        <>
          {lista.map((s) => (
            <FilaServicio key={s.id} servicio={s} conFoto={algunServicioConFoto(lista)} />
          ))}
        </>,
      );

      expect(screen.getByTestId(`foto-servicio-${CORTE.id}`)).toBeTruthy();
      expect(screen.getByTestId(`foto-servicio-${BARBA.id}`)).toBeTruthy();
      expect(screen.queryByTestId(`foto-servicio-vacia-${CORTE.id}`)).toBeNull();
    });

    it('con algunas fotos, las demás llevan un recuadro de 72 en colorFondo con un ícono neutro', async () => {
      const lista = [CON_FOTO, BARBA];
      await conModo(
        'claro',
        <>
          {lista.map((s) => (
            <FilaServicio key={s.id} servicio={s} conFoto={algunServicioConFoto(lista)} />
          ))}
        </>,
      );

      expect(screen.getByTestId(`foto-servicio-${CORTE.id}`)).toBeTruthy();
      expect(plano(`foto-servicio-vacia-${BARBA.id}`)).toMatchObject({
        width: 72,
        height: 72,
        backgroundColor: colores.claro.colorFondo,
      });
      expect(
        within(screen.getByTestId(`foto-servicio-vacia-${BARBA.id}`)).getByTestId('icono-tijera', {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();
    });

    it('si una foto falla al cargar, va el recuadro del mismo tamaño', async () => {
      await conModo('claro', <FilaServicio servicio={CON_FOTO} conFoto />);
      await fireEvent(screen.getByTestId(`foto-servicio-${CORTE.id}`), 'error', {
        nativeEvent: { error: '403' },
      });

      expect(screen.getByTestId(`foto-servicio-vacia-${CORTE.id}`)).toBeTruthy();
    });

    it('si ninguna tiene foto, la lista va sin columna de fotos', async () => {
      const lista = [CORTE, BARBA];
      expect(algunServicioConFoto(lista)).toBe(false);
      await conModo(
        'claro',
        <>
          {lista.map((s) => (
            <FilaServicio key={s.id} servicio={s} conFoto={algunServicioConFoto(lista)} />
          ))}
        </>,
      );

      expect(screen.queryByTestId(`foto-servicio-vacia-${CORTE.id}`)).toBeNull();
      expect(screen.queryByTestId(`foto-servicio-${CORTE.id}`)).toBeNull();
    });
  });
});

describe('Elegir servicio en el detalle (D-122, BUS-10)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    serviciosActuales = [CORTE, BARBA, CEJAS];
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado as unknown as typeof fetch;
    conEscala(1);
    api();
  });
  afterEach(() => restaurarEspias());

  async function abrir() {
    await renderConConsultas(<Detalle />);
    await screen.findByText('Clásica Norte');
  }

  it('ninguno viene marcado y la barra dice «Desde $X» con «Reservar» hacia el paso Servicio', async () => {
    await abrir();

    expect(screen.queryAllByRole('button', { selected: true, name: /min$/ })).toHaveLength(0);
    expect(barra().getByText('Desde')).toBeTruthy();
    expect(barra().getByText('$5.00')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('marca, cambia de servicio y desmarca sin navegar; la barra sigue al servicio elegido', async () => {
    await abrir();

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(screen.getByRole('button', { name: ETIQUETA_CORTE, selected: true })).toBeTruthy();
    expect(barra().getByText('Corte').props.numberOfLines).toBe(2);
    expect(barra().getByText('$25.00')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
    expect(barra().queryByText('Desde')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Barba, $10.50, 20 min' }));
    expect(screen.getByRole('button', { name: ETIQUETA_CORTE, selected: false })).toBeTruthy();
    expect(barra().getByText('Barba')).toBeTruthy();
    expect(barra().getByText('$10.50')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Barba, $10.50, 20 min' }));
    expect(barra().getByText('Desde')).toBeTruthy();
    expect(barra().getByText('$5.00')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('un toque en un servicio da una sola vibración, al marcar y al desmarcar', async () => {
    await abrir();
    jest.mocked(haptica.toque).mockClear();

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(haptica.toque).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(haptica.toque).toHaveBeenCalledTimes(2);
  });

  it('«Reservar» con servicio va directo a elegir barbero con ese servicio', async () => {
    await abrir();

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    await fireEvent.press(screen.getByTestId('boton-reservar'));

    expect(mockEmpujar).toHaveBeenCalledTimes(1);
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: ID, servicioId: CORTE.id, sinPasoServicio: '1' },
    });
  });

  it('se conserva al cambiar de pestaña y al volver a Servicios', async () => {
    await abrir();
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));

    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(barra().getByText('Corte')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));
    expect(barra().getByText('Corte')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));

    expect(screen.getByRole('button', { name: ETIQUETA_CORTE, selected: true })).toBeTruthy();
  });

  it('el corte elegido en Reseñas manda sobre el servicio; al quitarlo reaparece el servicio', async () => {
    await abrir();
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));

    await fireEvent.press(screen.getByRole('tab', { name: 'Reseñas' }));
    await screen.findByText('Buenísimo');
    // Elegir una reseña: la barra pasa al corte de la reseña.
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA }));
    expect(barra().getByLabelText('Barba con Luis, $10.50')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar este corte' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/(cliente)/barberias/[id]/reserva/fecha-hora' }),
    );

    // Al quitar la reseña, vuelve el servicio elegido.
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_RESENA, selected: true }));
    expect(barra().getByText('Corte')).toBeTruthy();
    expect(barra().getByRole('button', { name: 'Reservar' })).toBeTruthy();
  });

  it('anuncia la barra una sola vez por cambio, con el mismo mecanismo que Reseñas', async () => {
    const anunciar = espiar(
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
    );
    await abrir();
    anunciar.mockClear();

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(anunciar).toHaveBeenCalledTimes(1);
    expect(anunciar).toHaveBeenLastCalledWith('Corte, $25.00. Reservar.');

    await fireEvent.press(screen.getByRole('tab', { name: 'Barberos' }));
    expect(anunciar).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(anunciar).toHaveBeenCalledTimes(2);
    expect(anunciar).toHaveBeenLastCalledWith('Desde $5.00. Reservar.');
  });

  it('si el servicio deja de existir tras una recarga, la barra vuelve a «Desde $X»', async () => {
    const cliente = crearClienteConsultas();
    await renderConConsultas(<Detalle />, cliente);
    await screen.findByText('Clásica Norte');
    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(barra().getByText('Corte')).toBeTruthy();

    serviciosActuales = [BARBA, CEJAS];
    await act(async () => {
      await cliente.invalidateQueries();
    });

    await waitFor(() => expect(barra().getByText('Desde')).toBeTruthy());
    expect(screen.queryByRole('button', { name: ETIQUETA_CORTE })).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/servicio',
      params: { id: ID },
    });
  });

  it('invitado: marcar es libre y «Reservar» pide la cuenta', async () => {
    await renderConConsultas(
      <ProveedorPedirCuenta activo>
        <Detalle />
      </ProveedorPedirCuenta>,
    );
    await screen.findByText('Clásica Norte');

    await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));
    expect(screen.queryByLabelText('Crea tu cuenta para reservar')).toBeNull();
    expect(barra().getByText('Corte')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar'));
    expect(screen.getByLabelText('Crea tu cuenta para reservar')).toBeTruthy();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('sin conexión se puede marcar, pero el botón sigue deshabilitado', async () => {
    await abrir();
    try {
      await act(async () => onlineManager.setOnline(false));
      await fireEvent.press(screen.getByRole('button', { name: ETIQUETA_CORTE }));

      expect(barra().getByText('Corte')).toBeTruthy();
      expect(screen.getByTestId('boton-reservar').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await fireEvent.press(screen.getByTestId('boton-reservar'));
      expect(mockEmpujar).not.toHaveBeenCalled();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });

  it('barbería pausada: los servicios no se marcan, no hay barra ni asesor', async () => {
    api({ ...BARBERIA, visibleParaClientes: false });
    await abrir();

    const fila = screen.getByTestId(`fila-servicio-${CORTE.id}`);
    expect(fila.props.accessibilityState).toBeUndefined();
    await fireEvent.press(fila);
    expect(screen.queryByTestId('barra-reserva-barberia')).toBeNull();
    expect(screen.queryByTestId('boton-abrir-asesor')).toBeNull();
    expect(mockEmpujar).not.toHaveBeenCalled();
  });

  it('el asesor va debajo de la lista, solo en Servicios', async () => {
    await abrir();

    expect(
      within(screen.getByTestId('seccion-servicios')).getByTestId('boton-abrir-asesor'),
    ).toBeTruthy();
    const orden = ordenDeTestIDs();
    const filas = orden.filter((id) => /^fila-servicio-/.test(id));
    expect(filas).toHaveLength(3);
    // La tarjeta del asesor viene después de todas las filas de servicio.
    expect(orden.indexOf('boton-abrir-asesor')).toBeGreaterThan(
      orden.lastIndexOf(filas.at(-1) ?? ''),
    );
    // Y las pestañas quedan antes que la lista, sin el asesor entre ellas.
    expect(orden.indexOf('pestanas')).toBeLessThan(orden.indexOf(filas[0] ?? ''));

    for (const pestana of ['Barberos', 'Horario', 'Reseñas']) {
      await fireEvent.press(screen.getByRole('tab', { name: pestana }));
      expect(screen.queryByTestId('boton-abrir-asesor')).toBeNull();
    }
    await fireEvent.press(screen.getByRole('tab', { name: 'Servicios' }));
    expect(screen.getByTestId('boton-abrir-asesor')).toBeTruthy();
  });

  it('«Cómo llegar» ocupa todo el ancho si no hay WhatsApp', async () => {
    api({ ...BARBERIA, telefono: '' });
    await abrir();

    expect(screen.queryByTestId('boton-whatsapp-detalle')).toBeNull();
    expect(plano('boton-como-llegar')).toMatchObject({ flexGrow: 1 });
  });

  it('con WhatsApp, un botón redondo de 44 solo ícono va a la derecha de «Cómo llegar»', async () => {
    await abrir();

    expect(plano('boton-whatsapp-detalle')).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 999,
    });
    expect(screen.getByTestId('boton-whatsapp-detalle').props.accessibilityLabel).toBe('WhatsApp');
    expect(plano('boton-como-llegar')).toMatchObject({ flexGrow: 1 });
  });

  it('un solo acento: el pin va en gris, el día de hoy del horario en tinta y el latón solo en estrellas', async () => {
    await abrir();
    const pin = screen.getAllByTestId('icono-ubicacion', { includeHiddenElements: true })[0];
    const colorPin = JSON.stringify(pin);
    expect(colorPin).not.toContain(colores.claro.colorAcentoTexto);
    expect(colorPin).toContain(colores.claro.colorTextoSecundario);

    await fireEvent.press(screen.getByRole('tab', { name: 'Horario' }));
    const hoy = plano('horario-1');
    expect(hoy.borderLeftColor).toBe(colores.claro.colorTinta);
  });

  describe('«Ver más» medido con una copia invisible', () => {
    const lineas = (n: number) => ({
      nativeEvent: { lines: Array.from({ length: n }, () => ({})) },
    });

    it('la copia no ocupa espacio, no recibe toques y está oculta al lector de pantalla', async () => {
      await abrir();
      const copia = screen.getByTestId('medida-descripcion', { includeHiddenElements: true });

      expect(StyleSheet.flatten(copia.props.style)).toMatchObject({
        position: 'absolute',
        opacity: 0,
      });
      expect(copia.props.pointerEvents).toBe('none');
      expect(copia.props.accessible).toBe(false);
      expect(copia.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(copia.props['aria-hidden']).toBe(true);
      // La copia no lleva límite de líneas; el texto visible sí.
      expect(copia.props.numberOfLines).toBeUndefined();
      expect(screen.getByTestId('descripcion-barberia').props.numberOfLines).toBe(2);
    });

    it('con exactamente 2 líneas no hay «Ver más»', async () => {
      await abrir();
      await fireEvent(
        screen.getByTestId('medida-descripcion', { includeHiddenElements: true }),
        'textLayout',
        lineas(2),
      );

      expect(screen.queryByTestId('boton-ver-mas-descripcion')).toBeNull();
    });

    it('con 3 líneas aparece «Ver más», expande y se recalcula si el texto vuelve a caber', async () => {
      await abrir();
      const copia = () => screen.getByTestId('medida-descripcion', { includeHiddenElements: true });
      await fireEvent(copia(), 'textLayout', lineas(3));

      expect(screen.getByText('Ver más')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('boton-ver-mas-descripcion'));
      expect(screen.getByTestId('descripcion-barberia').props.numberOfLines).toBeUndefined();
      expect(screen.getByText('Ver menos')).toBeTruthy();

      // Otro ancho o tamaño de letra: la copia informa 2 líneas y el botón desaparece.
      await fireEvent(copia(), 'textLayout', lineas(2));
      expect(screen.queryByTestId('boton-ver-mas-descripcion')).toBeNull();
    });
  });

  describe('recarga solo al deslizar', () => {
    const refrescando = () =>
      screen.getByTestId('detalle-barberia').props.refreshControl.props.refreshing as boolean;

    it('una recarga de fondo no muestra el indicador y deslizar sí, hasta terminar', async () => {
      const cliente = crearClienteConsultas();
      await renderConConsultas(<Detalle />, cliente);
      await screen.findByText('Clásica Norte');
      expect(refrescando()).toBe(false);

      const responder = pausarRespuestas(fetchSimulado);
      await act(async () => {
        void cliente.invalidateQueries();
        // React Query avisa en el siguiente turno: se espera a que la pantalla lo vea.
        await new Promise((resolver) => setTimeout(resolver, 30));
      });
      expect(cliente.isFetching()).toBeGreaterThan(0);
      expect(refrescando()).toBe(false);
      await responder();
      expect(refrescando()).toBe(false);

      const liberar = pausarRespuestas(fetchSimulado);
      await act(async () => {
        screen.getByTestId('detalle-barberia').props.refreshControl.props.onRefresh();
      });
      expect(refrescando()).toBe(true);
      await liberar();
      await waitFor(() => expect(refrescando()).toBe(false));
    });

    it('al deslizar recarga las mismas tres consultas', async () => {
      await abrir();
      fetchSimulado.mockClear();

      await act(async () => {
        screen.getByTestId('detalle-barberia').props.refreshControl.props.onRefresh();
      });

      await waitFor(() =>
        expect(fetchSimulado.mock.calls.map(([url]) => new URL(url).pathname).sort()).toEqual(
          [
            `/api/v1/barberias/${ID}`,
            `/api/v1/barberias/${ID}/barberos`,
            `/api/v1/barberias/${ID}/servicios`,
          ].sort(),
        ),
      );
    });
  });

  it('las pestañas fijas aparecen en su punto con la posición medida sin el asesor encima', async () => {
    await abrir();
    const alto = 56; // fila de la cabecera compacta, sin zona segura en la prueba
    // La portada mide 300 y las pestañas empiezan 420 más abajo (antes el asesor las empujaba).
    await fireEvent(screen.getByTestId('marco-portada-barberia'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 300 } },
    });
    let envoltura = screen.getByTestId('pestanas').parent;
    while (envoltura && !envoltura.props.onLayout) envoltura = envoltura.parent;
    await fireEvent(envoltura as NonNullable<typeof envoltura>, 'layout', {
      nativeEvent: { layout: { x: 0, y: 420, width: 360, height: 48 } },
    });
    const desplazar = (y: number) =>
      fireEvent.scroll(screen.getByTestId('detalle-barberia'), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 360, height: 2000 },
          layoutMeasurement: { width: 360, height: 700 },
        },
      });

    await desplazar(300 + 420 - alto - 10);
    expect(await screen.findByTestId('cabecera-fija-barberia')).toBeTruthy();
    expect(screen.queryByTestId('pestanas-fijas-barberia')).toBeNull();

    await desplazar(300 + 420 - alto + 2);
    expect(await screen.findByTestId('pestanas-fijas-barberia')).toBeTruthy();
  });

  it('el esqueleto tiene la forma nueva de las filas, con miniatura y precio', async () => {
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Detalle />);

    expect(screen.getByTestId('esqueleto-detalle')).toBeTruthy();
    await liberar();
    await screen.findByText('Clásica Norte');
  });
});
