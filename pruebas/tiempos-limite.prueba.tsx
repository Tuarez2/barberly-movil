// D-140 (T10.292): tiempos límite de las peticiones y renovación de la sesión sin perderla.
import * as SecureStore from 'expo-secure-store';

import { almacenSesion } from '@/api/almacen-sesion';
import {
  ErrorApi,
  escucharSesionInvalida,
  LIMITE_RENOVACION_MS,
  pedir,
  renovarSesion,
} from '@/api/cliente';
import { crearClienteConsultas } from '@/api/cliente-consultas';
import {
  comprobarSaludYReconectar,
  estaEnLinea,
  fijarRenovacionPendiente,
  reiniciarConexionParaPruebas,
  reportarSinConexion,
} from '@/api/conexion';

const mockAlmacen = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
const alSesionInvalida = jest.fn();

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
  } as unknown as Response;
}

// No responde nunca; solo termina si la abortan, como fetch.
function colgada(_url?: string, init?: RequestInit): Promise<Response> {
  return new Promise((_, rechazar) => {
    init?.signal?.addEventListener('abort', () =>
      rechazar(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
    );
  });
}

// Una renovación que responde cuando la prueba quiere.
function renovacionPendiente() {
  let responder: (valor: Response) => void = () => undefined;
  fetchSimulado.mockImplementationOnce(
    () =>
      new Promise<Response>((resolver) => {
        responder = resolver;
      }),
  );
  return {
    responder: async (status: number, cuerpo?: unknown) => {
      responder(respuesta(status, cuerpo));
      await jest.advanceTimersByTimeAsync(0);
    },
  };
}

const tokensNuevos = { datos: { tokenAcceso: 'acceso-2', tokenRenovacion: 'renovacion-2' } };

// Observa el final de la promesa sin dejar rechazos sueltos.
function seguir<T>(promesa: Promise<T>) {
  const estado: { fin: boolean; error?: ErrorApi; valor?: T } = { fin: false };
  promesa.then(
    (valor) => Object.assign(estado, { fin: true, valor }),
    (error) => Object.assign(estado, { fin: true, error }),
  );
  return estado;
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockAlmacen.clear();
  reiniciarConexionParaPruebas();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  escucharSesionInvalida(alSesionInvalida);
  await almacenSesion.guardar({ tokenAcceso: 'acceso-1', tokenRenovacion: 'renovacion-1' });
});

afterEach(async () => {
  // Ninguna renovación queda viva para el caso siguiente.
  await jest.advanceTimersByTimeAsync(LIMITE_RENOVACION_MS);
  jest.useRealTimers();
});

