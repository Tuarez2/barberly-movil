// T5.5: recomendaciones del asesor (59:139; IA-04, IA-05, RES-13, HU-IA-02). El resultado llega en
// la caché (sin la foto, RN-27); "Reservar este corte" abre la reserva en el paso 2 con el servicio
// y la consulta, y sin resultado vuelve al asesor sin llamar a la API.
// T5.7: Pruébatelo (IA-10, D-36, RN-27, RN-IA-B) con la API simulada en cada estado.
import { File } from 'expo-file-system';
import {
  guardarRestantes,
  guardarSimulacion,
  noPreguntarPorSimulaciones,
  simulacionesDe,
} from '@/asesor/simulaciones-asesor';
import 'react-native-gesture-handler/jestSetup';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as MediaLibrary from 'expo-media-library';
import { AccessibilityInfo, BackHandler, ScrollView, StyleSheet } from 'react-native';

import {
  claveResultadoAsesor,
  type CodigoEstiloCorte,
  type DatosConsultaEstilo,
} from '@/api/asesor';
import { descartarFlujoAsesor } from '@/asesor/flujo-asesor';
import { descartarFotoAsesor, fotoAsesor, guardarFotoAsesor } from '@/asesor/foto-asesor';
import {
  olvidarSimulacionesAutomaticas,
  reclamarSimulacionAutomatica,
} from '@/asesor/simulacion-automatica';
import { rutaPaso } from '@/reserva/estado-reserva';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { colores } from '@/tema';

