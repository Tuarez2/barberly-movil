// E4D.AF (T10.146, D-114): Bandeja Premium — accionDeAviso, contador meta.noLeidas, mezcla de
// filas leídas/no leídas sin salto de altura, iconos/colores en claro y oscuro, bloqueo/error en
// Reservar de nuevo, vacío por rol y 360 con letra 1,3.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import type { MembresiaUsuario, NotificacionUsuario, PerfilUsuario } from '@/api/contrato';
import { presentacionIconoAviso } from '@/notificaciones/fila-notificacion';
import { PantallaNotificaciones } from '@/notificaciones/pantalla-notificaciones';
import { accionDeAviso } from '@/notificaciones/push';
import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';
import { colores, espacios, ForzarModo, tipografia } from '@/tema';
import { textos } from '@/textos';

import { crearClienteConsultas, pausarRespuestas, renderConConsultas } from './utilidades';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);

let mockPerfil: PerfilUsuario;
let mockActiva: MembresiaUsuario | null = null;

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';
const SERVICIO_ID = '22222222-2222-4222-8222-222222222222';
const BARBERO_ID = '33333333-3333-4333-8333-333333333333';
const CITA_ID = '44444444-4444-4444-8444-444444444444';
const BLOQUEO_ID = '55555555-5555-4555-8555-555555555555';

const MEMBRESIA_BARBERO: MembresiaUsuario = {
  id: 'm-barbero-1',
  rol: 'BARBERO',
  barberoId: BARBERO_ID,
  puedeEditarHorario: false,
  barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
};

let mockPerderFoco: (() => void) | undefined;
jest.mock('expo-router', () => ({
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      const limpiar = efecto();
      mockPerderFoco = () => limpiar?.();
      return limpiar;
    }, [efecto]),
  useRouter: () => ({
    push: mockPush,
    navigate: mockNavigate,
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    estado: 'con-sesion',
    perfil: mockPerfil,
    activa: mockActiva,
  }),
}));

function crearPerfil(notificacionesNoLeidas = 0): PerfilUsuario {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Andrés Molina',
    correo: 'andres@barlis.test',
    telefono: '+593981000101',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '2026-12',
    consentimientoIaEn: null,
    pruebasIaRestantes: 6,
    renuevaEn: '2027-01-01T05:00:00.000Z',
    notificacionesNoLeidas,
    membresias: mockActiva ? [mockActiva] : [],
  };
}

function crearAviso(id: string, cambios: Partial<NotificacionUsuario> = {}): NotificacionUsuario {
  return {
    id,
    tipo: 'CITA_CREADA',
    titulo: 'Nueva cita',
    cuerpo: 'Fade clásico en Barbería Centro',
    datos: { tipo: 'CITA_CREADA', citaId: CITA_ID },
    leidaEn: null,
    creadoEn: new Date().toISOString(),
    ...cambios,
  };
}

