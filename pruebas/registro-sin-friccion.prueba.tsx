// E4D.AH (D-116): Registro sin fricción. Orden de la pantalla, un solo botón principal, sin teléfono,
// requisitos de la contraseña en vivo, Google (éxito, cancelado, error), la casilla de términos como
// una fila con enlaces aparte, y la regla única de «Completa tu perfil».
import { fireEvent, render, screen } from '@testing-library/react-native';

import { soltarFrenos } from '@/utilidades/freno';
import type { PerfilUsuario } from '@/api/contrato';
import { entrarConGoogle } from '@/firebase/acceso';
import {
  datosFaltantesDelPerfil,
  debeElegirUso,
  perfilNecesitaCompletar,
} from '@/sesion/perfil-requerido';
import { listaRequisitosClave, requisitosDeClave } from '@/perfil/clave-nueva';
import { RequisitosClave } from '@/componentes/requisitos-clave';
import { colores } from '@/tema';

import Registro from '../app/(autenticacion)/registro';
import { renderConConsultas } from './utilidades';

const mockReemplazar = jest.fn();
const mockEmpujar = jest.fn();
const mockEntrar = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    replace: mockReemplazar,
    back: jest.fn(),
    push: mockEmpujar,
    canGoBack: () => true,
  }),
  Redirect: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/firebase/acceso', () => ({
  CODIGOS_ACCESO: { googleCancelado: 'google/cancelado' },
  entrarConGoogle: jest.fn(),
  registrarConCorreo: jest.fn(),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({ entrar: mockEntrar }),
}));