import Recomendaciones from '../app/(cliente)/barberias/[id]/asesor/recomendaciones';
import { usosDeLaton } from './usos-de-laton';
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
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(),
  Asset: { create: jest.fn(async () => ({})) },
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
    estilo: null as DatosConsultaEstilo['recomendaciones'][number]['estilo'],
    motivo: `Motivo de ${nombre}`,
    indicacionBarbero: null as string | null,
    semanasMantenimiento: null as number | null,
    minutosPeinado: null as number | null,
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
  descartarFlujoAsesor();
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
  it('D-128: etiquetas de rasgos, una sola opción abierta (la primera) y las demás compactas en su orden', async () => {
    await renderConResultado();

    expect(await screen.findByText('Tu corte ideal')).toBeTruthy();
    expect(screen.getByTestId('chip-rasgo-rostro')).toHaveTextContent('Rostro ovalado');
    expect(screen.getByTestId('chip-rasgo-cabello')).toHaveTextContent('Cabello ondulado');
    expect(screen.getByTestId('chip-rasgo-largo')).toHaveTextContent('Medio');
    expect(screen.queryByText('Ver análisis')).toBeNull();
    expect(screen.queryByText('Remolino en la coronilla')).toBeNull();
    expect(screen.queryByTestId('carrusel-estilos')).toBeNull();

    expect(screen.getAllByTestId(/^opcion-abierta-/)).toHaveLength(1);
    expect(screen.getByTestId('opcion-abierta-s1')).toBeTruthy();
    expect(screen.getAllByTestId('etiqueta-mejor-opcion')).toHaveLength(1);
    expect(screen.getByText('Otras opciones para ti')).toBeTruthy();
    expect(screen.getByText('Motivo de Textured crop')).toBeTruthy();
    expect(screen.getByText('Motivo de Mid fade').props.numberOfLines).toBe(2);
    // Precio, duración y barberos van en la opción abierta.
    expect(screen.getAllByText('$8 · 30 min')).toHaveLength(1);
    expect(screen.getByText('Con Luis, Mario')).toBeTruthy();
    expect(screen.queryByText('Cuarto corte')).toBeNull();
    expect(screen.getByTestId('boton-reservar-corte')).toHaveTextContent('Reservar Textured crop');
    expect(screen.getByTestId('aviso-orientativo')).toBeTruthy();
    // Sin perfil guardado no hay números de límites que escribir.
    expect(screen.queryByTestId('limites-asesor')).toBeNull();
  });

  it('D-131: la opción es el corte, con su servicio debajo; reservar lleva ese servicio y ese corte', async () => {
    const corte = { codigo: 'french-crop' as const, nombre: 'French crop', descripcion: 'd' };
    await renderConResultado({
      ...RESULTADO,
      recomendaciones: [
        {
          ...recomendacion('s1', 'Corte completo', [], ['fade-bajo', 'french-crop']),
          estilo: corte,
        },
      ],
    });

    expect(await screen.findByTestId('recomendacion-french-crop')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'French crop' })).toBeTruthy();
    expect(screen.getByText('Corte completo · $8 · 30 min')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar-corte')).toHaveTextContent('Reservar French crop');

    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

    expect(mockEmpujar).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ servicioId: 's1', estilo: 'french-crop' }),
      }),
    );
  });

  it('D-128: mantenimiento, peinado y «Dile a tu barbero»; con rasgos ya nombrados no se repiten', async () => {
    await renderConResultado({
      ...RESULTADO,
      rasgos: {
        formaRostro: 'rostro cuadrado',
        tipoCabello: 'Cabello liso',
        largoCabello: 'largo corto',
        notas: null,
      },
      recomendaciones: [
        {
          ...recomendacion('s1', 'Fade bajo', []),
          indicacionBarbero: 'Degradado bajo y arriba con textura.',
          semanasMantenimiento: 2,
          minutosPeinado: 1,
        },
        recomendacion('s2', 'Sin ficha', []),
      ],
    });

    expect(await screen.findByTestId('chip-rasgo-rostro')).toHaveTextContent('Rostro cuadrado');
    expect(screen.getByTestId('chip-rasgo-cabello')).toHaveTextContent('Cabello liso');
    expect(screen.getByTestId('chip-rasgo-largo')).toHaveTextContent('Corto');
    expect(screen.getByTestId('mantenimiento-s1')).toHaveTextContent(/cada 2 semanas/);
    expect(screen.getByTestId('peinado-s1')).toHaveTextContent(/1 minuto/);
    expect(screen.getByTestId('dile-a-tu-barbero-s1')).toHaveTextContent(
      /Degradado bajo y arriba con textura\./,
    );
    // Sin ficha ni indicación no se muestra nada de eso.
    await fireEvent.press(screen.getByTestId('abrir-s2'));
    expect(screen.queryByTestId('mantenimiento-s2')).toBeNull();
    expect(screen.queryByTestId('dile-a-tu-barbero-s2')).toBeNull();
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

  it('IA-05, RES-13, D-128: abrir la segunda compacta la primera, se desplaza y el botón rojo la sigue', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    const desplazar = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => undefined);
    try {
      await renderConResultado();
      await screen.findByTestId('opcion-abierta-s1');

      await fireEvent.press(screen.getByTestId('abrir-s2'));
      await fireEvent(screen.getByTestId('recomendacion-s2'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 400, width: 300, height: 500 } },
      });

      expect(screen.getAllByTestId(/^opcion-abierta-/)).toHaveLength(1);
      expect(screen.getByTestId('opcion-abierta-s2')).toBeTruthy();
      // La primera sigue siendo «Mejor opción», ahora compacta.
      expect(screen.getByTestId('abrir-s1')).toBeTruthy();
      expect(screen.getByTestId('etiqueta-mejor-opcion')).toBeTruthy();
      expect(anunciar).toHaveBeenCalledWith('Mid fade');
      expect(desplazar).toHaveBeenCalledWith({ y: 388, animated: true });
      expect(screen.getByTestId('boton-reservar-corte')).toHaveTextContent('Reservar Mid fade');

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
      desplazar.mockRestore();
    }
  });

  it('D-128: con «reducir movimiento» el desplazamiento no se anima', async () => {
    mockReducir = true;
    const desplazar = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => undefined);
    try {
      await renderConResultado();
      await screen.findByTestId('opcion-abierta-s1');

      await fireEvent.press(screen.getByTestId('abrir-s3'));
      await fireEvent(screen.getByTestId('recomendacion-s3'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 700, width: 300, height: 500 } },
      });

      expect(desplazar).toHaveBeenCalledWith({ y: 688, animated: false });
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
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
    expect(screen.queryByText('Pruébatelo')).toBeNull();
  });

  it('RN-27: sin la foto en memoria no aparece el botón ni se pide la foto', async () => {
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
  });

  it('la foto de otra barbería no se usa', async () => {
    guardarFotoAsesor('b2', FOTO);
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveResultadoAsesor('b1'), CON_PRUEBATELO);
    await renderConConsultas(<Recomendaciones />, cliente);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
  });

  // D-131: el taper se ve de lado; el edgar, de frente.
  it.each([
    ['taper', 'Taper', 'data:image/jpeg;base64,TEFETw==', 'con la de perfil'],
    ['edgar', 'Edgar', FOTO, 'con la de frente'],
  ] as const)(
    'D-131: %s se simula %s y «Antes» es esa misma foto (%s)',
    async (codigo, nombre, esperada, _vista) => {
      responderPruebatelo(async () => exito(2));
      reclamarSimulacionAutomatica('c1');
      guardarFotoAsesor('b1', FOTO, 'data:image/jpeg;base64,TEFETw==');
      const cliente = crearClienteConsultas();
      cliente.setQueryData(claveResultadoAsesor('b1'), {
        ...CON_PRUEBATELO,
        recomendaciones: [
          {
            ...recomendacion('s1', 'Corte', [], [codigo]),
            estilo: { codigo, nombre, descripcion: 'd' },
          },
        ],
      });
      await renderConConsultas(<Recomendaciones />, cliente);
      const anexar = jest.spyOn(FormData.prototype, 'append');

      await fireEvent.press(await screen.findByTestId(`boton-ver-como-${codigo}`));

      const antes = await screen.findByTestId(`deslizador-${codigo}-antes`);
      expect(antes.props.source).toEqual({ uri: esperada });
      const [, imagen] = anexar.mock.calls.find(([campo]) => campo === 'imagen') ?? [];
      const bytes = await (imagen as unknown as { bytes: () => Promise<Uint8Array> }).bytes();
      expect(btoa(String.fromCharCode(...bytes))).toBe(esperada.split(',')[1]);
      anexar.mockRestore();
    },
  );

  it('IA-10, T5.13: un solo botón genera con la foto en memoria y muestra el comparador y las pruebas restantes', async () => {
    const anexar = jest.spyOn(FormData.prototype, 'append');
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    const { cliente } = await renderPruebatelo();

    expect(screen.getByTestId('boton-ver-como-s1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    // Generando: el aviso va dentro del marco de la imagen.
    expect(await screen.findByTestId('pruebatelo-generando-s1')).toBeTruthy();
    expect(screen.getByText('Preparando cómo te quedaría…')).toBeTruthy();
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
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent(
      'Te queda 1 simulación este mes',
    );
    // Todavía queda 1 y los demás cortes conservan su botón.
    expect(screen.getByTestId('boton-ver-como-s2')).toBeTruthy();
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

  it('D-128: tocar la tarjeta solo la abre; su botón la abre y genera, una sola a la vez', async () => {
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('abrir-s2'));
    expect(screen.getByTestId('opcion-abierta-s2')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('boton-ver-como-s3'));
    expect(screen.getByTestId('opcion-abierta-s3')).toBeTruthy();
    expect(await screen.findByTestId('pruebatelo-generando-s3')).toBeTruthy();
    for (const clave of ['s1', 's2']) {
      expect(screen.getByTestId(`boton-ver-como-${clave}`).props.accessibilityState).toMatchObject({
        disabled: true,
      });
    }
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));
    expect(llamadasPruebatelo()).toHaveLength(1);

    await act(async () => responder(exito(4)));

    expect(await screen.findByTestId('pruebatelo-resultado-s3')).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s3')).toBeNull();
    // Compacta, la miniatura muestra su simulación y no vuelve el botón.
    await fireEvent.press(screen.getByTestId('abrir-s1'));
    expect(screen.getByTestId('miniatura-simulada-s3').props.source).toEqual({
      uri: `data:image/png;base64,${SIMULADA_BASE64}`,
    });
    expect(screen.queryByTestId('boton-ver-como-s3')).toBeNull();
    // Con más de 2 restantes no se avisa nada.
    expect(screen.queryByTestId('pruebas-restantes')).toBeNull();
  });

  it('con 0 pruebas restantes muestra cuándo se renuevan y oculta el botón en los demás cortes', async () => {
    responderPruebatelo(async () => exito(0));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebas-restantes')).toHaveTextContent(
      'Usaste tus simulaciones de este mes. Se renuevan el 1 de enero.',
    );
    expect(screen.queryAllByTestId(/^boton-ver-como-/)).toHaveLength(0);
    // Los cortes y la reserva siguen disponibles.
    expect(screen.getByTestId('recomendacion-s2')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar-corte')).toBeTruthy();
  });

  it('LIMITE_IA_ALCANZADO: avisa con la hora de renovación y oculta el botón', async () => {
    responderPruebatelo(async () =>
      fallo('LIMITE_IA_ALCANZADO', 429, { renuevaEn: '2027-01-01T05:00:00.000Z' }),
    );
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebas-restantes')).toHaveTextContent(
      'Usaste tus simulaciones de este mes. Se renuevan el 1 de enero.',
    );
    expect(screen.queryAllByTestId(/^boton-ver-como-/)).toHaveLength(0);
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('404 (bandera apagada en el servidor): no disponible, oculta el botón en todos los cortes', async () => {
    responderPruebatelo(async () => fallo('NO_ENCONTRADO', 404));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-apagado-s1')).toBeTruthy();
    expect(
      screen.getByText('La simulación no está disponible ahora. No se descontó tu prueba.'),
    ).toBeTruthy();
    expect(screen.queryAllByTestId(/^boton-ver-como-/)).toHaveLength(0);
  });

  it('IA_NO_DISPONIBLE: aviso y «Reintentar» en la misma tarjeta, sin afectar a las demás', async () => {
    let intento = 0;
    responderPruebatelo(async () => {
      intento += 1;
      return intento === 1 ? fallo('IA_NO_DISPONIBLE', 503) : exito(1);
    });
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));
    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(screen.getByTestId('boton-ver-como-s1')).toHaveTextContent('Reintentar');
    expect(screen.getByTestId('boton-ver-como-s2')).toHaveTextContent('Ver cómo me quedaría');
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(screen.queryByTestId('pruebatelo-noDisponible-s1')).toBeNull();
    expect(llamadasPruebatelo()).toHaveLength(2);
  });

  it('error de red: muestra aviso corto de sin conexión sobre el mismo botón Pruébatelo', async () => {
    responderPruebatelo(async () => {
      throw new TypeError('Network request failed');
    });
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-error-s1')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.getByTestId('boton-ver-como-s1')).toHaveTextContent('Reintentar');
  });

  it('DATOS_INVALIDOS: pide volver a tomar la foto y oculta el botón', async () => {
    responderPruebatelo(async () => fallo('DATOS_INVALIDOS', 400));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-fotoInvalida-s1')).toBeTruthy();
    expect(
      screen.getByText('No pudimos usar esta foto. Vuelve a tomar la foto en el asesor.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('CONSENTIMIENTO_IA_REQUERIDO: pide el consentimiento y oculta el botón', async () => {
    responderPruebatelo(async () => fallo('CONSENTIMIENTO_IA_REQUERIDO', 403));
    await renderPruebatelo();

    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-consentimiento-s1')).toBeTruthy();
    expect(
      screen.getByText('Para usar el asesor, primero acepta que una IA analice tu foto.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
    expect(screen.queryByText('crudo')).toBeNull();
  });

  it('D-50: un servicio sin etiquetasEstilo no ofrece simulación; los que sí la tienen, sí', async () => {
    const sinEtiquetas: DatosConsultaEstilo = {
      ...CON_PRUEBATELO,
      recomendaciones: [
        recomendacion('s1', 'Corte sin etiquetas', ['Luis'], []),
        recomendacion('s2', 'Degradado', ['Luis'], ['fade-bajo', 'fade']),
      ],
    };
    await renderPruebatelo(sinEtiquetas);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
    expect(screen.getByTestId('boton-ver-como-s2')).toBeTruthy();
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
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));
    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));

    expect(mockEmpujar).toHaveBeenCalled();
    expect(fotoAsesor('b1')).not.toBeNull();
    expect(screen.getByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    // «Guardar» sigue en el encabezado.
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
    // Con 3 restantes aún no se avisa. «Guardar» está a la vista y no se pidió ninguna nueva.
    expect(screen.queryByTestId('pruebas-restantes')).toBeNull();
    expect(screen.getByTestId('boton-guardar-galeria')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(0);
  });

  it('la imagen no se guarda en disco: solo en el almacén en memoria', async () => {
    const escribir = jest.spyOn(File.prototype, 'write');
    const crear = jest.spyOn(File.prototype, 'create');
    responderPruebatelo(async () => exito(1));
    await renderPruebatelo();
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));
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

  it('pide sola la simulación del primer corte con la foto en memoria, muestra que se prepara y luego el antes/después, sin tocar nada', async () => {
    let responder: (valor: Response) => void = () => undefined;
    responderPruebatelo(() => new Promise<Response>((resolver) => (responder = resolver)));
    await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);

    expect(await screen.findByTestId('pruebatelo-generando-s1')).toHaveTextContent(
      'Preparando cómo te quedaría…',
    );
    expect(screen.getByTestId('marco-imagen-s1')).toBeTruthy();
    // Las tres tarjetas ya están: los cortes no esperan a la simulación (RNF-19).
    expect(screen.getByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.getByTestId('recomendacion-s3')).toBeTruthy();
    expect(llamadasPruebatelo()).toHaveLength(1);

    await act(async () => responder(exito(2)));

    expect(await screen.findByTestId('pruebatelo-resultado-s1')).toBeTruthy();
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
    expect(screen.getByTestId('deslizador-s1-despues').props.source).toEqual({
      uri: `data:image/png;base64,${SIMULADA_BASE64}`,
    });
    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent(
      'Te quedan 2 simulaciones este mes',
    );
    // Abrir y cerrar opciones no repite la automática ni la cobra.
    await fireEvent.press(screen.getByTestId('abrir-s2'));
    await fireEvent.press(screen.getByTestId('abrir-s1'));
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
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
    // El reintento es manual, desde la tarjeta.
    expect(screen.getByTestId('boton-ver-como-s1')).toBeTruthy();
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
    await screen.findByTestId('pruebatelo-generando-s1');
    const [[, opciones]] = llamadasPruebatelo() as [[string, RequestInit]];
    expect(opciones.signal?.aborted).toBe(false);

    await vista.unmount();

    expect(opciones.signal?.aborted).toBe(true);
    expect(fotoAsesor('b1')).toBeNull();
    // Una respuesta tardía no vuelve a escribir nada ni lanza errores.
    await act(async () => responder(exito(3)));
    expect(fotoAsesor('b1')).toBeNull();
  });

  it('IA_NO_DISPONIBLE (también por saldo agotado): aviso amable, sin «preparando» y con botón para reintentar', async () => {
    responderPruebatelo(async () => fallo('IA_NO_DISPONIBLE', 503));
    await renderPruebatelo(CON_PRUEBATELO, AUTOMATICA);

    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(
      screen.getByText('La simulación no está disponible ahora. No se descontó tu prueba.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
    expect(screen.getByTestId('boton-ver-como-s1')).toBeTruthy();
    // Los cortes y la reserva no se bloquean.
    expect(screen.getByTestId('recomendacion-s1')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar-corte')).toBeTruthy();
  });

  it('sin simulaciones restantes no pide nada y avisa cuándo se renuevan', async () => {
    responderPruebatelo(async () => exito(0));
    await renderPruebatelo({ ...CON_PRUEBATELO, pruebasRestantes: 0 }, AUTOMATICA);

    expect(await screen.findByTestId('pruebas-restantes')).toHaveTextContent(
      'Usaste tus simulaciones de este mes. Se renuevan el 1 de enero.',
    );
    await act(async () => undefined);
    expect(llamadasPruebatelo()).toHaveLength(0);
    expect(screen.queryByTestId('boton-ver-como-s1')).toBeNull();
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
  });

  it('con la bandera apagada no pide nada', async () => {
    responderPruebatelo(async () => exito(3));
    await renderPruebatelo({ ...CON_PRUEBATELO, pruebateloDisponible: false }, AUTOMATICA);

    expect(await screen.findByTestId('recomendacion-s1')).toBeTruthy();
    await act(async () => undefined);
    expect(llamadasPruebatelo()).toHaveLength(0);
    expect(screen.queryByTestId('pruebatelo-generando-s1')).toBeNull();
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

const PERFIL = { limitesIa: { analisisDiarios: 5, simulacionesMensuales: 6 } };
const SIMULACION = {
  dataUri: `data:image/png;base64,${SIMULADA_BASE64}`,
  base64: SIMULADA_BASE64,
  tipoMime: 'image/png',
};

async function renderConPerfil(resultado: DatosConsultaEstilo) {
  reclamarSimulacionAutomatica(resultado.consultaId);
  guardarFotoAsesor('b1', FOTO);
  const cliente = crearClienteConsultas();
  cliente.setQueryData(claveResultadoAsesor('b1'), resultado);
  cliente.setQueryData(CLAVE_PERFIL, PERFIL);
  await renderConConsultas(<Recomendaciones />, cliente);
  await screen.findByTestId('opcion-abierta-s1');
}

describe('D-128, T10.214: límites claros con los números de la API', () => {
  const USA_UNA = 'Cada análisis usa una simulación para mostrarte la primera opción.';
  const LIMITES = '5 análisis al día y 6 simulaciones al mes.';

  it('al final dice los límites y que el análisis usa una simulación', async () => {
    await renderConPerfil(CON_PRUEBATELO);

    expect(screen.getByTestId('limites-asesor')).toHaveTextContent(`${LIMITES} ${USA_UNA}`);
  });

  it('con la bandera apagada habla solo de los análisis', async () => {
    await renderConPerfil(RESULTADO);

    expect(screen.getByTestId('limites-asesor')).toHaveTextContent('5 análisis al día.');
    expect(screen.queryByTestId('pruebas-restantes')).toBeNull();
    expect(screen.queryByText(/simulaci/i)).toBeNull();
  });

  it('sin restantes dice cuántas eran y no dice que el análisis usa una', async () => {
    await renderConPerfil({ ...CON_PRUEBATELO, pruebasRestantes: 0 });

    expect(screen.getByTestId('pruebas-restantes')).toHaveTextContent(
      'Usaste tus 6 simulaciones de este mes. Se renuevan el 1 de enero.',
    );
    expect(screen.getByTestId('limites-asesor').props.children).toBe(LIMITES);
  });

  it('si la primera opción no se puede simular, tampoco lo dice', async () => {
    await renderConPerfil({
      ...CON_PRUEBATELO,
      recomendaciones: [
        recomendacion('s1', 'Corte sin etiquetas', [], []),
        recomendacion('s2', 'Degradado', [], ['fade']),
      ],
    });

    expect(screen.getByTestId('limites-asesor').props.children).toBe(LIMITES);
  });
});

describe('D-128, T10.213: imagen de cada opción', () => {
  const conFotos = (miniaturas: { id: string; url: string; estilo: string }[]) => {
    fetchSimulado.mockImplementation(async (url) => {
      if (String(url).includes('/barberias/b1/barberos')) {
        return respuesta(200, {
          datos: [{ id: 'br1', nombreVisible: 'Luis', miniaturasPortafolio: miniaturas }],
        });
      }
      return respuesta(404, {});
    });
  };
  const FOTOS = [
    { id: 'f1', url: '/archivos/f1.jpg', estilo: 'texturizado' },
    { id: 'f2', url: '/archivos/f2.jpg', estilo: 'texturizado' },
  ];

  it('sin simulación muestra una sola foto de referencia; si no carga, no queda hueco', async () => {
    conFotos(FOTOS);
    await renderConResultado();

    const foto = await screen.findByTestId('foto-referencia-s1');
    expect(screen.getByText('Foto de referencia')).toBeTruthy();
    expect(screen.getAllByTestId(/^foto-referencia-/)).toHaveLength(1);
    expect(screen.getByTestId('miniatura-referencia-s2')).toBeTruthy();

    await fireEvent(foto, 'error', { nativeEvent: { error: 'no carga' } });

    expect(screen.queryByTestId('marco-imagen-s1')).toBeNull();
    expect(screen.queryByTestId('miniatura-referencia-s2')).toBeNull();
  });

  it('sin fotos del estilo no hay marco ni miniatura', async () => {
    await renderConResultado();
    await screen.findByTestId('opcion-abierta-s1');
    await act(async () => undefined);

    expect(screen.queryByTestId('marco-imagen-s1')).toBeNull();
    expect(screen.queryByTestId('miniatura-referencia-s2')).toBeNull();
  });

  it('si falla la simulación vuelve la foto de referencia junto al mensaje', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      if (String(url).endsWith('/asesor-estilo/pruebatelo')) return fallo('IA_NO_DISPONIBLE', 503);
      if (String(url).includes('/barberias/b1/barberos')) {
        return respuesta(200, { datos: [{ id: 'br1', miniaturasPortafolio: FOTOS }] });
      }
      return respuesta(404, {});
    });
    await renderPruebatelo();
    await fireEvent.press(screen.getByTestId('boton-ver-como-s1'));

    expect(await screen.findByTestId('pruebatelo-noDisponible-s1')).toBeTruthy();
    expect(screen.getByTestId('foto-referencia-s1')).toBeTruthy();
  });
});

describe('D-128, T10.213: salir con simulaciones sin guardar', () => {
  let atras: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  let escuchar: jest.SpyInstance;

  beforeEach(() => {
    atras = [];
    escuchar = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_evento, manejar) => {
        atras.push(manejar);
        return { remove: () => undefined };
      });
    jest.mocked(MediaLibrary.requestPermissionsAsync).mockResolvedValue({
      granted: true,
    } as Awaited<ReturnType<typeof MediaLibrary.requestPermissionsAsync>>);
  });

  afterEach(() => escuchar.mockRestore());

  const pulsarAtras = async () => {
    let atendido: boolean | null | undefined = false;
    await act(async () => {
      atendido = atras.at(-1)?.({} as never);
    });
    return atendido;
  };

  async function renderConSimulaciones() {
    guardarSimulacion('c1', 's1', SIMULACION);
    guardarSimulacion('c1', 's2', SIMULACION);
    await renderPruebatelo();
  }

  it('sin nada pendiente, volver y el «atrás» salen sin preguntar', async () => {
    await renderPruebatelo();

    expect(await pulsarAtras()).toBe(false);
    await fireEvent.press(screen.getByTestId('boton-volver-recomendaciones'));

    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Guardar y salir')).toBeNull();
  });

  it('el botón de volver pregunta; «Salir sin guardar» sale sin guardar nada', async () => {
    await renderConSimulaciones();

    await fireEvent.press(screen.getByTestId('boton-volver-recomendaciones'));
    expect(mockVolver).not.toHaveBeenCalled();
    expect(screen.getByText('Guardar y salir')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('hoja-salir-asesor-cancelar'));

    expect(mockVolver).toHaveBeenCalledTimes(1);
    expect(MediaLibrary.Asset.create).not.toHaveBeenCalled();
  });

  it('el «atrás» de Android pregunta y «Guardar y salir» guarda las pendientes antes de salir', async () => {
    await renderConSimulaciones();

    expect(await pulsarAtras()).toBe(true);
    await fireEvent.press(screen.getByTestId('hoja-salir-asesor-confirmar'));

    await waitFor(() => expect(mockVolver).toHaveBeenCalledTimes(1));
    expect(MediaLibrary.Asset.create).toHaveBeenCalledTimes(2);
  });

  it('si no se puede guardar, se queda y lo explica', async () => {
    jest.mocked(MediaLibrary.requestPermissionsAsync).mockResolvedValue({
      granted: false,
    } as Awaited<ReturnType<typeof MediaLibrary.requestPermissionsAsync>>);
    await renderConSimulaciones();

    await fireEvent.press(screen.getByTestId('boton-volver-recomendaciones'));
    await fireEvent.press(screen.getByTestId('hoja-salir-asesor-confirmar'));

    expect(await screen.findByTestId('hoja-salir-asesor-error')).toHaveTextContent(
      /Sin permiso para guardar en tu galería/,
    );
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('tras «Guardar» en el encabezado pasa a «Guardada» y ya no pregunta', async () => {
    guardarSimulacion('c1', 's1', SIMULACION);
    await renderPruebatelo();
    expect(screen.getByTestId('boton-guardar-galeria')).toHaveTextContent('Guardar');

    await fireEvent.press(screen.getByTestId('boton-guardar-galeria'));
    await waitFor(() =>
      expect(screen.getByTestId('boton-guardar-galeria')).toHaveTextContent('Guardada'),
    );
    await fireEvent.press(screen.getByTestId('boton-volver-recomendaciones'));

    expect(mockVolver).toHaveBeenCalledTimes(1);
  });

  it('reservar no pregunta, y con la cita ya hecha tampoco al volver', async () => {
    await renderConSimulaciones();

    await fireEvent.press(screen.getByTestId('boton-reservar-corte'));
    expect(screen.queryByText('Guardar y salir')).toBeNull();

    noPreguntarPorSimulaciones();
    expect(await pulsarAtras()).toBe(false);
  });

  it('al cerrar sesión (se descarta el flujo) no queda nada que preguntar', async () => {
    await renderConSimulaciones();

    await act(async () => descartarFlujoAsesor());

    expect(await pulsarAtras()).toBe(false);
  });
});

describe('D-137: el latón de «Tu corte ideal»', () => {
  const conCuidados = (servicio: string, nombre: string) => ({
    ...recomendacion(servicio, nombre, []),
    indicacionBarbero: 'Degradado bajo y arriba con textura.',
    semanasMantenimiento: 2,
    minutosPeinado: 3,
  });
  const borde = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style).borderColor;
  const tarjetas = () => screen.getAllByTestId(/^recomendacion-/).map((nodo) => nodo.props.testID);

  it('el borde va en latón solo en «Mejor opción», abierta y compacta', async () => {
    await renderConResultado({
      ...RESULTADO,
      recomendaciones: [conCuidados('s1', 'Fade bajo'), conCuidados('s2', 'Buzz cut')],
    });
    await screen.findByText('Tu corte ideal');
    const [mejor, otra] = tarjetas() as [string, string];

    expect(borde(mejor)).toBe(colores.claro.colorAcentoTexto);
    expect(borde(otra)).toBe(colores.claro.colorBorde);

    await fireEvent.press(screen.getByTestId('abrir-s2'));
    expect(screen.getByTestId('abrir-s1')).toBeTruthy();
    expect(borde(mejor)).toBe(colores.claro.colorAcentoTexto);
    expect(borde(otra)).toBe(colores.claro.colorBordeSecundario);
  });

  it('los íconos de cuidados van en latón en «Mejor opción» y en gris en las demás', async () => {
    await renderConResultado({
      ...RESULTADO,
      recomendaciones: [conCuidados('s1', 'Fade bajo'), conCuidados('s2', 'Buzz cut')],
    });
    await screen.findByText('Tu corte ideal');
    const iconos = ['mantenimiento', 'peinado', 'indicacion'];
    for (const nombre of iconos) {
      const icono = screen.getByTestId(`icono-${nombre}-s1`, { includeHiddenElements: true });
      expect(usosDeLaton(icono, colores.claro)).not.toEqual([]);
      expect(screen.queryByTestId(`icono-${nombre}-s1`)).toBeNull();
    }

    await fireEvent.press(screen.getByTestId('abrir-s2'));
    for (const nombre of iconos) {
      const icono = screen.getByTestId(`icono-${nombre}-s2`, { includeHiddenElements: true });
      expect(usosDeLaton(icono, colores.claro)).toEqual([]);
    }
  });
});
