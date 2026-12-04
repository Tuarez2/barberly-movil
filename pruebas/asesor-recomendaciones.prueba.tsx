// T5.5: recomendaciones del asesor (59:139; IA-04, IA-05, RES-13, HU-IA-02). El resultado llega en
// la caché (sin la foto, RN-27); "Reservar este corte" abre la reserva en el paso 2 con el servicio
// y la consulta, y sin resultado vuelve al asesor sin llamar a la API.
// T5.7: Pruébatelo (IA-10, D-36, RN-27, RN-IA-B) con la API simulada en cada estado.
import 'react-native-gesture-handler/jestSetup';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import {
  claveResultadoAsesor,
  type CodigoEstiloCorte,
  type DatosConsultaEstilo,
} from '@/api/asesor';
import { descartarFotoAsesor, fotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import { rutaPaso } from '@/reserva/estado-reserva';

import Recomendaciones from '../app/(cliente)/barberias/[id]/asesor/recomendaciones';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ id: 'b1' }),
  // Sin navegador real: el efecto corre al montar, como al recibir el foco.
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
// En Jest, Worklets usa su versión web, sin runtime de UI: Gesture Handler lo pide al cargarse.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));

const fetchSimulado = jest.fn();

function recomendacion(
  id: string,
  nombre: string,
  barberos: string[],
  etiquetasEstilo: CodigoEstiloCorte[] = ['texturizado'],
) {
  return {
    servicio: {
      id,
      nombre,
      descripcion: null,
      precio: '8.00',
      duracionMinutos: 30,
      etiquetasEstilo,
    },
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
  pruebateloDisponible: false,
};

async function renderConResultado(resultado: DatosConsultaEstilo = RESULTADO) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  await renderConConsultas(<Recomendaciones />, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  descartarFotoAsesor();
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

  it('IA-05: el resultado de otra barbería no se mezcla y muestra aviso con botón para volver (sin redirigir en silencio)', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b2'), { ...RESULTADO, consultaId: 'c-b2' });
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendaciones-sin-resultado')).toBeTruthy();
    expect(screen.getByText('No pudimos mostrar tus resultados, intenta de nuevo.')).toBeTruthy();
    expect(screen.getByTestId('boton-volver-asesor')).toBeTruthy();
    expect(screen.queryByText('Textured crop')).toBeNull();
    expect(mockEmpujar).not.toHaveBeenCalled();
    expect(mockReemplazar).not.toHaveBeenCalled();
    expect(fetchSimulado).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-volver-asesor'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('sin resultado en memoria (p. ej., al recargar) muestra el aviso y deja volver manualmente', async () => {
    await renderConConsultas(<Recomendaciones />);

    expect(await screen.findByTestId('recomendaciones-sin-resultado')).toBeTruthy();
    expect(screen.getByText('No pudimos mostrar tus resultados, intenta de nuevo.')).toBeTruthy();
    expect(mockReemplazar).not.toHaveBeenCalled();
    expect(fetchSimulado).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-volver-asesor'));
    expect(mockVolver).toHaveBeenCalledTimes(1);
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

const FOTO = 'data:image/jpeg;base64,Rk9UTw==';
const SIMULADA_BASE64 = 'U0lNVUxBREE=';
const CON_PRUEBATELO: DatosConsultaEstilo = { ...RESULTADO, pruebateloDisponible: true };

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

const exito = (pruebasRestantes: number) =>
  respuesta(200, {
    datos: {
      imagen: SIMULADA_BASE64,
      tipoMime: 'image/png',
      pruebasRestantes,
      renuevaEn: '2026-11-30T05:00:00.000Z',
    },
  });

const fallo = (codigo: string, status: number, detalles?: unknown) =>
  respuesta(status, { error: { codigo, mensaje: 'crudo', detalles } });

function llamadasPruebatelo() {
  return fetchSimulado.mock.calls.filter(([url]) =>
    String(url).endsWith('/asesor-estilo/pruebatelo'),
  );
}

async function renderPruebatelo(resultado: DatosConsultaEstilo = CON_PRUEBATELO) {
  guardarFotoAsesor('b1', FOTO);
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  const vista = await renderConConsultas(<Recomendaciones />, cliente);
  return { cliente, vista };
}

describe('T5.7: Pruébatelo en las recomendaciones (IA-10, D-36)', () => {
  it('D-36: con la bandera apagada no aparece el botón, aunque haya foto', async () => {
    await renderPruebatelo(RESULTADO);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo-s1')).toBeNull();
    expect(screen.queryByText('Pruébatelo')).toBeNull();
  });

  it('RN-27: sin la foto en memoria no aparece el botón ni se pide la foto', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo-s1')).toBeNull();
  });

  it('la foto de otra barbería no se usa', async () => {
    guardarFotoAsesor('b2', FOTO);
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo-s1')).toBeNull();
  });

  it('IA-10: genera con la foto en memoria y muestra el comparador y las pruebas restantes', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    let responder: (valor: Response) => void = () => undefined;
    fetchSimulado.mockImplementation(
      () => new Promise<Response>((resolver) => (responder = resolver)),
    );
    const { cliente } = await renderPruebatelo();

    expect(screen.getByTestId('boton-pruebatelo-s2')).toBeTruthy();
    expect(screen.getByTestId('boton-pruebatelo-s3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    // Generando: el aviso de espera y los demás botones bloqueados.
    expect(await screen.findByTestId('pruebatelo-generando-s1')).toBeTruthy();
    expect(screen.getByText('Generando tu simulación. Esto toma unos segundos.')).toBeTruthy();
    expect(screen.getByTestId('boton-pruebatelo-s2').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    const [[url, opciones]] = llamadasPruebatelo() as [[string, RequestInit]];
    expect(url).toBe('http://api.prueba/api/v1/asesor-estilo/pruebatelo');
    expect(opciones.method).toBe('POST');
    expect(opciones.body).toBeInstanceOf(FormData);
    expect(anexar).toHaveBeenCalledWith(
      'imagen',
      expect.objectContaining({
        name: 'rostro.jpg',
        type: 'image/jpeg',
        bytes: expect.any(Function),
      }),
    );
    expect(anexar).toHaveBeenCalledWith('estilo', 'texturizado');
    anexar.mockRestore();

    await act(async () => responder(exito(1)));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(screen.getByTestId('deslizador-s1-antes').props.source).toEqual({ uri: FOTO });
    expect(screen.getByTestId('deslizador-s1-despues').props.source).toEqual({
      uri: `data:image/png;base64,${SIMULADA_BASE64}`,
    });
    expect(screen.getByTestId('deslizador-s1-aviso')).toBeTruthy();
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent('Te queda 1 prueba hoy');
    expect(screen.getByTestId('boton-pruebatelo-s2')).toBeTruthy();
    // RN-IA-B: ni la foto ni la imagen simulada quedan en la caché de consultas ni de mutaciones.
    const enCache = JSON.stringify([
      cliente
        .getQueryCache()
        .getAll()
        .map((consulta) => consulta.state.data),
      cliente
        .getMutationCache()
        .getAll()
        .map((mutacion) => [mutacion.state.data, mutacion.state.variables]),
    ]);
    expect(enCache).not.toContain(SIMULADA_BASE64);
    expect(enCache).not.toContain(FOTO);
  });

  it('con 0 pruebas restantes muestra cuándo se renuevan y oculta los demás botones', async () => {
    fetchSimulado.mockResolvedValueOnce(exito(0));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebas-restantes')).toHaveTextContent(
      'Usaste tus pruebas de hoy. Se renuevan a las 00:00.',
    );
    expect(screen.queryByTestId('boton-pruebatelo-s2')).toBeNull();
  });

  it('LIMITE_IA_ALCANZADO: avisa con la hora de renovación y no deja reintentar', async () => {
    fetchSimulado.mockResolvedValueOnce(
      fallo('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2026-11-30T05:00:00.000Z' }),
    );
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-limite-s1')).toBeTruthy();
    expect(screen.getByText('Usaste tus pruebas de hoy. Se renuevan a las 00:00.')).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar-pruebatelo-s1')).toBeNull();
    expect(screen.queryByTestId('boton-pruebatelo-s2')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('404 (bandera apagada en el servidor): no disponible, sin reintentar ni más botones', async () => {
    fetchSimulado.mockResolvedValueOnce(fallo('NO_ENCONTRADO', 404));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-apagado-s1')).toBeTruthy();
    expect(
      screen.getByText('Pruébatelo no está disponible ahora. No se descontó tu prueba.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar-pruebatelo-s1')).toBeNull();
    expect(screen.queryByTestId('boton-pruebatelo-s2')).toBeNull();
  });

  it('IA_NO_DISPONIBLE: no disponible con reintento, sin volver a pedir la foto', async () => {
    fetchSimulado
      .mockResolvedValueOnce(fallo('IA_NO_DISPONIBLE', 503))
      .mockResolvedValueOnce(exito(1));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));
    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-reintentar-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(2);
  });

  it('error de red: muestra el texto de sin conexión y deja reintentar', async () => {
    fetchSimulado.mockRejectedValueOnce(new TypeError('Network request failed'));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-error-s1')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.getByTestId('boton-reintentar-pruebatelo-s1')).toBeTruthy();
  });

  it('DATOS_INVALIDOS: pide volver a tomar la foto y no deja reintentar', async () => {
    fetchSimulado.mockResolvedValueOnce(fallo('DATOS_INVALIDOS', 400));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-fotoInvalida-s1')).toBeTruthy();
    expect(
      screen.getByText('No pudimos usar esta foto. Vuelve a tomar la foto en el asesor.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar-pruebatelo-s1')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('CONSENTIMIENTO_IA_REQUERIDO: pide el consentimiento y no deja reintentar', async () => {
    fetchSimulado.mockResolvedValueOnce(fallo('CONSENTIMIENTO_IA_REQUERIDO', 403));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));

    expect(await screen.findByTestId('pruebatelo-consentimiento-s1')).toBeTruthy();
    expect(
      screen.getByText('Para usar el asesor, primero acepta que una IA analice tu foto.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-reintentar-pruebatelo-s1')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('D-50: si un servicio no tiene etiquetasEstilo, oculta el botón Pruébatelo para ese servicio', async () => {
    const sinEtiquetas: DatosConsultaEstilo = {
      ...CON_PRUEBATELO,
      recomendaciones: [
        recomendacion('s1', 'Corte sin etiquetas', ['Luis'], []),
        recomendacion('s2', 'Degradado', ['Luis'], ['fade-bajo', 'fade']),
      ],
    };
    await renderPruebatelo(sinEtiquetas);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo-s1')).toBeNull();
    expect(screen.getByTestId('boton-pruebatelo-s2')).toBeTruthy();
  });

  it('RN-27: al salir de la pantalla se descarta la foto en memoria', async () => {
    const { vista } = await renderPruebatelo();
    expect(fotoAsesor('b1')).toBe(FOTO);

    await vista.unmount();

    expect(fotoAsesor('b1')).toBeNull();
  });

  it('RN-27, RN-IA-B: reservar descarta la foto y las imágenes simuladas', async () => {
    fetchSimulado.mockResolvedValueOnce(exito(1));
    await renderPruebatelo();
    await fireEvent.press(screen.getByTestId('boton-pruebatelo-s1'));
    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

    expect(mockEmpujar).toHaveBeenCalled();
    expect(fotoAsesor('b1')).toBeNull();
    await waitFor(() => expect(screen.queryByTestId('pruebatelo-resultado-s1')).toBeNull());
    expect(screen.queryByTestId('boton-pruebatelo-s1')).toBeNull();
  });
});
