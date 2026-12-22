// T4.7 parte 1: detalle de una cita del barbero, cancelar con motivo, marcar ausente y completar
// con Registrar pago (AGE-04, AGE-05, AGE-13, PAG-01, RN-14, RN-17, RN-32, RN-33, D-46). Se simula
// fetch para usar las consultas y las mutaciones reales contra GET /citas/:id,
// PATCH /citas/:id/cancelar y PATCH /citas/:id/estado. T10.97: límite de Cambiar servicio, confirmar
// Ausente y servicio realizado al completar (D-105, RN-CS-C).
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Linking } from 'react-native';

import type {
  BarberoBarberia,
  CitaPersonal,
  EstadoCita,
  FichaEstilo,
  ServicioBarberia,
} from '@/api/contrato';
import { textos } from '@/textos';
import { colores } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import DetalleCitaBarbero from '../app/(barbero)/agenda/citas/[id]';
import RegistrarPago from '../app/(barbero)/agenda/citas/[id]/pago';
import { renderConConsultas } from './utilidades';

const ID = '00000000-0000-4000-8000-000000000001';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const t = textos.citaBarbero;
const tPago = textos.registrarPago;
const MINUTO = 60_000;

const SERVICIO_RESERVADO_ID = '00000000-0000-4000-8000-000000000051';
const SERVICIO_COMBO_ID = '00000000-0000-4000-8000-000000000052';
const SERVICIO_BARATO_ID = '00000000-0000-4000-8000-000000000053';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const SERVICIOS: ServicioBarberia[] = [
  {
    id: SERVICIO_RESERVADO_ID,
    nombre: 'Degradado',
    descripcion: null,
    precio: '25.00',
    duracionMinutos: 45,
  },
  {
    id: SERVICIO_COMBO_ID,
    nombre: 'Corte y barba',
    descripcion: null,
    precio: '30.00',
    duracionMinutos: 60,
  },
  {
    id: SERVICIO_BARATO_ID,
    nombre: 'Perfilado',
    descripcion: null,
    precio: '3.00',
    duracionMinutos: 15,
  },
];
const BARBEROS: BarberoBarberia[] = [
  {
    id: BARBERO_ID,
    nombreVisible: 'Andrés',
    urlFoto: null,
    servicios: [SERVICIO_RESERVADO_ID, SERVICIO_COMBO_ID, SERVICIO_BARATO_ID],
    calificacionPromedio: '4.80',
    totalResenas: 8,
    totalTrabajos: 0,
    miniaturasPortafolio: [],
  },
];

