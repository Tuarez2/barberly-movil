// D-108, T10.109: el modelo de la agenda en lista (orden, línea de ahora, abre y cierra, libres y marcas).
import type { Bloqueo, CitaAgenda, EstadoCita, MarcaCliente } from '@/api/contrato';
import { construirFilas, elegirMarca, type Fila } from '@/agenda/filas-agenda';

const ZONA = 'America/Guayaquil';
const FECHA = '2026-11-30';
const JORNADA = { inicio: '09:00', fin: '17:00' };

// Hora local de la barbería (UTC-5) como instante ISO.
function iso(hora: string): string {
  const [h = 0, m = 0] = hora.split(':').map(Number);
  return new Date(Date.UTC(2026, 10, 30, h + 5, m)).toISOString();
}
function enHora(hora: string): Date {
  return new Date(iso(hora));
}
function cita(
  n: number,
  inicio: string,
  fin: string,
  estado: EstadoCita = 'CONFIRMADA',
  marca?: MarcaCliente | null,
): CitaAgenda {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    estado,
    iniciaEn: iso(inicio),
    terminaEn: iso(fin),
    pendienteDeCierre: false,
    cliente: { nombre: `Cliente${n} Pérez`, telefono: null },
    marcaCliente: marca,
    servicio: { id: '00000000-0000-4000-8000-000000000051', nombre: 'Degradado' },
    barbero: { id: '00000000-0000-4000-8000-0000000000a1', nombreVisible: 'Andrés' },
  };
}
const BLOQUEO: Bloqueo = {
  id: '00000000-0000-4000-8000-0000000000c1',
  barberoId: null,
  iniciaEn: iso('13:00'),
  terminaEn: iso('14:00'),
  motivo: 'Almuerzo',
  estado: 'APROBADO',
};
const hora = (h: string) => {
  const [a = 0, b = 0] = h.split(':').map(Number);
  return a * 60 + b;
};

function claves(filas: Fila[]) {
  return filas.map((fila) => fila.clave);
}

const BASE = { fecha: FECHA, zona: ZONA, jornada: JORNADA, destacada: null, ahora: null };

describe('D-108: elegirMarca, una sola marca por cita', () => {
  it('sin marcas no hay palabra', () => {
    expect(elegirMarca([])).toBeNull();
    expect(elegirMarca([null, undefined])).toBeNull();
  });

  it('con una marca, esa', () => {
    for (const marca of ['AUSENCIAS', 'PRIMERA_VISITA', 'VOLVIO', 'FRECUENTE'] as const) {
      expect(elegirMarca([marca])).toBe(marca);
    }
  });

  it('con varias gana Ausencias, luego Nuevo, Volvió y Frecuente, sea cual sea el orden', () => {
    expect(elegirMarca(['FRECUENTE', 'VOLVIO', 'PRIMERA_VISITA', 'AUSENCIAS'])).toBe('AUSENCIAS');
    expect(elegirMarca(['FRECUENTE', 'VOLVIO', 'PRIMERA_VISITA'])).toBe('PRIMERA_VISITA');
    expect(elegirMarca(['FRECUENTE', 'VOLVIO'])).toBe('VOLVIO');
    expect(elegirMarca(['VOLVIO', 'FRECUENTE'])).toBe('VOLVIO');
    expect(elegirMarca(['FRECUENTE'])).toBe('FRECUENTE');
  });

  it('la fila de la cita lleva la marca elegida', () => {
    const filas = construirFilas({
      ...BASE,
      citas: [cita(1, '10:00', '10:45', 'CONFIRMADA', 'PRIMERA_VISITA')],
      bloqueos: [],
      libres: [],
    });
    const fila = filas.find((otra) => otra.tipo === 'cita');
    expect(fila?.tipo === 'cita' && fila.marca).toBe('PRIMERA_VISITA');
  });
});

