// D-108, T10.109: la agenda en lista. Hora y duración visibles, alto igual en citas cortas y largas,
// próxima y en curso, estados y marca como palabras, huecos con y sin acción, bloqueos, línea de ahora,
// abre y cierra, accesibilidad y la fila ancla del desplazamiento.
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { AccionCita } from '@/agenda/acciones-cita';
import { AgendaLista } from '@/agenda/agenda-lista';
import type { Bloqueo, CitaAgenda, EstadoCita, MarcaCliente } from '@/api/contrato';
import { colores, ForzarModo, type ModoTema } from '@/tema';

const ZONA = 'America/Guayaquil';
const FECHA = '2026-11-30';
const JORNADA = { inicio: '09:00', fin: '17:00' };

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => true,
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function iso(hora: string): string {
  const [h = 0, m = 0] = hora.split(':').map(Number);
  return new Date(Date.UTC(2026, 10, 30, h + 5, m)).toISOString();
}
const hora = (texto: string) => {
  const [h = 0, m = 0] = texto.split(':').map(Number);
  return h * 60 + m;
};
function cita(
  n: number,
  inicio: string,
  fin: string,
  estado: EstadoCita = 'CONFIRMADA',
  cambios: Partial<CitaAgenda> = {},
): CitaAgenda {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    estado,
    iniciaEn: iso(inicio),
    terminaEn: iso(fin),
    pendienteDeCierre: false,
    cliente: { nombre: `Cliente${n} Pérez`, telefono: null },
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Degradado' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Andrés' },
    ...cambios,
  };
}
const BLOQUEO: Bloqueo = {
  id: '00000000-0000-4000-8000-0000000000c1',
  barberoId: null,
  iniciaEn: iso('13:00'),
  terminaEn: iso('14:00'),
  motivo: 'Almuerzo',
  estado: 'APROBADO',
};

interface Opciones {
  citas?: CitaAgenda[];
  bloqueos?: Bloqueo[];
  libres?: { inicio: number; fin: number }[];
  ahora?: string | null;
  destacada?: { id: string; enCurso: boolean } | null;
  jornada?: typeof JORNADA | null;
  minutoAncla?: number | null;
  alUbicarAncla?: (posicion: number) => void;
  alPresionarLibre?: ((tramo: { inicio: number; fin: number }) => void) | null;
  alPresionarCita?: (cita: CitaAgenda) => void;
  alAccionarCita?: (cita: CitaAgenda, accion: AccionCita) => void;
  pasadoAbiertoInicial?: boolean;
  modo?: ModoTema;
}

async function montar({
  citas = [],
  bloqueos = [],
  libres = [],
  ahora = null,
  destacada = null,
  jornada = JORNADA,
  alPresionarLibre = jest.fn(),
  // Casi todas las pruebas miran las filas, así que el grupo «Antes» empieza abierto.
  pasadoAbiertoInicial = true,
  modo = 'claro',
  ...resto
}: Opciones = {}) {
  return render(
    <ForzarModo modo={modo}>
      <GestureHandlerRootView>
        <AgendaLista
          fecha={FECHA}
          zona={ZONA}
          citas={citas}
          bloqueos={bloqueos}
          libres={libres}
          destacada={destacada}
          ahora={ahora ? new Date(iso(ahora)) : null}
          jornada={jornada}
          alPresionarLibre={alPresionarLibre ?? undefined}
          pasadoAbiertoInicial={pasadoAbiertoInicial}
          {...resto}
        />
      </GestureHandlerRootView>
    </ForzarModo>,
  );
}

function ordenDeFilas(): string[] {
  return screen.getAllByTestId(/^fila-/).map((fila) => String(fila.props.testID));
}