describe('D-140: límite de cada petición', () => {
  it.each([
    ['leer', 'GET', '/citas/mias', 14_000, 'TIEMPO_AGOTADO'],
    ['guardar', 'POST', '/citas', 25_000, 'SIN_CONFIRMACION'],
    ['entrar', 'POST', '/autenticacion/sesion-firebase', 25_000, 'TIEMPO_AGOTADO'],
    ['pagar', 'POST', '/citas/c1/anticipo', 25_000, 'TIEMPO_AGOTADO'],
  ] as const)(
    '%s espera su límite y no pasa a sin conexión',
    async (_, metodo, ruta, ms, codigo) => {
      fetchSimulado.mockImplementation(colgada);
      const estado = seguir(pedir(ruta, { metodo, autenticado: true }));

      await jest.advanceTimersByTimeAsync(ms - 1);
      expect(estado.fin).toBe(false);
      await jest.advanceTimersByTimeAsync(1);

      expect(estado.error).toMatchObject({ codigo, http: 0 });
      expect(fetchSimulado.mock.calls[0]?.[1].signal?.aborted).toBe(true);
      expect(estaEnLinea()).toBe(true);
    },
  );

  it('subir un archivo tiene 60 s', async () => {
    fetchSimulado.mockImplementation(colgada);
    const estado = seguir(
      pedir('/usuarios/yo/foto', { metodo: 'PUT', cuerpo: new FormData(), autenticado: true }),
    );

    await jest.advanceTimersByTimeAsync(59_999);
    expect(estado.fin).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(estado.error?.codigo).toBe('SIN_CONFIRMACION');
  });

  it('el límite cubre también la lectura de la respuesta', async () => {
    fetchSimulado.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => new Promise(() => undefined),
    } as unknown as Response);
    const estado = seguir(pedir('/citas/mias', { autenticado: true }));

    await jest.advanceTimersByTimeAsync(14_000);

    expect(estado.error?.codigo).toBe('TIEMPO_AGOTADO');
  });

  it('cancelar desde fuera sigue siendo una cancelación, no un tiempo agotado', async () => {
    fetchSimulado.mockImplementation(colgada);
    const control = new AbortController();
    const estado = seguir(pedir('/barberias', { senal: control.signal }));

    control.abort();
    await jest.advanceTimersByTimeAsync(0);

    expect(estado.error?.name).toBe('AbortError');
    expect(estaEnLinea()).toBe(true);
  });

  it('con el reintento automático, leer no pasa de unos 30 s', async () => {
    fetchSimulado.mockImplementation(colgada);
    const cliente = crearClienteConsultas();
    const estado = seguir(
      cliente.fetchQuery({ queryKey: ['lenta'], queryFn: () => pedir('/barberias') }),
    );

    await jest.advanceTimersByTimeAsync(30_000);

    expect(estado.error).toMatchObject({ codigo: 'TIEMPO_AGOTADO' });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    cliente.clear();
  });

  it('al guardar sin respuesta se vuelven a leer los datos', async () => {
    fetchSimulado.mockImplementation(colgada);
    const cliente = crearClienteConsultas();
    cliente.setQueryData(['citas'], []);
    const mutacion = cliente.getMutationCache().build(cliente, {
      mutationFn: () => pedir('/citas', { metodo: 'POST', autenticado: true }),
    });
    const estado = seguir(mutacion.execute(undefined));

    await jest.advanceTimersByTimeAsync(25_000);

    expect(estado.error?.codigo).toBe('SIN_CONFIRMACION');
    expect(cliente.getQueryState(['citas'])?.isInvalidated).toBe(true);
    cliente.clear();
  });

  it('la comprobación de salud se rinde a los 10 s', async () => {
    reportarSinConexion();
    fetchSimulado.mockImplementation(colgada);
    const estado = seguir(comprobarSaludYReconectar());

    await jest.advanceTimersByTimeAsync(10_000);

    expect(estado.valor).toBe(false);
  });
});

