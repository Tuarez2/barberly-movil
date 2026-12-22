// BUS-08, T3.7: rango local de un cierre en la zona horaria de la barbería (`zonaHoraria`).
import { fechaLocal, horaLocal, partesFecha, rangoLocal, sumarDias } from '@/utilidades/fechas';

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

describe('T3.8: fechas del calendario de la reserva', () => {
  it('fechaLocal da el día en la zona de la barbería', () => {
    // 03:00Z del 2 de diciembre todavía es 1 de diciembre en Guayaquil (UTC-5).
    expect(fechaLocal(new Date('2026-12-02T03:00:00.000Z'), ZONA)).toBe('2026-12-01');
    expect(fechaLocal(new Date('2026-12-02T03:00:00.000Z'), 'Europe/Madrid')).toBe('2026-12-02');
  });

  it('horaLocal da HH:mm en 24 horas', () => {
    expect(horaLocal('2026-12-02T23:30:00.000Z', ZONA)).toBe('18:30');
    expect(horaLocal('2026-12-02T14:05:00.000Z', ZONA)).toBe('09:05');
  });

  it('sumarDias cruza meses y años', () => {
    expect(sumarDias('2026-12-01', 30)).toBe('2026-12-31');
    expect(sumarDias('2026-12-15', 30)).toBe('2027-01-14');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('partesFecha arma las etiquetas del día', () => {
    expect(partesFecha('2026-12-05')).toEqual({
      diaSemana: 'Sáb',
      // D-119: el ticket muestra el día completo ("Sábado 5 dic").
      diaSemanaLargo: 'Sábado',
      dia: '5',
      diaLargoNumero: 'sábado 5',
      completa: 'sábado, 5 de diciembre',
      mes: 'Diciembre',
      mesAnio: 'Diciembre de 2026',
      // T3.10: el ticket de Cita lista ("Sáb 5 dic · 10:30").
      mesCorto: 'dic',
    });
  });
});