const mockEmpujar = jest.fn();
const mockVolver = jest.fn();
const mockReemplazar = jest.fn();
let mockParametros: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({
    push: mockEmpujar,
    back: mockVolver,
    replace: mockReemplazar,
    canGoBack: () => true,
  }),
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import('react')>('react').useEffect(efecto, [efecto]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

// Horas relativas al reloj real: la pantalla decide con la hora local si la cita ya empezó.
function desdeAhora(minutos: number): string {
  return new Date(Date.now() + minutos * MINUTO).toISOString();
}

function cita(estado: EstadoCita, cambios: Partial<CitaPersonal> = {}): CitaPersonal {
  return {
    id: ID,
    estado,
    iniciaEn: desdeAhora(24 * 60),
    terminaEn: desdeAhora(24 * 60 + 45),
    duracionReserva: 45,
    precioReserva: '25.00',
    notas: 'Degradado bajo, sin tocar la barba.',
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: null,
      longitud: null,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
    },
    servicio: { id: SERVICIO_RESERVADO_ID, nombre: 'Degradado' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: estado === 'CONFIRMADA' || estado === 'PENDIENTE',
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    urlFotoReferencia: null,
    cancelableHastaEn: null,
    anticipoPagado: null,
    cliente: { nombre: 'Carlos Mendoza', telefono: '+593998887766' },
    pendienteDeCierre: false,
    montoSugerido: estado === 'CONFIRMADA' ? '25.00' : null,
    pago: null,
    ...cambios,
  };
}

// Iniciada hace 10 minutos y termina en 35.
function iniciada(cambios: Partial<CitaPersonal> = {}): CitaPersonal {
  return cita('CONFIRMADA', {
    iniciaEn: desdeAhora(-10),
    terminaEn: desdeAhora(35),
    puedeCancelar: false,
    ...cambios,
  });
}

function respuesta(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

function error(status: number, codigo: string, detalles?: unknown) {
  return () => respuesta(status, { error: { codigo, mensaje: 'mensaje crudo', detalles } });
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let citaServidor: CitaPersonal;
let respuestaPatch: () => Response | Promise<Response>;
// GET /citas/:id/ficha-estilo: por defecto, las notas de la cita y sin servicios anteriores.
let respuestaFicha: () => Response;

function ficha(cambios: Partial<FichaEstilo> = {}): FichaEstilo {
  return {
    citaId: ID,
    notas: citaServidor.notas,
    urlFotoReferencia: null,
    ultimoServicio: null,
    ...cambios,
  };
}

function api() {
  fetchSimulado.mockImplementation(async (url, opciones) => {
    const ruta = new URL(url).pathname;
    if (opciones?.method === 'PATCH') return respuestaPatch();
    if (ruta.endsWith('/servicios')) {
      return respuesta(200, { datos: SERVICIOS, meta: { total: SERVICIOS.length } });
    }
    if (ruta.endsWith('/barberos')) {
      return respuesta(200, { datos: BARBEROS, meta: { total: BARBEROS.length } });
    }
    if (ruta.endsWith(`/citas/${ID}/ficha-estilo`)) return respuestaFicha();

    if (ruta.endsWith(`/citas/${ID}`)) return respuesta(200, { datos: citaServidor });
    return respuesta(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: '' } });
  });
}

function pedidosPatch() {
  return fetchSimulado.mock.calls.filter(([, opciones]) => opciones?.method === 'PATCH');
}

function ultimoPatch(): { ruta: string; cuerpo: unknown } {
  const [url, opciones] = pedidosPatch().at(-1) ?? [];
  return { ruta: new URL(String(url)).pathname, cuerpo: JSON.parse(String(opciones?.body)) };
}

// El servidor acepta el cambio y la cita queda en `estado` (la mutación refresca el detalle).
function aceptar(estado: EstadoCita, cambios: Partial<CitaPersonal> = {}) {
  respuestaPatch = () => {
    citaServidor = cita(estado, { puedeCancelar: false, montoSugerido: null, ...cambios });
    return respuesta(200, { datos: citaServidor });
  };
}

async function abrirDetalle() {
  mockParametros = { id: ID };
  await renderConConsultas(<DetalleCitaBarbero />);
  return screen.findByTestId('detalle-cita');
}

async function abrirPago() {
  mockParametros = { id: ID };
  await renderConConsultas(<RegistrarPago />);
  return screen.findByTestId('registrar-pago');
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  citaServidor = cita('CONFIRMADA');
  respuestaPatch = error(500, 'INTERNO');
  respuestaFicha = () => respuesta(200, { datos: ficha() });
  api();
});

