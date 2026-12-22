import type { HorarioBarberia } from '@/api/contrato';
import { estadoHorarioBarberia, horarioDeHoy } from '@/utilidades/apertura';
import { agruparHorarioSemanal, pausaVisible } from '@/utilidades/horario-barberia';

function horario(diaSemana: number, cambios: Partial<HorarioBarberia> = {}): HorarioBarberia {
  return {
    diaSemana,
    horaApertura: '09:00',
    horaCierre: '20:00',
    inicioPausa: null,
    finPausa: null,
    ...cambios,
  };
}

const PAUSA = { inicioPausa: '13:00', finPausa: '14:00' };
const DIAS = [0, 1, 2, 3, 4, 5, 6];

describe('T10.86: agrupación de la semana (BUS-08)', () => {
  it('agrupa toda la semana si el horario es idéntico', () => {
    const resultado = agruparHorarioSemanal(DIAS.map((dia) => horario(dia, PAUSA)));
    expect(resultado.grupos.map((grupo) => grupo.dias)).toEqual([[1, 2, 3, 4, 5, 6, 0]]);
    expect(resultado.pausaHabitual).toEqual(['13:00', '14:00']);
  });

  it('mantiene separados los siete días si son distintos', () => {
    const resultado = agruparHorarioSemanal(
      DIAS.map((dia) => horario(dia, { horaCierre: `${16 + dia}:00` })),
    );
    expect(resultado.grupos.map((grupo) => grupo.dias)).toEqual([
      [1],
      [2],
      [3],
      [4],
      [5],
      [6],
      [0],
    ]);
  });

  it('agrupa días cerrados consecutivos y conserva los intercalados', () => {
    const resultado = agruparHorarioSemanal([
      horario(1, PAUSA),
      horario(3, PAUSA),
      horario(6, PAUSA),
    ]);
    expect(resultado.grupos.map(({ dias, horarios }) => [dias, horarios.length])).toEqual([
      [[1], 1],
      [[2], 0],
      [[3], 1],
      [[4, 5], 0],
      [[6], 1],
      [[0], 0],
    ]);
    expect(resultado.pausaHabitual).toEqual(['13:00', '14:00']);
  });

  it('separa pausas distintas aunque coincidan apertura y cierre', () => {
    const resultado = agruparHorarioSemanal([
      horario(1, PAUSA),
      horario(2, { ...PAUSA, finPausa: '15:00' }),
      horario(3),
    ]);
    expect(resultado.grupos.slice(0, 3).map((grupo) => grupo.dias)).toEqual([[1], [2], [3]]);
    expect(resultado.pausaHabitual).toBeUndefined();
  });

  it('cuenta días y conserva las excepciones cuando hay una pausa habitual por mayoría', () => {
    const distinta = horario(4, { ...PAUSA, finPausa: '15:00' });
    const sinPausa = horario(5);
    const resultado = agruparHorarioSemanal([
      horario(1, PAUSA),
      horario(2, PAUSA),
      horario(3, { ...PAUSA, horaCierre: '21:00' }),
      distinta,
      sinPausa,
    ]);
    expect(resultado.pausaHabitual).toEqual(['13:00', '14:00']);
    expect(pausaVisible(horario(1, PAUSA), resultado.pausaHabitual)).toBeUndefined();
    expect(pausaVisible(distinta, resultado.pausaHabitual)).toEqual(['13:00', '15:00']);
    expect(pausaVisible(sinPausa, resultado.pausaHabitual)).toBeNull();
  });

  it('cuenta los días sin pausa en el denominador y solo muestra las pausas existentes', () => {
    const conPausa = horario(1, PAUSA);
    const sinPausa = horario(2);
    const resultado = agruparHorarioSemanal([conPausa, sinPausa, horario(3)]);
    expect(resultado.pausaHabitual).toBeUndefined();
    expect(pausaVisible(sinPausa, resultado.pausaHabitual)).toBeUndefined();
    expect(pausaVisible(conPausa, resultado.pausaHabitual)).toEqual(['13:00', '14:00']);
  });

  it('muestra cada pausa si hay empate y ninguna supera la mitad', () => {
    const primera = horario(1, PAUSA);
    const segunda = horario(3, { ...PAUSA, finPausa: '15:00' });
    const resultado = agruparHorarioSemanal([
      primera,
      { ...primera, diaSemana: 2 },
      segunda,
      { ...segunda, diaSemana: 4 },
    ]);
    expect(resultado.pausaHabitual).toBeUndefined();
    expect(pausaVisible(primera, resultado.pausaHabitual)).toEqual(['13:00', '14:00']);
    expect(pausaVisible(segunda, resultado.pausaHabitual)).toEqual(['13:00', '15:00']);
  });

  it('devuelve un grupo cerrado para una barbería sin horario', () => {
    expect(agruparHorarioSemanal([])).toEqual({
      grupos: [{ dias: [1, 2, 3, 4, 5, 6, 0], horarios: [], esHoy: false }],
      pausaHabitual: undefined,
    });
  });

  it('ordena desde el lunes y no une el domingo con el lunes', () => {
    const resultado = agruparHorarioSemanal([horario(0), horario(1), horario(2)]);
    expect(resultado.grupos.map((grupo) => grupo.dias)).toEqual([[1, 2], [3, 4, 5, 6], [0]]);
  });
});