describe('D-140: renovar la sesión', () => {
  it('quien espera se rinde a los 15 s sin cerrar sesión, y la respuesta tardía se guarda', async () => {
    const renovacion = renovacionPendiente();
    const primera = seguir(renovarSesion());

    await jest.advanceTimersByTimeAsync(15_000);
    expect(primera.error?.codigo).toBe('TIEMPO_AGOTADO');
    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');

    // Mientras sigue en curso nadie inicia otra con el mismo token.
    const segunda = seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(0);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);

    await renovacion.responder(200, tokensNuevos);
    expect(segunda.valor).toBe(true);
    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-2');
    expect(alSesionInvalida).not.toHaveBeenCalled();
  });

  it('si se cerró sesión, la respuesta tardía no la revive', async () => {
    const renovacion = renovacionPendiente();
    seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(15_000);

    await almacenSesion.limpiar();
    await renovacion.responder(200, tokensNuevos);

    expect(await almacenSesion.tokenRenovacion()).toBeNull();
    expect(almacenSesion.tokenAcceso()).toBeNull();
  });

  it.each([
    ['se cambió de cuenta', 'renovacion-de-b'],
    ['se volvió a entrar', 'renovacion-otra'],
  ])('si %s, la respuesta tardía no pisa la sesión nueva', async (_, nuevo) => {
    const renovacion = renovacionPendiente();
    seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(15_000);

    await almacenSesion.guardar({ tokenAcceso: 'acceso-nuevo', tokenRenovacion: nuevo });
    await renovacion.responder(200, tokensNuevos);

    expect(await almacenSesion.tokenRenovacion()).toBe(nuevo);
    expect(almacenSesion.tokenAcceso()).toBe('acceso-nuevo');
  });

  it('un rechazo tardío de la sesión anterior no borra la nueva', async () => {
    const renovacion = renovacionPendiente();
    seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(15_000);

    await almacenSesion.guardar({ tokenAcceso: 'acceso-b', tokenRenovacion: 'renovacion-b' });
    await renovacion.responder(401, { error: { codigo: 'AUTENTICACION_REQUERIDA' } });

    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-b');
    expect(alSesionInvalida).not.toHaveBeenCalled();
  });

  it.each([500, 429, 408])('un %s no cierra la sesión', async (status) => {
    fetchSimulado.mockResolvedValue(respuesta(status, { error: { codigo: 'INTERNO' } }));
    const estado = seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(0);

    expect(estado.error?.http).toBe(status);
    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');
    expect(alSesionInvalida).not.toHaveBeenCalled();
  });

  it('agotar el límite de la renovación tampoco la cierra, y después se puede reintentar', async () => {
    fetchSimulado.mockImplementationOnce(colgada);
    seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(LIMITE_RENOVACION_MS);
    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');

    fetchSimulado.mockResolvedValue(respuesta(200, tokensNuevos));
    const estado = seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(0);
    expect(estado.valor).toBe(true);
    expect(alSesionInvalida).not.toHaveBeenCalled();
  });

  it.each([403, 404, 407])(
    'un %s sin código de la API (proxy, portal cautivo) no cierra la sesión',
    async (status) => {
      fetchSimulado.mockResolvedValue(respuesta(status));
      const estado = seguir(renovarSesion());
      await jest.advanceTimersByTimeAsync(0);

      expect(estado.error?.http).toBe(status);
      expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');
      expect(alSesionInvalida).not.toHaveBeenCalled();
    },
  );

  it('si se está cerrando sesión, una renovación que empieza entonces no la revive', async () => {
    const borrado = jest.mocked(SecureStore.deleteItemAsync);
    const normal = borrado.getMockImplementation()!;
    borrado.mockImplementationOnce(
      (clave) => new Promise<void>((resolver) => setTimeout(() => resolver(normal(clave)), 1_000)),
    );
    fetchSimulado.mockResolvedValue(respuesta(200, tokensNuevos));

    const cierre = almacenSesion.limpiar();
    const estado = seguir(renovarSesion());
    await jest.advanceTimersByTimeAsync(1_000);
    await cierre;

    expect(estado.valor).toBe(false);
    expect(fetchSimulado).not.toHaveBeenCalled();
    expect(almacenSesion.tokenAcceso()).toBeNull();
  });

  it.each(['TOKEN_VENCIDO', 'AUTENTICACION_REQUERIDA'])(
    'una petición de A que responde %s con B dentro no se repite ni borra la sesión de B',
    async (codigo) => {
      const vieja = renovacionPendiente();
      const estado = seguir(pedir('/citas', { metodo: 'POST', autenticado: true }));
      await jest.advanceTimersByTimeAsync(0);

      await almacenSesion.guardar({
        tokenAcceso: 'acceso-b',
        tokenRenovacion: 'renovacion-b',
        usuario: { id: 'usuario-b' },
      });
      await vieja.responder(401, { error: { codigo } });

      expect(estado.error?.codigo).toBe(codigo);
      expect(fetchSimulado).toHaveBeenCalledTimes(1);
      expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-b');
      expect(alSesionInvalida).not.toHaveBeenCalled();
    },
  );

  it('con la renovación pendiente no sale ninguna petición sin token', async () => {
    await almacenSesion.limpiar();
    mockAlmacen.set('barberly.tokenRenovacion', 'renovacion-1');
    fijarRenovacionPendiente(true);
    fetchSimulado.mockResolvedValue(respuesta(500, { error: { codigo: 'INTERNO' } }));

    const estado = seguir(pedir('/usuarios/yo', { autenticado: true }));
    await jest.advanceTimersByTimeAsync(0);

    expect(estado.error?.http).toBe(500);
    expect(fetchSimulado.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      '/api/v1/autenticacion/renovar',
    ]);
  });
});