describe('T4.7: detalle de la cita del barbero', () => {
  it('D-120: una cita PENDIENTE sale en ámbar con su texto, igual que en la app del cliente', async () => {
    citaServidor = cita('PENDIENTE');
    await abrirDetalle();

    expect(screen.getByText('Pendiente')).toHaveStyle({ color: colores.claro.colorAviso });
  });

  it('AGE-04: muestra cliente, teléfono, servicio, precio y notas; una futura solo se cancela', async () => {
    await abrirDetalle();

    expect(screen.getByTestId('nombre-cliente')).toHaveTextContent(/Carlos Mendoza/);
    expect(screen.getByTestId('telefono-cliente')).toHaveTextContent('+593998887766');
    expect(screen.getByText('Degradado')).toBeTruthy();
    expect(screen.getByText('Confirmada')).toBeTruthy();
    expect(await screen.findByTestId('notas-cita')).toHaveTextContent(
      'Degradado bajo, sin tocar la barba.',
    );
    expect(screen.getByTestId('boton-cancelar')).toBeTruthy();
    expect(screen.getByTestId('boton-completar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.queryByTestId('boton-ausente')).toBeNull();
  });

  it('AGE-04: una iniciada muestra Completar y Marcar ausente, y Completar abre el pago', async () => {
    citaServidor = iniciada();
    await abrirDetalle();

    expect(screen.getByTestId('en-curso')).toBeTruthy();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-completar'));
    expect(mockEmpujar).toHaveBeenCalledWith({
      pathname: '/(barbero)/agenda/citas/[id]/pago',
      params: { id: ID },
    });
  });

  it('NO_ENCONTRADO: una cita ajena muestra su texto y vuelve a Hoy', async () => {
    const noEncontrada = error(404, 'NO_ENCONTRADO');
    fetchSimulado.mockImplementation(async () => noEncontrada());
    await renderConConsultas(<DetalleCitaBarbero />);

    expect(await screen.findByTestId('cita-no-encontrada')).toBeTruthy();
    expect(screen.getByText(t.noEncontradaTitulo)).toBeTruthy();
    expect(screen.getByText(t.noEncontradaTexto)).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
  });
});

describe('T5.6: ficha de estilo (AGE-12, IA-06, HU-IA-03, RES-14, D-38, D-43)', () => {
  it('AGE-12: muestra notas, foto de referencia y el último servicio con fecha local y barbero', async () => {
    citaServidor = iniciada({ notas: 'Corte bajo' });
    respuestaFicha = () =>
      respuesta(200, {
        datos: ficha({
          urlFotoReferencia: 'https://archivos.ejemplo/referencia.jpg?firma=1',
          ultimoServicio: {
            // 04:30 UTC del 31 oct = 23:30 del 30 oct en Guayaquil.
            iniciaEn: '2026-10-31T04:30:00.000Z',
            servicio: { id: '00000000-0000-4000-8000-000000000052', nombre: 'Corte clásico' },
            barbero: { id: '00000000-0000-4000-8000-0000000000a2', nombreVisible: 'Carlos' },
          },
        }),
      });
    await abrirDetalle();

    expect(await screen.findByTestId('ultimo-servicio')).toHaveTextContent(
      t.ultimoServicio('Corte clásico', 'Carlos', '30 oct'),
    );
    expect(screen.getByTestId('notas-cita')).toHaveTextContent('Corte bajo');
    expect(screen.getByTestId('foto-referencia')).toBeTruthy();
    // D-43: nada del asesor en la ficha.
    expect(screen.queryByText(/Recomendación IA/)).toBeNull();
  });

  it('D-38: sin citas previas ni foto muestra el vacío', async () => {
    respuestaFicha = () => respuesta(200, { datos: ficha({ notas: null }) });
    await abrirDetalle();

    expect(await screen.findByTestId('ultimo-servicio')).toHaveTextContent(t.sinUltimoServicio);
    expect(screen.getByTestId('notas-cita')).toHaveTextContent(t.sinNotas);
    expect(screen.queryByTestId('foto-referencia')).toBeNull();
  });

  it('el error de la ficha no bloquea el detalle y se puede reintentar', async () => {
    respuestaFicha = error(500, 'INTERNO');
    await abrirDetalle();

    expect(await screen.findByTestId('error-ficha')).toBeTruthy();
    expect(screen.getByText(t.errorFicha)).toBeTruthy();
    expect(screen.queryByText('mensaje crudo')).toBeNull();
    expect(screen.getByTestId('nombre-cliente')).toHaveTextContent(/Carlos Mendoza/);
    expect(screen.getByTestId('boton-cancelar')).toBeTruthy();

    respuestaFicha = () => respuesta(200, { datos: ficha() });
    await fireEvent.press(screen.getByTestId('boton-reintentar-ficha'));
    expect(await screen.findByTestId('notas-cita')).toHaveTextContent(
      'Degradado bajo, sin tocar la barba.',
    );
    expect(screen.queryByTestId('error-ficha')).toBeNull();
  });

  it('D-116: un cliente sin teléfono muestra «Sin teléfono», sin «null» ni botones de llamar o WhatsApp', async () => {
    citaServidor = cita('CONFIRMADA', {
      cliente: { nombre: 'Carlos Mendoza', telefono: null },
    } as never);
    await abrirDetalle();

    expect(screen.getByTestId('telefono-cliente')).toHaveTextContent('Sin teléfono');
    expect(screen.queryByText(/null/)).toBeNull();
    expect(screen.queryByTestId('boton-llamar')).toBeNull();
    expect(screen.queryByTestId('boton-whatsapp')).toBeNull();
  });

  it('mientras carga la ficha, el resto del detalle ya se ve', async () => {
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const ruta = new URL(url).pathname;
      if (ruta.endsWith('/ficha-estilo')) return new Promise<Response>(() => undefined);
      if (opciones?.method === 'PATCH') return respuestaPatch();
      return respuesta(200, { datos: citaServidor });
    });
    await abrirDetalle();

    expect(screen.getByTestId('cargando-ficha')).toBeTruthy();
    expect(screen.getByTestId('telefono-cliente')).toHaveTextContent('+593998887766');
  });
});

