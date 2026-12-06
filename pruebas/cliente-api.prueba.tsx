// AUT-04, D-02, D-17: renovacion automatica del token de acceso.
import { almacenSesion } from '@/api/almacen-sesion';
import {
  asegurarTokenVigente,
  ErrorApi,
  escucharSesionInvalida,
  escucharTerminosPendientes,
  pedir,
  urlApi,
  urlArchivo,
} from '@/api/cliente';

const mockAlmacen = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (clave: string, valor: string) => void mockAlmacen.set(clave, valor)),
  getItemAsync: jest.fn(async (clave: string) => mockAlmacen.get(clave) ?? null),
  deleteItemAsync: jest.fn(async (clave: string) => void mockAlmacen.delete(clave)),
}));

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve({
    ok: estado >= 200 && estado < 300,
    status: estado,
    json: () => Promise.resolve(cuerpo),
  } as Response);
}

const vencido = { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Tu sesión venció' } };
const fetchSimulado = jest.fn();

describe('T1.10: cliente HTTP con sesión', () => {
  beforeEach(async () => {
    mockAlmacen.clear();
    fetchSimulado.mockReset();
    globalThis.fetch = fetchSimulado;
    await almacenSesion.guardar({ tokenAcceso: 'acceso-viejo', tokenRenovacion: 'renovacion-1' });
  });

  it('envía el token de acceso en Authorization', async () => {
    fetchSimulado.mockReturnValueOnce(respuesta(200, { datos: { id: 'u1' } }));

    await pedir('/usuarios/yo', { autenticado: true });

    const [, opciones] = fetchSimulado.mock.calls[0];
    expect(opciones.headers.Authorization).toBe('Bearer acceso-viejo');
  });

  it('con TOKEN_VENCIDO renueva una vez y repite la solicitud', async () => {
    fetchSimulado
      .mockReturnValueOnce(respuesta(401, vencido))
      .mockReturnValueOnce(
        respuesta(200, { datos: { tokenAcceso: 'acceso-nuevo', tokenRenovacion: 'renovacion-2' } }),
      )
      .mockReturnValueOnce(respuesta(200, { datos: { id: 'u1' } }));

    const { datos } = await pedir<{ id: string }>('/usuarios/yo', { autenticado: true });

    expect(datos.id).toBe('u1');
    expect(fetchSimulado.mock.calls[1][0]).toBe(`${urlApi()}/autenticacion/renovar`);
    expect(JSON.parse(fetchSimulado.mock.calls[1][1].body)).toEqual({
      tokenRenovacion: 'renovacion-1',
    });
    expect(fetchSimulado.mock.calls[2][1].headers.Authorization).toBe('Bearer acceso-nuevo');
    expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-2');
  });

  it('dos solicitudes vencidas a la vez comparten una sola renovación', async () => {
    fetchSimulado.mockImplementation((url: string) =>
      url.endsWith('/renovar')
        ? respuesta(200, {
            datos: { tokenAcceso: 'acceso-nuevo', tokenRenovacion: 'renovacion-2' },
          })
        : respuesta(
            almacenSesion.tokenAcceso() === 'acceso-nuevo' ? 200 : 401,
            almacenSesion.tokenAcceso() === 'acceso-nuevo' ? { datos: {} } : vencido,
          ),
    );

    await Promise.all([
      pedir('/usuarios/yo', { autenticado: true }),
      pedir('/usuarios/yo', { autenticado: true }),
    ]);

    const renovaciones = fetchSimulado.mock.calls.filter(([url]) => url.endsWith('/renovar'));
    expect(renovaciones).toHaveLength(1);
  });

  it('HU-AUT-02: si la renovación es rechazada borra la sesión y avisa', async () => {
    const alInvalida = jest.fn();
    escucharSesionInvalida(alInvalida);
    fetchSimulado
      .mockReturnValueOnce(respuesta(401, vencido))
      .mockReturnValueOnce(
        respuesta(401, { error: { codigo: 'AUTENTICACION_REQUERIDA', mensaje: '' } }),
      );

    await expect(pedir('/usuarios/yo', { autenticado: true })).rejects.toMatchObject({
      codigo: 'TOKEN_VENCIDO',
    });
    expect(alInvalida).toHaveBeenCalledTimes(1);
    expect(await almacenSesion.tokenRenovacion()).toBeNull();
    escucharSesionInvalida(undefined);
  });

  describe('D-05: solo AUTENTICACION_REQUERIDA borra la sesión local', () => {
    const rechazo = { error: { codigo: 'AUTENTICACION_REQUERIDA', mensaje: '' } };
    const alInvalida = jest.fn();

    beforeEach(() => {
      alInvalida.mockReset();
      escucharSesionInvalida(alInvalida);
    });
    afterEach(() => escucharSesionInvalida(undefined));

    it('en una solicitud autenticada borra la sesión y avisa', async () => {
      fetchSimulado.mockReturnValueOnce(respuesta(401, rechazo));

      await expect(pedir('/usuarios/yo', { autenticado: true })).rejects.toMatchObject({
        codigo: 'AUTENTICACION_REQUERIDA',
      });
      expect(alInvalida).toHaveBeenCalledTimes(1);
      expect(almacenSesion.tokenAcceso()).toBeNull();
      expect(await almacenSesion.tokenRenovacion()).toBeNull();
    });

    it('si el reintento tras una renovación exitosa la recibe, también la borra', async () => {
      fetchSimulado
        .mockReturnValueOnce(respuesta(401, vencido))
        .mockReturnValueOnce(
          respuesta(200, {
            datos: { tokenAcceso: 'acceso-nuevo', tokenRenovacion: 'renovacion-2' },
          }),
        )
        .mockReturnValueOnce(respuesta(401, rechazo));

      await expect(pedir('/usuarios/yo', { autenticado: true })).rejects.toMatchObject({
        codigo: 'AUTENTICACION_REQUERIDA',
      });
      expect(fetchSimulado).toHaveBeenCalledTimes(3);
      expect(alInvalida).toHaveBeenCalledTimes(1);
      expect(await almacenSesion.tokenRenovacion()).toBeNull();
    });

    it('en una solicitud pública (sin token) no la borra', async () => {
      fetchSimulado.mockReturnValueOnce(respuesta(401, rechazo));

      await expect(pedir('/autenticacion/firebase', { metodo: 'POST' })).rejects.toMatchObject({
        codigo: 'AUTENTICACION_REQUERIDA',
      });
      expect(fetchSimulado.mock.calls[0][1].headers.Authorization).toBeUndefined();
      expect(alInvalida).not.toHaveBeenCalled();
      expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');
    });

    it.each([
      [
        'ACCESO_DENEGADO',
        () => respuesta(403, { error: { codigo: 'ACCESO_DENEGADO', mensaje: '' } }),
      ],
      ['SIN_CONEXION', () => Promise.reject(new TypeError('Network request failed'))],
      ['INTERNO', () => respuesta(500, { error: { codigo: 'INTERNO', mensaje: '' } })],
    ])('%s no la borra', async (codigo, simular) => {
      fetchSimulado.mockImplementationOnce(simular);

      await expect(
        pedir('/usuarios/yo', { metodo: 'PATCH', autenticado: true }),
      ).rejects.toMatchObject({ codigo });
      expect(alInvalida).not.toHaveBeenCalled();
      expect(almacenSesion.tokenAcceso()).toBe('acceso-viejo');
      expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');
    });
  });

  it('sin red responde SIN_CONEXION y en __DEV__ registra nombre y mensaje sin URIs ni tokens (RN-27)', async () => {
    const advertir = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      fetchSimulado.mockRejectedValueOnce(
        new Error(
          'Unsupported FormDataPart implementation en file:///cache/foto.jpg con Bearer secreto123',
        ),
      );

      await expect(pedir('/salud')).rejects.toEqual(expect.any(ErrorApi));
      expect(advertir).toHaveBeenCalledTimes(1);
      const [mensaje] = advertir.mock.calls[0] as [string];
      expect(mensaje).toContain('Error');
      expect(mensaje).toContain('Unsupported FormDataPart implementation');
      expect(mensaje).not.toContain('file:///');
      expect(mensaje).not.toContain('secreto123');
    } finally {
      advertir.mockRestore();
    }
  });

  describe('D-53: manejo global de TERMINOS_PENDIENTES (403)', () => {
    const pendientes = {
      error: { codigo: 'TERMINOS_PENDIENTES', mensaje: 'Acepta términos vigentes' },
    };
    const alInvalida = jest.fn();
    const alPendientes = jest.fn();

    beforeEach(() => {
      alInvalida.mockReset();
      alPendientes.mockReset();
      escucharSesionInvalida(alInvalida);
      escucharTerminosPendientes(alPendientes);
    });
    afterEach(() => {
      escucharSesionInvalida(undefined);
      escucharTerminosPendientes(undefined);
    });

    it('avisa a escucharTerminosPendientes sin borrar la sesión', async () => {
      fetchSimulado.mockReturnValueOnce(respuesta(403, pendientes));

      await expect(
        pedir('/usuarios/yo', { metodo: 'PATCH', autenticado: true }),
      ).rejects.toMatchObject({ codigo: 'TERMINOS_PENDIENTES', http: 403 });

      expect(alPendientes).toHaveBeenCalledTimes(1);
      expect(alInvalida).not.toHaveBeenCalled();
      expect(await almacenSesion.tokenRenovacion()).toBe('renovacion-1');
    });

    it('con ignorarTerminosPendientes (PUT token-push) no dispara el aviso global', async () => {
      fetchSimulado.mockReturnValueOnce(respuesta(403, pendientes));

      await expect(
        pedir('/usuarios/yo/token-push', {
          metodo: 'PUT',
          autenticado: true,
          ignorarTerminosPendientes: true,
        }),
      ).rejects.toMatchObject({ codigo: 'TERMINOS_PENDIENTES', http: 403 });

      expect(alPendientes).not.toHaveBeenCalled();
      expect(alInvalida).not.toHaveBeenCalled();
    });
  });

  describe('T5.12: asegurarTokenVigente antes de subir fotos multipart', () => {
    const aBase64Url = (objeto: unknown) =>
      btoa(JSON.stringify(objeto)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const crearJwt = (expSegundos: number) =>
      `${aBase64Url({ alg: 'HS256', typ: 'JWT' })}.${aBase64Url({ sub: 'u1', exp: expSegundos })}.firma`;

    it('si el JWT vence en menos de 60 segundos llama a renovarSesion() antes de continuar', async () => {
      const expPronto = Math.floor(Date.now() / 1000) + 30;
      const jwtNuevo = crearJwt(Math.floor(Date.now() / 1000) + 900);
      await almacenSesion.guardar({
        tokenAcceso: crearJwt(expPronto),
        tokenRenovacion: 'renovacion-1',
      });
      fetchSimulado.mockReturnValueOnce(
        respuesta(200, { datos: { tokenAcceso: jwtNuevo, tokenRenovacion: 'renovacion-2' } }),
      );

      await asegurarTokenVigente();

      expect(fetchSimulado).toHaveBeenCalledTimes(1);
      expect(fetchSimulado.mock.calls[0][0]).toBe(`${urlApi()}/autenticacion/renovar`);
      expect(almacenSesion.tokenAcceso()).toBe(jwtNuevo);
    });

    it('si el JWT todavía tiene más de 60 segundos no renueva', async () => {
      const expLejano = Math.floor(Date.now() / 1000) + 300;
      await almacenSesion.guardar({
        tokenAcceso: crearJwt(expLejano),
        tokenRenovacion: 'renovacion-1',
      });

      await asegurarTokenVigente();

      expect(fetchSimulado).not.toHaveBeenCalled();
    });

    it('si falta tokenAcceso pero hay tokenRenovacion renueva la sesión', async () => {
      await almacenSesion.limpiar();
      mockAlmacen.set('barberly.tokenRenovacion', 'renovacion-1');
      const jwtNuevo = crearJwt(Math.floor(Date.now() / 1000) + 900);
      fetchSimulado.mockReturnValueOnce(
        respuesta(200, { datos: { tokenAcceso: jwtNuevo, tokenRenovacion: 'renovacion-2' } }),
      );

      await asegurarTokenVigente();

      expect(fetchSimulado).toHaveBeenCalledTimes(1);
      expect(almacenSesion.tokenAcceso()).toBe(jwtNuevo);
    });
  });

  describe('urlArchivo', () => {
    const apiOriginal = process.env.EXPO_PUBLIC_URL_API;

    afterEach(() => {
      process.env.EXPO_PUBLIC_URL_API = apiOriginal;
    });

    it('completa rutas relativas usando el origen de EXPO_PUBLIC_URL_API sin duplicar /api/v1', () => {
      process.env.EXPO_PUBLIC_URL_API = 'http://192.168.1.10:3000/api/v1';
      expect(urlArchivo('/api/v1/almacen/barberias/b1/portada.jpg')).toBe(
        'http://192.168.1.10:3000/api/v1/almacen/barberias/b1/portada.jpg',
      );
      expect(urlArchivo('/api/v1/almacen/usuarios/u1/foto.jpg?vence=1&firma=abc')).toBe(
        'http://192.168.1.10:3000/api/v1/almacen/usuarios/u1/foto.jpg?vence=1&firma=abc',
      );
    });

    it('deja pasar URLs absolutas y locales (http/https/file/data) y devuelve null para nulos', () => {
      process.env.EXPO_PUBLIC_URL_API = 'http://192.168.1.10:3000/api/v1';
      expect(urlArchivo('https://cdn.barberly.app/portada.jpg')).toBe(
        'https://cdn.barberly.app/portada.jpg',
      );
      expect(urlArchivo('http://api.prueba/foto.jpg')).toBe('http://api.prueba/foto.jpg');
      expect(urlArchivo('file:///tmp/cache/foto.jpg')).toBe('file:///tmp/cache/foto.jpg');
      expect(urlArchivo('//cdn.externo/foto.jpg')).toBe('//cdn.externo/foto.jpg');
      expect(urlArchivo(null)).toBeNull();
      expect(urlArchivo(undefined)).toBeNull();
    });
  });
});