const BASE: PerfilUsuario = {
  id: 'u1',
  nombre: 'Ana Pérez',
  correo: 'ana@barberly.test',
  telefono: null,
  urlFoto: null,
  perfilCompleto: false,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: null,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-05T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [],
};
const MEMBRESIA = {
  id: 'm1',
  rol: 'BARBERO' as const,
  barberoId: 'b1',
  puedeEditarHorario: false,
  barberia: { id: 'bar1', nombre: 'La Navaja' },
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('D-116: pantalla de Registro', () => {
  it('muestra nombre, correo, contraseña, términos y un solo botón principal, sin Google ni teléfono', async () => {
    await renderConConsultas(<Registro />);

    expect(screen.getByText('Crea tu cuenta')).toBeTruthy();
    // D-116: Google ya no está en el Registro (queda en Bienvenida, Iniciar sesión y la hoja).
    expect(screen.queryByTestId('boton-google')).toBeNull();
    expect(screen.queryByTestId('aviso-google')).toBeNull();
    expect(screen.queryByText('Continuar con Google')).toBeNull();
    expect(screen.queryByText('o con tu correo', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('campo-telefono')).toBeNull();
    expect(screen.queryByTestId('icono-correo-registro')).toBeNull();
    expect(screen.getAllByTestId('boton-registro')).toHaveLength(1);
    expect(screen.getByTestId('enlace-ir-iniciar-sesion')).toBeTruthy();
    expect(entrarConGoogle).not.toHaveBeenCalled();

    // El orden en pantalla: campos, términos, botón, enlace.
    const arbol = JSON.stringify(screen.toJSON());
    const posicion = (id: string) => arbol.indexOf(`"testID":"${id}"`);
    const orden = [
      'campo-nombre',
      'campo-correo',
      'campo-clave',
      'casilla-terminos',
      'boton-registro',
      'enlace-ir-iniciar-sesion',
    ].map(posicion);
    expect(orden.every((p) => p >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
  });

  it('el teclado avanza Nombre → Correo → Contraseña y «Listo» envía', async () => {
    await renderConConsultas(<Registro />);
    expect(screen.getByTestId('campo-nombre').props.returnKeyType).toBe('next');
    expect(screen.getByTestId('campo-correo').props.returnKeyType).toBe('next');
    expect(screen.getByTestId('campo-clave').props.returnKeyType).toBe('done');
  });

  it('los requisitos de la contraseña se ven desde el inicio y se marcan al cumplirse', async () => {
    await renderConConsultas(<Registro />);
    expect(screen.getByText('8 caracteres o más')).toBeTruthy();
    expect(screen.getByText('Una letra y un número')).toBeTruthy();
    expect(screen.queryByText(/coinciden/i)).toBeNull();
    expect(screen.getByTestId('requisito-clave-minimo').props.accessibilityLabel).toMatch(
      /^Pendiente/,
    );

    await fireEvent.changeText(screen.getByTestId('campo-clave'), 'abcdefgh');
    expect(screen.getByTestId('requisito-clave-minimo').props.accessibilityLabel).toMatch(
      /^Cumplido/,
    );
    expect(screen.getByTestId('requisito-clave-formato').props.accessibilityLabel).toMatch(
      /^Pendiente/,
    );

    await fireEvent.changeText(screen.getByTestId('campo-clave'), 'abcdefg1');
    expect(screen.getByTestId('requisito-clave-formato').props.accessibilityLabel).toMatch(
      /^Cumplido/,
    );
  });
});

describe('D-116: casilla de términos en una sola frase', () => {
  it('tocar cualquier parte de la fila marca la casilla; los enlaces abren el documento sin marcarla', async () => {
    await renderConConsultas(<Registro />);
    const casilla = () => screen.getByTestId('casilla-terminos').props.accessibilityState?.checked;
    expect(casilla()).toBe(false);

    await fireEvent.press(screen.getByTestId('casilla-terminos-fila'));
    expect(casilla()).toBe(true);
    soltarFrenos();
    await fireEvent.press(screen.getByTestId('casilla-terminos-fila'));
    expect(casilla()).toBe(false);

    soltarFrenos();
    await fireEvent.press(screen.getByTestId('enlace-terminos'));
    expect(mockEmpujar).toHaveBeenLastCalledWith('/legal/terminos');
    soltarFrenos();
    await fireEvent.press(screen.getByTestId('enlace-privacidad'));
    expect(mockEmpujar).toHaveBeenLastCalledWith('/legal/privacidad');
    expect(casilla()).toBe(false);
  });

  it('la casilla y cada enlace son elementos separados para el lector de pantalla', async () => {
    await renderConConsultas(<Registro />);
    expect(screen.getByTestId('casilla-terminos').props.accessibilityRole).toBe('checkbox');
    expect(screen.getByTestId('enlace-terminos').props.accessibilityRole).toBe('link');
    expect(screen.getByTestId('enlace-privacidad').props.accessibilityRole).toBe('link');
    expect(screen.getByTestId('casilla-terminos-fila').props.accessible).toBe(false);
  });

  it('los datos escritos se conservan al abrir un documento legal (la pantalla sigue montada)', async () => {
    await renderConConsultas(<Registro />);
    await fireEvent.changeText(screen.getByTestId('campo-nombre'), 'Ana Pérez');
    await fireEvent.changeText(screen.getByTestId('campo-correo'), 'ana@barberly.test');
    await fireEvent.press(screen.getByTestId('enlace-terminos'));

    expect(screen.getByTestId('campo-nombre').props.value).toBe('Ana Pérez');
    expect(screen.getByTestId('campo-correo').props.value).toBe('ana@barberly.test');
  });
});

describe('D-116: RequisitosClave', () => {
  it('lo cumplido usa color de éxito y marca; lo pendiente no, y el texto lo dice (no solo color)', async () => {
    await render(
      <RequisitosClave requisitos={listaRequisitosClave(requisitosDeClave('abcdefg1'))} />,
    );
    const cumplido = screen.getByTestId('requisito-clave-minimo');
    expect(cumplido.props.accessibilityLabel).toMatch(/^Cumplido/);
    expect(JSON.stringify(screen.toJSON())).toContain(colores.claro.colorExito);
  });

  it('requisitosDeClave coincide con la regla de Cambiar contraseña', () => {
    expect(requisitosDeClave('')).toEqual({ minimoCaracteres: false, letraYNumero: false });
    expect(requisitosDeClave('abcdefgh')).toEqual({ minimoCaracteres: true, letraYNumero: false });
    expect(requisitosDeClave('abc1')).toEqual({ minimoCaracteres: false, letraYNumero: true });
    expect(requisitosDeClave('abcdefg1')).toEqual({ minimoCaracteres: true, letraYNumero: true });
    expect(listaRequisitosClave(requisitosDeClave('a')).map((r) => r.id)).toEqual([
      'minimo',
      'formato',
    ]);
    expect(
      listaRequisitosClave({ ...requisitosDeClave('a'), coinciden: true }).map((r) => r.id),
    ).toEqual(['minimo', 'formato', 'coinciden']);
  });
});

describe('D-116: regla única de «Completa tu perfil»', () => {
  it('un cliente sin membresías con nombre válido no necesita completar nada, aunque no tenga teléfono', () => {
    expect(datosFaltantesDelPerfil(BASE)).toEqual({ nombre: false, telefono: false });
    expect(perfilNecesitaCompletar(BASE)).toBe(false);
  });

  it.each(['', '  ', 'Cliente', 'Usuario'])('el nombre «%s» pide el nombre', (nombre) => {
    expect(datosFaltantesDelPerfil({ ...BASE, nombre })).toEqual({
      nombre: true,
      telefono: false,
    });
    expect(perfilNecesitaCompletar({ ...BASE, nombre })).toBe(true);
  });

  it('con cualquier membresía sin teléfono pide el teléfono; con teléfono, nada', () => {
    const conMembresia = { ...BASE, membresias: [MEMBRESIA] };
    expect(datosFaltantesDelPerfil(conMembresia)).toEqual({ nombre: false, telefono: true });
    expect(perfilNecesitaCompletar(conMembresia)).toBe(true);
    expect(perfilNecesitaCompletar({ ...conMembresia, telefono: '+593991234567' })).toBe(false);
    const propietario = { ...BASE, membresias: [{ ...MEMBRESIA, rol: 'PROPIETARIO' as const }] };
    expect(datosFaltantesDelPerfil(propietario).telefono).toBe(true);
  });

  it('puede faltar nombre y teléfono a la vez', () => {
    expect(
      datosFaltantesDelPerfil({ ...BASE, nombre: 'Cliente', membresias: [MEMBRESIA] }),
    ).toEqual({ nombre: true, telefono: true });
  });

  it('«¿Cómo usarás?» solo sin membresías, sin teléfono y sin haberla visto', () => {
    expect(debeElegirUso(BASE, false)).toBe(true);
    expect(debeElegirUso(BASE, true)).toBe(false);
    expect(debeElegirUso({ ...BASE, telefono: '+593991234567' }, false)).toBe(false);
    expect(debeElegirUso({ ...BASE, membresias: [MEMBRESIA] }, false)).toBe(false);
  });
});