describe('T10.86: estado de hoy en la zona local', () => {
  const barberia = {
    zonaHoraria: 'America/Guayaquil',
    abierta: false,
    cierraA: null,
    horarios: [horario(1, PAUSA), horario(2)],
    cierres: [],
  };

  it.each([
    ['2026-12-22T00:30:00Z', 'Abierto ahora · Cierra a las 20:00'],
    ['2026-12-21T18:00:00Z', 'En pausa · Vuelve a las 14:00'],
    ['2026-12-22T01:00:00Z', 'Cerrado · Abre mañana a las 09:00'],
    ['2026-12-21T13:00:00Z', 'Cerrado · Abre hoy a las 09:00'],
  ])('calcula el estado de lunes a la hora %s', (instante, texto) => {
    expect(estadoHorarioBarberia(barberia, new Date(instante))).toMatchObject({
      diaSemana: 1,
      texto,
    });
  });

  it('respeta un cierre que coincide con la pausa', () => {
    const bloqueada = {
      ...barberia,
      cierres: [{ iniciaEn: '2026-12-21T18:00:00Z', terminaEn: '2026-12-22T01:00:00Z' }],
    };
    expect(estadoHorarioBarberia(bloqueada, new Date('2026-12-21T18:05:00Z')).texto).toBe(
      'Cerrado · Abre mañana a las 09:00',
    );
  });
});

describe('D-124: hoy en su propia fila y en su lugar de la semana', () => {
  const SEMANA = DIAS.map((dia) => horario(dia, PAUSA));

  it.each([
    ['al inicio (lunes)', 1, [[1], [2, 3, 4, 5, 6, 0]]],
    ['en medio (jueves)', 4, [[1, 2, 3], [4], [5, 6, 0]]],
    ['al final (domingo)', 0, [[1, 2, 3, 4, 5, 6], [0]]],
  ])('un grupo único se parte %s sin saltar por encima de hoy', (_nombre, hoy, esperado) => {
    const { grupos } = agruparHorarioSemanal(SEMANA, hoy);

    expect(grupos.map((grupo) => grupo.dias)).toEqual(esperado);
    expect(grupos.filter((grupo) => grupo.esHoy).map((grupo) => grupo.dias)).toEqual([[hoy]]);
  });

  it('los demás grupos conservan su agrupación', () => {
    const { grupos } = agruparHorarioSemanal(
      [...[1, 2, 3].map((dia) => horario(dia)), ...[4, 5].map((dia) => horario(dia, PAUSA))],
      2,
    );

    expect(grupos.map((grupo) => [grupo.dias, grupo.esHoy])).toEqual([
      [[1], false],
      [[2], true],
      [[3], false],
      [[4, 5], false],
      [[6, 0], false],
    ]);
  });

  it('sin día de hoy no cambia nada y la pausa común no depende de partir los grupos', () => {
    expect(agruparHorarioSemanal(SEMANA).grupos).toHaveLength(1);
    expect(agruparHorarioSemanal(SEMANA, 4).pausaHabitual).toEqual(['13:00', '14:00']);
  });
});