describe('T4.7: cancelar como barbero (RN-14, RN-17)', () => {
  it('RN-14: sin motivo no envía nada; con motivo cancela y la cita pasa a Cancelada', async () => {
    aceptar('CANCELADA', { motivoCancelacion: 'Me enfermé', canceladaEn: desdeAhora(0) });
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
    expect(await screen.findByText(t.hoja.motivoVacio)).toBeTruthy();
    expect(pedidosPatch()).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('campo-motivo'), '  Me enfermé  ');
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch()).toEqual({
      ruta: `/api/v1/citas/${ID}/cancelar`,
      cuerpo: { motivo: 'Me enfermé' },
    });
    expect(await screen.findByText('Cancelada')).toBeTruthy();
    expect(screen.getByText('Me enfermé')).toBeTruthy();
    expect(screen.queryByTestId('boton-cancelar')).toBeNull();
  });

  it('RN-14: un motivo de más de 200 caracteres no se envía', async () => {
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'a'.repeat(201));
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    expect(await screen.findByText(t.hoja.motivoLargo)).toBeTruthy();
    expect(pedidosPatch()).toHaveLength(0);
  });

  it('TRANSICION_INVALIDA: la cita ya empezó; cierra la hoja y muestra el aviso', async () => {
    respuestaPatch = error(409, 'TRANSICION_INVALIDA');
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'No llego');
    await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));

    expect(await screen.findByTestId('aviso-accion')).toHaveTextContent(
      t.mensajes.TRANSICION_INVALIDA,
    );
    expect(screen.queryByText('mensaje crudo')).toBeNull();
  });
});

describe('T4.7: marcar ausente (AGE-05)', () => {
  it('AGE-05: una iniciada se marca AUSENTE sin pago', async () => {
    citaServidor = iniciada();
    aceptar('AUSENTE', { iniciaEn: citaServidor.iniciaEn, terminaEn: citaServidor.terminaEn });
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-ausente'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-ausente'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch()).toEqual({
      ruta: `/api/v1/citas/${ID}/estado`,
      cuerpo: { estado: 'AUSENTE' },
    });
    expect(await screen.findByText('Ausente')).toBeTruthy();
    expect(screen.queryByTestId('boton-ausente')).toBeNull();
  });

  it('ACCESO_DENEGADO: muestra su texto, nunca el mensaje crudo', async () => {
    citaServidor = iniciada();
    respuestaPatch = error(403, 'ACCESO_DENEGADO');
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-ausente'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-ausente'));

    // T10.98: el error se ve dentro de la hoja, que sigue abierta para reintentar.
    expect(await screen.findByTestId('hoja-confirmar-ausente-error')).toHaveTextContent(
      t.mensajes.ACCESO_DENEGADO,
    );
    expect(screen.getByTestId('boton-confirmar-ausente')).toBeTruthy();
  });
});

