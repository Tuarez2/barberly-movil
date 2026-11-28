// BUS-08: rango local de un cierre en America/Guayaquil (UTC-5, sin horario de verano).
import { rangoLocal } from '@/utilidades/fechas';

describe('BUS-08: rangoLocal', () => {
  it('el mismo día muestra la fecha una vez y solo la hora final', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-24T23:00:00.000Z');
    expect(desde).toMatch(/24 dic.*, 08:00$/);
    expect(hasta).toBe('18:00');
  });

  it('un cierre que termina a las 00:00 del día siguiente termina a las 24:00 del mismo día', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-25T05:00:00.000Z');
    expect(desde).toMatch(/24 dic.*, 08:00$/);
    expect(hasta).toBe('24:00');
  });

  it('un día completo va de 00:00 a 24:00 de ese día', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T05:00:00.000Z', '2026-12-25T05:00:00.000Z');
    expect(desde).toMatch(/24 dic.*, 00:00$/);
    expect(hasta).toBe('24:00');
  });

  it('varios días terminan a las 24:00 del último día, no a las 00:00 del siguiente', () => {
    const [, hasta] = rangoLocal('2026-12-24T05:00:00.000Z', '2026-12-27T05:00:00.000Z');
    expect(hasta).toMatch(/26 dic.*, 24:00$/);
    expect(hasta).not.toMatch(/27 dic/);
  });

  it('varios días que terminan a otra hora muestran la fecha y hora finales', () => {
    const [, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-26T17:30:00.000Z');
    expect(hasta).toMatch(/26 dic.*, 12:30$/);
  });
});
