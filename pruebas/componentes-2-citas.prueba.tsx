// Componentes de la App 2.0 para Mis citas (T3.9; RES-07 a RES-10, D-26): FilaCita, la tarjeta de la
// próxima cita, el poste del estado vacío y los tonos de EtiquetaEstado.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { withSpring } from 'react-native-reanimated';

import type { CitaResumida, EstadoCita } from '@/api/contrato';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { fechaCita, FilaCita, tonoEstadoCita } from '@/componentes/fila-cita';
import { PosteBarbero } from '@/componentes/poste-barbero';
import { diasHastaCita, TarjetaProximaCita } from '@/componentes/tarjeta-proxima-cita';
import { colores, ForzarModo, movimiento, radios, tipografia } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { capaVisual } from './utilidades';

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

let mockReducir = false;
jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...real,
    useReducedMotion: () => mockReducir,
    withSpring: jest.fn(real.withSpring),
  };
});

const claro = colores.claro;

function estiloPlano(elemento: Parameters<typeof capaVisual>[0]) {
  const aplanar = (estilo: unknown): Record<string, unknown> =>
    Array.isArray(estilo)
      ? Object.assign({}, ...estilo.map(aplanar))
      : estilo && typeof estilo === 'object'
        ? (estilo as Record<string, unknown>)
        : {};
  return aplanar(capaVisual(elemento).props.style);
}

function cita(estado: EstadoCita, iniciaEn = '2026-12-12T21:00:00Z'): CitaResumida {
  const inicio = new Date(iniciaEn);
  return {
    id: '00000000-0000-4000-8000-000000000001',
    estado,
    iniciaEn: inicio.toISOString(),
    terminaEn: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    duracionReserva: 30,
    precioReserva: '12.00',
    anticipoVenceEn: null,
    barberia: {
      id: 'b1',
      nombre: 'La Esquina del Corte',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
    },
    servicio: { id: 's1', nombre: 'Corte y barba' },
    barbero: { id: 'p1', nombreVisible: 'Luis', urlFoto: null },
    puedeCancelar: estado === 'CONFIRMADA',
    tieneResena: false,
    puedeResenar: false,
  };
}

beforeEach(() => jest.clearAllMocks());

describe('App 2.0: tokens de Mis citas', () => {
  it('la fecha en bloque usa letra de 10 px y la fila, radio 18', () => {
    expect(tipografia.bloqueFecha).toMatchObject({ fontSize: 10, textTransform: 'uppercase' });
    expect(radios.radioCita).toBe(18);
  });
});

describe('App 2.0: EtiquetaEstado (8:96)', () => {
  it('el tono error pinta la pastilla de rojo (cita cancelada)', async () => {
    await render(<EtiquetaEstado texto="Cancelada" tono="error" />);

    expect(screen.getByText('Cancelada')).toHaveStyle({ color: claro.colorError });
  });

  it('sigue llevando el punto por defecto y la de la App 2.0 va sin él', async () => {
    const { toJSON, rerender } = await render(<EtiquetaEstado texto="Abierta" tono="exito" />);
    const conPunto = JSON.stringify(toJSON());

    await rerender(<EtiquetaEstado texto="Abierta" tono="exito" conPunto={false} />);
    const sinPunto = JSON.stringify(toJSON());

    // Con punto hay dos View (pastilla y punto); sin él, solo la pastilla.
    expect(conPunto.match(/"type":"View"/g)).toHaveLength(2);
    expect(sinPunto.match(/"type":"View"/g)).toHaveLength(1);
  });

  it('cada estado de cita tiene su tono', () => {
    expect(tonoEstadoCita('CONFIRMADA')).toBe('exito');
    expect(tonoEstadoCita('CANCELADA')).toBe('error');
    expect(tonoEstadoCita('PENDIENTE')).toBe('aviso');
    expect(tonoEstadoCita('COMPLETADA')).toBe('neutro');
    expect(tonoEstadoCita('AUSENTE')).toBe('neutro');
  });
});