describe('T4.7: completar con Registrar pago (AGE-13, PAG-01, RN-32, RN-33, D-46)', () => {
  it('RN-32: prellena el sugerido y sin ajuste completa sin motivoAjuste', async () => {
    citaServidor = iniciada({ montoSugerido: '20.00' });
    aceptar('COMPLETADA');
    await abrirPago();

    expect(screen.getByTestId('monto-sugerido')).toHaveTextContent('$20.00');
    expect(screen.getByTestId('campo-monto').props.value).toBe('20.00');
    expect(screen.queryByTestId('campo-motivo-ajuste')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch()).toEqual({
      ruta: `/api/v1/citas/${ID}/estado`,
      cuerpo: { estado: 'COMPLETADA', metodo: 'EFECTIVO', monto: '20.00' },
    });
    await waitFor(() => expect(mockVolver).toHaveBeenCalled());
  });

  it('RN-33: con un monto distinto exige motivoAjuste y lo envía', async () => {
    citaServidor = iniciada({ montoSugerido: '20.00' });
    aceptar('COMPLETADA');
    await abrirPago();

    await fireEvent.press(screen.getByTestId('metodo-TRANSFERENCIA'));
    await fireEvent.changeText(screen.getByTestId('campo-monto'), '18,50');
    expect(screen.getByTestId('campo-motivo-ajuste')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));
    expect(await screen.findByText(tPago.errores.motivo)).toBeTruthy();
    expect(pedidosPatch()).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('campo-motivo-ajuste'), 'Descuento');
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'TRANSFERENCIA',
      monto: '18.50',
      motivoAjuste: 'Descuento',
    });
  });

  it('RN-33: volver al monto sugerido quita el motivo y no lo envía', async () => {
    citaServidor = iniciada({ montoSugerido: '20.00' });
    aceptar('COMPLETADA');
    await abrirPago();

    await fireEvent.changeText(screen.getByTestId('campo-monto'), '22');
    await fireEvent.changeText(screen.getByTestId('campo-motivo-ajuste'), 'Extra');
    await fireEvent.changeText(screen.getByTestId('campo-monto'), '20');
    expect(screen.queryByTestId('campo-motivo-ajuste')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({ estado: 'COMPLETADA', metodo: 'EFECTIVO', monto: '20' });
  });

  it('PAG-01: un monto de 0 no se envía', async () => {
    citaServidor = iniciada();
    await abrirPago();

    await fireEvent.changeText(screen.getByTestId('campo-monto'), '0');
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    expect(await screen.findByText(tPago.errores.monto)).toBeTruthy();
    expect(pedidosPatch()).toHaveLength(0);
  });

  it('D-46: con sugerido 0.00 completa sin método ni monto', async () => {
    citaServidor = iniciada({ montoSugerido: '0.00' });
    aceptar('COMPLETADA');
    await abrirPago();

    expect(screen.getByTestId('aviso-cubierto')).toBeTruthy();
    expect(screen.queryByTestId('campo-monto')).toBeNull();
    expect(screen.queryByTestId('metodo-EFECTIVO')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({ estado: 'COMPLETADA' });
  });

  it('TRANSICION_INVALIDA y PAGO_YA_REGISTRADO: muestran su texto en la pantalla', async () => {
    citaServidor = iniciada();
    respuestaPatch = error(409, 'PAGO_YA_REGISTRADO');
    await abrirPago();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    expect(await screen.findByTestId('aviso-pago')).toHaveTextContent(
      t.mensajes.PAGO_YA_REGISTRADO,
    );
    expect(mockVolver).not.toHaveBeenCalled();
  });

  it('DATOS_INVALIDOS: el error de un campo se muestra bajo ese campo', async () => {
    citaServidor = iniciada({ montoSugerido: '20.00' });
    respuestaPatch = error(400, 'DATOS_INVALIDOS', [
      { campo: 'monto', mensaje: 'El monto no es válido' },
    ]);
    await abrirPago();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    expect(await screen.findByText('El monto no es válido')).toBeTruthy();
    expect(screen.queryByTestId('aviso-pago')).toBeNull();
  });

  it('una cita ya cerrada no se puede completar', async () => {
    citaServidor = cita('COMPLETADA', { montoSugerido: null });
    await abrirPago();

    expect(screen.getByTestId('aviso-no-disponible')).toBeTruthy();
    expect(screen.queryByTestId('boton-completar-cita')).toBeNull();
  });
});

