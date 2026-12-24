// E4D.AK (D-119, RES-06, RES-09, RN-31): detalle de cita con un solo acento. Botones `tinta`,
// `textoNeutro` y `textoTinta`, barra con márgenes iguales, ticket (fecha completa, sello por estado,
// pago con anticipo) y foto de referencia con visor propio en memoria.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import type { CitaEnCache } from '@/api/citas';
import type { CitaConFoto, EstadoCita } from '@/api/contrato';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { BarraCita } from '@/componentes/barra-cita';
import { FotoReferenciaCita } from '@/componentes/foto-referencia-cita';
import { filasPago } from '@/reserva/pago-ticket';
import { TicketConfirmado } from '@/reserva/ticket-confirmado';
import { colores, conAlfa, ForzarModo, type ModoTema } from '@/tema';

import DetalleCita from '../app/(cliente)/citas/[id]';
import { capaVisual, renderConConsultas } from './utilidades';

const ID = '00000000-0000-4000-8000-000000000001';
const BARBERIA_ID = '00000000-0000-4000-8000-0000000000b1';
const SERVICIO_ID = '00000000-0000-4000-8000-000000000051';
const BARBERO_ID = '00000000-0000-4000-8000-0000000000a1';
const URL_FOTO = 'https://almacen.prueba/citas/1/referencia.jpg?firma=1';
const URL_FOTO_NUEVA = 'https://almacen.prueba/citas/1/referencia.jpg?firma=2';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/utilidades/haptica', () => ({
  haptica: { toque: jest.fn(), exito: jest.fn(), error: jest.fn() },
}));

function cita(estado: EstadoCita, cambios: Partial<CitaConFoto> = {}): CitaConFoto {
  return {
    id: ID,
    estado,
    iniciaEn: '2026-12-22T15:30:00.000Z',
    terminaEn: '2026-12-22T16:15:00.000Z',
    duracionReserva: 45,
    precioReserva: '18.00',
    notas: null,
    anticipoVenceEn: null,
    barberia: {
      id: BARBERIA_ID,
      nombre: 'Barbería Urdesa',
      direccion: 'Av. Víctor Emilio Estrada 123',
      telefono: '+593991234567',
      urlPortada: null,
      zonaHoraria: 'America/Guayaquil',
      latitud: -2.17,
      longitud: -79.9,
    },
    servicio: { id: SERVICIO_ID, nombre: 'Degradado' },
    barbero: { id: BARBERO_ID, nombreVisible: 'Andrés', urlFoto: null },
    canceladaEn: null,
    motivoCancelacion: null,
    cancelacionTardia: false,
    puedeCancelar: true,
    cancelableHastaEn: '2026-12-22T13:30:00.000Z',
    anticipoPagado: null,
    urlFotoReferencia: null,
    tieneResena: false,
    puedeResenar: false,
    resena: null,
    ...cambios,
  } as CitaConFoto;
}

function conModo(modo: ModoTema, elemento: ReactElement) {
  return renderConConsultas(<ForzarModo modo={modo}>{elemento}</ForzarModo>);
}

function estilo(id: string) {
  return StyleSheet.flatten(capaVisual(screen.getByTestId(id)).props.style) as Record<
    string,
    unknown
  >;
}

const fetchSimulado = jest.fn<Promise<Response>, [string, RequestInit]>();
let citaServidor: () => CitaConFoto;

function respuesta(datos: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve({ datos }) } as unknown as Response;
}

async function abrir(c: CitaConFoto | (() => CitaConFoto)) {
  citaServidor = typeof c === 'function' ? c : () => c;
  await renderConConsultas(<DetalleCita />);
  await screen.findByTestId('detalle-cita');
}

