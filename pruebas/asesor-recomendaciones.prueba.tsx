// T5.5: recomendaciones del asesor (59:139; IA-04, IA-05, RES-13, HU-IA-02). El resultado llega en
// la caché (sin la foto, RN-27); "Reservar este corte" abre la reserva en el paso 2 con el servicio
// y la consulta, y sin resultado vuelve al asesor sin llamar a la API.
// T5.7: Pruébatelo (IA-10, D-36, RN-27, RN-IA-B) con la API simulada en cada estado.
import { File } from 'expo-file-system';
import { guardarRestantes, guardarSimulacion, simulacionesDe } from '@/asesor/simulaciones-asesor';
import 'react-native-gesture-handler/jestSetup';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';

import {
  claveResultadoAsesor,
  type CodigoEstiloCorte,
  type DatosConsultaEstilo,
} from '@/api/asesor';
import { descartarFotoAsesor, fotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import {
  olvidarSimulacionesAutomaticas,
  reclamarSimulacionAutomatica,
} from '@/asesor/simulacion-automatica';
import { rutaPaso } from '@/reserva/estado-reserva';
import { colores } from '@/tema';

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
let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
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
  pruebasRestantes: 4,
  renuevaEn: '2027-01-01T05:00:00.000Z',
  pruebateloDisponible: false,
};

async function renderConResultado(resultado: DatosConsultaEstilo = RESULTADO) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  await renderConConsultas(<Recomendaciones />, cliente);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReducir = false;
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url) => {
    if (String(url).endsWith('/barberias/b1')) {
      return respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Norte' } });
    }
    if (String(url).includes('/barberias/b1/barberos')) {
      return respuesta(200, { datos: [] });
    }
    return respuesta(404, {});
  });
  descartarFotoAsesor();
  olvidarSimulacionesAutomaticas();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

function responderPruebatelo(manejador: () => Promise<Response>) {
  fetchSimulado.mockImplementation(async (url) => {
    if (String(url).endsWith('/asesor-estilo/pruebatelo')) return manejador();
    if (String(url).endsWith('/barberias/b1')) {
      return respuesta(200, { datos: { id: 'b1', nombre: 'Barbería Norte' } });
    }
    if (String(url).includes('/barberias/b1/barberos')) {
      return respuesta(200, { datos: [] });
    }
    return respuesta(404, {});
  });
}

