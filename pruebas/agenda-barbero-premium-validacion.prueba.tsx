// T10.140 (E4D.AE, D-113): validación de regresiones de componentes compartidos (DiaCalendario sin
// nota, Segmentado sin compacta, HojaConfirmar sin las propiedades nuevas), FondoBarraEstado en las
// cuatro pantallas del barbero y Reducir movimiento con useReducedMotion de react-native-reanimated.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ProgresoCitasDia } from '@/agenda/progreso-citas-dia';
import { claveBarberia } from '@/api/barberias';
import { claveHorarios } from '@/api/horarios';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { CifraAscendente } from '@/componentes/resumen-cifras';
import { Segmentado } from '@/componentes/segmentado';
import { colores } from '@/tema';

import Semana from '../app/(barbero)/agenda/(pestanas)/semana';
import BloquearHorario from '../app/(barbero)/agenda/bloquear';
import Disponibilidad from '../app/(barbero)/agenda/disponibilidad';
import EditarMiDia from '../app/(barbero)/agenda/disponibilidad/[dia]';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';

let mockReducir = false;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ dia: 'lunes' }),
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    perfil: { nombre: 'Mateo Zambrano', notificacionesNoLeidas: 0 },
    puedeEditarHorario: true,
    activa: {
      barberoId: '00000000-0000-4000-8000-0000000000a1',
      puedeEditarHorario: true,
      barberia: { id: '00000000-0000-4000-8000-0000000000b1' },
    },
  }),
}));

const fetchOriginal = global.fetch;

beforeEach(() => {
  mockReducir = false;
  global.fetch = jest.fn(async (entrada: unknown) => {
    const url = String(entrada);
    const cuerpo = url.endsWith(`/barberias/${BARBERIA_ID}`)
      ? { datos: { id: BARBERIA_ID, zonaHoraria: 'America/Guayaquil' } }
      : { datos: [] };
    return new Response(JSON.stringify(cuerpo), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = fetchOriginal;
});

describe('T10.140: regresiones de componentes compartidos', () => {
  it('DiaCalendario sin nota conserva los puntos de disponibilidad y no renderiza nota', async () => {
    await renderConConsultas(
      <DiaCalendario
        diaSemana="MIÉ"
        dia="23"
        disponible
        libres={5}
        seleccionado={false}
        variante="premium"
        etiqueta="Miércoles 23 de diciembre, disponible"
        alPresionar={jest.fn()}
        testID="dia-cliente"
      />,
    );

    expect(screen.getByTestId('dia-cliente')).toBeTruthy();
    expect(screen.getByTestId('dia-cliente-puntos')).toBeTruthy();
    expect(screen.getByTestId('dia-cliente-punto-0')).toBeTruthy();
    expect(screen.getByTestId('dia-cliente-punto-1')).toBeTruthy();
    expect(screen.queryByTestId('dia-cliente-nota')).toBeNull();
  });

  it('Segmentado sin compacta conserva la escala de texto por defecto y permite elegir opciones', async () => {
    const alElegir = jest.fn();
    await renderConConsultas(
      <Segmentado<'a' | 'b'>
        opciones={[
          { clave: 'a', etiqueta: 'Próximas' },
          { clave: 'b', etiqueta: 'Pasadas' },
        ]}
        activa="a"
        alElegir={alElegir}
        testID="segmentado-normal"
      />,
    );

    expect(screen.getByText('Próximas').props.maxFontSizeMultiplier).toBeUndefined();
    expect(screen.getByText('Pasadas').props.maxFontSizeMultiplier).toBeUndefined();
    await fireEvent.press(screen.getByTestId('pestana-b'));
    expect(alElegir).toHaveBeenCalledWith('b');
  });

  it('HojaConfirmar sin propiedades nuevas funciona igual y no muestra lista ni aviso de error', async () => {
    const alConfirmar = jest.fn();
    const alCerrar = jest.fn();
    await renderConConsultas(
      <HojaConfirmar
        visible
        titulo={['Marcar ', 'ausente.']}
        texto="Esta acción no se puede deshacer."
        etiquetaConfirmar="Marcar ausente"
        etiquetaCancelar="Volver"
        alConfirmar={alConfirmar}
        alCerrar={alCerrar}
        testID="hoja-basica"
      />,
    );

    expect(screen.queryByTestId('hoja-basica-lista')).toBeNull();
    expect(screen.queryByTestId('hoja-basica-error')).toBeNull();
    await fireEvent.press(screen.getByTestId('hoja-basica-confirmar'));
    await waitFor(() => expect(alConfirmar).toHaveBeenCalledTimes(1));
  });
});

describe('T10.140: FondoBarraEstado en las cuatro pantallas y Reducir movimiento', () => {
  it('monta FondoBarraEstado en Semana, Bloquear, Mi disponibilidad y Editar mi día', async () => {
    const conZona = () => {
      const cliente = crearClienteConsultas();
      cliente.setQueryData(claveBarberia(BARBERIA_ID), {
        id: BARBERIA_ID,
        zonaHoraria: 'America/Guayaquil',
      });
      return cliente;
    };

    const clienteSemana = conZona();
    const vistaSemana = await renderConConsultas(<Semana />, clienteSemana);
    expect(vistaSemana.getByTestId('fondo-barra-estado')).toBeTruthy();
    await vistaSemana.unmount();
    clienteSemana.clear();

    const clienteBloquear = conZona();
    const vistaBloquear = await renderConConsultas(<BloquearHorario />, clienteBloquear);
    expect(vistaBloquear.getByTestId('fondo-barra-estado')).toBeTruthy();
    await vistaBloquear.unmount();
    clienteBloquear.clear();

    const clienteDisp = conZona();
    const vistaDisp = await renderConConsultas(<Disponibilidad />, clienteDisp);
    expect(vistaDisp.getByTestId('fondo-barra-estado')).toBeTruthy();
    await vistaDisp.unmount();
    clienteDisp.clear();

    const clienteEditar = conZona();
    clienteEditar.setQueryData(claveHorarios(BARBERIA_ID), [
      {
        id: 'h-gen',
        barberoId: null,
        diaSemana: 1,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        id: 'h-bar',
        barberoId: BARBERO_ID,
        diaSemana: 1,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
    ]);
    const vistaEditar = await renderConConsultas(<EditarMiDia />, clienteEditar);
    expect(vistaEditar.getByTestId('fondo-barra-estado')).toBeTruthy();
    await vistaEditar.unmount();
    clienteEditar.clear();
  });

  it('con useReducedMotion activo, CifraAscendente y ProgresoCitasDia muestran el valor final inmediato', async () => {
    mockReducir = true;
    await renderConConsultas(
      <>
        <CifraAscendente valor="$150.00" color={colores.claro.colorTinta} animar />
        <ProgresoCitasDia hechas={12} total={27} animar />
      </>,
    );

    expect(screen.getByTestId('cifra-ascendente')).toHaveTextContent('$150.00');
    expect(screen.getByText('12/27')).toBeTruthy();
  });
});