describe('Pulido detalle de cita: Llamar, WhatsApp y avisos breves', () => {
  it('abre tel: y wa.me sin "+" tanto en cliente con cuenta como sin cuenta', async () => {
    const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    try {
      await abrirDetalle();

      await fireEvent.press(screen.getByTestId('boton-llamar'));
      expect(abrirUrl).toHaveBeenCalledWith('tel:+593998887766');

      await fireEvent.press(screen.getByTestId('boton-whatsapp'));
      expect(abrirUrl).toHaveBeenCalledWith('https://wa.me/593998887766');

      // Cliente sin cuenta (cita manual con nombre y teléfono en `cliente`, sin ficha previa).
      abrirUrl.mockClear();
      citaServidor = cita('CONFIRMADA', {
        cliente: { nombre: 'Cliente Sin Cuenta', telefono: '+593 98-765-4321' },
      });
      await abrirDetalle();

      await fireEvent.press(screen.getByTestId('boton-llamar'));
      expect(abrirUrl).toHaveBeenCalledWith('tel:+593987654321');
      await fireEvent.press(screen.getByTestId('boton-whatsapp'));
      expect(abrirUrl).toHaveBeenCalledWith('https://wa.me/593987654321');
    } finally {
      abrirUrl.mockRestore();
    }
  });

  it('dispara háptica de éxito y anuncia el aviso breve al completar, marcar ausente y cancelar', async () => {
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      // Completar desde Registrar pago.
      citaServidor = iniciada();
      aceptar('COMPLETADA');
      await abrirPago();
      await fireEvent.press(screen.getByTestId('boton-completar-cita'));
      await waitFor(() => expect(anunciar).toHaveBeenCalledWith('Cita completada.'));
      expect(haptica.exito).toHaveBeenCalled();

      // Marcar ausente desde detalle.
      anunciar.mockClear();
      citaServidor = iniciada();
      aceptar('AUSENTE');
      await abrirDetalle();
      await fireEvent.press(screen.getByTestId('boton-ausente'));
      await fireEvent.press(screen.getByTestId('boton-confirmar-ausente'));
      await waitFor(() => expect(anunciar).toHaveBeenCalledWith('Cita marcada como ausente.'));

      // Cancelar cita futura desde detalle.
      anunciar.mockClear();
      citaServidor = cita('CONFIRMADA');
      aceptar('CANCELADA', { motivoCancelacion: 'Lluvia fuerte' });
      await abrirDetalle();
      await fireEvent.press(screen.getByTestId('boton-cancelar'));
      await fireEvent.changeText(screen.getByTestId('campo-motivo'), 'Lluvia fuerte');
      await fireEvent.press(screen.getByTestId('boton-confirmar-cancelar'));
      await waitFor(() => expect(anunciar).toHaveBeenCalledWith('Cita cancelada.'));
    } finally {
      anunciar.mockRestore();
    }
  });
});

describe('T10.97: Cambiar servicio hasta terminaEn (D-105, RN-CS-A)', () => {
  it('antes de terminaEn, una CONFIRMADA ya iniciada ofrece Cambiar servicio', async () => {
    citaServidor = iniciada();
    await abrirDetalle();

    expect(screen.getByTestId('boton-cambiar-servicio')).toBeTruthy();
  });

  it('una cita terminada sin cerrar solo ofrece Completar y Marcar ausente', async () => {
    citaServidor = cita('CONFIRMADA', {
      iniciaEn: desdeAhora(-90),
      terminaEn: desdeAhora(-45),
      puedeCancelar: false,
    });
    await abrirDetalle();

    expect(screen.queryByTestId('boton-cambiar-servicio')).toBeNull();
    expect(screen.getByTestId('boton-completar')).toBeTruthy();
    expect(screen.getByTestId('boton-ausente')).toBeTruthy();
  });
});