describe('D-108: filas de cita', () => {
  it('muestra la hora de inicio y la duración de cada cita, sin eje de horas', async () => {
    await montar({
      citas: [cita(1, '16:45', '17:15'), cita(2, '09:00', '11:00'), cita(3, '12:00', '13:30')],
    });
    expect(screen.getByTestId(`hora-cita-${cita(1, '16:45', '17:15').id}`)).toHaveTextContent(
      '16:45',
    );
    expect(screen.getByTestId(`duracion-cita-${cita(1, '16:45', '17:15').id}`)).toHaveTextContent(
      '30 min',
    );
    expect(screen.getByTestId(`duracion-cita-${cita(2, '09:00', '11:00').id}`)).toHaveTextContent(
      '2 h',
    );
    expect(screen.getByTestId(`duracion-cita-${cita(3, '12:00', '13:30').id}`)).toHaveTextContent(
      '1 h 30 min',
    );
    expect(screen.queryByTestId('hora-16:00')).toBeNull();
    expect(screen.queryByTestId('linea-tiempo')).toBeNull();
  });

  it('todas las citas tienen el mismo alto mínimo (64 dp), dure 30 o 120 minutos, y ninguna altura fija', async () => {
    const corta = cita(1, '09:00', '09:30');
    const larga = cita(2, '10:00', '12:00');
    await montar({ citas: [corta, larga] });
    const estiloDe = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`cita-${id}`).props.style) as {
        minHeight?: number;
        height?: number;
      };
    expect(estiloDe(corta.id).minHeight).toBe(64);
    expect(estiloDe(larga.id).minHeight).toBe(64);
    expect(estiloDe(corta.id).height).toBeUndefined();
    expect(estiloDe(larga.id).height).toBeUndefined();
  });

  it('el servicio y la marca del cliente van en una sola línea «servicio · Nuevo», sin píldora', async () => {
    const nueva = cita(1, '09:00', '09:45', 'CONFIRMADA', { marcaCliente: 'PRIMERA_VISITA' });
    const otra = cita(2, '10:00', '10:45');
    await montar({ citas: [nueva, otra] });
    expect(screen.getByTestId(`servicio-cita-${nueva.id}`)).toHaveTextContent('Degradado · Nuevo');
    expect(screen.getByTestId(`servicio-cita-${otra.id}`)).toHaveTextContent(/^Degradado$/);
    expect(screen.queryByTestId(`marca-cliente-primera_visita`)).toBeNull();
  });

  it.each<[MarcaCliente, string]>([
    ['AUSENCIAS', 'Ausencias'],
    ['PRIMERA_VISITA', 'Nuevo'],
    ['VOLVIO', 'Volvió'],
    ['FRECUENTE', 'Frecuente'],
  ])('la marca %s se ve como la palabra «%s» y es la única de la cita', async (marca, palabra) => {
    const una = cita(1, '09:00', '09:45', 'CONFIRMADA', { marcaCliente: marca });
    await montar({ citas: [una] });
    expect(screen.getByTestId(`servicio-cita-${una.id}`)).toHaveTextContent(
      `Degradado · ${palabra}`,
    );
    expect(screen.getAllByTestId(`marca-cita-${una.id}`)).toHaveLength(1);
  });

  it('CONFIRMADA no lleva palabra de estado; COMPLETADA, AUSENTE y PENDIENTE sí, y no hay punto', async () => {
    const citas = [
      cita(1, '09:00', '09:45', 'CONFIRMADA'),
      cita(2, '10:00', '10:45', 'COMPLETADA'),
      cita(3, '11:00', '11:45', 'AUSENTE'),
      cita(4, '12:00', '12:45', 'PENDIENTE'),
    ];
    await montar({ citas });
    const [confirmada, completada, ausente, pendiente] = citas as [
      CitaAgenda,
      CitaAgenda,
      CitaAgenda,
      CitaAgenda,
    ];
    expect(screen.queryByTestId(`estado-cita-${confirmada.id}`)).toBeNull();
    expect(screen.getByTestId(`estado-cita-${completada.id}`)).toHaveTextContent('Completada');
    expect(screen.getByTestId(`estado-cita-${ausente.id}`)).toHaveTextContent('Ausente');
    expect(screen.getByTestId(`estado-cita-${pendiente.id}`)).toHaveTextContent('Pendiente');
    expect(screen.queryByTestId(`punto-estado-${confirmada.id}`)).toBeNull();
  });

  it('la cita en curso y la próxima llevan barra roja y su palabra; las demás, ninguna', async () => {
    const enCurso = cita(1, '10:00', '10:45');
    const otra = cita(2, '11:00', '11:45');
    await montar({
      citas: [enCurso, otra],
      ahora: '10:20',
      destacada: { id: enCurso.id, enCurso: true },
    });
    const tarjeta = StyleSheet.flatten(
      screen.getByTestId(`cita-destacada-${enCurso.id}`).props.style,
    ) as { borderLeftColor?: string; borderLeftWidth?: number };
    expect(tarjeta.borderLeftWidth).toBe(4);
    expect(tarjeta.borderLeftColor).toBe(colores.claro.colorPrimario);
    expect(screen.getByTestId(`etiqueta-destacada-${enCurso.id}`)).toHaveTextContent('En curso');
    expect(
      (
        StyleSheet.flatten(screen.getByTestId(`etiqueta-destacada-${enCurso.id}`).props.style) as {
          color?: string;
        }
      ).color,
    ).toBe(colores.claro.colorTinta);
    expect(screen.queryByTestId(`etiqueta-destacada-${otra.id}`)).toBeNull();
    const plana = StyleSheet.flatten(screen.getByTestId(`cita-${otra.id}`).props.style) as {
      borderLeftWidth?: number;
    };
    expect(plana.borderLeftWidth).toBeUndefined();
  });

  it('«Próxima» cuando la cita destacada aún no empieza', async () => {
    const proxima = cita(1, '11:00', '11:45');
    await montar({
      citas: [proxima],
      ahora: '10:20',
      destacada: { id: proxima.id, enCurso: false },
    });
    expect(screen.getByTestId(`etiqueta-destacada-${proxima.id}`)).toHaveTextContent('Próxima');
  });

  it('cada cita es un solo elemento con una etiqueta completa', async () => {
    const proxima = cita(1, '16:45', '17:15', 'CONFIRMADA', {
      cliente: { nombre: 'Elias', telefono: null },
      servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Buzz cut limpio' },
      marcaCliente: 'PRIMERA_VISITA',
    });
    await montar({
      citas: [proxima],
      ahora: '16:00',
      destacada: { id: proxima.id, enCurso: false },
    });
    const elemento = screen.getByTestId(`cita-destacada-${proxima.id}`);
    expect(elemento.props.accessibilityLabel).toBe(
      '16:45, 30 minutos, Elias, Buzz cut limpio, cliente nuevo, próxima',
    );
    expect(elemento.props.accessible).toBe(true);
  });

  it('la etiqueta incluye el estado y la duración en horas', async () => {
    const hecha = cita(1, '09:00', '10:30', 'COMPLETADA');
    await montar({ citas: [hecha] });
    expect(screen.getByTestId(`cita-${hecha.id}`).props.accessibilityLabel).toBe(
      '09:00, 1 hora 30 minutos, Cliente1 P., Degradado, completada',
    );
  });

  it('tocar abre el detalle y las acciones de accesibilidad completan o marcan ausente', async () => {
    const alPresionarCita = jest.fn();
    const alAccionarCita = jest.fn();
    const pasada = cita(1, '09:00', '09:45');
    await montar({ citas: [pasada], ahora: '12:00', alPresionarCita, alAccionarCita });
    await fireEvent.press(screen.getByTestId(`cita-${pasada.id}`));
    expect(alPresionarCita).toHaveBeenCalledWith(pasada);
    const tarjeta = screen.getByTestId(`cita-${pasada.id}`);
    expect(tarjeta.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
      'completar',
      'ausente',
    ]);
    await fireEvent(tarjeta, 'accessibilityAction', { nativeEvent: { actionName: 'ausente' } });
    expect(alAccionarCita).toHaveBeenCalledWith(pasada, 'ausente');
  });

  it('una cita futura no se puede completar ni marcar ausente', async () => {
    const futura = cita(1, '15:00', '15:45');
    await montar({ citas: [futura], ahora: '10:00', alAccionarCita: jest.fn() });
    expect(screen.getByTestId(`cita-${futura.id}`).props.accessibilityActions).toBeUndefined();
  });
});

