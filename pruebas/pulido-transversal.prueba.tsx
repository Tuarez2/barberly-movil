import { fireEvent, screen, within } from '@testing-library/react-native';

import DetalleBarberia from '../app/(cliente)/barberias/[id]/index';
import { BotonFavorita } from '../src/componentes/boton-favorita';
import { Segmentado } from '../src/componentes/segmentado';
import { espacios } from '../src/tema';
import { formatearTelefono } from '../src/utilidades/telefono';
import { renderConConsultas } from './utilidades';

const ID_BARBERIA = '00000000-0000-4000-8000-000000000001';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: () => true,
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 44, bottom: 20, left: 0, right: 0 }),
  };
});

describe('formatearTelefono (E4B.P, T8.58)', () => {
  it('formatea fijos y celulares de Ecuador a formato local', () => {
    expect(formatearTelefono('+59342510101')).toBe('04 251 0101');
    expect(formatearTelefono('+593981000101')).toBe('098 100 0101');
    expect(formatearTelefono('0981000101')).toBe('098 100 0101');
    expect(formatearTelefono('042510101')).toBe('04 251 0101');
    expect(formatearTelefono('+593 98 100 0101')).toBe('098 100 0101');
  });

  it('devuelve tal cual números que no son de Ecuador y cadenas vacías', () => {
    expect(formatearTelefono('+15551234567')).toBe('+15551234567');
    expect(formatearTelefono('+34 612 345 678')).toBe('+34 612 345 678');
    expect(formatearTelefono('')).toBe('');
    expect(formatearTelefono(null)).toBe('');
    expect(formatearTelefono(undefined)).toBe('');
  });
});

describe('Segmentado (E4B.P, T8.58)', () => {
  it('muestra las opciones, refleja el estado activo y notifica al elegir otra opción', async () => {
    const alElegir = jest.fn();
    await renderConConsultas(
      <Segmentado
        opciones={[
          { clave: 'rango', etiqueta: 'Rango de horas' },
          { clave: 'dia', etiqueta: 'Día completo' },
        ]}
        activa="rango"
        alElegir={alElegir}
        testID="segmentado-prueba"
      />,
    );

    expect(screen.getByTestId('pestana-rango').props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByTestId('pestana-dia').props.accessibilityState).toEqual({
      selected: false,
    });

    await fireEvent.press(screen.getByTestId('pestana-rango'));
    expect(alElegir).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(alElegir).toHaveBeenCalledWith('dia');
  });

  it('D-113: una opción deshabilitada no dispara alElegir y anuncia disabled', async () => {
    const alElegir = jest.fn();
    await renderConConsultas(
      <Segmentado
        opciones={[
          { clave: 'rango', etiqueta: 'Por horas' },
          { clave: 'dia', etiqueta: 'Día completo', deshabilitada: true },
        ]}
        activa="rango"
        alElegir={alElegir}
        testID="segmentado-deshabilitado"
      />,
    );

    expect(screen.getByTestId('pestana-dia').props.accessibilityState).toEqual({
      selected: false,
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('pestana-dia'));
    expect(alElegir).not.toHaveBeenCalled();
  });
});

describe('BotonFavorita flotante (E4B.P, T8.58)', () => {
  it('respeta la zona segura superior cuando es flotante', async () => {
    await renderConConsultas(
      <BotonFavorita
        flotante
        esFavorita={false}
        alAlternar={jest.fn()}
        testID="favorita-flotante"
      />,
    );
    const estilo = screen.getByTestId('favorita-flotante').props.style;
    const estilosAplanados = Array.isArray(estilo) ? estilo.flat(Infinity) : [estilo];
    const tieneTopSeguro = estilosAplanados.some(
      (item) => item && typeof item === 'object' && item.top === 44 + espacios.espacio2,
    );
    expect(tieneTopSeguro).toBe(true);
  });
});

describe('Cabecera fija en Detalle de barbería (E4B.P, T8.58)', () => {
  const fetchOriginal = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = fetchOriginal;
  });

  it('muestra la cabecera compacta fija al desplazarse y oculta el teléfono del detalle', async () => {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      let cuerpo: unknown = { datos: [], meta: { total: 0 } };
      if (url.endsWith(`/barberias/${ID_BARBERIA}`)) {
        cuerpo = {
          datos: {
            id: ID_BARBERIA,
            nombre: 'Fades del Malecón',
            descripcion: 'Cortes clásicos y modernos.',
            direccion: 'Av. 9 de Octubre 412',
            telefono: '+59342510101',
            urlPortada: null,
            abierta: true,
            cierraA: '20:00',
            calificacionPromedio: '4.80',
            totalResenas: 12,
            esFavorita: false,
            precioDesde: '10.00',
            latitud: -2.19,
            longitud: -79.88,
            horarios: [],
            cierres: [],
            zonaHoraria: 'America/Guayaquil',
            reglas: {
              minutosMinCancelacion: 120,
              minutosMinAnticipacion: 60,
              diasMaxAnticipacion: 30,
              maxCitasActivas: 3,
            },
          },
        };
      } else if (url.endsWith(`/barberias/${ID_BARBERIA}/servicios`)) {
        cuerpo = {
          datos: [
            {
              id: '00000000-0000-4000-8000-000000000010',
              nombre: 'Corte clásico',
              descripcion: 'Tijera y máquina.',
              precio: '10.00',
              duracionMinutos: 30,
            },
          ],
          meta: { total: 1 },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => cuerpo,
      } as Response;
    }) as typeof fetch;

    await renderConConsultas(<DetalleBarberia />);
    const scroll = await screen.findByTestId('detalle-barberia');

    expect(screen.queryByTestId('cabecera-fija-barberia')).toBeNull();
    expect(screen.queryByText('04 251 0101')).toBeNull();

    await fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 320 },
        contentSize: { width: 360, height: 1200 },
        layoutMeasurement: { width: 360, height: 700 },
      },
    });

    const cabeceraFija = await screen.findByTestId('cabecera-fija-barberia');
    expect(cabeceraFija).toBeTruthy();
    expect(screen.getByTestId('boton-volver-fijo')).toBeTruthy();
    expect(screen.getByTestId('boton-favorita-fijo')).toBeTruthy();
    expect(within(cabeceraFija).getByText('Fades del Malecón')).toBeTruthy();
  });
});