describe('D-108: construirFilas', () => {
  it('ordena citas, bloqueos y huecos libres por hora y pone el marco de la jornada en otra fecha', () => {
    const filas = construirFilas({
      ...BASE,
      citas: [cita(2, '11:30', '12:00'), cita(1, '09:00', '09:45')],
      bloqueos: [BLOQUEO],
      libres: [{ inicio: hora('09:45'), fin: hora('11:30') }],
    });
    expect(claves(filas)).toEqual([
      'abre',
      `cita-${cita(1, '09:00', '09:45').id}`,
      `libre-${hora('09:45')}`,
      `cita-${cita(2, '11:30', '12:00').id}`,
      `bloqueo-${BLOQUEO.id}`,
      'cierre',
    ]);
  });

  it('sin jornada no hay filas de abre ni de cierre', () => {
    const filas = construirFilas({
      ...BASE,
      jornada: null,
      citas: [cita(1, '09:00', '09:45')],
      bloqueos: [],
      libres: [],
    });
    expect(filas.map((fila) => fila.tipo)).toEqual(['cita']);
  });

  it('una cita que cruza un hueco recorta el hueco y no deja huecos sobre ella', () => {
    const filas = construirFilas({
      ...BASE,
      citas: [cita(1, '10:00', '10:45')],
      bloqueos: [],
      libres: [{ inicio: hora('09:00'), fin: hora('12:00') }],
    });
    const libres = filas.filter((fila) => fila.tipo === 'libre');
    expect(libres.map((fila) => [fila.inicio, fila.fin])).toEqual([
      [hora('09:00'), hora('10:00')],
      [hora('10:45'), hora('12:00')],
    ]);
  });

  describe('hoy', () => {
    it('la línea de ahora va antes de la cita en curso', () => {
      const enCurso = cita(2, '10:00', '10:45');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('10:20'),
        destacada: { id: enCurso.id, enCurso: true },
        citas: [cita(1, '09:00', '09:45', 'COMPLETADA'), enCurso, cita(3, '11:00', '11:30')],
        bloqueos: [],
        libres: [],
      });
      const orden = filas.map((fila) => fila.tipo);
      expect(orden).toEqual(['cita', 'ahora', 'cita', 'cita']);
    });

    it('sin cita en curso va antes del primer elemento que no terminó', () => {
      const proxima = cita(2, '11:00', '11:45');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('10:20'),
        destacada: { id: proxima.id, enCurso: false },
        citas: [cita(1, '09:00', '09:45', 'COMPLETADA'), proxima],
        bloqueos: [],
        libres: [{ inicio: hora('10:30'), fin: hora('11:00') }],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['cita', 'ahora', 'libre', 'cita']);
    });

    it('antes de abrir va antes de «Abre» y no hay «Cierre»', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('08:10'),
        citas: [cita(1, '09:00', '09:45')],
        bloqueos: [],
        libres: [],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['ahora', 'abre', 'cita']);
    });

    it('después del cierre la línea va al final, tras «Cierre», y no hay «Abre»', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('17:40'),
        citas: [cita(1, '16:00', '16:45', 'COMPLETADA')],
        bloqueos: [],
        libres: [],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['cita', 'cierra', 'ahora']);
      expect(filas.every((fila) => fila.tipo === 'ahora' || fila.pasada)).toBe(true);
    });

    it('durante la jornada no hay «Abre» ni «Cierre»', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('12:00'),
        citas: [cita(1, '09:00', '09:45')],
        bloqueos: [],
        libres: [],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['cita', 'ahora']);
    });

    it('marca como pasadas las filas que terminaron y deja libres solo lo que aún no terminó', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('10:20'),
        citas: [cita(1, '09:00', '10:00'), cita(2, '10:00', '10:45')],
        bloqueos: [],
        libres: [
          { inicio: hora('08:00'), fin: hora('09:00') },
          { inicio: hora('10:45'), fin: hora('11:30') },
        ],
      });
      expect(
        filas.filter((fila) => fila.tipo === 'cita').map((fila) => [fila.inicio, fila.pasada]),
      ).toEqual([
        [hora('09:00'), true],
        [hora('10:00'), false],
      ]);
      expect(filas.filter((fila) => fila.tipo === 'libre').map((fila) => fila.inicio)).toEqual([
        hora('10:45'),
      ]);
    });

    it('un hueco que arranca en el próximo bloque ya está corriendo; uno más lejano no', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('10:03'),
        citas: [],
        bloqueos: [],
        libres: [
          { inicio: hora('10:15'), fin: hora('11:00') },
          { inicio: hora('12:00'), fin: hora('13:00') },
        ],
      });
      expect(
        filas
          .filter((fila) => fila.tipo === 'libre')
          .map((fila) => fila.tipo === 'libre' && fila.empezado),
      ).toEqual([true, false]);
    });
  });

  it('en otra fecha nunca hay línea de ahora ni filas pasadas', () => {
    const filas = construirFilas({
      ...BASE,
      citas: [cita(1, '09:00', '09:45', 'COMPLETADA')],
      bloqueos: [],
      libres: [{ inicio: hora('10:00'), fin: hora('11:00') }],
    });
    expect(filas.some((fila) => fila.tipo === 'ahora')).toBe(false);
    expect(filas.some((fila) => fila.pasada)).toBe(false);
  });

  describe('citas fuera de la jornada', () => {
    it('otra fecha: una cita antes de abrir va arriba de «Abre» y una posterior al cierre, debajo de «Cierre»', () => {
      const temprana = cita(1, '07:30', '08:00');
      const tardia = cita(2, '17:30', '18:00');
      const filas = construirFilas({
        ...BASE,
        citas: [tardia, temprana],
        bloqueos: [],
        libres: [],
      });
      expect(claves(filas)).toEqual([`cita-${temprana.id}`, 'abre', 'cierre', `cita-${tardia.id}`]);
    });

    it('hoy antes de abrir: la cita que ya terminó queda antes de la línea de ahora y de «Abre»', () => {
      const temprana = cita(1, '06:00', '06:30', 'COMPLETADA');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('06:45'),
        citas: [temprana, cita(2, '09:00', '09:45')],
        bloqueos: [],
        libres: [],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['cita', 'ahora', 'abre', 'cita']);
      expect(filas[0]?.pasada).toBe(true);
    });

    it('hoy después del cierre: la cita tardía va tras «Cierre» y la línea de ahora, al final', () => {
      const tardia = cita(2, '17:30', '18:00', 'COMPLETADA');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('19:00'),
        citas: [cita(1, '10:00', '10:45', 'COMPLETADA'), tardia],
        bloqueos: [],
        libres: [],
      });
      expect(filas.map((fila) => fila.tipo)).toEqual(['cita', 'cierra', 'cita', 'ahora']);
    });
  });

  it('una cita CANCELADA nunca es fila ni resta huecos', () => {
    const cancelada = cita(1, '10:00', '10:45', 'CANCELADA');
    const filas = construirFilas({
      ...BASE,
      citas: [cancelada],
      bloqueos: [],
      libres: [{ inicio: hora('09:00'), fin: hora('12:00') }],
    });
    expect(filas.some((fila) => fila.tipo === 'cita')).toBe(false);
    const libres = filas.filter((fila) => fila.tipo === 'libre');
    expect(libres.map((fila) => [fila.inicio, fila.fin])).toEqual([[hora('09:00'), hora('12:00')]]);
  });

  describe('CONFIRMADAS que ya terminaron (sin cerrar)', () => {
    const hecha = cita(1, '09:00', '09:45', 'COMPLETADA');
    const sinCerrarA = cita(2, '10:00', '10:45');
    const sinCerrarB = cita(3, '11:00', '11:45');
    const enCurso = cita(4, '12:00', '12:45');

    it('salen de su hora y quedan juntas, en orden, justo encima de la línea de ahora', () => {
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('12:10'),
        destacada: { id: enCurso.id, enCurso: true },
        citas: [hecha, sinCerrarA, sinCerrarB, enCurso],
        bloqueos: [],
        libres: [],
      });
      expect(claves(filas)).toEqual([
        `cita-${hecha.id}`,
        `cita-${sinCerrarA.id}`,
        `cita-${sinCerrarB.id}`,
        'ahora',
        `cita-${enCurso.id}`,
      ]);
      expect(filas.map((fila) => fila.tipo === 'cita' && fila.sinCerrar)).toEqual([
        false,
        true,
        true,
        false,
        false,
      ]);
    });

    it('con una completada entre ellas, la completada se queda con lo pasado y las sin cerrar bajan', () => {
      const intermedia = cita(5, '10:15', '10:30', 'COMPLETADA');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('12:10'),
        citas: [sinCerrarA, intermedia, sinCerrarB],
        bloqueos: [],
        libres: [],
      });
      expect(claves(filas)).toEqual([
        `cita-${intermedia.id}`,
        `cita-${sinCerrarA.id}`,
        `cita-${sinCerrarB.id}`,
        'ahora',
      ]);
    });

    it('una CONFIRMADA que aún no terminó, una AUSENTE o una PENDIENTE no cuentan', () => {
      const futura = cita(6, '14:00', '14:45');
      const ausente = cita(7, '09:00', '09:30', 'AUSENTE');
      const pendiente = cita(8, '09:30', '10:00', 'PENDIENTE');
      const filas = construirFilas({
        ...BASE,
        ahora: enHora('12:10'),
        citas: [futura, ausente, pendiente],
        bloqueos: [],
        libres: [],
      });
      expect(filas.some((fila) => fila.tipo === 'cita' && fila.sinCerrar)).toBe(false);
    });

    it('sin separar (cierre del día) o en otra fecha, ninguna es «sin cerrar» y van en su hora', () => {
      const separadas = construirFilas({
        ...BASE,
        ahora: enHora('12:10'),
        citas: [sinCerrarA, hecha],
        bloqueos: [],
        libres: [],
        sinCerrarAparte: false,
      });
      expect(separadas.some((fila) => fila.tipo === 'cita' && fila.sinCerrar)).toBe(false);
      expect(claves(separadas)).toEqual([`cita-${hecha.id}`, `cita-${sinCerrarA.id}`, 'ahora']);

      const otraFecha = construirFilas({ ...BASE, citas: [sinCerrarA], bloqueos: [], libres: [] });
      expect(otraFecha.some((fila) => fila.tipo === 'cita' && fila.sinCerrar)).toBe(false);
    });
  });
});