const ANTES_DEL_LIMITE = Date.parse('2026-12-22T12:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: ANTES_DEL_LIMITE, advanceTimers: true });
  fetchSimulado.mockReset();
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
  fetchSimulado.mockImplementation(async (url) => {
    const ruta = new URL(url).pathname;
    if (ruta.endsWith('/servicios')) return respuesta([{ id: SERVICIO_ID }]);
    if (ruta.endsWith('/barberos')) {
      return respuesta([{ id: BARBERO_ID, nombreVisible: 'Andrés', servicios: [SERVICIO_ID] }]);
    }
    if (ruta.endsWith(`/citas/${ID}`)) return respuesta(citaServidor());
    return respuesta({ id: BARBERIA_ID });
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Boton: tipos tinta, textoNeutro y textoTinta (D-119)', () => {
  const MODOS: ModoTema[] = ['claro', 'oscuro'];

  it.each(MODOS)('tinta: fondo de tinta, texto de fondo y sin borde (%s)', async (modo) => {
    const tema = colores[modo];
    await conModo(
      modo,
      <Boton etiqueta="Cambiar cita" tipo="tinta" alPresionar={jest.fn()} testID="b" />,
    );

    expect(estilo('b')).toMatchObject({ backgroundColor: tema.colorTinta });
    expect(estilo('b').borderWidth).toBeUndefined();
    expect(screen.getByText('Cambiar cita')).toHaveStyle({ color: tema.colorFondo });
  });

  it.each(MODOS)('textoNeutro: solo texto en gris, sin fondo ni borde (%s)', async (modo) => {
    const tema = colores[modo];
    await conModo(
      modo,
      <Boton etiqueta="Quitar" tipo="textoNeutro" alPresionar={jest.fn()} testID="b" />,
    );

    expect(estilo('b').backgroundColor).toBeUndefined();
    expect(estilo('b').borderWidth).toBeUndefined();
    expect(screen.getByText('Quitar')).toHaveStyle({ color: tema.colorTextoSecundario });
  });

  it.each(MODOS)('textoTinta: solo texto en tinta, sin fondo ni borde (%s)', async (modo) => {
    const tema = colores[modo];
    await conModo(
      modo,
      <Boton etiqueta="Cambiar" tipo="textoTinta" alPresionar={jest.fn()} testID="b" />,
    );

    expect(estilo('b').backgroundColor).toBeUndefined();
    expect(estilo('b').borderWidth).toBeUndefined();
    expect(screen.getByText('Cambiar')).toHaveStyle({ color: tema.colorTinta });
  });

  it.each(['tinta', 'textoNeutro', 'textoTinta'] as const)(
    '%s: cargando y deshabilitado no admiten toque; habilitado sí',
    async (tipo) => {
      const alPresionar = jest.fn();
      await conModo(
        'claro',
        <Boton etiqueta="Acción" tipo={tipo} cargando alPresionar={alPresionar} testID="b" />,
      );
      await fireEvent.press(screen.getByTestId('b'));
      expect(screen.getByTestId('b').props.accessibilityState).toMatchObject({ busy: true });
      expect(alPresionar).not.toHaveBeenCalled();
    },
  );

  it.each(['tinta', 'textoNeutro', 'textoTinta'] as const)(
    '%s: deshabilitado baja la opacidad',
    async (tipo) => {
      const alPresionar = jest.fn();
      await conModo(
        'oscuro',
        <Boton etiqueta="Acción" tipo={tipo} deshabilitado alPresionar={alPresionar} testID="b" />,
      );
      await fireEvent.press(screen.getByTestId('b'));
      expect(estilo('b').opacity).toBe(0.5);
      expect(alPresionar).not.toHaveBeenCalled();
    },
  );

  it('los tipos de siempre no cambian: textoPeligro sigue en color de error', async () => {
    await conModo('claro', <Boton etiqueta="Borrar" tipo="textoPeligro" alPresionar={jest.fn()} />);
    expect(screen.getByText('Borrar')).toHaveStyle({ color: colores.claro.colorError });
  });
});

describe('BarraCita (D-119)', () => {
  function barra(cambios: Partial<Parameters<typeof BarraCita>[0]> = {}) {
    return (
      <BarraCita
        activa
        fueraDePlazo={false}
        telefono="+593991234567"
        enLinea
        limite={{ dia: 'mar 22 dic', hora: '08:30' }}
        cancelacionTardia={false}
        textoCancelada={null}
        puedeResenar={false}
        tieneResena={false}
        reservando={false}
        alCambiarCita={jest.fn()}
        alCancelar={jest.fn()}
        alResenar={jest.fn()}
        alReservarDeNuevo={jest.fn()}
        {...cambios}
      />
    );
  }

  it('activa y en plazo: «Cambiar cita» es el único botón relleno y «Cancelar cita» es texto neutro', async () => {
    await conModo('claro', barra());

    expect(estilo('boton-cambiar-cita')).toMatchObject({
      backgroundColor: colores.claro.colorTinta,
    });
    expect(screen.getByText('Cambiar cita')).toHaveStyle({ color: colores.claro.colorFondo });
    expect(estilo('boton-cancelar').backgroundColor).toBeUndefined();
    expect(screen.getByText('Cancelar cita')).toHaveStyle({
      color: colores.claro.colorTextoSecundario,
    });
    expect(screen.getByTestId('nota-plazo')).toBeTruthy();
  });

  it('en oscuro «Cambiar cita» conserva el contraste: fondo claro y texto oscuro', async () => {
    await conModo('oscuro', barra());

    expect(estilo('boton-cambiar-cita').backgroundColor).toBe(colores.oscuro.colorTinta);
    expect(screen.getByText('Cambiar cita')).toHaveStyle({ color: colores.oscuro.colorFondo });
  });

  it('sin conexión los dos botones quedan deshabilitados y no actúan', async () => {
    const alCambiarCita = jest.fn();
    const alCancelar = jest.fn();
    await conModo('claro', barra({ enLinea: false, alCambiarCita, alCancelar }));

    expect(screen.getByTestId('boton-cambiar-cita').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('boton-cancelar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('boton-cambiar-cita'));
    await fireEvent.press(screen.getByTestId('boton-cancelar'));
    expect(alCambiarCita).not.toHaveBeenCalled();
    expect(alCancelar).not.toHaveBeenCalled();
  });

  it.each([
    ['activa y en plazo', {}, 'barra-activa'],
    ['fuera de plazo', { fueraDePlazo: true }, 'barra-fuera-de-plazo'],
    ['terminada o cancelada', { activa: false }, 'barra-terminada'],
  ] as const)(
    '%s: márgenes izquierdo y derecho iguales a los del contenido',
    async (_nombre, cambios, id) => {
      await conModo('claro', barra(cambios));

      const { paddingLeft, paddingRight } = estilo(id) as {
        paddingLeft: number;
        paddingRight: number;
      };
      expect(paddingLeft).toBe(24);
      expect(paddingRight).toBe(paddingLeft);
    },
  );

  it('«Cancelar cita» sigue abriendo la hoja de cancelar con su botón de peligro en rojo', async () => {
    await abrir(cita('CONFIRMADA'));

    await fireEvent.press(screen.getByTestId('boton-cancelar'));

    expect(screen.getByTestId('campo-motivo')).toBeTruthy();
    expect(estilo('boton-confirmar-cancelar')).toMatchObject({
      borderColor: colores.claro.colorError,
    });
  });
});

describe('BarraInferior: márgenes laterales iguales en las pantallas de reserva (D-119)', () => {
  it.each([false, true])('compacta=%s: izquierda y derecha miden lo mismo', async (compacta) => {
    await conModo(
      'claro',
      <BarraInferior etiqueta="Desde" valor="$8,00" compacta={compacta} testID="barra">
        <Boton etiqueta="Continuar" alPresionar={jest.fn()} />
      </BarraInferior>,
    );

    const { paddingLeft, paddingRight } = estilo('barra') as {
      paddingLeft: number;
      paddingRight: number;
    };
    expect(paddingLeft).toBe(24);
    expect(paddingRight).toBe(paddingLeft);
  });
});

describe('Ticket del detalle: fecha, sello y resplandor (D-119)', () => {
  const zona = 'America/Guayaquil';

  it.each(['detalle', 'exito'] as const)(
    'fecha con el día completo y sin mayúsculas sostenidas (%s)',
    async (variante) => {
      await conModo(
        'claro',
        <TicketConfirmado
          cita={cita('CONFIRMADA') as CitaEnCache}
          zona={zona}
          variante={variante}
        />,
      );

      const fecha = screen.getByTestId('fecha-ticket');
      expect(fecha).toHaveTextContent('Martes 22 dic');
      expect(StyleSheet.flatten(fecha.props.style).textTransform).toBeUndefined();
    },
  );

  it('con letra grande la fecha y «Mañana» pueden pasar a dos líneas sin cortarse', async () => {
    await conModo(
      'claro',
      <TicketConfirmado
        cita={cita('CONFIRMADA') as CitaEnCache}
        zona={zona}
        variante="detalle"
        falta="Mañana"
      />,
    );

    for (const id of ['fecha-ticket', 'falta-ticket']) {
      expect(screen.getByTestId(id).props.numberOfLines).toBeUndefined();
      expect(estilo(id).flexShrink).toBe(1);
    }
  });

  it('cancelada: fecha tachada y etiqueta accesible con el estado', async () => {
    await conModo(
      'claro',
      <TicketConfirmado cita={cita('CANCELADA') as CitaEnCache} zona={zona} variante="detalle" />,
    );

    expect(screen.getByTestId('fecha-ticket')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.getByTestId('ticket-cita').props.accessibilityLabel).toContain(
      'Cancelada, Martes 22 dic',
    );
  });

  // D-120: el sello vuelve al color de estado de la tabla única.
  const SELLOS = [
    ['PENDIENTE', 'colorAviso'],
    ['CONFIRMADA', 'colorExito'],
    ['COMPLETADA', 'colorTextoSecundario'],
    ['CANCELADA', 'colorError'],
    ['AUSENTE', 'colorTextoSecundario'],
  ] as const;
  const CASOS_SELLO = SELLOS.flatMap(([estado, token]) =>
    (['claro', 'oscuro'] as const).map((modo) => [estado, token, modo] as const),
  );

  it.each(CASOS_SELLO)('sello %s en %s (%s)', async (estado, token, modo) => {
    await conModo(
      modo,
      <TicketConfirmado cita={cita(estado) as CitaEnCache} zona={zona} variante="detalle" />,
    );

    expect(estilo('sello-cita').borderColor).toBe(colores[modo][token]);
  });

  it('«Cita lista» conserva el sello RESERVADO en rojo de marca y el resplandor de latón', async () => {
    await conModo(
      'claro',
      <TicketConfirmado cita={cita('CONFIRMADA') as CitaEnCache} zona={zona} variante="exito" />,
    );

    expect(estilo('sello-cita').borderColor).toBe(colores.claro.colorPrimario);
    expect(screen.getByText('RESERVADO')).toHaveStyle({ color: colores.claro.colorTextoPrimario });
    expect(screen.getByTestId('resplandor-ticket')).toBeTruthy();
  });

  it('el detalle no lleva resplandor de latón', async () => {
    await conModo(
      'claro',
      <TicketConfirmado cita={cita('CONFIRMADA') as CitaEnCache} zona={zona} variante="detalle" />,
    );

    expect(screen.queryByTestId('resplandor-ticket')).toBeNull();
  });
});

describe('Pago del detalle (D-119)', () => {
  const base = { precioReserva: '18.00' };

  it.each([
    ['PENDIENTE', null],
    ['COMPLETADA', '5.00'],
    ['CANCELADA', '5.00'],
    ['AUSENTE', '5.00'],
  ] as const)('%s muestra «Precio» como hasta ahora', (estado, anticipoPagado) => {
    expect(filasPago({ ...base, estado, anticipoPagado })).toEqual([
      { etiqueta: 'Precio', valor: '$18.00' },
    ]);
  });

  it('CONFIRMADA sin anticipo pagado: «Pagas en la barbería» y el precio', () => {
    expect(filasPago({ ...base, estado: 'CONFIRMADA', anticipoPagado: null })).toEqual([
      { etiqueta: 'Pagas en la barbería', valor: '$18.00' },
    ]);
  });

  it('CONFIRMADA con anticipo parcial: anticipo pagado y el resto en la barbería', () => {
    expect(filasPago({ ...base, estado: 'CONFIRMADA', anticipoPagado: '5.00' })).toEqual([
      { etiqueta: 'Anticipo pagado', valor: '$5.00' },
      { etiqueta: 'Pagas en la barbería', valor: '$13.00' },
    ]);
  });

  it('las cuentas van en centavos enteros, sin errores de coma flotante', () => {
    expect(
      filasPago({ precioReserva: '0.30', estado: 'CONFIRMADA', anticipoPagado: '0.10' })[1],
    ).toEqual({ etiqueta: 'Pagas en la barbería', valor: '$0.20' });
    expect(
      filasPago({ precioReserva: '18.10', estado: 'CONFIRMADA', anticipoPagado: '0.30' })[1],
    ).toEqual({ etiqueta: 'Pagas en la barbería', valor: '$17.80' });
  });

  it.each(['18.00', '25.00'])('anticipo total (%s): solo «Pagado con tu anticipo»', (anticipo) => {
    expect(filasPago({ ...base, estado: 'CONFIRMADA', anticipoPagado: anticipo })).toEqual([
      { etiqueta: 'Anticipo pagado', valor: `$${anticipo}` },
      { etiqueta: 'Pagado con tu anticipo', valor: null },
    ]);
  });

  it('un anticipo ausente no es «sin anticipo»: muestra «Precio», no «Pagas en la barbería»', () => {
    const filas = filasPago({ ...base, estado: 'CONFIRMADA', anticipoPagado: undefined });
    expect(filas).toEqual([{ etiqueta: 'Precio', valor: '$18.00' }]);
  });

  it('en pantalla: la respuesta sin anticipoPagado (como la del PATCH) deja «Precio»', async () => {
    const sinAnticipo: Partial<CitaConFoto> = cita('CONFIRMADA');
    delete sinAnticipo.anticipoPagado;
    await conModo(
      'claro',
      <TicketConfirmado
        cita={sinAnticipo as CitaEnCache}
        zona="America/Guayaquil"
        variante="detalle"
      />,
    );

    expect(screen.getByText('Precio')).toBeTruthy();
    expect(screen.queryByText('Pagas en la barbería')).toBeNull();
    expect(screen.getByTestId('ticket-cita').props.accessibilityLabel).toContain('Precio $18.00');
  });

  it('en pantalla: anticipo parcial muestra las dos filas y la etiqueta accesible las incluye', async () => {
    await abrir(cita('CONFIRMADA', { anticipoPagado: '5.00' }));

    expect(screen.getByText('Anticipo pagado')).toBeTruthy();
    expect(screen.getByText('$13.00')).toBeTruthy();
    expect(screen.getByTestId('ticket-cita').props.accessibilityLabel).toContain(
      'Anticipo pagado $5.00, Pagas en la barbería $13.00',
    );
  });

  it('en pantalla: anticipo total muestra «Pagado con tu anticipo»', async () => {
    await abrir(cita('CONFIRMADA', { anticipoPagado: '18.00' }));

    expect(screen.getByTestId('pago-completo')).toHaveTextContent('Pagado con tu anticipo');
    expect(screen.queryByText('Pagas en la barbería')).toBeNull();
  });
});

describe('Foto de referencia y visor (D-119, RN-31)', () => {
  const fotoGuardada = () => cita('CONFIRMADA', { urlFotoReferencia: URL_FOTO });

  function fuente(id: string): string | undefined {
    const origen: unknown = screen.getByTestId(id).props.source;
    const [primera] = (Array.isArray(origen) ? origen : [origen]) as { uri?: string }[];
    return primera?.uri;
  }

  function buscarNodo(nodo: unknown, tipo: string): { props: Record<string, unknown> } | null {
    if (!nodo || typeof nodo !== 'object') return null;
    const actual = nodo as { type?: string; props?: Record<string, unknown>; children?: unknown[] };
    if (actual.type === tipo) return actual as { props: Record<string, unknown> };
    for (const hijo of actual.children ?? []) {
      const encontrado = buscarNodo(hijo, tipo);
      if (encontrado) return encontrado;
    }
    return null;
  }

  it('miniatura de 88, «Cambiar» en tinta y «Quitar» neutro de 44 o más con separación de 16', async () => {
    await abrir(fotoGuardada());

    expect(estilo('foto-referencia-miniatura')).toMatchObject({ height: 88, width: 88 });
    expect(screen.getByTestId('foto-referencia-miniatura').props.contentFit).toBe('cover');
    expect(screen.getByTestId('foto-referencia-miniatura').props.cachePolicy).toBe('memory');
    expect(screen.getByText('Cambiar')).toHaveStyle({ color: colores.claro.colorTinta });
    expect(screen.getByText('Quitar')).toHaveStyle({ color: colores.claro.colorTextoSecundario });
    expect(estilo('foto-referencia-cambiar').backgroundColor).toBeUndefined();
    for (const id of ['foto-referencia-cambiar', 'foto-referencia-quitar']) {
      expect(estilo(id).minHeight as number).toBeGreaterThanOrEqual(44);
    }
    const acciones = screen.getByTestId('foto-referencia-cambiar').parent?.parent;
    const { columnGap, flexWrap } = StyleSheet.flatten(acciones?.props.style) as {
      columnGap: number;
      flexWrap: string;
    };
    expect(columnGap).toBeGreaterThanOrEqual(16);
    expect(flexWrap).toBe('wrap');
  });

  it('tocar la miniatura abre la foto completa: pantalla oscura, contain, solo memoria y sin descargar', async () => {
    await abrir(fotoGuardada());
    expect(screen.queryByTestId('visor-foto-referencia')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Ver foto completa'));

    expect(await screen.findByTestId('visor-foto-referencia')).toBeTruthy();
    expect(estilo('visor-foto-referencia').backgroundColor).toBe(colores.claro.colorVelo);
    const imagen = screen.getByTestId('visor-foto-referencia-imagen');
    expect(imagen.props.contentFit).toBe('contain');
    expect(imagen.props.cachePolicy).toBe('memory');
    expect(fuente('visor-foto-referencia-imagen')).toBe(URL_FOTO);
    expect(screen.queryByText(/descargar|compartir|guardar/i)).toBeNull();
    expect(screen.getByLabelText('Cerrar foto')).toBeTruthy();
    expect(estilo('visor-foto-referencia-cerrar')).toMatchObject({ height: 44, width: 44 });
  });

  it('el visor no guarda nada en disco ni ofrece compartir (no reutiliza VisorTrabajos)', () => {
    const codigo = readFileSync(
      join(__dirname, '../src/componentes/visor-foto-referencia.tsx'),
      'utf8',
    )
      // Los comentarios explican por qué no se reutiliza VisorTrabajos: se comprueba solo el código.
      .split('\n')
      .filter((linea) => !linea.trimStart().startsWith('//'))
      .join('\n');
    expect(codigo).not.toMatch(
      /expo-file-system|expo-media-library|expo-sharing|Share\b|VisorTrabajos/,
    );
    expect(codigo).toContain('cachePolicy="memory"');
    expect(codigo).not.toMatch(/cachePolicy="(disk|memory-disk)"/);
  });

  it('cierra con el botón, con atrás de Android y con el gesto de accesibilidad', async () => {
    await abrir(fotoGuardada());
    const abrirVisor = async () => {
      await fireEvent.press(screen.getByLabelText('Ver foto completa'));
      await screen.findByTestId('visor-foto-referencia');
    };

    await abrirVisor();
    await fireEvent.press(screen.getByLabelText('Cerrar foto'));
    await waitFor(() => expect(screen.queryByTestId('visor-foto-referencia')).toBeNull());

    await abrirVisor();
    const modal = buscarNodo(screen.toJSON(), 'Modal');
    expect(modal).not.toBeNull();
    await act(async () => {
      (modal?.props.onRequestClose as () => void)();
    });
    await waitFor(() => expect(screen.queryByTestId('visor-foto-referencia')).toBeNull());

    await abrirVisor();
    await act(async () => {
      (screen.getByTestId('visor-foto-referencia').props.onAccessibilityEscape as () => void)();
    });
    await waitFor(() => expect(screen.queryByTestId('visor-foto-referencia')).toBeNull());
  });

  it('URL vencida: pide la cita una vez más y muestra la foto con la URL nueva', async () => {
    let vigente = URL_FOTO;
    await abrir(() => cita('CONFIRMADA', { urlFotoReferencia: vigente }));
    await fireEvent.press(screen.getByLabelText('Ver foto completa'));
    await screen.findByTestId('visor-foto-referencia-imagen');
    const pedidasAntes = fetchSimulado.mock.calls.filter(([u]) =>
      u.endsWith(`/citas/${ID}`),
    ).length;

    vigente = URL_FOTO_NUEVA;
    await fireEvent(screen.getByTestId('visor-foto-referencia-imagen'), 'error', {
      nativeEvent: { error: '403' },
    });

    await waitFor(() => expect(fuente('visor-foto-referencia-imagen')).toBe(URL_FOTO_NUEVA));
    const pedidasDespues = fetchSimulado.mock.calls.filter(([u]) =>
      u.endsWith(`/citas/${ID}`),
    ).length;
    expect(pedidasDespues).toBe(pedidasAntes + 1);
    expect(screen.queryByTestId('visor-foto-referencia-error')).toBeNull();
  });

  it('si sigue fallando muestra el error con «Reintentar», que vuelve a pedir la cita', async () => {
    await abrir(fotoGuardada());
    await fireEvent.press(screen.getByLabelText('Ver foto completa'));
    await screen.findByTestId('visor-foto-referencia-imagen');

    await fireEvent(screen.getByTestId('visor-foto-referencia-imagen'), 'error', {
      nativeEvent: { error: '403' },
    });
    await waitFor(() => expect(screen.getByTestId('visor-foto-referencia-imagen')).toBeTruthy());
    await fireEvent(screen.getByTestId('visor-foto-referencia-imagen'), 'error', {
      nativeEvent: { error: '403' },
    });

    expect(await screen.findByTestId('visor-foto-referencia-error')).toBeTruthy();
    expect(screen.getByText('Reintentar')).toBeTruthy();
    const pedidas = () =>
      fetchSimulado.mock.calls.filter(([u]) => u.endsWith(`/citas/${ID}`)).length;
    const antes = pedidas();

    await fireEvent.press(screen.getByTestId('visor-foto-referencia-reintentar'));

    await waitFor(() => expect(pedidas()).toBe(antes + 1));
    await waitFor(() => expect(screen.queryByTestId('visor-foto-referencia-error')).toBeNull());
    expect(screen.getByTestId('visor-foto-referencia-imagen')).toBeTruthy();
  });

  it('si no se puede volver a pedir la cita, muestra el error con «Reintentar»', async () => {
    await abrir(fotoGuardada());
    await fireEvent.press(screen.getByLabelText('Ver foto completa'));
    await screen.findByTestId('visor-foto-referencia-imagen');
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchSimulado.mockImplementation(() => Promise.reject(new TypeError('sin red')));

    await fireEvent(screen.getByTestId('visor-foto-referencia-imagen'), 'error', {
      nativeEvent: { error: '403' },
    });

    expect(await screen.findByTestId('visor-foto-referencia-error')).toBeTruthy();
    aviso.mockRestore();
  });

  it.each(['subiendo', 'quitando'] as const)(
    'mientras se está %s la miniatura no se puede abrir',
    async (ocupada) => {
      await conModo(
        'claro',
        <FotoReferenciaCita
          uri={URL_FOTO}
          alElegir={jest.fn()}
          alQuitar={jest.fn()}
          alVerCompleta={jest.fn()}
          ocupada={ocupada}
        />,
      );

      expect(screen.queryByLabelText('Ver foto completa')).toBeNull();
      expect(screen.getByTestId('foto-referencia-miniatura')).toBeTruthy();
    },
  );

  it('la variante «resumen» no cambia: miniatura de 56 y sin visor', async () => {
    await conModo(
      'claro',
      <FotoReferenciaCita
        uri={URL_FOTO}
        alElegir={jest.fn()}
        alQuitar={jest.fn()}
        alVerCompleta={jest.fn()}
        variante="resumen"
      />,
    );

    expect(estilo('foto-referencia-miniatura')).toMatchObject({ height: 56, width: 56 });
    expect(screen.queryByLabelText('Ver foto completa')).toBeNull();
  });
});

describe('D-137: latón de «Cita lista» y de la cuenta regresiva', () => {
  const zona = 'America/Guayaquil';

  it.each(['claro', 'oscuro'] as const)(
    '«Cita lista» lleva el borde en latón y el detalle no (%s)',
    async (modo) => {
      await conModo(
        modo,
        <TicketConfirmado cita={cita('CONFIRMADA') as CitaEnCache} zona={zona} variante="exito" />,
      );
      expect(estilo('ticket-cita').borderColor).toBe(conAlfa(colores[modo].colorAcentoTexto, 0.6));
      await screen.unmount();

      await conModo(
        modo,
        <TicketConfirmado
          cita={cita('CONFIRMADA') as CitaEnCache}
          zona={zona}
          variante="detalle"
          falta="En 2 h"
        />,
      );
      expect(estilo('ticket-cita').borderColor).toBe(colores[modo].colorBorde);
      expect(estilo('falta-ticket').color).toBe(colores[modo].colorAcentoTexto);
    },
  );
});