describe('D-124: horario real de hoy según los cierres', () => {
  // Lunes 21 de diciembre de 2026, 13:30 en Guayaquil (UTC-5); 09:00 a 18:00 con pausa de 13:00 a 14:00.
  const AHORA = new Date('2026-12-21T18:30:00.000Z');
  const LUNES = horario(1, { ...PAUSA, horaCierre: '18:00' });
  const consulta = (
    cierres: { iniciaEn: string; terminaEn: string }[],
    extra: { horarios?: HorarioBarberia[]; zonaHoraria?: string; ahora?: Date } = {},
  ) =>
    horarioDeHoy(
      {
        horarios: extra.horarios ?? [LUNES],
        cierres,
        zonaHoraria: extra.zonaHoraria ?? 'America/Guayaquil',
      },
      extra.ahora ?? AHORA,
    );

  it('sin cierres es el horario normal, también cuando ya pasó la hora de cierre', () => {
    expect(consulta([]).detalle).toEqual({ tipo: 'normal' });
    expect(consulta([], { ahora: new Date('2026-12-21T23:30:00.000Z') }).detalle).toEqual({
      tipo: 'normal',
    });
  });

  it('un cierre que quita una parte deja los tramos que sí se atienden, uno por línea', () => {
    const { detalle } = consulta([
      { iniciaEn: '2026-12-21T20:00:00.000Z', terminaEn: '2026-12-21T22:00:00.000Z' },
    ]);

    expect(detalle).toEqual({
      tipo: 'tramos',
      tramos: [
        ['09:00', '13:00'],
        ['14:00', '15:00'],
        ['17:00', '18:00'],
      ],
    });
  });

  it('un cierre que cubre toda la jornada es «cierre especial»', () => {
    expect(
      consulta([{ iniciaEn: '2026-12-21T13:00:00.000Z', terminaEn: '2026-12-22T00:00:00.000Z' }])
        .detalle,
    ).toEqual({ tipo: 'cierre-especial' });
  });

  it('un cierre de varios días que incluye hoy también es «cierre especial»', () => {
    expect(
      consulta([{ iniciaEn: '2026-12-20T15:00:00.000Z', terminaEn: '2026-12-23T15:00:00.000Z' }])
        .detalle,
    ).toEqual({ tipo: 'cierre-especial' });
  });

  it('un cierre que empieza el día anterior y termina a media mañana deja el resto', () => {
    expect(
      consulta([{ iniciaEn: '2026-12-20T15:00:00.000Z', terminaEn: '2026-12-21T16:00:00.000Z' }])
        .detalle,
    ).toEqual({
      tipo: 'tramos',
      tramos: [
        ['11:00', '13:00'],
        ['14:00', '18:00'],
      ],
    });
  });

  it('un cierre fuera de la jornada o dentro de la pausa no cambia nada', () => {
    // 19:00 a 21:00 locales: después del cierre.
    expect(
      consulta([{ iniciaEn: '2026-12-22T00:00:00.000Z', terminaEn: '2026-12-22T02:00:00.000Z' }])
        .detalle,
    ).toEqual({ tipo: 'normal' });
    // 13:15 a 13:45 locales: dentro de la pausa.
    expect(
      consulta([{ iniciaEn: '2026-12-21T18:15:00.000Z', terminaEn: '2026-12-21T18:45:00.000Z' }])
        .detalle,
    ).toEqual({ tipo: 'normal' });
  });

  it('un día sin horario es «sin horario», aunque haya cierres', () => {
    const martes = new Date('2026-12-22T18:30:00.000Z');

    expect(consulta([], { ahora: martes }).detalle).toEqual({ tipo: 'sin-horario' });
    expect(
      consulta([{ iniciaEn: '2026-12-22T13:00:00.000Z', terminaEn: '2026-12-23T00:00:00.000Z' }], {
        ahora: martes,
      }).detalle,
    ).toEqual({ tipo: 'sin-horario' });
  });

  it('usa la zona de la barbería: a las 00:30 del martes en Madrid hoy ya es martes', () => {
    const resultado = consulta(
      // 09:00 a 10:00 en Madrid (UTC+1).
      [{ iniciaEn: '2026-12-22T08:00:00.000Z', terminaEn: '2026-12-22T09:00:00.000Z' }],
      {
        horarios: [horario(1), horario(2, { horaCierre: '18:00' })],
        zonaHoraria: 'Europe/Madrid',
        ahora: new Date('2026-12-21T23:30:00.000Z'),
      },
    );

    expect(resultado.diaSemana).toBe(2);
    expect(resultado.fecha).toBe('2026-12-22');
    expect(resultado.detalle).toEqual({ tipo: 'tramos', tramos: [['10:00', '18:00']] });
  });
});
