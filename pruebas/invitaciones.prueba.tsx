// T2.17: invitaciones del barbero en la app (ADM-04, CU-20, D-06, D-44; nodo 76:879).
// Se simula fetch para ejercer GET /invitaciones/mias y PATCH /invitaciones/:id reales.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { Invitacion, PerfilUsuario } from '@/api/contrato';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import InvitacionesBarbero from '../app/(barbero)/agenda/perfil/invitaciones';
import Perfil from '../app/(cliente)/(pestanas)/perfil';
import Invitaciones from '../app/(cliente)/perfil/invitaciones';
import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const t = textos.invitaciones;
const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockSegmentos = ['(cliente)', 'perfil'];

const PERFIL_CLIENTE: PerfilUsuario = {
  id: '00000000-0000-4000-8000-000000000001',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-02T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};

const INV_CENTRO: Invitacion = {
  id: '00000000-0000-4000-8000-000000000101',
  rol: 'BARBERO',
  estado: 'INVITADO',
  barberia: { id: '00000000-0000-4000-8000-000000000201', nombre: 'Barbería Centro' },
};

const INV_NORTE: Invitacion = {
  id: '00000000-0000-4000-8000-000000000102',
  rol: 'BARBERO',
  estado: 'INVITADO',
  barberia: { id: '00000000-0000-4000-8000-000000000202', nombre: 'Barbería Norte' },
};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useSegments: () => mockSegmentos,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ perfil: PERFIL_CLIENTE, salir: jest.fn() }),
}));

type Respuesta = { status: number; cuerpo?: unknown };
const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let invitacionesEnServidor: Invitacion[] = [];
let respuestaGet: Respuesta | null = null;
let respuestaPatch: Respuesta | null = null;

function llamadas(metodo: string) {
  return fetchSimulado.mock.calls.filter(([, init]) => (init.method ?? 'GET') === metodo);
}

// Dos toques dentro del mismo ciclo de renderizado (antes de que isPending cambie a true).
async function dobleToque(boton: ReturnType<typeof screen.getByTestId>) {
  const { onClick } = boton.props as { onClick: (evento: unknown) => void };
  const evento = { nativeEvent: {}, currentTarget: boton, target: boton, stopPropagation() {} };
  await act(async () => {
    onClick(evento);
    onClick(evento);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSegmentos = ['(cliente)', 'perfil'];
  invitacionesEnServidor = [INV_CENTRO, INV_NORTE];
  respuestaGet = null;
  respuestaPatch = null;
  fetchSimulado.mockReset();
  fetchSimulado.mockImplementation(async (url, init) => {
    const metodo = init.method ?? 'GET';
    if (metodo === 'PATCH') {
      if (respuestaPatch) {
        return {
          ok: respuestaPatch.status < 400,
          status: respuestaPatch.status,
          json: () => Promise.resolve(respuestaPatch?.cuerpo),
        } as unknown as Response;
      }
      const id = url.split('/').pop() ?? '';
      const cuerpoEnviado = JSON.parse(String(init.body)) as { respuesta: 'ACEPTAR' | 'RECHAZAR' };
      const invitacion = invitacionesEnServidor.find((item) => item.id === id);
      invitacionesEnServidor = invitacionesEnServidor.filter((item) => item.id !== id);
      const aceptada = cuerpoEnviado.respuesta === 'ACEPTAR';
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            datos: {
              ...(invitacion ?? INV_CENTRO),
              estado: aceptada ? 'ACTIVO' : 'INACTIVO',
              barberoId: aceptada ? '00000000-0000-4000-8000-000000000301' : null,
            },
          }),
      } as unknown as Response;
    }
    const respuesta = respuestaGet ?? { status: 200, cuerpo: { datos: invitacionesEnServidor } };
    return {
      ok: respuesta.status < 400,
      status: respuesta.status,
      json: () => Promise.resolve(respuesta.cuerpo),
    } as unknown as Response;
  });
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

describe('T2.17: acceso desde Perfil (ADM-04, §10.5)', () => {
  it('el cliente abre Invitaciones en (cliente)', async () => {
    mockSegmentos = ['(cliente)', 'perfil'];
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-abrir-invitaciones'));

    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/invitaciones');
  });

  it('el barbero reutiliza la pantalla de Invitaciones dentro de (barbero)', async () => {
    mockSegmentos = ['(barbero)', 'perfil'];
    await renderConConsultas(<Perfil />);

    await fireEvent.press(screen.getByTestId('boton-abrir-invitaciones'));

    expect(mockEmpujar).toHaveBeenCalledWith('/(barbero)/agenda/perfil/invitaciones');
    expect(InvitacionesBarbero).toBe(Invitaciones);
  });
});

