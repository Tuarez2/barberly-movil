// E4D.G, T10.30 (AGE-01, AGE-02, BUS-05, D-26, D-82):
// Pruebas de chips de marca del cliente en la agenda del barbero (sin usar rojo de botón principal
// en "Ausencias") y deep link barlis://barberias/:id sin sesión con retorno al detalle al entrar.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import LayoutCliente from '../app/(cliente)/_layout';
import { renderConConsultas } from './utilidades';
import Inicio from '../app/index';
import { MarcaClienteChip } from '@/componentes/marca-cliente';
import {
  consumirDestinoPendiente,
  esRutaBarberiaDeepLink,
  guardarDestinoPendiente,
  limpiarDestinoPendiente,
  verDestinoPendiente,
} from '@/sesion/destino-pendiente';
import { colores } from '@/tema/colores';

const mockRedirecciones: string[] = [];
let mockRuta = '/barberias/11111111-1111-4111-8111-111111111111';
let mockEstadoSesion: 'sin-sesion' | 'con-sesion' = 'sin-sesion';
let mockPerfilCompleto = true;
let mockTerminosVigentes = true;

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirecciones.push(href);
    return null;
  },
  Stack: () => null,
  usePathname: () => mockRuta,
  useSegments: () => ['(cliente)'],
  useNavigation: () => undefined,
  // Un replace al destino cuenta como la navegación a él (el reset de la pila no existe aquí).
  useRouter: () => ({ replace: (ruta: string) => void mockRedirecciones.push(ruta) }),
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  useSesion: () => ({
    estado: mockEstadoSesion,
    perfil:
      mockEstadoSesion === 'con-sesion'
        ? {
            id: 'u1',
            // D-116: sin un nombre válido el cliente pasa por Completa tu perfil.
            nombre: mockPerfilCompleto ? 'Ana Pérez' : 'Cliente',
            telefono: null,
            perfilCompleto: mockPerfilCompleto,
            terminosVigentes: mockTerminosVigentes,
            membresias: [],
          }
        : null,
    activa: mockEstadoSesion === 'con-sesion' ? null : undefined,
    eleccionUsoPendiente: false,
    errorPerfil: null,
    reintentar: jest.fn(),
    salir: jest.fn(),
  }),
}));

const ID_BARBERIA = '11111111-1111-4111-8111-111111111111';
const RUTA_PERFIL = `/barberias/${ID_BARBERIA}/barberos/22222222-2222-4222-8222-222222222222`;

describe('T10.30 (D-82): MarcaClienteChip en la app del barbero', () => {
  it('renderiza las 4 marcas con sus textos exactos y no muestra nada con null', async () => {
    const { rerender } = await render(<MarcaClienteChip marca={null} />);
    expect(screen.queryByText('Primera visita')).toBeNull();

    await rerender(<MarcaClienteChip marca="PRIMERA_VISITA" />);
    expect(screen.getByText('Primera visita')).toBeTruthy();

    await rerender(<MarcaClienteChip marca="FRECUENTE" />);
    expect(screen.getByText('Frecuente')).toBeTruthy();

    await rerender(<MarcaClienteChip marca="VOLVIO" />);
    expect(screen.getByText('Volvió')).toBeTruthy();

    await rerender(<MarcaClienteChip marca="AUSENCIAS" />);
    const textoAusencias = screen.getByText('Ausencias');
    const chipAusencias = screen.getByTestId('marca-cliente-ausencias');
    const estiloTexto = StyleSheet.flatten(textoAusencias.props.style);
    const estiloChip = StyleSheet.flatten(chipAusencias.props.style);

    // §2 / D-82: "Ausencias" usa tono aviso, nunca el rojo de botón principal.
    expect(estiloTexto.color).toBe(colores.claro.colorAviso);
    expect(estiloTexto.color).not.toBe(colores.claro.colorPrimario);
    expect(estiloChip.backgroundColor).not.toBe(colores.claro.colorPrimario);
  });
});

