// T5.5: recomendaciones del asesor (59:139; IA-04, IA-05, RES-13, HU-IA-02). El resultado llega en
// la caché (sin la foto, RN-27); "Reservar este corte" abre la reserva en el paso 2 con el servicio
// y la consulta, y sin resultado vuelve al asesor sin llamar a la API.
import { fireEvent, screen } from '@testing-library/react-native';

import { claveResultadoAsesor, type DatosConsultaEstilo } from '@/api/asesor';
import { rutaPaso } from '@/reserva/estado-reserva';

import Recomendaciones from '../app/(cliente)/barberias/[id]/asesor/recomendaciones';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: jest.fn(),
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const fetchSimulado = jest.fn();

function recomendacion(id: string, nombre: string, barberos: string[]) {
  return {
    servicio: { id, nombre, descripcion: null, precio: '8.00', duracionMinutos: 30 },
    motivo: `Motivo de ${nombre}`,
    barberos: barberos.map((nombreVisible, indice) => ({
      id: `${id}-br${indice}`,
      nombreVisible,
      urlFoto: null,
    })),
  };
}

const RESULTADO: DatosConsultaEstilo = {
  consultaId: 'c1',
  rasgos: {
    formaRostro: 'Ovalado',
    tipoCabello: 'Ondulado',
    largoCabello: 'Medio',
    notas: 'Remolino en la coronilla',
  },
  sinCoincidencias: false,
  recomendaciones: [
    recomendacion('s1', 'Textured crop', ['Luis', 'Mario']),
    recomendacion('s2', 'Mid fade', ['Luis']),
    recomendacion('s3', 'Quiff corto', []),
    recomendacion('s4', 'Cuarto corte', ['Mario']),
  ],
  consultasRestantes: 4,
  renuevaEn: '2026-11-30T05:00:00.000Z',
};

async function renderConResultado(resultado: DatosConsultaEstilo = RESULTADO) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  await renderConConsultas(<Recomendaciones />, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T5.5: recomendaciones del asesor (59:139)', () => {
  it('IA-04: muestra los rasgos, hasta 3 cortes con motivo, precio, duración y barberos, y el aviso', async () => {
    await renderConResultado();

    expect(await screen.findByText('Tu corte ideal')).toBeTruthy();
    expect(screen.getByText('Rostro ovalado · pelo ondulado')).toBeTruthy();
    expect(screen.getByText('Medio')).toBeTruthy();
    expect(screen.getByText('Remolino en la coronilla')).toBeTruthy();
    expect(screen.getByTestId('aviso-orientativo')).toBeTruthy();
    expect(screen.getByText('Motivo de Textured crop')).toBeTruthy();
    expect(screen.getAllByText('$8.00 · 30 min')).toHaveLength(3);
    expect(screen.getByText('Con Luis, Mario')).toBeTruthy();
    expect(screen.getByText('Quiff corto')).toBeTruthy();
    expect(screen.queryByText('Cuarto corte')).toBeNull();
    expect(screen.getByTestId('recomendacion-s1').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('IA-05, RES-13: reservar abre el paso 2 con el servicio elegido y la consulta', async () => {
    await renderConResultado();

    await fireEvent.press(await screen.findByTestId('recomendacion-s2'));
    expect(screen.getByTestId('recomendacion-s2').props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/reserva/barbero',
      params: { id: 'b1', servicioId: 's2', consultaEstiloId: 'c1' },
    });
  });

  it('IA-05: el resultado de otra barbería no se mezcla: sin uno propio vuelve al asesor', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b2'), { ...RESULTADO, consultaId: 'c-b2' });
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendaciones-sin-resultado')).toBeTruthy();
    expect(screen.queryByText('Textured crop')).toBeNull();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/asesor',
      params: { id: 'b1' },
    });
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('sin resultado en memoria (p. ej., al recargar) vuelve al asesor', async () => {
    await renderConConsultas(<Recomendaciones />);

    expect(await screen.findByTestId('recomendaciones-sin-resultado')).toBeTruthy();
    expect(mockReemplazar).toHaveBeenCalledWith({
      pathname: '/(cliente)/barberias/[id]/asesor',
      params: { id: 'b1' },
    });
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('RES-13: la consulta del asesor solo viaja junto a su servicio', () => {
    const conServicio = rutaPaso('fecha-hora', {
      barberiaId: 'b1',
      servicioId: 's1',
      barberoId: null,
      consultaEstiloId: 'c1',
    });
    const sinServicio = rutaPaso('servicio', {
      barberiaId: 'b1',
      servicioId: null,
      barberoId: null,
      consultaEstiloId: 'c1',
    });

    expect(conServicio.params).toEqual({ id: 'b1', servicioId: 's1', consultaEstiloId: 'c1' });
    expect(sinServicio.params).toEqual({ id: 'b1' });
  });
});