describe('T5.5, T5.13: recomendaciones del asesor (59:139)', () => {
  it('IA-04, T5.13 y T8.60: muestra rasgos sin borde, "Ver análisis" oculto, carrusel con puntos y botón con barbería', async () => {
    await renderConResultado();

    expect(await screen.findByText('Tu corte ideal')).toBeTruthy();
    expect(screen.getByTestId('chip-rasgo-rostro')).toHaveTextContent(/Ovalado/);
    expect(screen.getByTestId('chip-rasgo-cabello')).toHaveTextContent(/Ondulado/);
    expect(screen.getByTestId('chip-rasgo-largo')).toHaveTextContent(/Medio/);
    expect(screen.queryByTestId('rasgos-asesor')).toBeNull();
    expect(screen.queryByTestId('analisis-notas')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-ver-analisis'));
    expect(screen.getByTestId('analisis-notas')).toHaveTextContent('Remolino en la coronilla');

    expect(screen.getByTestId('etiqueta-mejor-opcion')).toHaveTextContent('Mejor opción');
    expect(screen.getByTestId('puntos-carrusel').props.accessibilityLabel).toBe('Estilo 1 de 3');
    expect(screen.queryByTestId('indicador-carrusel')).toBeNull();
    expect(screen.queryByTestId('carrusel-siguiente')).toBeNull();
    expect(screen.getByTestId('aviso-orientativo')).toBeTruthy();
    expect(screen.getByText('Motivo de Textured crop')).toBeTruthy();
    expect(screen.getAllByText('$8.00 · 30 min')).toHaveLength(3);
    expect(screen.getByText('Con Luis, Mario')).toBeTruthy();
    expect(screen.getByText('Quiff corto')).toBeTruthy();
    expect(screen.queryByText('Cuarto corte')).toBeNull();
    expect(await screen.findByText('Reservar Textured crop en Barbería Norte')).toBeTruthy();
  });

  it('T10.62: en claro, Tu corte ideal usa el tema y el latón va en su tono con contraste (D-100)', async () => {
    await renderConResultado();
    await screen.findByText('Tu corte ideal');

    expect(screen.getByTestId('asesor-recomendaciones')).toHaveStyle({
      backgroundColor: colores.claro.colorFondo,
    });
    expect(screen.getByTestId('etiqueta-mejor-opcion')).toHaveStyle({
      borderColor: colores.claro.colorAcentoTexto,
    });
  });

  it('IA-05, RES-13, T5.13: deslizar al segundo corte anuncia "Estilo 2 de 3", actualiza el botón y reserva con ese servicio', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      await renderConResultado();
      await screen.findByText('Reservar Textured crop en Barbería Norte');

      await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
      expect(screen.getByTestId('puntos-carrusel').props.accessibilityLabel).toBe('Estilo 2 de 3');
      expect(screen.queryByTestId('etiqueta-mejor-opcion')).toBeNull();
      expect(anunciar).toHaveBeenCalledWith('Estilo 2 de 3');
      expect(screen.getByTestId('boton-reservar-corte')).toHaveTextContent(
        'Reservar Mid fade en Barbería Norte',
      );

      await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

      expect(mockEmpujar).toHaveBeenCalledWith({
        pathname: '/(cliente)/barberias/[id]/reserva/barbero',
        params: {
          id: 'b1',
          servicioId: 's2',
          consultaEstiloId: 'c1',
          estilo: 'texturizado',
          sinPasoServicio: '1',
        },
      });
    } finally {
      anunciar.mockRestore();
    }
  });

  it('T5.13: respeta reducir movimiento al cambiar de página y actualiza al deslizar con el dedo', async () => {
    mockReducir = true;
    const desplazar = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => undefined);
    try {
      await renderConResultado();
      await screen.findByText('Reservar Textured crop en Barbería Norte');

      await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
      expect(desplazar).toHaveBeenCalledWith(expect.objectContaining({ animated: false }));

      // Simula deslizar con el dedo hasta la tercera página.
      const carrusel = screen.getByTestId('carrusel-estilos');
      await fireEvent(carrusel, 'momentumScrollEnd', {
        nativeEvent: { contentOffset: { x: 1500, y: 0 } },
      });
      expect(screen.getByTestId('puntos-carrusel').props.accessibilityLabel).toBe('Estilo 3 de 3');
      expect(screen.getByTestId('boton-reservar-corte')).toHaveTextContent(
        'Reservar Quiff corto en Barbería Norte',
      );
    } finally {
      desplazar.mockRestore();
    }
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
      renuevaEn: '2027-01-01T05:00:00.000Z',
    },
  });

const fallo = (codigo: string, status: number, detalles?: unknown) =>
  respuesta(status, { error: { codigo, mensaje: 'crudo', detalles } });

function llamadasPruebatelo() {
  return fetchSimulado.mock.calls.filter(([url]) =>
    String(url).endsWith('/asesor-estilo/pruebatelo'),
  );
}

// Por defecto, la simulación automática de 'c1' ya se pidió: se prueba el Pruébatelo manual.
async function renderPruebatelo(
  resultado: DatosConsultaEstilo = CON_PRUEBATELO,
  { automatica = false }: { automatica?: boolean } = {},
) {
  if (!automatica) reclamarSimulacionAutomatica(resultado.consultaId);
  guardarFotoAsesor('b1', FOTO);
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  const vista = await renderConConsultas(<Recomendaciones />, cliente);
  return { cliente, vista };
}