describe('T2.17: pantalla de Invitaciones (CU-20, D-06, D-44)', () => {
  it('muestra esqueleto mientras carga y luego lista las invitaciones de GET /invitaciones/mias', async () => {
    const liberar = pausarRespuestas(fetchSimulado);
    await renderConConsultas(<Invitaciones />);

    expect(screen.getByTestId('esqueleto-invitaciones')).toBeTruthy();
    await liberar();

    expect(await screen.findByTestId(`invitacion-${INV_CENTRO.id}`)).toBeTruthy();
    expect(screen.getByText('Barbería Centro')).toBeTruthy();
    expect(screen.getByText('Barbería Norte')).toBeTruthy();
    expect(screen.queryByTestId('esqueleto-invitaciones')).toBeNull();
    const [[url]] = llamadas('GET') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe('/api/v1/invitaciones/mias');
  });

  it('sin invitaciones muestra el estado vacío', async () => {
    invitacionesEnServidor = [];
    await renderConConsultas(<Invitaciones />);

    expect(await screen.findByTestId('sin-invitaciones')).toBeTruthy();
    expect(screen.getByText(t.vacioTitulo)).toBeTruthy();
    expect(screen.getByText(t.vacioTexto)).toBeTruthy();
  });

  it('si falla la carga inicial muestra error y permite reintentar', async () => {
    respuestaGet = { status: 500, cuerpo: { error: { codigo: 'INTERNO', mensaje: 'x' } } };
    await renderConConsultas(<Invitaciones />);

    expect(await screen.findByTestId('error-invitaciones')).toBeTruthy();
    respuestaGet = null;
    await fireEvent.press(screen.getByTestId('boton-reintentar'));

    expect(await screen.findByText('Barbería Centro')).toBeTruthy();
  });

  it('CU-20, D-44: aceptar envía PATCH ACEPTAR, refresca la sesión y ofrece cambiar de rol', async () => {
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    await renderConConsultas(<Invitaciones />, cliente);

    await fireEvent.press(await screen.findByTestId(`boton-aceptar-${INV_CENTRO.id}`));

    expect(await screen.findByTestId('aviso-resultado-invitacion')).toBeTruthy();
    expect(screen.getByText(t.aceptada('Barbería Centro'))).toBeTruthy();
    expect(screen.queryByTestId(`invitacion-${INV_CENTRO.id}`)).toBeNull();
    expect(screen.getByTestId(`invitacion-${INV_NORTE.id}`)).toBeTruthy();

    const [[url, init]] = llamadas('PATCH') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe(`/api/v1/invitaciones/${INV_CENTRO.id}`);
    expect(JSON.parse(String(init.body))).toEqual({ respuesta: 'ACEPTAR' });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CLAVE_PERFIL });
    expect(haptica.exito).toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boton-ir-cambiar-rol'));
    expect(mockEmpujar).toHaveBeenCalledWith('/(cliente)/perfil/cambiar-rol');
    invalidar.mockRestore();
  });

  it('CU-20, D-06: rechazar envía PATCH RECHAZAR, quita la invitación y no invalida el perfil', async () => {
    const cliente = crearClienteConsultas();
    const invalidar = jest.spyOn(cliente, 'invalidateQueries');
    await renderConConsultas(<Invitaciones />, cliente);

    await fireEvent.press(await screen.findByTestId(`boton-rechazar-${INV_NORTE.id}`));
    // T10.98: rechazar se confirma; abrir la hoja y volver no envía nada.
    expect(screen.getByTestId('hoja-rechazar-invitacion-texto')).toHaveTextContent(
      /Barbería Norte/,
    );
    await fireEvent.press(screen.getByTestId('hoja-rechazar-invitacion-cancelar'));
    expect(llamadas('PATCH')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId(`boton-rechazar-${INV_NORTE.id}`));
    await fireEvent.press(screen.getByTestId('hoja-rechazar-invitacion-confirmar'));

    expect(await screen.findByTestId('aviso-resultado-invitacion')).toBeTruthy();
    expect(screen.getByText(t.rechazada('Barbería Norte'))).toBeTruthy();
    expect(screen.queryByTestId('boton-ir-cambiar-rol')).toBeNull();
    expect(screen.queryByTestId(`invitacion-${INV_NORTE.id}`)).toBeNull();

    const [[url, init]] = llamadas('PATCH') as [[string, RequestInit]];
    expect(new URL(url).pathname).toBe(`/api/v1/invitaciones/${INV_NORTE.id}`);
    expect(JSON.parse(String(init.body))).toEqual({ respuesta: 'RECHAZAR' });
    expect(invalidar).not.toHaveBeenCalledWith({ queryKey: CLAVE_PERFIL });
    expect(haptica.exito).toHaveBeenCalled();
    invalidar.mockRestore();
  });

  it('un doble toque rápido envía un solo PATCH', async () => {
    await renderConConsultas(<Invitaciones />);
    const boton = await screen.findByTestId(`boton-aceptar-${INV_CENTRO.id}`);

    await dobleToque(boton);

    await waitFor(() => expect(screen.getByTestId('aviso-resultado-invitacion')).toBeTruthy());
    expect(llamadas('PATCH')).toHaveLength(1);
  });

  it('D-06: NO_ENCONTRADO al responder muestra mensaje claro y refresca la lista', async () => {
    await renderConConsultas(<Invitaciones />);
    await screen.findByTestId(`invitacion-${INV_CENTRO.id}`);

    respuestaPatch = { status: 404, cuerpo: { error: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } } };
    invitacionesEnServidor = [INV_NORTE];
    await fireEvent.press(screen.getByTestId(`boton-aceptar-${INV_CENTRO.id}`));

    expect(await screen.findByTestId('error-responder-invitacion')).toBeTruthy();
    expect(screen.getByText(t.mensajes.NO_ENCONTRADO)).toBeTruthy();
    expect(haptica.error).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId(`invitacion-${INV_CENTRO.id}`)).toBeNull());
  });

  it('sin conexión al responder muestra el aviso de red y conserva la invitación', async () => {
    await renderConConsultas(<Invitaciones />);
    await screen.findByTestId(`invitacion-${INV_CENTRO.id}`);

    fetchSimulado.mockRejectedValueOnce(new TypeError('Network request failed'));
    await fireEvent.press(screen.getByTestId(`boton-aceptar-${INV_CENTRO.id}`));

    expect(await screen.findByTestId('error-responder-invitacion')).toBeTruthy();
    expect(
      screen.getByText('No hay conexión. Revisa tu internet e intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.getByTestId(`invitacion-${INV_CENTRO.id}`)).toBeTruthy();
  });
});