describe('App 2.0: FilaCita (71:532, RES-07, RES-08)', () => {
  it('muestra la fecha en bloque y se anuncia como un botón con un toque', async () => {
    const alPresionar = jest.fn();
    await render(<FilaCita cita={cita('CONFIRMADA')} conHora alPresionar={alPresionar} />);

    // 21:00 UTC es 16:00 en Guayaquil.
    expect(screen.getByText('Sáb')).toHaveStyle({ fontSize: 10 });
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('dic')).toHaveStyle({ color: claro.colorTextoSecundario });
    expect(screen.getByText('Corte y barba con Luis · 16:00')).toBeTruthy();
    expect(screen.getByText('Confirmada')).toHaveStyle({ color: claro.colorExito });

    const fila = screen.getByRole('button', { name: /^Confirmada, Sábado 12 dic · 16:00/ });
    await fireEvent.press(fila);
    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('en el historial va sin hora y la cancelada lleva la etiqueta roja', async () => {
    await render(<FilaCita cita={cita('CANCELADA')} alPresionar={jest.fn()} />);

    expect(screen.getByText('Corte y barba con Luis')).toBeTruthy();
    expect(screen.getByText('Cancelada')).toHaveStyle({ color: claro.colorError });
    expect(screen.queryByText('Reservar de nuevo')).toBeNull();
  });

  it('la completada ofrece "Reservar de nuevo" como un botón aparte', async () => {
    const alReservarDeNuevo = jest.fn();
    await render(
      <FilaCita
        cita={cita('COMPLETADA')}
        alPresionar={jest.fn()}
        alReservarDeNuevo={alReservarDeNuevo}
      />,
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Reservar de nuevo en La Esquina del Corte' }),
    );
    expect(alReservarDeNuevo).toHaveBeenCalledTimes(1);
    expect(haptica.toque).toHaveBeenCalledTimes(1);
  });

  it('fechaCita entrega la fecha local de Ecuador', () => {
    expect(fechaCita({ iniciaEn: '2026-12-01T15:30:00Z' })).toMatchObject({
      cuando: 'Martes 1 dic · 10:30',
      fecha: '2026-12-01',
      hora: '10:30',
    });
  });
});

describe('App 2.0: TarjetaProximaCita (71:518, RES-07)', () => {
  const AHORA = new Date('2026-11-29T15:00:00.000Z');

  it.each(['claro', 'oscuro'] as const)('sigue el tema %s e indica cuánto falta', async (modo) => {
    const proxima = cita('CONFIRMADA', '2026-12-01T15:30:00Z');
    await render(
      <ForzarModo modo={modo}>
        <TarjetaProximaCita cita={proxima} alVer={jest.fn()} ahora={AHORA} />
      </ForzarModo>,
    );

    const paleta = colores[modo];
    expect(estiloPlano(screen.getByTestId(`cita-destacada-${proxima.id}`))).toMatchObject({
      backgroundColor: paleta.colorSuperficie,
    });
    expect(screen.getByText('En 2 días')).toBeTruthy();
    expect(screen.getByText('Martes 1 dic · 10:30')).toHaveStyle({ color: paleta.colorTinta });
    expect(screen.getByText('Confirmada')).toHaveStyle({ color: paleta.colorExito });
    expect(estiloPlano(screen.getByTestId('portada-vacia'))).toMatchObject({
      backgroundColor: paleta.colorPrimario,
    });
    expect(screen.getByTestId('inicial-portada')).toHaveTextContent('L');
  });

  it('T10.63: toda la tarjeta abre el detalle y se anuncia como un botón con sus datos', async () => {
    const alVer = jest.fn();
    const proxima = cita('CONFIRMADA', '2026-12-01T15:30:00Z');
    await render(<TarjetaProximaCita cita={proxima} alVer={alVer} ahora={AHORA} />);

    const tarjeta = screen.getByRole('button', {
      name: /^Confirmada, Martes 1 dic · 10:30, .*En 2 días$/,
    });
    await fireEvent.press(tarjeta);
    await fireEvent.press(screen.getByTestId(`ver-cita-${proxima.id}`));

    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(alVer).toHaveBeenCalledTimes(2);
    expect(haptica.toque).toHaveBeenCalledTimes(2);
  });

  it('T10.63: al presionar se encoge con resorte, salvo con reducir movimiento (D-26)', async () => {
    const proxima = cita('CONFIRMADA', '2026-12-01T15:30:00Z');
    const vista = await render(
      <TarjetaProximaCita cita={proxima} alVer={jest.fn()} ahora={AHORA} />,
    );
    const tarjeta = () => screen.getByTestId(`cita-destacada-${proxima.id}`);

    await fireEvent(tarjeta(), 'pressIn');
    expect(withSpring).toHaveBeenLastCalledWith(
      movimiento.escalaPresionado,
      movimiento.resorteSuave,
    );

    mockReducir = true;
    jest.mocked(withSpring).mockClear();
    await vista.rerender(<TarjetaProximaCita cita={proxima} alVer={jest.fn()} ahora={AHORA} />);
    await fireEvent(tarjeta(), 'pressIn');
    await fireEvent(tarjeta(), 'pressOut');
    expect(withSpring).not.toHaveBeenCalled();
    mockReducir = false;
  });

  it.each(['claro', 'oscuro'] as const)(
    'T10.63: en modo %s la foto lleva solo un remate bajo y el estado va en el cuerpo',
    async (modo) => {
      const proxima = cita('PENDIENTE', '2026-12-01T15:30:00Z');
      await render(
        <ForzarModo modo={modo}>
          <TarjetaProximaCita cita={proxima} alVer={jest.fn()} ahora={AHORA} />
        </ForzarModo>,
      );
      const paleta = colores[modo];

      expect(estiloPlano(screen.getByTestId(`cita-destacada-${proxima.id}`))).toMatchObject({
        backgroundColor: paleta.colorSuperficie,
        borderColor: paleta.colorBorde,
      });
      expect(
        estiloPlano(screen.getByTestId('remate-cita', { includeHiddenElements: true })),
      ).toMatchObject({ height: 18 });
      expect(estiloPlano(screen.getByTestId('cuerpo-cita')).marginTop).toBeUndefined();
      // D-120: sin texto «Ver cita» ni fila de 48; solo la flecha y el relleno inferior igual al lateral.
      expect(screen.queryByText('Ver cita')).toBeNull();
      expect(screen.getByTestId(`ver-cita-${proxima.id}`)).toBeTruthy();
      const cuerpo = estiloPlano(screen.getByTestId('cuerpo-cita'));
      expect(cuerpo).toMatchObject({ padding: 16, alignItems: 'center', flexDirection: 'row' });
      expect(cuerpo.paddingBottom).toBeUndefined();
    },
  );

  it('con portada la muestra en lugar de la vacía', async () => {
    await render(
      <TarjetaProximaCita
        cita={cita('CONFIRMADA')}
        alVer={jest.fn()}
        urlPortada="https://ejemplo.test/portada.jpg"
      />,
    );

    expect(screen.getByTestId('portada-cita')).toBeTruthy();
    expect(screen.queryByTestId('portada-vacia')).toBeNull();
  });

  it('E4B.H app: usa la portada real de la barbería de la cita (urlPortada)', async () => {
    const conPortada = cita('CONFIRMADA');
    conPortada.barberia.urlPortada = 'https://ejemplo.test/barberia.jpg';
    await render(<TarjetaProximaCita cita={conPortada} alVer={jest.fn()} />);

    expect(screen.getByTestId('portada-cita')).toBeTruthy();
    expect(screen.queryByTestId('portada-vacia')).toBeNull();
  });

  it('E4B.H app: la insignia cuenta días de calendario en la zona de la barbería, no 24 h', async () => {
    // 00:30 del 2 dic en Tokio (UTC+9) = 15:30Z del 1 dic. Ahora: 19:00 del 1 dic en Tokio.
    const tokio = cita('CONFIRMADA', '2026-12-01T15:30:00Z');
    tokio.barberia.zonaHoraria = 'Asia/Tokyo';
    const ahora = new Date('2026-12-01T10:00:00Z');
    await render(<TarjetaProximaCita cita={tokio} alVer={jest.fn()} ahora={ahora} />);

    // Faltan 5 h 30 min y es otro día de calendario: "Mañana". En la zona del teléfono (Ecuador,
    // 1 dic 10:30 y 05:00) sería "Hoy".
    expect(screen.getByText('Mañana')).toBeTruthy();
    expect(screen.getByText('Miércoles 2 dic · 00:30')).toBeTruthy();
    expect(diasHastaCita('2026-12-01', 'America/Guayaquil', ahora)).toBe(0);
  });

  it('E4B.H app: 00:30 locales de mañana es "Mañana" aunque en UTC sea el mismo día', async () => {
    const proxima = cita('CONFIRMADA', '2026-12-01T05:30:00Z');
    const ahora = new Date('2026-12-01T03:00:00Z');
    await render(<TarjetaProximaCita cita={proxima} alVer={jest.fn()} ahora={ahora} />);

    expect(screen.getByText('Mañana')).toBeTruthy();
  });

  it('cuenta los días locales: hoy, mañana y después', () => {
    expect(diasHastaCita('2026-11-29', undefined, AHORA)).toBe(0);
    expect(diasHastaCita('2026-11-30', undefined, AHORA)).toBe(1);
    expect(diasHastaCita('2026-12-01', undefined, AHORA)).toBe(2);
  });
});

describe('App 2.0: PosteBarbero (71:665)', () => {
  it('es decorativo: el lector de pantalla lo salta', async () => {
    await render(<PosteBarbero />);

    expect(screen.queryByTestId('poste-barbero')).toBeNull();
    const poste = screen.getByTestId('poste-barbero', { includeHiddenElements: true });
    expect(poste.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