describe('T10.115 (D-109): retorno al perfil de barbero', () => {
  beforeEach(() => {
    limpiarDestinoPendiente();
    mockRedirecciones.length = 0;
    mockRuta = RUTA_PERFIL;
    mockEstadoSesion = 'con-sesion';
    mockPerfilCompleto = true;
    mockTerminosVigentes = true;
  });

  it.each([
    { estado: 'sin-sesion', incompleto: false, terminos: true, destino: '/bienvenida' },
    { estado: 'con-sesion', incompleto: true, terminos: true, destino: '/completar-perfil' },
    { estado: 'con-sesion', incompleto: false, terminos: false, destino: '/aceptar-terminos' },
  ] as const)(
    'retoma el enlace si el acceso pasa por $destino',
    async ({ estado, incompleto, terminos, destino }) => {
      mockEstadoSesion = estado;
      mockPerfilCompleto = !incompleto;
      mockTerminosVigentes = terminos;
      await renderConConsultas(<LayoutCliente />);
      expect(mockRedirecciones).toEqual([destino]);
      expect(verDestinoPendiente()).toBe(RUTA_PERFIL);

      mockEstadoSesion = 'con-sesion';
      mockPerfilCompleto = true;
      mockTerminosVigentes = true;
      mockRedirecciones.length = 0;
      await render(<Inicio />);
      expect(mockRedirecciones).toEqual([RUTA_PERFIL]);
      expect(verDestinoPendiente()).toBeNull();
    },
  );

  it('entra con sesión vigente y descarta destinos que no sean rutas internas exactas', async () => {
    await renderConConsultas(<LayoutCliente />);
    expect(mockRedirecciones).toEqual([]);
    for (const ruta of [
      `https://ajeno.example${RUTA_PERFIL}`,
      `${RUTA_PERFIL}/trabajos`,
      `${RUTA_PERFIL}?extra=otro`,
      `/barberias/${ID_BARBERIA}/barberos/invalido`,
    ]) {
      guardarDestinoPendiente(ruta);
    }
    expect(verDestinoPendiente()).toBeNull();
  });
});

describe('T10.30 (D-82): deep link barlis://barberias/:id sin sesión', () => {
  beforeEach(() => {
    limpiarDestinoPendiente();
  });

  it('guarda y consume solo rutas internas válidas /barberias/<uuid>', () => {
    const rutaValida = `/barberias/${ID_BARBERIA}`;
    expect(esRutaBarberiaDeepLink(rutaValida)).toBe(true);
    expect(esRutaBarberiaDeepLink('https://malicioso.ejemplo/barberias/123')).toBe(false);
    expect(esRutaBarberiaDeepLink('/barberias/no-es-uuid')).toBe(false);
    expect(esRutaBarberiaDeepLink('/agenda/hoy')).toBe(false);

    guardarDestinoPendiente('https://malicioso.ejemplo');
    expect(verDestinoPendiente()).toBeNull();

    guardarDestinoPendiente(rutaValida);
    expect(verDestinoPendiente()).toBe(rutaValida);
    expect(consumirDestinoPendiente()).toBe(rutaValida);
    // Se consume una sola vez para no quedar atrapado en un bucle.
    expect(consumirDestinoPendiente()).toBeNull();
  });

  it('sin sesión guarda /barberias/:id, redirige a /bienvenida y al entrar vuelve al detalle de esa barbería', async () => {
    mockRedirecciones.length = 0;
    mockRuta = `/barberias/${ID_BARBERIA}`;
    mockEstadoSesion = 'sin-sesion';

    await renderConConsultas(<LayoutCliente />);
    expect(mockRedirecciones).toEqual(['/bienvenida']);
    expect(verDestinoPendiente()).toBe(`/barberias/${ID_BARBERIA}`);

    // Al iniciar sesión como cliente, app/index.tsx consume el destino y redirige directo a la barbería.
    mockRedirecciones.length = 0;
    mockEstadoSesion = 'con-sesion';
    await render(<Inicio />);
    expect(mockRedirecciones).toEqual([`/barberias/${ID_BARBERIA}`]);
    expect(verDestinoPendiente()).toBeNull();
  });
});