describe('D-108, T10.110: grupo «Antes» en el día de hoy', () => {
  const hecha = cita(1, '09:00', '09:45', 'COMPLETADA');
  const otra = cita(2, '10:00', '10:30', 'COMPLETADA');
  const enCurso = cita(3, '12:00', '12:45');

  it('cerrado por defecto: una fila con el rango y la cantidad, sin las citas pasadas', async () => {
    await montar({
      citas: [hecha, otra, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: false,
    });
    const grupo = screen.getByTestId('grupo-pasado');
    expect(grupo).toHaveTextContent('Antes · 09:00 – 12:10 · 2 citas');
    expect(grupo.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByTestId(`cita-${hecha.id}`)).toBeNull();
    expect(screen.queryByTestId(`cita-${otra.id}`)).toBeNull();
    expect(screen.getByTestId(`cita-destacada-${enCurso.id}`)).toBeTruthy();
    expect(ordenDeFilas()).toEqual(['fila-ahora', `fila-cita-${enCurso.id}`]);
  });

  it('se abre y se cierra con un toque, en su sitio y antes de la línea de ahora', async () => {
    await montar({
      citas: [hecha, otra, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: false,
    });
    await fireEvent.press(screen.getByTestId('grupo-pasado'));
    expect(screen.getByTestId('grupo-pasado').props.accessibilityState).toMatchObject({
      expanded: true,
    });
    expect(ordenDeFilas()).toEqual([
      `fila-cita-${hecha.id}`,
      `fila-cita-${otra.id}`,
      'fila-ahora',
      `fila-cita-${enCurso.id}`,
    ]);
    await fireEvent.press(screen.getByTestId('grupo-pasado'));
    expect(screen.queryByTestId(`cita-${hecha.id}`)).toBeNull();
  });

  it('las CONFIRMADAS terminadas no entran en el grupo: quedan visibles con «Sin cerrar»', async () => {
    const sinCerrar = cita(9, '11:00', '11:45');
    await montar({
      citas: [hecha, sinCerrar, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: false,
    });
    expect(screen.getByTestId('grupo-pasado')).toHaveTextContent('Antes · 09:00 – 12:10 · 1 cita');
    expect(screen.queryByTestId(`cita-${hecha.id}`)).toBeNull();
    expect(screen.getByTestId(`sin-cerrar-${sinCerrar.id}`)).toHaveTextContent('Sin cerrar');
    expect(ordenDeFilas()).toEqual([
      `fila-cita-${sinCerrar.id}`,
      'fila-ahora',
      `fila-cita-${enCurso.id}`,
    ]);
  });

  it('el ancla en la línea de ahora retrocede hasta la primera sin cerrar', async () => {
    const alUbicarAncla = jest.fn();
    const uno = cita(9, '10:00', '10:45');
    const dos = cita(10, '11:00', '11:45');
    await montar({
      citas: [uno, dos, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: false,
      minutoAncla: hora('12:00'),
      alUbicarAncla,
    });
    await fireEvent(screen.getByTestId(`fila-cita-${uno.id}`), 'layout', {
      nativeEvent: { layout: { y: 40, x: 0, width: 300, height: 64 } },
    });
    expect(alUbicarAncla).toHaveBeenCalledWith(40);
  });

  it('una sola cita dice «1 cita»', async () => {
    await montar({ citas: [hecha], ahora: '12:10', pasadoAbiertoInicial: false });
    expect(screen.getByTestId('grupo-pasado')).toHaveTextContent('Antes · 09:00 – 12:10 · 1 cita');
  });

  it('sin pasado no hay grupo', async () => {
    await montar({ citas: [enCurso], ahora: '09:30' });
    expect(screen.queryByTestId('grupo-pasado')).toBeNull();
  });

  it('otra fecha nunca lo tiene: todo se ve sin agrupar', async () => {
    await montar({ citas: [hecha], pasadoAbiertoInicial: false });
    expect(screen.queryByTestId('grupo-pasado')).toBeNull();
    expect(screen.getByTestId(`cita-${hecha.id}`)).toBeTruthy();
  });

  it('si la fila ancla queda dentro del grupo cerrado, lo abre una sola vez', async () => {
    const alUbicarAncla = jest.fn();
    const vista = await montar({
      citas: [hecha, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: false,
      minutoAncla: hora('09:00'),
      alUbicarAncla,
    });
    expect(screen.getByTestId(`cita-${hecha.id}`)).toBeTruthy();
    await fireEvent(screen.getByTestId(`fila-cita-${hecha.id}`), 'layout', {
      nativeEvent: { layout: { y: 52, x: 0, width: 300, height: 64 } },
    });
    expect(alUbicarAncla).toHaveBeenCalledWith(52);
    // El barbero lo cierra y no se vuelve a abrir solo, ni al refrescar con la misma ancla.
    await fireEvent.press(screen.getByTestId('grupo-pasado'));
    expect(screen.queryByTestId(`cita-${hecha.id}`)).toBeNull();
    // Mismo árbol que `montar`, para que el componente conserve su estado.
    const conAncla = (minuto: number) => (
      <ForzarModo modo="claro">
        <GestureHandlerRootView>
          <AgendaLista
            fecha={FECHA}
            zona={ZONA}
            citas={[hecha, enCurso]}
            bloqueos={[]}
            libres={[]}
            destacada={{ id: enCurso.id, enCurso: true }}
            ahora={new Date(iso('12:10'))}
            jornada={JORNADA}
            minutoAncla={minuto}
            alUbicarAncla={alUbicarAncla}
          />
        </GestureHandlerRootView>
      </ForzarModo>
    );
    // El ancla se va a otra fila y vuelve a la cita pasada: el grupo sigue como lo dejó el barbero.
    await vista.rerender(conAncla(hora('12:00')));
    await vista.rerender(conAncla(hora('09:00')));
    expect(screen.queryByTestId(`cita-${hecha.id}`)).toBeNull();
  });

  it('un padre que guarda la posición en su estado no provoca un bucle de avisos', async () => {
    const avisos: number[] = [];
    function Padre() {
      const [, fijar] = useState<{ y: number }>();
      // Estable, como el `ubicarAncla` de Hoy.
      const ubicar = useCallback((y: number) => {
        avisos.push(y);
        fijar({ y });
      }, []);
      return (
        <AgendaLista
          fecha={FECHA}
          zona={ZONA}
          citas={[cita(7, '12:00', '12:45'), cita(8, '09:00', '09:45', 'COMPLETADA')]}
          bloqueos={[]}
          libres={[]}
          destacada={null}
          ahora={new Date(iso('12:10'))}
          jornada={JORNADA}
          minutoAncla={hora('12:00')}
          // Cada aviso guarda un objeto nuevo en el estado del padre, como hace Hoy.
          alUbicarAncla={ubicar}
        />
      );
    }
    await render(<Padre />);
    await fireEvent(screen.getByTestId('fila-ahora'), 'layout', {
      nativeEvent: { layout: { y: 70, x: 0, width: 300, height: 16 } },
    });
    expect(avisos.length).toBeLessThanOrEqual(3);
  });

  it('si el ancla pasa a una fila que ya estaba pintada, avisa su posición medida', async () => {
    const alUbicarAncla = jest.fn();
    const primera = cita(5, '10:00', '10:45');
    const segunda = cita(6, '11:00', '11:45');
    const props = {
      fecha: FECHA,
      zona: ZONA,
      citas: [primera, segunda],
      bloqueos: [],
      libres: [],
      destacada: null,
      ahora: null,
      jornada: JORNADA,
      alUbicarAncla,
    };
    const vista = await render(<AgendaLista {...props} minutoAncla={hora('10:00')} />);
    await fireEvent(screen.getByTestId(`fila-cita-${segunda.id}`), 'layout', {
      nativeEvent: { layout: { y: 180, x: 0, width: 300, height: 64 } },
    });
    expect(alUbicarAncla).not.toHaveBeenCalledWith(180);
    // La segunda cita pasa a ser el ancla sin moverse: no hay un nuevo layout, pero ya estaba medida.
    await vista.rerender(<AgendaLista {...props} minutoAncla={hora('11:00')} />);
    expect(alUbicarAncla).toHaveBeenCalledWith(180);
  });
});

describe('D-108: huecos libres', () => {
  it('«Libre · HH:MM – HH:MM» abre la acción con el mismo tramo', async () => {
    const alPresionarLibre = jest.fn();
    await montar({ libres: [{ inicio: hora('11:00'), fin: hora('12:30') }], alPresionarLibre });
    expect(screen.getByTestId('libre-11:00')).toHaveTextContent('Libre · 11:00 – 12:30');
    expect(screen.getByTestId('libre-11:00').props.accessibilityLabel).toBe(
      'Libre de 11:00 a 12:30',
    );
    await fireEvent.press(screen.getByTestId('libre-11:00'));
    expect(alPresionarLibre).toHaveBeenCalledWith({ inicio: hora('11:00'), fin: hora('12:30') });
  });

  it('«Libre hasta las HH:MM» cuando el hueco ya está corriendo', async () => {
    await montar({
      ahora: '10:03',
      libres: [{ inicio: hora('10:15'), fin: hora('13:00') }],
    });
    expect(screen.getByTestId('libre-10:15')).toHaveTextContent('Libre hasta las 13:00');
  });

  it('los huecos pasados no se muestran', async () => {
    await montar({
      ahora: '12:00',
      libres: [
        { inicio: hora('09:00'), fin: hora('10:00') },
        { inicio: hora('13:00'), fin: hora('14:00') },
      ],
    });
    expect(screen.queryByTestId('libre-09:00')).toBeNull();
    expect(screen.getByTestId('libre-13:00')).toBeTruthy();
  });

  it('toda fila libre sale de `libres`: sin huecos no hay filas libres', async () => {
    await montar({ citas: [cita(1, '09:00', '09:45')], libres: [] });
    expect(screen.queryAllByTestId(/^libre-/)).toHaveLength(0);
  });

  it('con acción se ve con «+» y borde punteado y se anuncia como botón', async () => {
    await montar({ libres: [{ inicio: hora('11:00'), fin: hora('12:00') }] });
    const fila = screen.getByTestId('libre-11:00');
    expect(fila.props.accessibilityRole).toBe('button');
    expect(fila.props.accessibilityHint).toBe('Registra una cita o bloquea este horario');
    expect((StyleSheet.flatten(fila.props.style) as { borderStyle?: string }).borderStyle).toBe(
      'dashed',
    );
  });

  it('sin acción (sin conexión) se ve distinta, no hace nada y su etiqueta lo dice', async () => {
    const alPresionarLibre = jest.fn();
    await montar({
      libres: [{ inicio: hora('11:00'), fin: hora('12:00') }],
      alPresionarLibre: null,
    });
    const fila = screen.getByTestId('libre-11:00');
    expect(fila.props.accessibilityRole).toBeUndefined();
    expect(fila.props.accessibilityState).toMatchObject({ disabled: true });
    expect(fila.props.accessibilityLabel).toContain('Sin conexión');
    expect(fila.props.accessibilityLabel).toContain('no se puede registrar ni bloquear');
    expect((StyleSheet.flatten(fila.props.style) as { borderStyle?: string }).borderStyle).toBe(
      'dotted',
    );
    await fireEvent.press(fila);
    expect(alPresionarLibre).not.toHaveBeenCalled();
  });
});

describe('D-108: bloqueos, línea de ahora, abre y cierra', () => {
  it('el bloqueo es una fila gris con candado, rango y motivo', async () => {
    await montar({ bloqueos: [BLOQUEO] });
    const fila = screen.getByTestId(`bloqueo-${BLOQUEO.id}`);
    expect(fila.props.accessibilityLabel).toBe('De 13:00 a 14:00, Bloqueado · Almuerzo');
    expect(within(fila).getByText('13:00 – 14:00')).toBeTruthy();
    expect(within(fila).getByText('Bloqueado · Almuerzo')).toBeTruthy();
  });

  it('la línea de ahora va antes de la cita en curso y solo existe hoy', async () => {
    const hecha = cita(1, '09:00', '09:45', 'COMPLETADA');
    const enCurso = cita(2, '10:00', '10:45');
    const vista = await montar({
      citas: [hecha, enCurso],
      ahora: '10:20',
      destacada: { id: enCurso.id, enCurso: true },
    });
    expect(screen.getByTestId('linea-ahora').props.accessibilityLabel).toBe('Ahora, 10:20');
    expect(ordenDeFilas()).toEqual([
      `fila-cita-${hecha.id}`,
      'fila-ahora',
      `fila-cita-${enCurso.id}`,
    ]);

    await vista.rerender(
      <AgendaLista
        fecha={FECHA}
        zona={ZONA}
        citas={[hecha, enCurso]}
        bloqueos={[]}
        libres={[]}
        destacada={null}
        ahora={null}
        jornada={JORNADA}
      />,
    );
    expect(screen.queryByTestId('linea-ahora')).toBeNull();
  });

  it('antes de abrir muestra «Abre a las 09:00» y no hay «Cierre»', async () => {
    await montar({ citas: [cita(1, '09:00', '09:45')], ahora: '08:10' });
    expect(screen.getByTestId('fila-abre')).toHaveTextContent('Abre a las 09:00');
    expect(screen.queryByTestId('fila-cierre')).toBeNull();
  });

  it('después del cierre muestra «Cierre · 17:00» y no hay «Abre»', async () => {
    await montar({ citas: [cita(1, '09:00', '09:45', 'COMPLETADA')], ahora: '17:40' });
    expect(screen.getByTestId('fila-cierre')).toHaveTextContent('Cierre · 17:00');
    expect(screen.queryByTestId('fila-abre')).toBeNull();
  });

  it('otra fecha lleva las dos filas de marco y sin cuadrícula vacía', async () => {
    await montar({ citas: [cita(1, '11:00', '11:45')] });
    expect(ordenDeFilas()[0]).toBe('fila-abre');
    expect(ordenDeFilas().at(-1)).toBe('fila-cierre');
    expect(screen.getByText('Abre a las 09:00')).toBeTruthy();
    expect(screen.getByText('Cierre · 17:00')).toBeTruthy();
    expect(screen.queryByTestId('hora-10:00')).toBeNull();
  });
});

describe('D-108: fila ancla del desplazamiento', () => {
  it('avisa la posición medida de la cita que empieza en el minuto del ancla', async () => {
    const alUbicarAncla = jest.fn();
    const uno = cita(1, '09:00', '09:45');
    const dos = cita(2, '11:00', '11:45');
    await montar({ citas: [uno, dos], minutoAncla: hora('11:00'), alUbicarAncla });
    expect(alUbicarAncla).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId(`fila-cita-${dos.id}`), 'layout', {
      nativeEvent: { layout: { y: 250, x: 0, width: 300, height: 64 } },
    });
    expect(alUbicarAncla).toHaveBeenCalledWith(250);
  });

  it('si la línea de ahora queda justo encima de la cita ancla, ancla en la línea', async () => {
    const alUbicarAncla = jest.fn();
    const enCurso = cita(2, '10:00', '10:45');
    await montar({
      citas: [cita(1, '09:00', '09:45', 'COMPLETADA'), enCurso],
      ahora: '10:20',
      destacada: { id: enCurso.id, enCurso: true },
      minutoAncla: hora('10:00'),
      alUbicarAncla,
    });
    await fireEvent(screen.getByTestId('fila-ahora'), 'layout', {
      nativeEvent: { layout: { y: 72, x: 0, width: 300, height: 16 } },
    });
    expect(alUbicarAncla).toHaveBeenCalledWith(72);
  });

  it('sin cita en ese minuto, ancla en la línea de ahora', async () => {
    const alUbicarAncla = jest.fn();
    await montar({
      citas: [cita(1, '09:00', '09:45', 'COMPLETADA')],
      ahora: '12:00',
      minutoAncla: hora('12:00'),
      alUbicarAncla,
    });
    await fireEvent(screen.getByTestId('fila-ahora'), 'layout', {
      nativeEvent: { layout: { y: 90, x: 0, width: 300, height: 16 } },
    });
    expect(alUbicarAncla).toHaveBeenCalledWith(90);
  });
});

// D-108: la lista usa solo tokens del tema y cada estado se dice con una palabra, no solo con el color.
function luminancia(hex: string): number {
  const canal = (inicio: number) => {
    const valor = parseInt(hex.slice(inicio, inicio + 2), 16) / 255;
    return valor <= 0.03928 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
}
function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

describe.each<ModoTema>(['claro', 'oscuro'])('D-108: colores de la lista en tema %s', (modo) => {
  const paleta = colores[modo];
  const hecha = cita(1, '09:00', '09:45', 'COMPLETADA');
  const ausente = cita(2, '10:00', '10:45', 'AUSENTE');
  const pendiente = cita(3, '11:00', '11:45', 'PENDIENTE');
  const colorDe = (testID: string) =>
    (StyleSheet.flatten(screen.getByTestId(testID).props.style) as { color?: string }).color;

  it('cada estado usa su token, con una palabra, y todos leen bien sobre la superficie (4,5:1)', async () => {
    await montar({ citas: [hecha, ausente, pendiente], modo });
    expect(colorDe(`estado-cita-${hecha.id}`)).toBe(paleta.colorExito);
    expect(colorDe(`estado-cita-${pendiente.id}`)).toBe(paleta.colorAviso);
    expect(colorDe(`estado-cita-${ausente.id}`)).toBe(paleta.colorTextoSecundario);
    for (const token of [
      paleta.colorExito,
      paleta.colorAviso,
      paleta.colorTextoSecundario,
      paleta.colorTinta,
    ]) {
      expect(contraste(token, paleta.colorSuperficie)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('la barra roja de la cita destacada y la línea de ahora son los únicos rojos', async () => {
    const enCurso = cita(4, '12:00', '12:45');
    await montar({
      citas: [hecha, enCurso],
      ahora: '12:10',
      destacada: { id: enCurso.id, enCurso: true },
      pasadoAbiertoInicial: true,
      modo,
    });
    const tarjeta = StyleSheet.flatten(
      screen.getByTestId(`cita-destacada-${enCurso.id}`).props.style,
    ) as { borderLeftColor?: string };
    expect(tarjeta.borderLeftColor).toBe(paleta.colorPrimario);
    const plana = StyleSheet.flatten(screen.getByTestId(`cita-${hecha.id}`).props.style) as {
      borderLeftColor?: string;
    };
    expect(plana.borderLeftColor).not.toBe(paleta.colorPrimario);
    expect(colorDe(`etiqueta-destacada-${enCurso.id}`)).toBe(paleta.colorTinta);
  });

  it('el hueco libre no usa rojo y lleva «+»', async () => {
    await montar({ libres: [{ inicio: hora('13:00'), fin: hora('14:00') }], modo });
    const borde = (
      StyleSheet.flatten(screen.getByTestId('libre-13:00').props.style) as {
        borderColor?: string;
      }
    ).borderColor;
    expect(borde).toBe(paleta.colorBorde);
    expect(screen.getByTestId('icono-mas', { includeHiddenElements: true })).toBeTruthy();
  });

  it('con fuente grande no hay altura fija: la fila solo fija un mínimo y la hora no crece sin límite', async () => {
    await montar({ citas: [hecha], modo });
    const tarjeta = StyleSheet.flatten(screen.getByTestId(`cita-${hecha.id}`).props.style) as {
      height?: number;
      minHeight?: number;
    };
    expect(tarjeta.height).toBeUndefined();
    expect(tarjeta.minHeight).toBe(64);
    expect(screen.getByTestId(`hora-cita-${hecha.id}`).props.maxFontSizeMultiplier).toBe(1.2);
    expect(screen.getByTestId(`servicio-cita-${hecha.id}`).props.numberOfLines).toBe(1);
  });
});

describe('D-26: movimiento reducido', () => {
  it('con «reducir movimiento» la lista muestra todas las filas a la vez', async () => {
    const citas = Array.from({ length: 12 }, (_, indice) =>
      cita(
        indice + 1,
        `${String(9 + (indice % 8)).padStart(2, '0')}:00`,
        `${String(9 + (indice % 8)).padStart(2, '0')}:30`,
      ),
    );
    await montar({ citas });
    expect(screen.getAllByTestId(/^fila-cita-/)).toHaveLength(12);
  });
});
