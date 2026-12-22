// D-125: fecha de una reseña por días de calendario en la zona de la barbería.
import { etiquetaFechaResena } from '@/resenas/fecha-resena';

const ZONA = 'America/Guayaquil'; // UTC-05:00, sin horario de verano
// 21 dic 2026, 13:30 locales.
const AHORA = new Date('2026-12-21T18:30:00.000Z');

describe('etiquetaFechaResena (D-125)', () => {
  it.each([
    ['2026-12-21T18:00:00.000Z', 'Hoy'],
    // Hace 14 horas pero otro día local: ayer.
    ['2026-12-20T23:00:00.000Z', 'Ayer'],
    ['2026-12-20T05:00:00.000Z', 'Ayer'],
    ['2026-12-15T15:00:00.000Z', 'hace 6 días'],
    // Exactamente 30 días de calendario: todavía relativo.
    ['2026-11-21T15:00:00.000Z', 'hace 30 días'],
    // 31 días: pasa a día y mes.
    ['2026-11-20T15:00:00.000Z', '20 nov'],
  ])('%s → %s', (iso, esperado) => {
    expect(etiquetaFechaResena(iso, AHORA, ZONA)).toBe(esperado);
  });

  it('un día de otro año lleva el año', () => {
    expect(etiquetaFechaResena('2025-11-15T15:00:00.000Z', AHORA, ZONA)).toBe('15 nov 2025');
  });

  it('del mismo año no lleva año', () => {
    expect(etiquetaFechaResena('2026-03-02T15:00:00.000Z', AHORA, ZONA)).toBe('2 mar');
  });

  it('una fecha futura (reloj del teléfono atrasado) cuenta como hoy', () => {
    expect(etiquetaFechaResena('2026-12-23T15:00:00.000Z', AHORA, ZONA)).toBe('Hoy');
  });

  it('usa la zona de la barbería y no la del teléfono', () => {
    // 02:00 UTC del 21 es el 20 a las 21:00 en Guayaquil: «Ayer» allí, «Hoy» en UTC.
    const iso = '2026-12-21T02:00:00.000Z';
    expect(etiquetaFechaResena(iso, AHORA, ZONA)).toBe('Ayer');
    expect(etiquetaFechaResena(iso, AHORA, 'UTC')).toBe('Hoy');
    // Otra zona: Tokio (UTC+9) ya está en el 22 cuando en Guayaquil es el 21.
    expect(etiquetaFechaResena('2026-12-21T12:00:00.000Z', AHORA, 'Asia/Tokyo')).toBe('Ayer');
  });

  it('una fecha inválida no muestra nada', () => {
    expect(etiquetaFechaResena('no es fecha', AHORA, ZONA)).toBe('');
  });
});
