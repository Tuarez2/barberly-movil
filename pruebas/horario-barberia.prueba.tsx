import type { HorarioBarberia } from '@/api/contrato';
import { estadoHorarioBarberia } from '@/utilidades/apertura';
import { agruparHorarioSemanal } from '@/utilidades/horario-barberia';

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
    expect(resultado.pausaComun).toEqual(['13:00', '14:00']);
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
    expect(resultado.pausaComun).toEqual(['13:00', '14:00']);
  });

  it('separa pausas distintas aunque coincidan apertura y cierre', () => {
    const resultado = agruparHorarioSemanal([
      horario(1, PAUSA),
      horario(2, { ...PAUSA, finPausa: '15:00' }),
      horario(3),
    ]);
    expect(resultado.grupos.slice(0, 3).map((grupo) => grupo.dias)).toEqual([[1], [2], [3]]);
    expect(resultado.pausaComun).toBeUndefined();
  });

  it('devuelve un grupo cerrado para una barbería sin horario', () => {
    expect(agruparHorarioSemanal([])).toEqual({
      grupos: [{ dias: [1, 2, 3, 4, 5, 6, 0], horarios: [] }],
      pausaComun: undefined,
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
