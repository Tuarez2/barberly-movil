import {
  accionPorDeslizamiento,
  cuentaRegresivaAgenda,
  puedeCerrarCita,
  relojRegresivo,
  UMBRAL_GESTO_CITA,
} from '@/agenda/acciones-cita';

const cita = {
  iniciaEn: '2026-12-15T15:00:00.000Z',
  terminaEn: '2026-12-15T15:30:00.000Z',
  estado: 'CONFIRMADA',
} as const;

describe('Golpe visual de Hoy', () => {
  it('cambia de cuenta hasta el inicio a cuenta hasta el final y se detiene en cero', () => {
    expect(cuentaRegresivaAgenda(cita, new Date('2026-12-15T14:59:59.500Z'))).toEqual({
      enCurso: false,
      segundos: 1,
    });
    expect(cuentaRegresivaAgenda(cita, new Date(cita.iniciaEn))).toEqual({
      enCurso: true,
      segundos: 1800,
    });
    expect(cuentaRegresivaAgenda(cita, new Date('2026-12-15T15:30:09.000Z')).segundos).toBe(0);
    expect(relojRegresivo(4)).toBe('0:04');
    expect(relojRegresivo(3601)).toBe('1:00:01');
  });

  it('deslizar completa a la derecha y marca ausente a la izquierda desde el umbral exacto', () => {
    expect(accionPorDeslizamiento(UMBRAL_GESTO_CITA - 1)).toBeNull();
    expect(accionPorDeslizamiento(1 - UMBRAL_GESTO_CITA)).toBeNull();
    expect(accionPorDeslizamiento(UMBRAL_GESTO_CITA)).toBe('completar');
    expect(accionPorDeslizamiento(-UMBRAL_GESTO_CITA)).toBe('ausente');
    expect(accionPorDeslizamiento(400)).toBe('completar');
    expect(accionPorDeslizamiento(-400)).toBe('ausente');
  });

  it('habilita el gesto desde el inicio solo para una cita confirmada', () => {
    expect(puedeCerrarCita(cita, new Date('2026-12-15T14:59:59.999Z'))).toBe(false);
    expect(puedeCerrarCita(cita, new Date(cita.iniciaEn))).toBe(true);
    expect(puedeCerrarCita({ ...cita, estado: 'PENDIENTE' }, new Date(cita.iniciaEn))).toBe(false);
    expect(puedeCerrarCita({ ...cita, estado: 'COMPLETADA' }, new Date(cita.iniciaEn))).toBe(false);
  });
});
