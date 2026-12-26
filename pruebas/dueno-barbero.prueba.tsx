// T10.338 (D-150): pruebas del propietario que también atiende en la app móvil.
// Cubre: rol y cambio entre Cliente y Barbero, propietario sin perfil igual que hoy,
// envío obligatorio de barberoId en agenda, bloqueos (GET/POST) y pausa rápida,
// GET /horarios sin barberoId filtrando estrictamente la jornada propia (con otro barbero en el equipo),
// cierres generales sin botón Quitar, ?perfil=barbero en Mis redes, y aviso/fila del panel web.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { jornadaHabitualDia } from '@/agenda/franja-dia';
import { HojaPausaRapida } from '@/agenda/hoja-pausa-rapida';
import { ListaBloqueos } from '@/agenda/lista-bloqueos';
import type {
  Bloqueo,
  DiaAgenda,
  HorarioAtencion,
  MembresiaUsuario,
  PerfilUsuario,
} from '@/api/contrato';
import { FilaPanelWeb, muestraFilaPanelWeb } from '@/perfil/fila-panel-web';
import {
  ELECCION_CLIENTE,
  esMembresiaBarbero,
  membresiasElegibles,
  ofreceCambio,
  resolverActiva,
} from '@/sesion/barberia-activa';
import { esBarbero, esPropietario, rutaInicial } from '@/sesion/rol';
import { textos } from '@/textos';

import Hoy from '../app/(barbero)/agenda/(pestanas)/hoy';
import Semana from '../app/(barbero)/agenda/(pestanas)/semana';
import Bloquear from '../app/(barbero)/agenda/bloquear';
import RedesBarbero from '../app/(barbero)/agenda/perfil/redes';
import CambiarRol from '../app/(cliente)/perfil/cambiar-rol';
import { crearClienteConsultas, renderConConsultas } from './utilidades';

const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const BARBERO_DUENO = '00000000-0000-4000-8000-0000000000a1';
const BARBERO_OTRO = '00000000-0000-4000-8000-0000000000a2';
const MEMBRESIA_DUENO_ID = '00000000-0000-4000-8000-0000000000m1';
const ZONA = 'America/Guayaquil';

// Lunes 30 nov 2026, 15:00 UTC = 10:00 en Guayaquil.
const AHORA = new Date('2026-11-30T15:00:00.000Z');

const MEMBRESIA_DUENO_ATIENDE: MembresiaUsuario = {
  id: MEMBRESIA_DUENO_ID,
  rol: 'PROPIETARIO',
  barberia: { id: BARBERIA_ID, nombre: 'Barbería El Sol' },
  barberoId: BARBERO_DUENO,
  puedeEditarHorario: true,
};

const MEMBRESIA_DUENO_SIN_PERFIL: MembresiaUsuario = {
  ...MEMBRESIA_DUENO_ATIENDE,
  barberoId: null,
  puedeEditarHorario: null,
};

function perfilCon(membresias: MembresiaUsuario[]): PerfilUsuario {
  return {
    id: '00000000-0000-4000-8000-0000000000u1',
    correo: 'dueno@ejemplo.com',
    nombre: 'Carlos Mendoza',
    telefono: '+593991234567',
    urlFoto: null,
    perfilCompleto: true,
    terminosVigentes: true,
    versionTerminosVigente: '1.0',
    consentimientoIaEn: null,
    notificacionesNoLeidas: 0,
    membresias,
    pruebasIaRestantes: 10,
    renuevaEn: '2026-12-01T05:00:00.000Z',
  };
}

const mockEmpujar = jest.fn();
const mockAtras = jest.fn();
const mockReemplazar = jest.fn();
const mockElegirActiva = jest.fn<Promise<void>, [string | null]>(() => Promise.resolve());

