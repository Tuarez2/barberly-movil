// E4D.BH (D-141, T10.304): la vista «Cambiar de barbero» de la hoja del detalle.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { claveBarberia } from '@/api/barberias';
import { crearClienteConsultas as crearClienteDeLaApp } from '@/api/cliente-consultas';
import type { BarberoBarberia, Disponibilidad } from '@/api/contrato';
import { obtenerDisponibilidad, validarHoraDisponible } from '@/api/disponibilidad';
import { HojaCambiarCita } from '@/componentes/hoja-cambiar-cita';
import { consultaOtroBarbero, VistaCambiarBarbero } from '@/componentes/vista-cambiar-barbero';

import { renderConConsultas } from './utilidades';

// Los hooks son los reales: solo se simula la red.
const mockPedir = jest.fn<Promise<unknown>, [string]>();
jest.mock('@/api/cliente', () => ({
  ...jest.requireActual<typeof import('@/api/cliente')>('@/api/cliente'),
  pedir: async (ruta: string) => ({ datos: await mockPedir(ruta) }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

// Miércoles 2 dic 2026, 10:00 en America/Guayaquil.
const HORA = '2026-12-02T15:00:00.000Z';
const A_LAS_0900 = '2026-12-02T14:00:00.000Z';
const A_LAS_1130 = '2026-12-02T16:30:00.000Z';
const CITA = {
  citaId: 'cita-1',
  barberiaId: 'barberia-1',
  servicioId: 'servicio-1',
  iniciaEn: HORA,
  zona: 'America/Guayaquil',
};

const barbero = (n: number, nombreVisible: string, cambios: Partial<BarberoBarberia> = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  nombreVisible,
  urlFoto: null,
  servicios: [],
  calificacionPromedio: '4.80',
  totalResenas: 12,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
  ...cambios,
});
const LUIS = barbero(1, 'Luis');
const MARIO = barbero(2, 'Mario', { calificacionPromedio: '0.00', totalResenas: 0 });

type Horarios = Disponibilidad['horarios'];
let horarios: Record<string, Horarios | Error | Promise<Horarios>>;

beforeEach(() => {
  jest.clearAllMocks();
  horarios = { [LUIS.id]: [{ iniciaEn: HORA }], [MARIO.id]: [{ iniciaEn: A_LAS_1130 }] };
  mockPedir.mockImplementation(async (ruta) => {
    const id = new URL(ruta, 'https://api.prueba').searchParams.get('barberoId')!;
    const respuesta = await horarios[id]!;
    if (respuesta instanceof Error) throw respuesta;
    return { fecha: '2026-12-02', horarios: respuesta };
  });
});

afterEach(() => onlineManager.setOnline(true));

const rutasPedidas = () => mockPedir.mock.calls.map(([ruta]) => ruta);

async function abrirHoja(alElegirBarbero = jest.fn<Promise<void>, [BarberoBarberia]>()) {
  await renderConConsultas(
    <HojaCambiarCita
      visible
      citaId="cita-1"
      barberiaId="barberia-1"
      barberoId="carlos"
      barberoActual={{ nombreVisible: 'Carlos', urlFoto: null }}
      iniciaEn={HORA}
      zona="America/Guayaquil"
      servicioActualId="servicio-1"
      duracionActual={30}
      anticipoPagado={null}
      otrosBarberos={[LUIS, MARIO]}
      alCambiarHora={jest.fn()}
      alElegirBarbero={alElegirBarbero}
      alCambiar={jest.fn()}
      alCerrar={jest.fn()}
    />,
  );
  return alElegirBarbero;
}

async function abrirBarberos(alElegirBarbero?: jest.Mock<Promise<void>, [BarberoBarberia]>) {
  const elegir = await abrirHoja(alElegirBarbero);
  await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));
  return elegir;
}

const opcion = (b: BarberoBarberia) => screen.getByTestId(`opcion-barbero-${b.id}`);

describe('D-141: «Cambiar de barbero»', () => {
  it('pide la disponibilidad solo al abrir esta vista, una por barbero', async () => {
    await abrirHoja();
    expect(mockPedir).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-cambiar-barbero'));

    await waitFor(() => expect(mockPedir).toHaveBeenCalledTimes(2));
    for (const ruta of rutasPedidas()) {
      expect(ruta).toContain('/barberias/barberia-1/disponibilidad?');
      expect(ruta).toContain('servicioId=servicio-1');
      expect(ruta).toContain('fecha=2026-12-02');
      expect(ruta).toContain('excluirCitaId=cita-1');
      expect(ruta).toContain('considerarMisCitas=true');
    }
  });

  it('dice con quién es la cita ahora, aunque ese barbero no salga en la lista', async () => {
    await abrirBarberos();

    expect(screen.getByRole('header', { name: 'Cambiar de barbero.' })).toBeTruthy();
    expect(screen.getByText('Verás el cambio antes de confirmarlo.')).toBeTruthy();
    const actual = screen.getByTestId('barbero-actual');
    expect(within(actual).getByText('Ahora')).toBeTruthy();
    expect(within(actual).getByText('Carlos')).toBeTruthy();
    expect(within(actual).getByText('mié 2 dic · 10:00')).toBeTruthy();
    expect(actual.props.accessibilityRole).toBeUndefined();
    expect(actual.props.onPress).toBeUndefined();
  });

  it('las opciones son botones con flecha, en el orden recibido', async () => {
    await abrirBarberos();

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByTestId('radio')).toBeNull();
    const orden = screen
      .getAllByTestId(/^opcion-barbero-/)
      .map((elemento) => elemento.props.testID as string);
    expect(orden).toEqual([`opcion-barbero-${LUIS.id}`, `opcion-barbero-${MARIO.id}`]);
    expect(opcion(LUIS).props.accessibilityRole).toBe('button');
    expect(within(opcion(MARIO)).getByText('Nuevo')).toBeTruthy();
  });

  it('libre a la misma hora', async () => {
    await abrirBarberos();

    expect(await within(opcion(LUIS)).findByText('Libre a las 10:00')).toBeTruthy();
    expect(opcion(LUIS).props.accessibilityLabel).toBe('Luis, Libre a las 10:00, ★ 4.8 (12)');
  });

  it('no libre a esa hora: ofrece la hora libre más cercana', async () => {
    horarios[MARIO.id] = [{ iniciaEn: A_LAS_0900 }, { iniciaEn: A_LAS_1130 }];
    await abrirBarberos();

    expect(await within(opcion(MARIO)).findByText('10:00 no disponible · 09:00 sí')).toBeTruthy();
    expect(screen.queryByText(/ocupado/i)).toBeNull();
  });

  it('una hora que cruza con otra cita del cliente no cuenta como libre', async () => {
    horarios[LUIS.id] = [{ iniciaEn: HORA, cruzaConTuCita: true }, { iniciaEn: A_LAS_1130 }];
    horarios[MARIO.id] = [{ iniciaEn: HORA, cruzaConTuCita: true }];
    await abrirBarberos();

    expect(await within(opcion(LUIS)).findByText('10:00 no disponible · 11:30 sí')).toBeTruthy();
    expect(await within(opcion(MARIO)).findByText('Sin horas ese día')).toBeTruthy();
  });

  it('mientras carga reserva el renglón, y la fila se puede tocar', async () => {
    horarios[LUIS.id] = new Promise<Horarios>(() => undefined);
    const elegir = await abrirBarberos();

    expect(
      within(opcion(LUIS)).getByTestId('renglon-esqueleto', { includeHiddenElements: true }),
    ).toBeTruthy();
    await fireEvent.press(opcion(LUIS));
    expect(elegir).toHaveBeenCalledWith(LUIS);
  });

  it('si falla, la fila queda sin esa línea y se puede tocar', async () => {
    horarios[LUIS.id] = new Error('sin red');
    const elegir = await abrirBarberos();

    await waitFor(() =>
      expect(
        within(opcion(LUIS)).queryByTestId('renglon-esqueleto', { includeHiddenElements: true }),
      ).toBeNull(),
    );
    expect(within(opcion(LUIS)).queryByText(/Libre|disponible|Sin horas/)).toBeNull();
    await fireEvent.press(opcion(LUIS));
    expect(elegir).toHaveBeenCalledWith(LUIS);
  });

  it('sin conexión la vista no deja esqueletos ni se puede tocar', async () => {
    onlineManager.setOnline(false);
    await renderConConsultas(
      <VistaCambiarBarbero
        cita={CITA}
        actual={{ nombreVisible: 'Carlos', urlFoto: null }}
        barberos={[LUIS]}
        validandoId={null}
        deshabilitado
        alElegir={jest.fn()}
      />,
    );

    expect(screen.queryByTestId('renglon-esqueleto', { includeHiddenElements: true })).toBeNull();
    expect(opcion(LUIS)).toBeDisabled();
    expect(mockPedir).not.toHaveBeenCalled();
  });

  it('tocar mientras aún se lee no se queda esperando si falla la red', async () => {
    // El cliente de la app, con su reintento y su pausa sin red.
    const cliente = crearClienteDeLaApp();
    const consulta = consultaOtroBarbero(CITA, LUIS.id);
    mockPedir.mockImplementationOnce(() => new Promise(() => undefined));
    const apertura = cliente
      .fetchQuery({
        queryKey: [...claveBarberia('barberia-1'), 'disponibilidad', 'horarios', consulta],
        queryFn: () => obtenerDisponibilidad('barberia-1', consulta),
      })
      .catch(() => undefined);
    mockPedir.mockImplementationOnce(async () => {
      onlineManager.setOnline(false);
      throw new Error('sin red');
    });

    await expect(
      validarHoraDisponible(cliente, 'barberia-1', consulta, HORA, { releer: true }),
    ).resolves.toBe('error');

    await apertura;
    expect(mockPedir).toHaveBeenCalledTimes(2);
    cliente.clear();
  });

  it('al tocar, esa fila espera, las demás no responden y el doble toque no repite', async () => {
    let terminar!: () => void;
    const elegir = jest.fn<Promise<void>, [BarberoBarberia]>(
      () => new Promise<void>((resolver) => (terminar = resolver)),
    );
    await abrirBarberos(elegir);

    await fireEvent.press(opcion(LUIS));
    await fireEvent.press(opcion(LUIS));
    await fireEvent.press(opcion(MARIO));

    expect(elegir).toHaveBeenCalledTimes(1);
    expect(within(opcion(LUIS)).getByTestId('comprobando-barbero')).toBeTruthy();
    expect(within(opcion(MARIO)).queryByTestId('comprobando-barbero')).toBeNull();
    expect(opcion(MARIO)).toBeDisabled();

    await act(async () => terminar());
    expect(screen.queryByTestId('comprobando-barbero')).toBeNull();
  });
});
