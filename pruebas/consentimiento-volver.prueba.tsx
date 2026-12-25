// E4D.B, T10.7 (D-68): consentimiento LOPDP "Ya te toca cortarte" tras la primera cita completada
// y categoría "volver" en Preferencias de notificaciones. Prueba los tres caminos:
// 1) "Sí, avísame" -> volver: true
// 2) "Ahora no" -> volver: false
// 3) Cerrar la hoja sin responder -> 1.a ocasión mantiene volver: null (volverPreguntadoVeces = 1),
//    no repite en la misma cita, vuelve a preguntar tras otra cita completada, y en esa 2.a ocasión
//    si tampoco responde guarda volver: false y no vuelve a preguntar.
import { AccessibilityInfo } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { textos } from '@/textos';
import type { CitaResumida, PreferenciasNotificaciones } from '@/api/contrato';
import { ConsentimientoVolver, debePreguntarVolver } from '@/notificaciones/consentimiento-volver';
import PantallaPreferenciasNotificaciones from '@/perfil/pantalla-preferencias-notificaciones';
import { haptica } from '@/utilidades/haptica';

import { crearClienteConsultas, renderConConsultas } from './utilidades';

const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
  useSegments: () => ['(cliente)', 'perfil', 'notificaciones'],
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

const CITA_1 = '00000000-0000-4000-8000-0000000000c1';
const CITA_2 = '00000000-0000-4000-8000-0000000000c2';