describe('T5.7, T5.13: Pruébatelo en las recomendaciones (IA-10, D-36)', () => {
  it('D-36: con la bandera apagada no aparece el botón, aunque haya foto', async () => {
    await renderPruebatelo(RESULTADO);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    expect(screen.queryByText('Pruébatelo')).toBeNull();
  });

  it('RN-27: sin la foto en memoria no aparece el botón ni se pide la foto', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
  });

  it('la foto de otra barbería no se usa', async () => {
    guardarFotoAsesor('b2', FOTO);
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
  });

  it('IA-10, T5.13: un solo botón genera con la foto en memoria y muestra el comparador y las pruebas restantes', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    const { cliente } = await renderPruebatelo();

    expect(screen.getAllByTestId('boton-pruebatelo')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    // Generando: aviso corto de 1 línea sobre el botón en estado cargando.
    expect(await screen.findByTestId('pruebatelo-generando-s1')).toBeTruthy();
    expect(screen.getByText('Generando tu simulación…')).toBeTruthy();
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
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent('Te queda 1 prueba este mes');
    // Al pasar al siguiente corte todavía queda 1 prueba y aparece el botón para ese corte.
    await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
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

  it('con 0 pruebas restantes muestra cuándo se renuevan y oculta el botón en los demás cortes', async () => {
    responderPruebatelo(async () => exito(0));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebas-restantes')).toHaveTextContent(
      'Esta fue tu última prueba del mes. Se renuevan el 1 de enero.',
    );
    await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
  });

  it('LIMITE_IA_ALCANZADO: avisa con la hora de renovación y oculta el botón', async () => {
    responderPruebatelo(async () =>
      fallo('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }),
    );
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-limite-s1')).toBeTruthy();
    expect(
      screen.getByText('Usaste tus pruebas de este mes. Se renuevan el 1 de enero.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('404 (bandera apagada en el servidor): no disponible, oculta el botón en todos los cortes', async () => {
    responderPruebatelo(async () => fallo('NO_ENCONTRADO', 404));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-apagado-s1')).toBeTruthy();
    expect(
      screen.getByText('La simulación no está disponible ahora. No se descontó tu prueba.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
  });

  it('IA_NO_DISPONIBLE: aviso corto sobre el mismo botón Pruébatelo (sin botón Reintentar aparte) y reintenta al tocarlo', async () => {
    let intento = 0;
    responderPruebatelo(async () => {
      intento += 1;
      return intento === 1 ? fallo('IA_NO_DISPONIBLE', 503) : exito(1);
    });
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));
    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(screen.queryByText('Reintentar')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(2);
  });

  it('error de red: muestra aviso corto de sin conexión sobre el mismo botón Pruébatelo', async () => {
    responderPruebatelo(async () => {
      throw new TypeError('Network request failed');
    });
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-error-s1')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.queryByText('Reintentar')).toBeNull();
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
  });

  it('DATOS_INVALIDOS: pide volver a tomar la foto y oculta el botón', async () => {
    responderPruebatelo(async () => fallo('DATOS_INVALIDOS', 400));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-fotoInvalida-s1')).toBeTruthy();
    expect(
      screen.getByText('No pudimos usar esta foto. Vuelve a tomar la foto en el asesor.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('CONSENTIMIENTO_IA_REQUERIDO: pide el consentimiento y oculta el botón', async () => {
    responderPruebatelo(async () => fallo('CONSENTIMIENTO_IA_REQUERIDO', 403));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));

    expect(await screen.findByTestId('pruebatelo-consentimiento-s1')).toBeTruthy();
    expect(
      screen.getByText('Para usar el asesor, primero acepta que una IA analice tu foto.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('D-50: si el servicio visible no tiene etiquetasEstilo oculta el botón y lo muestra al pasar a uno que sí tiene', async () => {
    const sinEtiquetas: DatosConsultaEstilo = {
      ...CON_PRUEBATELO,
      recomendaciones: [
        recomendacion('s1', 'Corte sin etiquetas', ['Luis'], []),
        recomendacion('s2', 'Degradado', ['Luis'], ['fade-bajo', 'fade']),
      ],
    };
    await renderPruebatelo(sinEtiquetas);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
  });

  it('RN-27: al salir de la pantalla se descarta la foto en memoria', async () => {
    const { vista } = await renderPruebatelo();
    expect(fotoAsesor('b1')).toBe(FOTO);

    await vista.unmount();

    expect(fotoAsesor('b1')).toBeNull();
  });

  it('T10.81: reservar conserva la foto y la simulación (se puede volver); salir del asesor las descarta (RN-27)', async () => {
    responderPruebatelo(async () => exito(1));
    await renderPruebatelo();
    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));
    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

    expect(mockEmpujar).toHaveBeenCalled();
    expect(fotoAsesor('b1')).not.toBeNull();
    expect(screen.getByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    // El botón de guardar en la galería sigue visible bajo la imagen.
    expect(screen.getByTestId('boton-guardar-galeria')).toBeTruthy();

    await screen.unmount();

    expect(fotoAsesor('b1')).toBeNull();
    expect(simulacionesDe('c1')).toEqual({});
  });
});

describe('T10.81: la simulación sobrevive al flujo del asesor (D-103, D-72, RN-27)', () => {
  it('al volver a la pantalla con la simulación en memoria la muestra sin pedir otra ni descontar', async () => {
    guardarSimulacion('c1', 's1', {
      dataUri: `data:image/png;base64,${SIMULADA_BASE64}`,
      base64: SIMULADA_BASE64,
      tipoMime: 'image/png',
    });
    guardarRestantes('c1', { clave: 's1', cantidad: 3, renuevaEn: null });
    responderPruebatelo(async () => exito(2));

    await renderPruebatelo();

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(screen.getByTestId('deslizador-s1-despues').props.source).toEqual({
      uri: `data:image/png;base64,${SIMULADA_BASE64}`,
    });
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent(/3/);
    // «Guardar en mi galería» está a la vista y no se pidió ninguna simulación nueva.
    expect(screen.getByTestId('boton-guardar-galeria')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(0);
  });

  it('la imagen no se guarda en disco: solo en el almacén en memoria', async () => {
    const escribir = jest.spyOn(File.prototype, 'write');
    const crear = jest.spyOn(File.prototype, 'create');
    responderPruebatelo(async () => exito(1));
    await renderPruebatelo();
    await fireEvent.press(screen.getByTestId('boton-pruebatelo'));
    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();

    expect(simulacionesDe('c1').s1?.base64).toBe(SIMULADA_BASE64);
    expect(escribir).not.toHaveBeenCalled();
    expect(crear).not.toHaveBeenCalled();
    escribir.mockRestore();
    crear.mockRestore();
  });

  it('una consulta nueva empieza sin las simulaciones de la anterior', () => {
    guardarSimulacion('c1', 's1', { dataUri: 'a', base64: 'a', tipoMime: 'image/png' });
    expect(simulacionesDe('c1').s1).toBeDefined();
    guardarSimulacion('c2', 's9', { dataUri: 'b', base64: 'b', tipoMime: 'image/png' });
    expect(simulacionesDe('c1')).toEqual({});
    expect(simulacionesDe('c2').s9).toBeDefined();
  });
});

describe('T10.69: simulación automática del primer corte (D-102, IA-10, RN-27)', () => {
  const AUTOMATICA = { automatica: true } as const;

  it('pide sola la simulación del primer corte con la foto en memoria, muestra el esqueleto y luego el antes/después, sin tocar nada', async () => {
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);

    const esqueleto = await screen.findByTestId('pruebatelo-esqueleto-s1');
    expect(esqueleto).toBeTruthy();
    expect(screen.getByTestId('pruebatelo-generando-s1')).toHaveTextContent(
      'Generando tu simulación…',
    );
    // Las tres tarjetas ya están: los cortes no esperan a la simulación (RNF-19).
    expect(screen.getByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.getByTestId('puntos-carrusel')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(1);

    await act(async () => responder(exito(3)));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(screen.queryByTestId('pruebatelo-esqueleto-s1')).toBeNull();
    expect(screen.getByTestId('deslizador-s1-despues').props.source).toEqual({
      uri: `data:image/png;base64,${SIMULADA_BASE64}`,
    });
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent(
      'Te quedan 3 pruebas este mes',
    );
    expect(llamadasPruebatelo()).toHaveLength(1);
    // «Ver opción 2 / 3» sigue bajo demanda: pasar al siguiente corte no pide nada.
    await fireEvent.press(screen.getByTestId('punto-carrusel-1'));
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(1);
  });

  it('una sola vez por análisis: no se repite al volver a la pantalla, al volver a mostrarla ni tras un fallo', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    responderPruebatelo(async () => fallo('IA_NO_DISPONIBLE', 503));
    const { cliente, vista } = await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);
    await waitFor(() => expect(llamadasPruebatelo()).toHaveLength(1));
    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(anexar).toHaveBeenCalledWith('estilo', 'texturizado');

    // Volver a mostrar la misma pantalla (el efecto de foco corre otra vez al montar).
    await vista.unmount();
    guardarFotoAsesor('b1', FOTO);
    responderPruebatelo(async () => exito(3));
    await renderConConsultas(<Recomendaciones />, cliente);
    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    await act(async () => undefined);

    expect(llamadasPruebatelo()).toHaveLength(1);
    expect(screen.queryByTestId('pruebatelo-esqueleto-s1')).toBeNull();
    // El reintento es manual, con el mismo botón.
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
    anexar.mockRestore();
  });

  it('otro análisis (otro consultaId) sí pide su propia simulación', async () => {
    responderPruebatelo(async () => exito(3));
    const { vista } = await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);
    await waitFor(() => expect(llamadasPruebatelo()).toHaveLength(1));
    await vista.unmount();

    await renderPruebatelo({ ...CON_PRUEBATELO, consultaId: 'c2' }, AUTOMATICA);
    await waitFor(() => expect(llamadasPruebatelo()).toHaveLength(2));
  });

  it('si el cliente sale antes de que termine, cancela la petición y descarta foto y resultado', async () => {
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    const { vista } = await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);
    await screen.findByTestId('pruebatelo-esqueleto-s1');
    const [[, opciones]] = llamadasPruebatelo() as [[string, RequestInit]];
    expect(opciones.signal?.aborted).toBe(false);

    await vista.unmount();

    expect(opciones.signal?.aborted).toBe(true);
    expect(fotoAsesor('b1')).toBeNull();
    // Una respuesta tardía no vuelve a escribir nada ni lanza errores.
    await act(async () => responder(exito(3)));
    expect(fotoAsesor('b1')).toBeNull();
  });

  it('IA_NO_DISPONIBLE (también por saldo agotado): aviso amable, sin esqueleto girando y con Pruébatelo manual', async () => {
    responderPruebatelo(async () => fallo('IA_NO_DISPONIBLE', 503));
    await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);

    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(
      screen.getByText('La simulación no está disponible ahora. No se descontó tu prueba.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('pruebatelo-esqueleto-s1')).toBeNull();
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
    expect(screen.getByTestId('boton-pruebatelo')).toBeTruthy();
    // Los cortes y la reserva no se bloquean.
    expect(screen.getByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar-corte')).toBeTruthy();
  });

  it('sin simulaciones restantes no pide nada y avisa cuándo se renuevan', async () => {
    responderPruebatelo(async () => exito(0));
    await renderPruebatelo({ ...CON_PRUEBATELO, pruebasRestantes: 0 }, AUTOMATICA);

    expect(await screen.findByTestId('pruebatelo-limite-s1')).toBeTruthy();
    expect(
      screen.getByText('Usaste tus pruebas de este mes. Se renuevan el 1 de enero.'),
    ).toBeTruthy();
    await act(async () => undefined);
    expect(llamadasPruebatelo()).toHaveLength(0);
    expect(screen.queryByTestId('boton-pruebatelo')).toBeNull();
    expect(screen.queryByTestId('pruebatelo-esqueleto-s1')).toBeNull();
  });

  it('con la bandera apagada no pide nada', async () => {
    responderPruebatelo(async () => exito(3));
    await renderPruebatelo({ ...CON_PRUEBATELO, pruebateloDisponible: false }, AUTOMATICA);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    await act(async () => undefined);
    expect(llamadasPruebatelo()).toHaveLength(0);
    expect(screen.queryByTestId('pruebatelo-esqueleto-s1')).toBeNull();
  });

  it('sin la foto en memoria no pide nada y no gasta la clave del análisis', async () => {
    responderPruebatelo(async () => exito(3));
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);
    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    await act(async () => undefined);
    expect(llamadasPruebatelo()).toHaveLength(0);

    // Con la foto de ese análisis, la simulación aún se puede pedir una vez.
    expect(reclamarSimulacionAutomatica('c1')).toBe(true);
  });

  it('RN-IA-B: ni la foto ni la imagen simulada quedan en la caché de consultas ni de mutaciones', async () => {
    responderPruebatelo(async () => exito(3));
    const { cliente } = await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);
    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();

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
});