function respuesta(status: number, cuerpo?: unknown): Response {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();
const fetchOriginal = globalThis.fetch;

async function renderConCliente(elemento: ReactElement) {
  const cliente = crearClienteConsultas();
  cliente.setQueryData(CLAVE_PERFIL, mockPerfil);
  const resultado = await renderConConsultas(elemento, cliente);
  return { ...resultado, cliente };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockActiva = null;
  mockPerfil = crearPerfil(0);
  mockCanGoBack.mockReturnValue(true);
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

describe('E4D.AF (T10.146, D-114): accionDeAviso', () => {
  const ahoraMediodia = new Date('2026-12-21T17:00:00.000Z'); // 12:00 en America/Guayaquil

  it('HORARIO_LIBERADO: hoy y futura devuelven «Ver horarios», pasada devuelve null', () => {
    const base = {
      tipo: 'HORARIO_LIBERADO',
      barberiaId: BARBERIA_ID,
      servicioId: SERVICIO_ID,
    };

    expect(
      accionDeAviso(
        { ...base, fecha: '2026-12-20' },
        { comoBarbero: false, leida: false, ahora: ahoraMediodia, zona: 'America/Guayaquil' },
      ),
    ).toBeNull();

    expect(
      accionDeAviso(
        { ...base, fecha: '2026-12-21' },
        { comoBarbero: false, leida: false, ahora: ahoraMediodia, zona: 'America/Guayaquil' },
      ),
    ).toBe('Ver horarios');

    expect(
      accionDeAviso(
        { ...base, fecha: '2026-12-24' },
        { comoBarbero: false, leida: true, ahora: ahoraMediodia, zona: 'America/Guayaquil' },
      ),
    ).toBe('Ver horarios');
  });

  it('HORARIO_LIBERADO a las 20:00 de Guayaquil (ya día siguiente en UTC) sigue reconociendo la fecha de hoy', () => {
    // 2026-12-22T01:00:00.000Z === 2026-12-21 20:00 en America/Guayaquil (UTC-5).
    const ochoNocheGuayaquil = new Date('2026-12-22T01:00:00.000Z');
    const avisoHoy = {
      tipo: 'HORARIO_LIBERADO',
      barberiaId: BARBERIA_ID,
      servicioId: SERVICIO_ID,
      fecha: '2026-12-21',
    };

    expect(
      accionDeAviso(avisoHoy, {
        comoBarbero: false,
        leida: false,
        ahora: ochoNocheGuayaquil,
        zona: 'America/Guayaquil',
      }),
    ).toBe('Ver horarios');
  });

  it('RESENA_SOLICITADA cambia de «Calificar visita» (sin leer) a «Abrir reseña» (leída)', () => {
    const aviso = { tipo: 'RESENA_SOLICITADA', citaId: CITA_ID, barberiaId: BARBERIA_ID };
    expect(accionDeAviso(aviso, { comoBarbero: false, leida: false })).toBe('Calificar visita');
    expect(accionDeAviso(aviso, { comoBarbero: false, leida: true })).toBe('Abrir reseña');
  });

  it('TOCA_VOLVER devuelve «Reservar de nuevo» y otros tipos devuelven null', () => {
    expect(
      accionDeAviso(
        {
          tipo: 'TOCA_VOLVER',
          barberiaId: BARBERIA_ID,
          barberoId: BARBERO_ID,
          servicioId: SERVICIO_ID,
        },
        { comoBarbero: false, leida: false },
      ),
    ).toBe('Reservar de nuevo');

    for (const datos of [
      { tipo: 'CITA_CREADA', citaId: CITA_ID },
      { tipo: 'CITA_CANCELADA', citaId: CITA_ID },
      { tipo: 'RECORDATORIO_CITA', citaId: CITA_ID },
      { tipo: 'CITA_SERVICIO_CAMBIADO', citaId: CITA_ID },
      { tipo: 'BLOQUEO_RECHAZADO', barberiaId: BARBERIA_ID, bloqueoId: BLOQUEO_ID },
      { tipo: 'BLOQUEO_CREADO', barberiaId: BARBERIA_ID, bloqueoId: BLOQUEO_ID },
    ]) {
      expect(accionDeAviso(datos, { comoBarbero: false, leida: false })).toBeNull();
    }
  });

  it('devuelve null con datos inválidos o en modo barbero', () => {
    const invalidos = [
      null,
      undefined,
      {},
      {
        tipo: 'HORARIO_LIBERADO',
        barberiaId: 'no-uuid',
        servicioId: SERVICIO_ID,
        fecha: '2026-12-25',
      },
      {
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_ID,
        servicioId: SERVICIO_ID,
        fecha: '2026-02-31',
      },
      { tipo: 'RESENA_SOLICITADA', citaId: '', barberiaId: BARBERIA_ID },
      {
        tipo: 'TOCA_VOLVER',
        barberiaId: BARBERIA_ID,
        barberoId: 'invalido',
        servicioId: SERVICIO_ID,
      },
    ];
    for (const dato of invalidos) {
      expect(accionDeAviso(dato, { comoBarbero: false, leida: false })).toBeNull();
    }

    const validosCliente = [
      {
        tipo: 'HORARIO_LIBERADO',
        barberiaId: BARBERIA_ID,
        servicioId: SERVICIO_ID,
        fecha: '2026-12-25',
      },
      { tipo: 'RESENA_SOLICITADA', citaId: CITA_ID, barberiaId: BARBERIA_ID },
      {
        tipo: 'TOCA_VOLVER',
        barberiaId: BARBERIA_ID,
        barberoId: BARBERO_ID,
        servicioId: SERVICIO_ID,
      },
    ];
    for (const dato of validosCliente) {
      expect(
        accionDeAviso(dato, {
          comoBarbero: true,
          leida: false,
          ahora: ahoraMediodia,
          zona: 'America/Guayaquil',
        }),
      ).toBeNull();
    }
  });
});

describe('E4D.AF (T10.146, D-114): iconos y colores por tipo en claro y oscuro', () => {
  it.each(['claro', 'oscuro'] as const)(
    'aplica los iconos y tokens de color correctos en modo %s',
    (modo) => {
      const paleta = colores[modo];
      expect(presentacionIconoAviso('CITA_CANCELADA', paleta)).toEqual({
        icono: 'alerta',
        color: paleta.colorError,
      });
      expect(presentacionIconoAviso('BLOQUEO_RECHAZADO', paleta)).toEqual({
        icono: 'candado',
        color: paleta.colorError,
      });
      // D-126: íconos en gris; rojo solo cancelada y bloqueo rechazado; latón solo la estrella.
      expect(presentacionIconoAviso('HORARIO_LIBERADO', paleta)).toEqual({
        icono: 'reloj',
        color: paleta.colorTextoSecundario,
      });
      expect(presentacionIconoAviso('RESENA_SOLICITADA', paleta)).toEqual({
        icono: 'estrella',
        color: paleta.colorAcentoTexto,
      });
      expect(presentacionIconoAviso('TOCA_VOLVER', paleta)).toEqual({
        icono: 'tijera',
        color: paleta.colorTextoSecundario,
      });
      expect(presentacionIconoAviso('CITA_CREADA', paleta)).toEqual({
        icono: 'calendario',
        color: paleta.colorTextoSecundario,
      });
      expect(presentacionIconoAviso('RECORDATORIO_CITA', paleta)).toEqual({
        icono: 'campana',
        color: paleta.colorTextoSecundario,
      });
    },
  );
});

describe('E4D.AF (T10.146, D-114): Bandeja Premium', () => {
  it('usa meta.noLeidas aunque sea mayor que las filas cargadas, y recurre a perfil.notificacionesNoLeidas si falta', async () => {
    const aviso1 = crearAviso('n-1', { leidaEn: null });
    const aviso2 = crearAviso('n-2', { leidaEn: new Date().toISOString() });

    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [aviso1, aviso2],
        meta: { limite: 20, siguienteCursor: null, noLeidas: 12 },
      }),
    );
    mockPerfil = crearPerfil(1);

    const vista1 = await renderConCliente(<PantallaNotificaciones />);
    const contador = await screen.findByTestId('contador-sin-leer');
    expect(contador).toHaveTextContent('12 sin leer');
    expect(StyleSheet.flatten(contador.props.style).color).toBe(colores.claro.colorTextoSecundario);
    expect(screen.getByTestId('boton-marcar-todas')).toBeTruthy();

    // En 360 / letra 1,3, la barra permite envolver a dos líneas sin truncar.
    const barra = screen.getByTestId('barra-sin-leer');
    expect(StyleSheet.flatten(barra.props.style)).toMatchObject({ flexWrap: 'wrap' });
    expect(contador.props.numberOfLines).toBeUndefined();
    await vista1.unmount();

    // Sin meta.noLeidas → usa perfil.notificacionesNoLeidas (nunca el conteo de filas cargadas).
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [aviso2],
        meta: { limite: 20, siguienteCursor: null },
      }),
    );
    mockPerfil = crearPerfil(4);
    const vista2 = await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByTestId('contador-sin-leer')).toHaveTextContent('4 sin leer');
    await vista2.unmount();

    // Con 1 sin leer usa singular «1 sin leer»; con 0 dice «Todo leído» y no hay botón (D-126).
    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [aviso1],
        meta: { limite: 20, siguienteCursor: null, noLeidas: 1 },
      }),
    );
    const vista3 = await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByTestId('contador-sin-leer')).toHaveTextContent('1 sin leer');
    await vista3.unmount();

    fetchSimulado.mockResolvedValueOnce(
      respuesta(200, {
        datos: [aviso2],
        meta: { limite: 20, siguienteCursor: null, noLeidas: 0 },
      }),
    );
    mockPerfil = crearPerfil(0);
    await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByTestId('notificacion-n-2')).toBeTruthy();
    expect(screen.getByTestId('barra-sin-leer')).toBeTruthy();
    expect(screen.getByTestId('texto-todo-leido')).toHaveTextContent('Todo leído');
    expect(screen.queryByTestId('contador-sin-leer')).toBeNull();
    expect(screen.queryByTestId('boton-marcar-todas')).toBeNull();
  });

  it('botón ajustes abre Avisos de su grupo (cliente y barbero) y conserva candado en BLOQUEO_RECHAZADO', async () => {
    fetchSimulado.mockResolvedValue(
      respuesta(200, {
        datos: [
          crearAviso('n-bloq', {
            tipo: 'BLOQUEO_RECHAZADO',
            titulo: 'Bloqueo rechazado',
            cuerpo: 'Tu bloqueo no fue aprobado.',
            datos: { tipo: 'BLOQUEO_RECHAZADO', barberiaId: BARBERIA_ID, bloqueoId: BLOQUEO_ID },
          }),
        ],
        meta: { limite: 20, siguienteCursor: null, noLeidas: 1 },
      }),
    );

    const vistaCliente = await renderConCliente(<PantallaNotificaciones />);
    const ajustesCliente = await screen.findByTestId('boton-ajustes-avisos');
    expect(ajustesCliente.props.accessibilityLabel).toBe(textos.notificaciones.ajustesAvisos);
    await fireEvent.press(ajustesCliente);
    expect(mockPush).toHaveBeenCalledWith('/(cliente)/perfil/notificaciones');
    await vistaCliente.unmount();

    mockActiva = MEMBRESIA_BARBERO;
    mockPerfil = crearPerfil(1);
    await renderConCliente(
      <ForzarModo modo="oscuro">
        <PantallaNotificaciones />
      </ForzarModo>,
    );
    await fireEvent.press(await screen.findByTestId('boton-ajustes-avisos'));
    expect(mockPush).toHaveBeenCalledWith('/(barbero)/agenda/perfil/notificaciones');
    const filaBloqueo = await screen.findByTestId('notificacion-n-bloq');
    expect(
      within(filaBloqueo).getByTestId('icono-candado', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
  });

  it('filas iguales (sin tarjeta, con separador) leídas o no, y marca la misma fila sin que nada se mueva', async () => {
    const ahora = new Date();
    let avisoResena = crearAviso('n-1', {
      tipo: 'RESENA_SOLICITADA',
      titulo: '¿Cómo te fue?',
      cuerpo: 'Cuéntanos qué tal estuvo tu visita',
      datos: { tipo: 'RESENA_SOLICITADA', citaId: CITA_ID, barberiaId: BARBERIA_ID },
      leidaEn: null,
      creadoEn: ahora.toISOString(),
    });
    const leidaEnMedio = crearAviso('n-2', {
      titulo: 'Recordatorio',
      leidaEn: ahora.toISOString(),
      creadoEn: new Date(ahora.getTime() - 60_000).toISOString(),
    });
    const noLeidaDespues = crearAviso('n-3', {
      titulo: 'Nueva cita',
      leidaEn: null,
      creadoEn: new Date(ahora.getTime() - 120_000).toISOString(),
    });
    const leida4 = crearAviso('n-4', {
      titulo: 'Cita anterior',
      leidaEn: ahora.toISOString(),
      creadoEn: new Date(ahora.getTime() - 180_000).toISOString(),
    });
    const leida5 = crearAviso('n-5', {
      titulo: 'Última del grupo',
      leidaEn: ahora.toISOString(),
      creadoEn: new Date(ahora.getTime() - 240_000).toISOString(),
    });

    fetchSimulado.mockImplementation(async (url, init) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones' && (!init?.method || init.method === 'GET')) {
        return respuesta(200, {
          datos: [avisoResena, leidaEnMedio, noLeidaDespues, leida4, leida5],
          meta: {
            limite: 20,
            siguienteCursor: null,
            noLeidas: avisoResena.leidaEn ? 1 : 2,
          },
        });
      }
      if (ruta === '/api/v1/notificaciones/n-1/leida' && init?.method === 'PATCH') {
        avisoResena = { ...avisoResena, leidaEn: ahora.toISOString() };
        return respuesta(200, { datos: avisoResena });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: { id: CITA_ID } });
      }
      return respuesta(404);
    });

    mockPerfil = crearPerfil(2);
    await renderConCliente(<PantallaNotificaciones />);

    const filaAntes = await screen.findByTestId('notificacion-n-1');
    const estiloAntes = StyleSheet.flatten(filaAntes.props.style);
    const tituloAntes = StyleSheet.flatten(
      within(filaAntes).getByText('¿Cómo te fue?').props.style,
    );

    // D-126: todas las filas son iguales y van separadas por una línea; la última no lleva.
    for (const id of ['n-1', 'n-2', 'n-3', 'n-4']) {
      expect(screen.getByTestId(`separador-notificacion-${id}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('separador-notificacion-n-5')).toBeNull();

    // Sin tarjeta: ni fondo ni borde en ninguna fila, leída o no.
    expect(estiloAntes).toMatchObject({
      backgroundColor: 'transparent',
      paddingVertical: espacios.espacio4,
    });
    expect(estiloAntes.borderWidth).toBeUndefined();
    const estiloLeida = StyleSheet.flatten(screen.getByTestId('notificacion-n-2').props.style);
    expect(estiloLeida).toEqual(estiloAntes);
    // Sin leer: punto y título en negrita; leída: título normal.
    expect(screen.getByTestId('punto-sin-leer-n-1')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('punto-sin-leer-n-1').props.style)).toMatchObject({
      backgroundColor: colores.claro.colorPrimario,
    });
    const tituloLeida = StyleSheet.flatten(
      within(screen.getByTestId('notificacion-n-2')).getByText('Recordatorio').props.style,
    );
    expect(tituloAntes.fontFamily).toBe(tipografia.cuerpoFuerte.fontFamily);
    expect(tituloLeida.fontFamily).toBe(tipografia.cuerpo.fontFamily);
    expect(tituloAntes.lineHeight).toBe(tipografia.cuerpoFuerte.lineHeight);
    expect(filaAntes.props.accessibilityLabel).toContain('Sin leer.');
    expect(filaAntes.props.accessibilityLabel).toContain('Calificar visita');
    expect(within(filaAntes).getByText('Calificar visita')).toBeTruthy();

    // Marcar n-1 como leída y comparar la MISMA fila antes vs después.
    await fireEvent.press(filaAntes);

    await waitFor(() => {
      expect(screen.queryByTestId('punto-sin-leer-n-1')).toBeNull();
      expect(within(screen.getByTestId('notificacion-n-1')).getByText('Abrir reseña')).toBeTruthy();
    });

    const filaDespues = screen.getByTestId('notificacion-n-1');
    const estiloDespues = StyleSheet.flatten(filaDespues.props.style);
    const tituloDespues = StyleSheet.flatten(
      within(filaDespues).getByText('¿Cómo te fue?').props.style,
    );

    expect(estiloDespues.paddingVertical).toBe(estiloAntes.paddingVertical);
    expect(estiloDespues).toEqual(estiloAntes);
    expect(tituloDespues.lineHeight).toBe(tituloAntes.lineHeight);
    expect(filaDespues.props.accessibilityLabel).not.toContain('Sin leer.');
    expect(filaDespues.props.accessibilityLabel).toContain('Abrir reseña');
    // Nada se mueve al marcar: el separador de debajo sigue en su sitio.
    expect(screen.getByTestId('separador-notificacion-n-1')).toBeTruthy();
  });

  it('Reservar de nuevo en una fila que no es la primera bloquea todas las filas, muestra error debajo y lo limpia al tocar otra', async () => {
    const ahora = new Date();
    const aviso1 = crearAviso('n-cita-1', {
      titulo: 'Primer aviso',
      leidaEn: ahora.toISOString(),
      creadoEn: ahora.toISOString(),
    });
    const aviso2 = crearAviso('n-volver-2', {
      tipo: 'TOCA_VOLVER',
      titulo: '¿Ya te toca cortarte?',
      cuerpo: 'Reserva en un toque.',
      datos: {
        tipo: 'TOCA_VOLVER',
        barberiaId: BARBERIA_ID,
        barberoId: BARBERO_ID,
        servicioId: SERVICIO_ID,
      },
      leidaEn: ahora.toISOString(),
      creadoEn: new Date(ahora.getTime() - 60_000).toISOString(),
    });
    const aviso3 = crearAviso('n-tercero-3', {
      titulo: 'Tercer aviso',
      leidaEn: ahora.toISOString(),
      creadoEn: new Date(ahora.getTime() - 120_000).toISOString(),
    });

    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta === '/api/v1/notificaciones') {
        return respuesta(200, {
          datos: [aviso1, aviso2, aviso3],
          meta: { limite: 20, siguienteCursor: null, noLeidas: 0 },
        });
      }
      if (ruta === `/api/v1/barberias/${BARBERIA_ID}`) {
        return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe' } });
      }
      if (ruta === `/api/v1/citas/${CITA_ID}`) {
        return respuesta(200, { datos: { id: CITA_ID } });
      }
      return respuesta(404);
    });

    await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByTestId('notificacion-n-volver-2')).toBeTruthy();
    expect(screen.getByTestId('separador-notificacion-n-volver-2')).toBeTruthy();

    const liberar = pausarRespuestas(fetchSimulado);

    await act(async () => {
      fireEvent.press(screen.getByTestId('notificacion-n-volver-2'));
    });

    // Mientras busca: fila tocada tiene busy + disabled; las demás tienen disabled sin busy.
    expect(screen.getByTestId('notificacion-n-volver-2').props.accessibilityState).toEqual({
      busy: true,
      disabled: true,
    });
    expect(screen.getByTestId('notificacion-n-cita-1').props.accessibilityState).toEqual({
      busy: false,
      disabled: true,
    });
    expect(screen.getByTestId('notificacion-n-tercero-3').props.accessibilityState).toEqual({
      busy: false,
      disabled: true,
    });
    // Volver y ajustes siguen disponibles.
    expect(screen.getByTestId('boton-volver').props.disabled).toBeFalsy();
    expect(screen.getByTestId('boton-ajustes-avisos').props.disabled).toBeFalsy();

    // Segundo toque en otra fila o la misma mientras está buscando no navega.
    await fireEvent.press(screen.getByTestId('notificacion-n-cita-1'));
    expect(mockNavigate).not.toHaveBeenCalled();

    await liberar();

    // Error visible justo debajo de la segunda fila y sin separador en ese lugar.
    const avisoError = await screen.findByTestId('error-reservar-de-nuevo');
    expect(avisoError).toBeTruthy();
    const ordenNodos = screen
      .getAllByTestId(/^notificacion-n-|^error-reservar-de-nuevo$/)
      .map((nodo) => nodo.props.testID);
    expect(ordenNodos).toEqual([
      'notificacion-n-cita-1',
      'notificacion-n-volver-2',
      'error-reservar-de-nuevo',
      'notificacion-n-tercero-3',
    ]);

    // Al tocar otra fila, el error se limpia.
    await fireEvent.press(screen.getByTestId('notificacion-n-cita-1'));
    await waitFor(() => expect(screen.queryByTestId('error-reservar-de-nuevo')).toBeNull());
  });

  it('muestra estado vacío «Estás al día.» diferenciado por rol (barbero sin mencionar horarios liberados)', async () => {
    fetchSimulado.mockResolvedValue(
      respuesta(200, { datos: [], meta: { limite: 20, siguienteCursor: null, noLeidas: 0 } }),
    );

    const vistaCliente = await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByText('Estás al día.')).toBeTruthy();
    expect(
      screen.getByText('Aquí verás los avisos de tus citas y los horarios que se liberen.'),
    ).toBeTruthy();
    await vistaCliente.unmount();

    mockActiva = MEMBRESIA_BARBERO;
    mockPerfil = crearPerfil(0);
    await renderConCliente(<PantallaNotificaciones />);
    expect(await screen.findByText('Estás al día.')).toBeTruthy();
    expect(
      screen.getByText(
        'Aquí verás las citas nuevas, las canceladas y las respuestas a tus bloqueos.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/horarios/i)).toBeNull();
  });
});

it.each([
  ['cita', 200],
  ['cita', 404],
  ['reserva', 200],
  ['reserva', 404],
] as const)(
  'T10.152: una respuesta de %s (%s) pierde vigencia al salir de la Bandeja',
  async (accion, estado) => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const datos =
      accion === 'reserva'
        ? {
            tipo: 'TOCA_VOLVER',
            barberiaId: BARBERIA_ID,
            servicioId: SERVICIO_ID,
            barberoId: BARBERO_ID,
          }
        : { tipo: 'CITA_CANCELADA', citaId: CITA_ID };
    const aviso = crearAviso('salida', { datos, leidaEn: new Date().toISOString() });
    const rutaPendiente =
      accion === 'reserva' ? `/api/v1/barberias/${BARBERIA_ID}` : `/api/v1/citas/${CITA_ID}`;
    let resolver!: (valor: Response) => void;
    const pendiente = new Promise<Response>((resolve) => {
      resolver = resolve;
    });
    fetchSimulado.mockImplementation(async (url) => {
      const ruta = new URL(url).pathname;
      if (ruta === rutaPendiente) return pendiente;
      if (ruta.endsWith('/notificaciones')) {
        return respuesta(200, { datos: [aviso], meta: { noLeidas: 0, siguienteCursor: null } });
      }
      return respuesta(200, { datos: [], meta: {} });
    });

    try {
      const { cliente } = await renderConCliente(<PantallaNotificaciones />);
      await fireEvent.press(await screen.findByTestId('notificacion-salida'));
      await waitFor(() =>
        expect(
          fetchSimulado.mock.calls.some(([url]) => new URL(url).pathname === rutaPendiente),
        ).toBe(true),
      );
      await act(async () => {
        mockPerderFoco?.();
        resolver(
          respuesta(
            estado,
            estado === 200
              ? { datos: { id: CITA_ID } }
              : { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe' } },
          ),
        );
      });
      await waitFor(() => expect(cliente.isFetching()).toBe(0));
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(anunciar).not.toHaveBeenCalled();
      expect(screen.queryByTestId('error-reservar-de-nuevo')).toBeNull();
    } finally {
      anunciar.mockRestore();
    }
  },
);
