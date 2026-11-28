// BUS-08, T3.7: rango local de un cierre en la zona horaria de la barbería (`zonaHoraria`).
import { rangoLocal } from '@/utilidades/fechas';

const ZONA = 'America/Guayaquil'; // UTC-5, sin horario de verano.

describe('BUS-08: rangoLocal', () => {
  it('el mismo día muestra la fecha una vez y solo la hora final', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-24T23:00:00.000Z', ZONA);
    expect(desde).toMatch(/24 dic.*, 08:00$/);
    expect(hasta).toBe('18:00');
  });

  it('un cierre que termina a las 00:00 del día siguiente termina a las 24:00 del mismo día', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-25T05:00:00.000Z', ZONA);
    expect(desde).toMatch(/24 dic.*, 08:00$/);
    expect(hasta).toBe('24:00');
  });

  it('un día completo va de 00:00 a 24:00 de ese día', () => {
    const [desde, hasta] = rangoLocal('2026-12-24T05:00:00.000Z', '2026-12-25T05:00:00.000Z', ZONA);
    expect(desde).toMatch(/24 dic.*, 00:00$/);
    expect(hasta).toBe('24:00');
  });

  it('varios días terminan a las 24:00 del último día, no a las 00:00 del siguiente', () => {
    const [, hasta] = rangoLocal('2026-12-24T05:00:00.000Z', '2026-12-27T05:00:00.000Z', ZONA);
    expect(hasta).toMatch(/26 dic.*, 24:00$/);
    expect(hasta).not.toMatch(/27 dic/);
  });

  it('varios días que terminan a otra hora muestran la fecha y hora finales', () => {
    const [, hasta] = rangoLocal('2026-12-24T13:00:00.000Z', '2026-12-26T17:30:00.000Z', ZONA);
    expect(hasta).toMatch(/26 dic.*, 12:30$/);
  });

  it('T3.7: usa la zona horaria de la barbería, no una fija', () => {
    // Madrid en diciembre es UTC+1: 13:00Z son las 14:00 locales.
    const [desde, hasta] = rangoLocal(
      '2026-12-24T13:00:00.000Z',
      '2026-12-24T17:00:00.000Z',
      'Europe/Madrid',
    );
    expect(desde).toMatch(/24 dic.*, 14:00$/);
    expect(hasta).toBe('18:00');
  });

  it('T3.7: un mismo instante cae en otro día local según la zona', () => {
    // 2026-12-25T03:00Z: 22:00 del 24 en Guayaquil, 04:00 del 25 en Madrid.
    const [enGuayaquil] = rangoLocal('2026-12-25T03:00:00.000Z', '2026-12-25T04:00:00.000Z', ZONA);
    const [enMadrid] = rangoLocal(
      '2026-12-25T03:00:00.000Z',
      '2026-12-25T04:00:00.000Z',
      'Europe/Madrid',
    );
    expect(enGuayaquil).toMatch(/24 dic.*, 22:00$/);
    expect(enMadrid).toMatch(/25 dic.*, 04:00$/);
  });

  it('T3.7: una zona que Intl no reconoce usa America/Guayaquil', () => {
    const [desde, hasta] = rangoLocal(
      '2026-12-24T13:00:00.000Z',
      '2026-12-24T23:00:00.000Z',
      'Zona/Inventada',
    );
    expect(desde).toMatch(/24 dic.*, 08:00$/);
    expect(hasta).toBe('18:00');
  });
});
