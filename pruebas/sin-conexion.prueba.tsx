// T10.19 (E4D.E, D-73): pruebas de conectividad (/salud cada 30 s solo en primer plano y al
// regresar con AppState), banda "Sin conexión · datos de las HH:MM", acciones deshabilitadas con
// explicación de una línea (manteniendo Cómo llegar, Llamar y Agregar al calendario activos) y
// política de caché de imágenes (disk en públicas, memory en privadas).
import { onlineManager, QueryClient, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus, Text } from 'react-native';

import { claveAgenda, hoyLocal } from '@/agenda/agenda';
import { claveBarberia, claveBarberos, claveServicios } from '@/api/barberias';
import { claveCita, claveCitaPersonal } from '@/api/citas';
import {
  INTERVALO_SALUD_MS,
  reiniciarConexionParaPruebas,
  reportarSinConexion,
  useMonitorConexion,
} from '@/api/conexion';
import type {
  Agenda,
  BarberiaListada,
  BarberoBarberia,
  CitaConFoto,
  CitaPersonal,
  DetalleBarberia,
  PerfilUsuario,
  ServicioBarberia,
} from '@/api/contrato';
import { AMBITO_ASESOR_APP, guardarFotoAsesor } from '@/asesor/foto-asesor';
import { PantallaRecomendaciones } from '@/asesor/pantalla-recomendaciones';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { FichaEstilo } from '@/componentes/ficha-estilo';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { TarjetaAsesor } from '@/componentes/tarjeta-asesor';
import { TarjetaBarberia } from '@/componentes/tarjeta-barberia';
import { AvatarPerfil } from '@/perfil/avatar-perfil';

import Hoy from '../app/(barbero)/agenda/(pestanas)/hoy';
import DetalleCitaBarbero from '../app/(barbero)/agenda/citas/[id]/index';
import DetalleBarberiaPantalla from '../app/(cliente)/barberias/[id]/index';
import DetalleCitaCliente from '../app/(cliente)/citas/[id]/index';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '7b0c1f9e-2c4d-4e8a-9f1b-3a5d6c7e8f90';
const BARBERO_ID = '33333333-3333-4333-8333-333333333333';
const SERVICIO_ID = '11111111-1111-4111-8111-111111111111';
const CITA_ID = '55555555-5555-4555-8555-555555555555';

const mockEmpujar = jest.fn();
const mockReemplazar = jest.fn();
const mockVolver = jest.fn();
let mockParametros: Record<string, string> = {};

const mockPerfilBarbero: PerfilUsuario = {
  id: 'usuario-barbero',
  nombre: 'Andrés Salazar',
  correo: 'andres@barberly.test',
  telefono: '+593991234567',
  urlFoto: null,
  perfilCompleto: true,
  terminosVigentes: true,
  versionTerminosVigente: '2026-12',
  consentimientoIaEn: '2026-12-01T10:00:00.000Z',
  consultasIaRestantes: 5,
  pruebasIaRestantes: 2,
  renuevaEn: '2026-12-07T05:00:00.000Z',
  notificacionesNoLeidas: 0,
  membresias: [
    {
      id: 'mem-1',
      rol: 'BARBERO',
      barberoId: BARBERO_ID,
      puedeEditarHorario: false,
      barberia: { id: BARBERIA_ID, nombre: 'Barbería Centro' },
    },
  ],
};

jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Image: (props: Record<string, unknown>) => <View {...props} />,
  };
});
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  Gesture: {
    Pan: () => ({
      activeOffsetX: () => ({
        onStart: () => ({ onUpdate: () => ({}) }),
      }),
    }),
  },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockEmpujar,
    replace: mockReemplazar,
    back: mockVolver,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => mockParametros,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    estado: 'con-sesion',
    perfil: mockPerfilBarbero,
    activa: mockPerfilBarbero.membresias[0],
  }),
}));
jest.mock('@/componentes/aviso-breve', () => ({
  useAvisoBreve: () => ({ mostrar: jest.fn() }),
}));
jest.mock('@/componentes/campana-notificaciones', () => ({
  CampanaNotificaciones: () => null,
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));
jest.mock('@/utilidades/calendario', () => ({
  agregarCitaAlCalendario: jest.fn(async () => 'agregada'),
}));

const DETALLE_BARBERIA: DetalleBarberia = {
  id: BARBERIA_ID,
  nombre: 'Barbería Centro',
  descripcion: 'Cortes clásicos',
  direccion: 'Av. Amazonas 123',
  telefono: '+593991112233',
  urlPortada: 'https://cdn.test/barberias/centro.jpg',
  abierta: true,
  visibleParaClientes: true,
  fechaRegresoEn: null,
  calificacionPromedio: '4.80',
  totalResenas: 12,
  cierraA: '20:00',
  esFavorita: false,
  precioDesde: '10.00',
  latitud: -0.180653,
  longitud: -78.467838,
  horarios: [],
  cierres: [],
  zonaHoraria: 'America/Guayaquil',
  reglas: {
    minutosMinCancelacion: 120,
    minutosMinAnticipacion: 30,
    diasMaxAnticipacion: 14,
    maxCitasActivas: 3,
  },
};

const SERVICIO: ServicioBarberia = {
  id: SERVICIO_ID,
  nombre: 'Corte clásico',
  descripcion: null,
  precio: '12.00',
  duracionMinutos: 30,
};

const BARBERO: BarberoBarberia = {
  id: BARBERO_ID,
  nombreVisible: 'Andrés',
  urlFoto: 'https://cdn.test/barberos/andres.jpg',
  servicios: [SERVICIO_ID],
  calificacionPromedio: '4.90',
  totalResenas: 8,
  totalTrabajos: 0,
  miniaturasPortafolio: [],
};

// Fecha relativa al momento de la prueba para que no venza el plazo de cancelación al pasar los días.
const CITA_FUTURA_MS = Date.now() + 2 * 24 * 60 * 60 * 1000;

const CITA_CLIENTE: CitaConFoto = {
  id: CITA_ID,
  estado: 'CONFIRMADA',
  iniciaEn: new Date(CITA_FUTURA_MS).toISOString(),
  terminaEn: new Date(CITA_FUTURA_MS + 30 * 60 * 1000).toISOString(),
  duracionReserva: 30,
  precioReserva: '12.00',
  notas: null,
  anticipoVenceEn: null,
  canceladaEn: null,
  motivoCancelacion: null,
  cancelacionTardia: false,
  puedeCancelar: true,
  cancelableHastaEn: new Date(CITA_FUTURA_MS - 2 * 60 * 60 * 1000).toISOString(),
  anticipoPagado: null,
  tieneResena: false,
  puedeResenar: false,
  resena: null,
  urlFotoReferencia: null,
  barberia: {
    id: BARBERIA_ID,
    nombre: 'Barbería Centro',
    direccion: 'Av. Amazonas 123',
    telefono: '+593991112233',
    urlPortada: 'https://cdn.test/barberias/centro.jpg',
    zonaHoraria: 'America/Guayaquil',
    latitud: -0.180653,
    longitud: -78.467838,
  },
  servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
  barbero: {
    id: BARBERO_ID,
    nombreVisible: 'Andrés',
    urlFoto: 'https://cdn.test/barberos/andres.jpg',
  },
};

const CITA_BARBERO: CitaPersonal = {
  ...CITA_CLIENTE,
  iniciaEn: '2026-12-06T14:00:00.000Z',
  terminaEn: '2026-12-06T14:30:00.000Z',
  cliente: { nombre: 'Luis Mora', telefono: '+593998887766' },
  pendienteDeCierre: false,
  montoSugerido: '12.00',
  pago: null,
};

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit?]>();

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  reiniciarConexionParaPruebas();
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('D-73 (T10.19): monitor de /salud solo en primer plano y AppState', () => {
  function MonitorPrueba() {
    useMonitorConexion();
    const consulta = useQuery({
      queryKey: ['prueba-reconectar'],
      queryFn: async () => {
        const res = await fetch('http://api.prueba/api/v1/dato');
        return (await res.json()) as { valor: string };
      },
      staleTime: 0,
    });
    return <Text testID="valor-dato">{consulta.data?.valor ?? 'sin-dato'}</Text>;
  }

  it('sondea GET /api/v1/salud cada 30 s solo en primer plano, se detiene en segundo plano y revisa al volver', async () => {
    jest.useFakeTimers();
    let estadoApp: AppStateStatus = 'active';
    const oyentes: ((estado: AppStateStatus) => void)[] = [];
    const propOriginal = Object.getOwnPropertyDescriptor(AppState, 'currentState');
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      get: () => estadoApp,
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, oyente) => {
      oyentes.push(oyente);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });

    try {
      let saludOk = false;
      fetchSimulado.mockImplementation(async (url) => {
        if (url.endsWith('/salud')) {
          return { ok: saludOk, status: saludOk ? 200 : 503 } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ valor: 'refrescado' }),
        } as unknown as Response;
      });

      const cliente = new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: 'online', gcTime: Infinity } },
      });
      reportarSinConexion();
      await renderConConsultas(<MonitorPrueba />, cliente);

      // En primer plano: a los 30 s sondea /salud (sigue 503 -> sigue offline).
      await act(async () => {
        jest.advanceTimersByTime(INTERVALO_SALUD_MS);
      });
      const saludLlamadas1 = fetchSimulado.mock.calls.filter(([u]) => u.endsWith('/salud')).length;
      expect(saludLlamadas1).toBe(1);
      expect(onlineManager.isOnline()).toBe(false);

      // Al pasar a segundo plano se detiene el temporizador: 90 s sin sondeos.
      await act(async () => {
        estadoApp = 'background';
        oyentes.forEach((o) => o('background'));
      });
      await act(async () => {
        jest.advanceTimersByTime(INTERVALO_SALUD_MS * 3);
      });
      const saludLlamadas2 = fetchSimulado.mock.calls.filter(([u]) => u.endsWith('/salud')).length;
      expect(saludLlamadas2).toBe(1);

      // Al volver a primer plano con /salud OK: revisa de inmediato, vuelve online y refresca.
      saludOk = true;
      await act(async () => {
        estadoApp = 'active';
        oyentes.forEach((o) => o('active'));
      });

      await waitFor(() => expect(onlineManager.isOnline()).toBe(true));
      await waitFor(() => expect(screen.getByTestId('valor-dato')).toHaveTextContent('refrescado'));
    } finally {
      if (propOriginal) Object.defineProperty(AppState, 'currentState', propOriginal);
    }
  });
});