function citaCompletada(id: string): CitaResumida {
  return {
    id,
    estado: 'COMPLETADA',
    iniciaEn: '2026-11-01T15:00:00.000Z',
    terminaEn: '2026-11-01T15:30:00.000Z',
    duracionReserva: 30,
    precioReserva: '12.00',
    anticipoVenceEn: null,
    barberia: {
      id: '00000000-0000-4000-8000-0000000000b1',
      nombre: 'Barbería Norte',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
    },
    servicio: { id: '00000000-0000-4000-8000-0000000000s1', nombre: 'Corte clásico' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Luis', urlFoto: null },
    puedeCancelar: false,
    tieneResena: false,
    puedeResenar: false,
  };
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function configurarApi(estadoInicial: PreferenciasNotificaciones, citas: CitaResumida[]) {
  let preferencias = { ...estadoInicial };
  const patches: Record<string, unknown>[] = [];
  fetchSimulado.mockImplementation(async (url, init) => {
    const ruta = new URL(url).pathname;
    const metodo = init.method ?? 'GET';
    if (ruta === '/api/v1/usuarios/yo/preferencias-notificaciones' && metodo === 'GET') {
      return respuesta(200, { datos: preferencias });
    }
    if (ruta === '/api/v1/usuarios/yo/preferencias-notificaciones' && metodo === 'PATCH') {
      const cuerpo = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      patches.push(cuerpo);
      if (typeof cuerpo.volver === 'boolean') {
        preferencias = { ...preferencias, volver: cuerpo.volver };
      } else if (typeof cuerpo.omitirVolverCitaId === 'string') {
        if (
          preferencias.volver === null &&
          preferencias.volverPreguntadoCitaId !== cuerpo.omitirVolverCitaId
        ) {
          if (preferencias.volverPreguntadoVeces === 0) {
            preferencias = {
              ...preferencias,
              volverPreguntadoVeces: 1,
              volverPreguntadoCitaId: cuerpo.omitirVolverCitaId,
            };
          } else {
            preferencias = {
              ...preferencias,
              volver: false,
              volverPreguntadoVeces: 2,
              volverPreguntadoCitaId: cuerpo.omitirVolverCitaId,
            };
          }
        }
      }
      return respuesta(200, { datos: preferencias });
    }
    if (ruta === '/api/v1/citas/mias') {
      return respuesta(200, {
        datos: citas,
        meta: { pagina: 1, limite: 1, total: citas.length },
      });
    }
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
  });
  return { patches, leerPreferencias: () => preferencias };
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('D-68: debePreguntarVolver', () => {
  const base: PreferenciasNotificaciones = {
    recordatorios: true,
    listaEspera: true,
    resenas: true,
    volver: null,
    volverPreguntadoVeces: 0,
    volverPreguntadoCitaId: null,
  };

  it('solo pregunta si volver es null, hay cita completada y corresponde la 1.a o 2.a ocasion', () => {
    expect(debePreguntarVolver(base, null)).toBe(false);
    expect(debePreguntarVolver(base, CITA_1)).toBe(true);
    expect(debePreguntarVolver({ ...base, volver: true }, CITA_1)).toBe(false);
    expect(debePreguntarVolver({ ...base, volver: false }, CITA_1)).toBe(false);
    expect(
      debePreguntarVolver(
        { ...base, volverPreguntadoVeces: 1, volverPreguntadoCitaId: CITA_1 },
        CITA_1,
      ),
    ).toBe(false);
    expect(
      debePreguntarVolver(
        { ...base, volverPreguntadoVeces: 1, volverPreguntadoCitaId: CITA_1 },
        CITA_2,
      ),
    ).toBe(true);
    expect(
      debePreguntarVolver(
        { ...base, volverPreguntadoVeces: 2, volverPreguntadoCitaId: CITA_2 },
        '00000000-0000-4000-8000-0000000000c3',
      ),
    ).toBe(false);
  });
});

describe('D-68: ConsentimientoVolver (tres caminos)', () => {
  const inicial: PreferenciasNotificaciones = {
    recordatorios: true,
    listaEspera: true,
    resenas: true,
    volver: null,
    volverPreguntadoVeces: 0,
    volverPreguntadoCitaId: null,
  };

  it('camino 1: "Sí, avísame" guarda volver: true y da vibración de éxito', async () => {
    const { patches } = configurarApi(inicial, [citaCompletada(CITA_1)]);
    await renderConConsultas(<ConsentimientoVolver />);

    expect(await screen.findByText(/Perfil → Avisos/)).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('boton-aceptar-volver'));
    await waitFor(() => expect(patches).toEqual([{ volver: true }]));
    await waitFor(() => expect(haptica.exito).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('hoja-consentimiento-volver')).toBeNull();
    expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.avisoVolverActivado);
  });

  it('D-140: si no se pudo guardar, la hoja sigue abierta con el error junto a los botones', async () => {
    configurarApi(inicial, [citaCompletada(CITA_1)]);
    const responder = jest.mocked(globalThis.fetch).getMockImplementation()!;
    jest.mocked(globalThis.fetch).mockImplementation(async (url, opciones) => {
      if (opciones?.method === 'PATCH') throw new TypeError('Network request failed');
      return responder(url, opciones);
    });
    await renderConConsultas(<ConsentimientoVolver />);

    await fireEvent.press(await screen.findByTestId('boton-aceptar-volver'));

    expect(await screen.findByTestId('error-consentimiento-volver')).toBeTruthy();
    expect(screen.getByTestId('boton-aceptar-volver')).not.toBeBusy();
    expect(anunciar).not.toHaveBeenCalledWith(textos.confirmaciones.avisoVolverActivado);
  });

  it('camino 2: "Ahora no" guarda volver: false y oculta la hoja', async () => {
    const { patches } = configurarApi(inicial, [citaCompletada(CITA_1)]);
    await renderConConsultas(<ConsentimientoVolver />);

    await fireEvent.press(await screen.findByTestId('boton-rechazar-volver'));
    await waitFor(() => expect(patches).toEqual([{ volver: false }]));
    await waitFor(() => expect(screen.queryByTestId('hoja-consentimiento-volver')).toBeNull());
    expect(anunciar).toHaveBeenCalledWith(textos.confirmaciones.avisoVolverRechazado);
  });

  it('camino 3: cerrar sin responder mantiene volver: null la 1.a vez y guarda false la 2.a tras otra cita', async () => {
    // 1.a ocasion: cierra tocando el velo sin elegir respuesta.
    const primera = configurarApi(inicial, [citaCompletada(CITA_1)]);
    await renderConConsultas(<ConsentimientoVolver />, crearClienteConsultas());

    await fireEvent.press(await screen.findByTestId('hoja-consentimiento-volver-velo'));
    await waitFor(() => expect(primera.patches).toEqual([{ omitirVolverCitaId: CITA_1 }]));
    expect(primera.leerPreferencias()).toMatchObject({
      volver: null,
      volverPreguntadoVeces: 1,
      volverPreguntadoCitaId: CITA_1,
    });
  });

  it('camino 3 (segunda ocasion): tras completar una 2.a cita vuelve a preguntar y si cierra sin responder guarda false', async () => {
    const trasPrimera: PreferenciasNotificaciones = {
      ...inicial,
      volver: null,
      volverPreguntadoVeces: 1,
      volverPreguntadoCitaId: CITA_1,
    };
    const segunda = configurarApi(trasPrimera, [citaCompletada(CITA_2)]);
    await renderConConsultas(<ConsentimientoVolver />, crearClienteConsultas());

    await fireEvent.press(await screen.findByTestId('hoja-consentimiento-volver-velo'));
    await waitFor(() => expect(segunda.patches).toEqual([{ omitirVolverCitaId: CITA_2 }]));
    expect(segunda.leerPreferencias()).toMatchObject({
      volver: false,
      volverPreguntadoVeces: 2,
      volverPreguntadoCitaId: CITA_2,
    });
  });
});

describe('NOT-07, D-68: categoría volver en Preferencias de notificaciones', () => {
  it('muestra el interruptor apagado cuando volver es null y permite encenderlo', async () => {
    const { patches } = configurarApi(
      {
        recordatorios: true,
        listaEspera: true,
        resenas: true,
        volver: null,
        volverPreguntadoVeces: 0,
        volverPreguntadoCitaId: null,
      },
      [],
    );
    await renderConConsultas(<PantallaPreferenciasNotificaciones />);

    const interruptor = await screen.findByTestId('switch-volver');
    expect(interruptor.props.accessibilityState.checked).toBe(false);

    await fireEvent.press(interruptor);
    await waitFor(() => expect(patches).toEqual([{ volver: true }]));
  });
});