describe('T10.97: confirmar Ausente en el detalle (D-105)', () => {
  it('abrir la confirmación no envía nada y muestra el cliente', async () => {
    citaServidor = iniciada();
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-ausente'));

    expect(screen.getByTestId('texto-confirmar-ausente')).toHaveTextContent(/Carlos Mendoza/);
    expect(pedidosPatch()).toHaveLength(0);
  });

  it('Volver cierra la hoja sin efectos', async () => {
    citaServidor = iniciada();
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-ausente'));
    await fireEvent.press(screen.getByTestId('boton-cancelar-ausente'));

    expect(pedidosPatch()).toHaveLength(0);
    expect(haptica.exito).not.toHaveBeenCalled();
    expect(screen.getByTestId('boton-ausente')).toBeTruthy();
  });

  it('confirmar envía AUSENTE una sola vez aunque se toque dos veces', async () => {
    citaServidor = iniciada();
    // La API tarda: los dos toques llegan con la primera solicitud todavía en curso.
    let liberar = () => {};
    respuestaPatch = () =>
      new Promise<Response>((resolver) => {
        liberar = () => {
          citaServidor = cita('AUSENTE', { puedeCancelar: false, montoSugerido: null });
          resolver(respuesta(200, { datos: citaServidor }));
        };
      });
    await abrirDetalle();

    await fireEvent.press(screen.getByTestId('boton-ausente'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-ausente'));
    await fireEvent.press(screen.getByTestId('boton-confirmar-ausente'));
    expect(pedidosPatch()).toHaveLength(1);
    await act(async () => liberar());

    await waitFor(() => expect(screen.queryByTestId('boton-ausente')).toBeNull());
    expect(pedidosPatch()).toHaveLength(1);
    expect(ultimoPatch().cuerpo).toEqual({ estado: 'AUSENTE' });
  });
});

describe('T10.97: servicio realizado en Registrar pago (RN-CS-C, D-105)', () => {
  // Cita de $25.00 con anticipo de $5.00 (sugerido $20.00).
  const conAnticipo = () => iniciada({ montoSugerido: '20.00' });

  async function elegirServicio(id: string) {
    await fireEvent.press(screen.getByTestId('boton-otro-servicio'));
    await fireEvent.press(await screen.findByTestId(`opcion-servicio-${id}`));
    await fireEvent.press(screen.getByTestId('boton-usar-servicio'));
  }

  it('muestra el servicio reservado y, sin cambiarlo, no envía servicioId', async () => {
    citaServidor = conAnticipo();
    aceptar('COMPLETADA');
    await abrirPago();

    expect(screen.getByLabelText('Servicio: Degradado')).toBeTruthy();
    expect(screen.getByTestId('boton-otro-servicio')).toHaveTextContent(tPago.otroServicio);
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'EFECTIVO',
      monto: '20.00',
    });
  });

  it('la hoja lista los servicios del barbero sin disponibilidad, con el reservado marcado', async () => {
    citaServidor = conAnticipo();
    await abrirPago();

    await fireEvent.press(screen.getByTestId('boton-otro-servicio'));

    expect(await screen.findByTestId(`opcion-servicio-${SERVICIO_COMBO_ID}`)).toBeTruthy();
    expect(screen.getByText('Reservado')).toBeTruthy();
    expect(
      fetchSimulado.mock.calls.some(([url]) => new URL(url).pathname.includes('disponibilidad')),
    ).toBe(false);
  });

  it('otro servicio actualiza el precio y el monto sugerido, y envía servicioId', async () => {
    citaServidor = conAnticipo();
    aceptar('COMPLETADA');
    await abrirPago();

    await elegirServicio(SERVICIO_COMBO_ID);

    // 30.00 menos el anticipo de 5.00.
    expect(screen.getByTestId('monto-sugerido')).toHaveTextContent('$25.00');
    expect(screen.getByTestId('campo-monto').props.value).toBe('25.00');
    expect(screen.getByLabelText('Servicio: Corte y barba')).toBeTruthy();
    expect(screen.getByLabelText('Precio: $30.00')).toBeTruthy();
    expect(screen.getByTestId('servicio-reservado')).toHaveTextContent('Reservado: Degradado');
    expect(screen.queryByTestId('campo-motivo-ajuste')).toBeNull();

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'EFECTIVO',
      monto: '25.00',
      servicioId: SERVICIO_COMBO_ID,
    });
  });

  it('el ajuste con motivo se compara contra el nuevo sugerido', async () => {
    citaServidor = conAnticipo();
    aceptar('COMPLETADA');
    await abrirPago();
    await elegirServicio(SERVICIO_COMBO_ID);

    // 20.00 era el sugerido del servicio reservado; con el nuevo ya es un ajuste.
    await fireEvent.changeText(screen.getByTestId('campo-monto'), '20.00');
    expect(screen.getByTestId('campo-motivo-ajuste')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));
    expect(await screen.findByText(tPago.errores.motivo)).toBeTruthy();
    expect(pedidosPatch()).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('campo-motivo-ajuste'), 'Descuento de la casa');
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'EFECTIVO',
      monto: '20.00',
      motivoAjuste: 'Descuento de la casa',
      servicioId: SERVICIO_COMBO_ID,
    });
  });

  it('se puede volver al servicio original: vuelve el sugerido y no se envía servicioId', async () => {
    citaServidor = conAnticipo();
    aceptar('COMPLETADA');
    await abrirPago();
    await elegirServicio(SERVICIO_COMBO_ID);

    await elegirServicio(SERVICIO_RESERVADO_ID);

    expect(screen.getByTestId('monto-sugerido')).toHaveTextContent('$20.00');
    expect(screen.getByTestId('campo-monto').props.value).toBe('20.00');
    expect(screen.queryByTestId('servicio-reservado')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'EFECTIVO',
      monto: '20.00',
    });
  });

  it('un servicio de precio menor que el anticipo pagado sale deshabilitado con su nota', async () => {
    citaServidor = conAnticipo();
    await abrirPago();

    await fireEvent.press(screen.getByTestId('boton-otro-servicio'));
    const opcion = await screen.findByTestId(`opcion-servicio-${SERVICIO_BARATO_ID}`);

    expect(opcion.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId(`nota-anticipo-${SERVICIO_BARATO_ID}`)).toHaveTextContent(
      'Menor que el anticipo pagado ($5.00)',
    );
    await fireEvent.press(opcion);
    await fireEvent.press(screen.getByTestId('boton-usar-servicio'));
    expect(screen.getByTestId('monto-sugerido')).toHaveTextContent('$20.00');
  });

  it('si el anticipo cubría el servicio reservado y el nuevo cuesta más, pide método y monto', async () => {
    citaServidor = iniciada({ montoSugerido: '0.00' });
    aceptar('COMPLETADA');
    await abrirPago();
    expect(screen.getByTestId('aviso-cubierto')).toBeTruthy();

    // Anticipo de 25.00: el combo de 30.00 deja 5.00 por cobrar.
    await elegirServicio(SERVICIO_COMBO_ID);

    expect(screen.queryByTestId('aviso-cubierto')).toBeNull();
    expect(screen.getByTestId('monto-sugerido')).toHaveTextContent('$5.00');
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));
    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({
      estado: 'COMPLETADA',
      metodo: 'EFECTIVO',
      monto: '5.00',
      servicioId: SERVICIO_COMBO_ID,
    });
  });

  it('anticipo que cubría el servicio: elegir uno más caro pide pago y volver al original lo quita', async () => {
    citaServidor = iniciada({ montoSugerido: '0.00' });
    aceptar('COMPLETADA');
    await abrirPago();

    // Ida: con el servicio reservado el anticipo cubre todo, sin método ni monto.
    expect(screen.getByTestId('aviso-cubierto')).toBeTruthy();
    expect(screen.queryByTestId('campo-monto')).toBeNull();
    expect(screen.queryByTestId('metodo-EFECTIVO')).toBeNull();
    await elegirServicio(SERVICIO_COMBO_ID);
    expect(screen.queryByTestId('aviso-cubierto')).toBeNull();
    expect(screen.getByTestId('campo-monto').props.value).toBe('5.00');
    expect(screen.getByTestId('metodo-EFECTIVO')).toBeTruthy();

    // Vuelta: al regresar al reservado desaparecen y se completa sin pago ni servicioId.
    await elegirServicio(SERVICIO_RESERVADO_ID);
    expect(screen.getByTestId('aviso-cubierto')).toBeTruthy();
    expect(screen.queryByTestId('campo-monto')).toBeNull();
    expect(screen.queryByTestId('metodo-EFECTIVO')).toBeNull();
    expect(screen.queryByTestId('servicio-reservado')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    await waitFor(() => expect(pedidosPatch()).toHaveLength(1));
    expect(ultimoPatch().cuerpo).toEqual({ estado: 'COMPLETADA' });
  });

  it('ANTICIPO_SUPERA_PRECIO de la API se muestra en la pantalla', async () => {
    citaServidor = conAnticipo();
    respuestaPatch = error(409, 'ANTICIPO_SUPERA_PRECIO');
    await abrirPago();
    await elegirServicio(SERVICIO_COMBO_ID);

    await fireEvent.press(screen.getByTestId('boton-completar-cita'));

    expect(await screen.findByTestId('aviso-pago')).toBeTruthy();
  });
});