describe('D-73 (T10.19): banda Sin conexión y acciones deshabilitadas', () => {
  it('BandaSinConexion muestra "Sin conexión · datos de las HH:MM" en la zona de la barbería y desaparece al reconectar', async () => {
    reportarSinConexion();
    // 2026-12-06T15:15:00Z = 10:15 en America/Guayaquil (UTC-5).
    const actualizadoEn = Date.parse('2026-12-06T15:15:00.000Z');
    await render(<BandaSinConexion actualizadoEn={actualizadoEn} zona="America/Guayaquil" />);

    expect(screen.getByTestId('banda-sin-conexion')).toHaveTextContent(
      'Sin conexión · datos de las 10:15',
    );

    await act(async () => {
      onlineManager.setOnline(true);
    });
    expect(screen.queryByTestId('banda-sin-conexion')).toBeNull();
  });

  it('Detalle de cita del cliente: muestra banda, deshabilita Cambiar hora y Cancelar, y deja activos Cómo llegar, Llamar y Agregar al calendario', async () => {
    mockParametros = { id: CITA_ID };
    const cliente = crearClienteConsultas();
    const horaDatos = Date.parse('2026-12-06T16:40:00.000Z'); // 11:40 en Guayaquil
    cliente.setQueryData(claveCita(CITA_ID), CITA_CLIENTE, { updatedAt: horaDatos });
    reportarSinConexion();

    await renderConConsultas(<DetalleCitaCliente />, cliente);

    expect(screen.getByTestId('banda-sin-conexion')).toHaveTextContent(
      'Sin conexión · datos de las 11:40',
    );
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-cambiar-hora').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-cancelar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    // Cómo llegar, Llamar y Agregar al calendario siguen activos.
    expect(screen.getByTestId('boton-como-llegar').props.accessibilityState).not.toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-llamar-barberia').props.accessibilityState).not.toMatchObject({
      disabled: true,
    });
    expect(
      screen.getByTestId('boton-agregar-calendario').props.accessibilityState,
    ).not.toMatchObject({
      disabled: true,
    });
  });

  it('Detalle de barbería: muestra banda, deshabilita Reservar y mantiene Cómo llegar activo', async () => {
    mockParametros = { id: BARBERIA_ID };
    const cliente = crearClienteConsultas();
    const horaDatos = Date.parse('2026-12-06T14:20:00.000Z'); // 09:20 en Guayaquil
    cliente.setQueryData(claveBarberia(BARBERIA_ID), DETALLE_BARBERIA, { updatedAt: horaDatos });
    cliente.setQueryData(claveServicios(BARBERIA_ID), [SERVICIO], { updatedAt: horaDatos });
    cliente.setQueryData(claveBarberos(BARBERIA_ID), [BARBERO], { updatedAt: horaDatos });
    reportarSinConexion();

    await renderConConsultas(<DetalleBarberiaPantalla />, cliente);

    expect(screen.getByTestId('banda-sin-conexion')).toHaveTextContent(
      'Sin conexión · datos de las 09:20',
    );
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-reservar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-como-llegar').props.accessibilityState).not.toMatchObject({
      disabled: true,
    });
  });

  it('Hoy del barbero: muestra agenda guardada con banda y deshabilita Registrar cita y Pausa', async () => {
    const fechaHoy = hoyLocal(new Date(), 'America/Guayaquil');
    const cliente = crearClienteConsultas();
    const horaDatos = Date.parse('2026-12-06T14:05:00.000Z'); // 09:05 en Guayaquil
    const agendaHoy: Agenda = {
      desde: fechaHoy,
      hasta: fechaHoy,
      completadas: 0,
      ingresos: '0.00',
      dias: [
        {
          fecha: fechaHoy,
          totalCitas: 1,
          completadas: 0,
          ingresos: '0.00',
          jornada: { inicio: '09:00', fin: '19:00' },
          bloqueos: [],
          huecos: [],
          citas: [
            {
              id: CITA_ID,
              estado: 'CONFIRMADA',
              iniciaEn: `${fechaHoy}T16:00:00.000Z`,
              terminaEn: `${fechaHoy}T16:30:00.000Z`,
              pendienteDeCierre: false,
              cliente: { nombre: 'Luis Mora', telefono: null },
              servicio: { id: SERVICIO_ID, nombre: 'Corte clásico' },
              barbero: { id: BARBERO_ID, nombreVisible: 'Andrés' },
            },
          ],
        },
      ],
    };
    cliente.setQueryData(claveBarberia(BARBERIA_ID), DETALLE_BARBERIA, { updatedAt: horaDatos });
    cliente.setQueryData(claveAgenda(BARBERIA_ID, { fecha: fechaHoy }), agendaHoy, {
      updatedAt: horaDatos,
    });
    reportarSinConexion();

    await renderConConsultas(<Hoy />, cliente);

    expect(screen.getByTestId('banda-sin-conexion')).toHaveTextContent(
      'Sin conexión · datos de las 09:05',
    );
    expect(screen.getByTestId('contenedor-linea-tiempo')).toBeTruthy();
    expect(screen.queryByTestId('error-agenda')).toBeNull();
    expect(screen.getByTestId('boton-registrar-cita').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-pausa-rapida').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
  });

  it('Detalle de cita del barbero: deshabilita Completar y Ausente sin conexión y deja Llamar activo', async () => {
    mockParametros = { id: CITA_ID };
    const cliente = crearClienteConsultas();
    cliente.setQueryData(claveCitaPersonal(CITA_ID), CITA_BARBERO);
    reportarSinConexion();

    await renderConConsultas(<DetalleCitaBarbero />, cliente);

    expect(screen.getByTestId('boton-completar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-ausente').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('aviso-accion-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-llamar')).toBeTruthy();
  });

  it('TarjetaAsesor y Pruébatelo quedan deshabilitados sin conexión con explicación de una línea', async () => {
    reportarSinConexion();
    const abrir = jest.fn();
    await render(<TarjetaAsesor alAbrir={abrir} />);
    expect(screen.getByTestId('tarjeta-asesor').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('tarjeta-asesor'));
    expect(abrir).not.toHaveBeenCalled();

    guardarFotoAsesor(AMBITO_ASESOR_APP, 'data:image/jpeg;base64,AAAA');
    await renderConConsultas(
      <PantallaRecomendaciones
        ambitoFoto={AMBITO_ASESOR_APP}
        rasgos={{
          formaRostro: 'Ovalado',
          tipoCabello: 'Liso',
          largoCabello: 'Corto',
          notas: 'Buen balance.',
        }}
        elementos={[
          {
            clave: 'fade',
            nombre: 'Fade medio',
            motivo: 'Equilibra el rostro.',
            descripcion: 'Degradado medio.',
            estiloPruebatelo: 'fade',
            testID: 'estilo-fade',
          },
        ]}
        pruebateloDisponible
        alVolver={jest.fn()}
        etiquetaAccionPrincipal={() => 'Dónde hacerme un Fade medio'}
        alAccionPrincipal={jest.fn()}
        testIDPantalla="pantalla-recomendaciones"
        testIDSinResultado="sin-resultado-recomendaciones"
        testIDAccionPrincipal="boton-donde-hacertelo"
      />,
    );

    expect(screen.getByTestId('boton-pruebatelo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('aviso-pruebatelo-sin-conexion')).toBeTruthy();
    expect(screen.getByTestId('boton-donde-hacertelo').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });
});

describe('D-73 (T10.18): cachePolicy en imágenes públicas y privadas', () => {
  it('usa cachePolicy="disk" en portadas y fotos públicas de barberos, y "memory" en privadas', async () => {
    const barberiaPublica: BarberiaListada = {
      id: BARBERIA_ID,
      nombre: 'Barbería Centro',
      direccion: 'Av. Amazonas 123',
      urlPortada: 'https://cdn.test/barberias/centro.jpg',
      zonaHoraria: 'America/Guayaquil',
      abierta: true,
      visibleParaClientes: true,
      fechaRegresoEn: null,
      calificacionPromedio: '4.80',
      totalResenas: 12,
      esFavorita: false,
      distanciaKm: null,
      proximoHorarioHoy: null,
      precioDesde: '10.00',
    };

    const { unmount } = await render(
      <>
        <TarjetaBarberia barberia={barberiaPublica} alPresionar={jest.fn()} />
        <FilaBarbero barbero={BARBERO} servicios={['Corte clásico']} />
      </>,
    );
    expect(screen.getByTestId('portada-barberia').props.cachePolicy).toBe('disk');
    expect(screen.getByTestId('foto-barbero').props.cachePolicy).toBe('disk');
    await unmount();

    await render(
      <>
        <AvatarPerfil
          nombre="Ana"
          urlFoto="https://cdn.test/usuarios/u1/avatar.jpg?firma=abc"
          testID="avatar-privado"
        />
        <FichaEstilo
          ficha={{
            citaId: CITA_ID,
            notas: null,
            urlFotoReferencia: 'https://cdn.test/citas/c1/ref.jpg?firma=xyz',
            ultimoServicio: null,
          }}
          zona="America/Guayaquil"
        />
      </>,
    );
    expect(screen.getByTestId('avatar-privado-imagen').props.cachePolicy).toBe('memory');
    expect(screen.getByTestId('foto-referencia').props.cachePolicy).toBe('memory');
  });
});