let mockSesion: {
  perfil: PerfilUsuario;
  activa: MembresiaUsuario | null;
  puedeEditarHorario: boolean;
} = {
  perfil: perfilCon([MEMBRESIA_DUENO_ATIENDE]),
  activa: MEMBRESIA_DUENO_ATIENDE,
  puedeEditarHorario: true,
};

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({}),
  useNavigation: () => undefined,
  useSegments: () => ['(barbero)', 'agenda', 'perfil'],
  useRouter: () => ({
    push: mockEmpujar,
    back: mockAtras,
    replace: mockReemplazar,
    canGoBack: () => true,
    setParams: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

jest.mock('@/sesion/proveedor-sesion', () => ({
  CLAVE_PERFIL: ['perfil'],
  useSesion: () => ({
    ...mockSesion,
    elegirActiva: mockElegirActiva,
  }),
}));

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();

function respuestaJson(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as unknown as Response;
}

const HORARIOS_CON_DOS_BARBEROS: HorarioAtencion[] = [
  // Horario general de la barbería: lunes 08:00–21:00
  {
    barberoId: null,
    diaSemana: 1,
    horaApertura: '08:00',
    horaCierre: '21:00',
    inicioPausa: null,
    finPausa: null,
  },
  // Otro barbero del equipo: lunes 08:00–20:00 (NO debe usarse para el dueño)
  {
    barberoId: BARBERO_OTRO,
    diaSemana: 1,
    horaApertura: '08:00',
    horaCierre: '20:00',
    inicioPausa: null,
    finPausa: null,
  },
  // Horario propio del dueño: lunes 10:00–16:00
  {
    barberoId: BARBERO_DUENO,
    diaSemana: 1,
    horaApertura: '10:00',
    horaCierre: '16:00',
    inicioPausa: null,
    finPausa: null,
  },
];

function diaVacio(fecha: string, jornada = { inicio: '10:00', fin: '16:00' }): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [],
    jornada,
  };
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(AHORA);
  jest.clearAllMocks();
  mockSesion = {
    perfil: perfilCon([MEMBRESIA_DUENO_ATIENDE]),
    activa: MEMBRESIA_DUENO_ATIENDE,
    puedeEditarHorario: true,
  };
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('T10.338 (D-150): dueño que también atiende en la app', () => {
  it('clasifica correctamente al propietario que atiende y mantiene igual al propietario sin perfil', () => {
    expect(esMembresiaBarbero(MEMBRESIA_DUENO_ATIENDE)).toBe(true);
    expect(esMembresiaBarbero(MEMBRESIA_DUENO_SIN_PERFIL)).toBe(false);

    const perfilAtiende = perfilCon([MEMBRESIA_DUENO_ATIENDE]);
    expect(esBarbero(perfilAtiende)).toBe(true);
    expect(esPropietario(perfilAtiende)).toBe(true);
    expect(ofreceCambio(perfilAtiende)).toBe(true);
    expect(membresiasElegibles(perfilAtiende)).toEqual([MEMBRESIA_DUENO_ATIENDE]);
    expect(resolverActiva(perfilAtiende, null)).toEqual(MEMBRESIA_DUENO_ATIENDE);
    expect(rutaInicial(resolverActiva(perfilAtiende, null))).toBe('/agenda/hoy');
    expect(resolverActiva(perfilAtiende, ELECCION_CLIENTE)).toBeNull();
    expect(rutaInicial(null)).toBe('/explorar');

    const perfilSinAtender = perfilCon([MEMBRESIA_DUENO_SIN_PERFIL]);
    expect(esBarbero(perfilSinAtender)).toBe(false);
    expect(esPropietario(perfilSinAtender)).toBe(true);
    expect(ofreceCambio(perfilSinAtender)).toBe(false);
    expect(membresiasElegibles(perfilSinAtender)).toEqual([]);
    expect(resolverActiva(perfilSinAtender, null)).toBeNull();
    expect(rutaInicial(resolverActiva(perfilSinAtender, null))).toBe('/explorar');
  });

  it('jornadaHabitualDia con dos barberos en el equipo devuelve solo la jornada del dueño y nunca la del otro', () => {
    // 2026-11-30 es lunes (diaSemana = 1): 10:00–16:00 = 600..960 min.
    expect(jornadaHabitualDia('2026-11-30', HORARIOS_CON_DOS_BARBEROS, BARBERO_DUENO)).toEqual({
      inicio: 600,
      fin: 960,
    });
    expect(jornadaHabitualDia('2026-11-30', HORARIOS_CON_DOS_BARBEROS, BARBERO_OTRO)).toEqual({
      inicio: 480,
      fin: 1200,
    });
    // Si el dueño no tiene fila ese día (martes = 2), devuelve null aunque exista horario general o de otro.
    expect(jornadaHabitualDia('2026-12-01', HORARIOS_CON_DOS_BARBEROS, BARBERO_DUENO)).toBeNull();
  });

  it('Hoy y Semana del dueño envían siempre barberoId en GET /agenda y piden GET /horarios sin barberoId', async () => {
    fetchSimulado.mockImplementation(async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return respuestaJson(200, { datos: { id: BARBERIA_ID, zonaHoraria: ZONA } });
      }
      if (parsed.pathname.endsWith('/horarios')) {
        return respuestaJson(200, { datos: HORARIOS_CON_DOS_BARBEROS });
      }
      if (parsed.pathname.endsWith('/agenda')) {
        const fecha = parsed.searchParams.get('fecha');
        const desde = parsed.searchParams.get('desde') ?? fecha ?? '2026-11-30';
        const hasta = parsed.searchParams.get('hasta') ?? desde;
        return respuestaJson(200, {
          datos: {
            desde,
            hasta,
            completadas: 0,
            ingresos: '0.00',
            dias: [diaVacio(desde)],
          },
        });
      }
      return respuestaJson(200, { datos: [] });
    });

    await renderConConsultas(<Hoy />);
    await screen.findByTestId('agenda-hoy');

    const llamadasAgendaHoy = fetchSimulado.mock.calls
      .map(([url]) => new URL(url))
      .filter((u) => u.pathname.endsWith('/agenda'));
    expect(llamadasAgendaHoy.length).toBeGreaterThan(0);
    for (const llamada of llamadasAgendaHoy) {
      expect(llamada.searchParams.get('barberoId')).toBe(BARBERO_DUENO);
    }

    fetchSimulado.mockClear();
    await renderConConsultas(<Semana />, crearClienteConsultas());
    await screen.findByTestId('agenda-semana');

    const llamadasSemana = fetchSimulado.mock.calls.map(([url]) => new URL(url));
    const agendasSemana = llamadasSemana.filter((u) => u.pathname.endsWith('/agenda'));
    expect(agendasSemana.length).toBeGreaterThan(0);
    for (const llamada of agendasSemana) {
      expect(llamada.searchParams.get('barberoId')).toBe(BARBERO_DUENO);
    }
    const horariosSemana = llamadasSemana.filter((u) => u.pathname.endsWith('/horarios'));
    expect(horariosSemana.length).toBeGreaterThan(0);
    for (const llamada of horariosSemana) {
      expect(llamada.searchParams.has('barberoId')).toBe(false);
    }
  });

  it('Bloquear envía barberoId en GET/POST /bloqueos, nunca cierra la barbería entera ni pide aprobación al dueño', async () => {
    const bloqueoCreado: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000c1',
      barberoId: BARBERO_DUENO,
      iniciaEn: '2026-11-30T15:15:00.000Z',
      terminaEn: '2026-11-30T16:15:00.000Z',
      motivo: null,
      estado: 'APROBADO',
    };
    fetchSimulado.mockImplementation(async (url, opciones) => {
      const parsed = new URL(url);
      const metodo = opciones?.method ?? 'GET';
      if (parsed.pathname.endsWith(`/barberias/${BARBERIA_ID}`)) {
        return respuestaJson(200, { datos: { id: BARBERIA_ID, zonaHoraria: ZONA } });
      }
      if (parsed.pathname.endsWith('/horarios')) {
        return respuestaJson(200, { datos: HORARIOS_CON_DOS_BARBEROS });
      }
      if (parsed.pathname.endsWith('/agenda')) {
        const desde = parsed.searchParams.get('desde') ?? '2026-11-30';
        const hasta = parsed.searchParams.get('hasta') ?? desde;
        return respuestaJson(200, {
          datos: {
            desde,
            hasta,
            completadas: 0,
            ingresos: '0.00',
            dias: [diaVacio('2026-11-30')],
          },
        });
      }
      if (parsed.pathname.endsWith('/bloqueos') && metodo === 'GET') {
        return respuestaJson(200, { datos: [] });
      }
      if (parsed.pathname.endsWith('/bloqueos') && metodo === 'POST') {
        return respuestaJson(201, { datos: bloqueoCreado });
      }
      return respuestaJson(200, { datos: [] });
    });

    await renderConConsultas(<Bloquear />);
    await screen.findByTestId('selector-rango');

    // Al dueño no se le dice que requiere aprobación del propietario.
    expect(screen.queryByText(textos.bloqueos.notaPendiente)).toBeNull();

    // GET /bloqueos llevó barberoId del dueño.
    const getsBloqueos = fetchSimulado.mock.calls
      .filter(
        ([url, op]) =>
          new URL(url).pathname.endsWith('/bloqueos') && (op?.method ?? 'GET') === 'GET',
      )
      .map(([url]) => new URL(url));
    expect(getsBloqueos.length).toBeGreaterThan(0);
    for (const u of getsBloqueos) {
      expect(u.searchParams.get('barberoId')).toBe(BARBERO_DUENO);
    }

    await fireEvent.press(screen.getByTestId('boton-guardar-bloqueo'));
    await waitFor(() => expect(mockAtras).toHaveBeenCalled());

    const post = fetchSimulado.mock.calls.find(
      ([url, op]) => new URL(url).pathname.endsWith('/bloqueos') && op?.method === 'POST',
    );
    expect(post).toBeDefined();
    const cuerpo = JSON.parse(String(post?.[1]?.body)) as Record<string, unknown>;
    expect(cuerpo.barberoId).toBe(BARBERO_DUENO);
  });

  it('HojaPausaRapida envía siempre barberoId y ListaBloqueos impide quitar cierres generales', async () => {
    fetchSimulado.mockImplementation(async (_url, opciones) => {
      if (opciones?.method === 'POST') {
        return respuestaJson(201, {
          datos: {
            id: '00000000-0000-4000-8000-0000000000c2',
            barberoId: BARBERO_DUENO,
            iniciaEn: '2026-11-30T15:15:00.000Z',
            terminaEn: '2026-11-30T15:45:00.000Z',
            motivo: 'Pausa',
            estado: 'APROBADO',
          },
        });
      }
      return respuestaJson(200, { datos: [] });
    });

    const alCerrar = jest.fn();
    await renderConConsultas(
      <HojaPausaRapida
        visible
        alCerrar={alCerrar}
        barberiaId={BARBERIA_ID}
        barberoId={BARBERO_DUENO}
        fecha="2026-11-30"
        zona={ZONA}
        ahora={AHORA}
        jornada={{ inicio: '10:00', fin: '16:00' }}
        citas={[]}
        bloqueos={[]}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: /Tomar pausa/ }));
    await waitFor(() => expect(alCerrar).toHaveBeenCalled());
    const post = fetchSimulado.mock.calls.find(([, op]) => op?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      barberoId: BARBERO_DUENO,
      motivo: 'Pausa',
    });

    const bloqueoPropio: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000c3',
      barberoId: BARBERO_DUENO,
      iniciaEn: '2026-11-30T16:00:00.000Z',
      terminaEn: '2026-11-30T17:00:00.000Z',
      motivo: 'Médico',
      estado: 'APROBADO',
    };
    const cierreBarberia: Bloqueo = {
      id: '00000000-0000-4000-8000-0000000000c4',
      barberoId: null,
      iniciaEn: '2026-12-25T05:00:00.000Z',
      terminaEn: '2026-12-26T05:00:00.000Z',
      motivo: 'Feriado',
      estado: 'APROBADO',
    };
    fetchSimulado.mockImplementation(async (url) => {
      if (new URL(url).pathname.endsWith('/bloqueos')) {
        return respuestaJson(200, { datos: [bloqueoPropio, cierreBarberia] });
      }
      return respuestaJson(200, { datos: [] });
    });

    await renderConConsultas(
      <ListaBloqueos
        barberiaId={BARBERIA_ID}
        barberoId={BARBERO_DUENO}
        desde="2026-11-30"
        zona={ZONA}
      />,
      crearClienteConsultas(),
    );

    expect(await screen.findByText('Médico')).toBeTruthy();
    expect(screen.getByText('Toda la barbería · Feriado')).toBeTruthy();
    expect(screen.getByTestId(`quitar-${bloqueoPropio.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`quitar-${cierreBarberia.id}`)).toBeNull();
  });

  it('Mis redes del dueño que atiende consulta y guarda con ?perfil=barbero', async () => {
    fetchSimulado.mockImplementation(async (_url, opciones) => {
      if (opciones?.method === 'PUT') {
        return respuestaJson(200, {
          datos: { enlaces: { instagram: 'https://instagram.com/carlos.barbero' }, publicar: true },
        });
      }
      return respuestaJson(200, { datos: { enlaces: {}, publicar: true } });
    });

    await renderConConsultas(<RedesBarbero />);
    await screen.findByText('Guardar redes');

    const getRedes = fetchSimulado.mock.calls.find(([url]) => url.includes('/mis-redes'));
    expect(new URL(getRedes![0]).searchParams.get('perfil')).toBe('barbero');
  });

  it('CambiarRol ofrece cambiar entre Cliente y Barbero y mantiene el aviso del panel web y FilaPanelWeb', async () => {
    await renderConConsultas(<CambiarRol />);

    expect(screen.getByTestId('aviso-panel')).toHaveTextContent(textos.avisoPanel);
    expect(screen.getByTestId(`opcion-rol-${MEMBRESIA_DUENO_ID}`)).toBeTruthy();
    expect(screen.getByTestId('opcion-rol-cliente')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('opcion-rol-cliente'));
    await waitFor(() => expect(mockElegirActiva).toHaveBeenCalledTimes(1));
    expect(mockElegirActiva.mock.calls[0]?.[0]).toBeNull();

    expect(muestraFilaPanelWeb([MEMBRESIA_DUENO_ATIENDE], true)).toBe(true);
    await renderConConsultas(
      <FilaPanelWeb membresias={[MEMBRESIA_DUENO_ATIENDE]} hayPanel alAbrirPanel={jest.fn()} />,
      crearClienteConsultas(),
    );
    expect(screen.getByTestId('tarjeta-tengo-barberia')).toBeTruthy();
  });
});
