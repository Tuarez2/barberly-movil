// E4D.BU (D-153, T10.351): avisos de cierre y reapertura para barberos y tolerancia a tipos nuevos.
import { presentacionIconoAviso } from '@/notificaciones/fila-notificacion';
import { accionDeAviso, destinoDeAviso } from '@/notificaciones/push';
import { colores } from '@/tema';

const BARBERIA_ID = '11111111-1111-4111-8111-111111111111';

describe('T10.351 (D-153): avisos de cierre, reapertura y transferencia en la app', () => {
  it('BARBERIA_CERRADA nunca navega a la barbería cerrada y muestra ícono de candado', () => {
    const datos = { tipo: 'BARBERIA_CERRADA', barberiaId: BARBERIA_ID };
    expect(destinoDeAviso(datos, true)).toBeNull();
    expect(destinoDeAviso(datos, false)).toBeNull();
    expect(accionDeAviso(datos, { comoBarbero: true, leida: false })).toBeNull();
    expect(presentacionIconoAviso('BARBERIA_CERRADA', colores.claro).icono).toBe('candado');
  });

  it('BARBERIA_REABIERTA abre la agenda solo para el barbero y no para el cliente', () => {
    const datos = { tipo: 'BARBERIA_REABIERTA', barberiaId: BARBERIA_ID };
    expect(destinoDeAviso(datos, true)).toBe('/agenda/hoy');
    expect(destinoDeAviso(datos, false)).toBeNull();
    expect(accionDeAviso(datos, { comoBarbero: true, leida: false })).toBe('Ver agenda');
    expect(accionDeAviso(datos, { comoBarbero: false, leida: false })).toBeNull();
    expect(presentacionIconoAviso('BARBERIA_REABIERTA', colores.claro).icono).toBe('calendario');
  });

  it('TRANSFERENCIA_PROPIEDAD no navega y usa ícono de intercambio', () => {
    const datos = { tipo: 'TRANSFERENCIA_PROPIEDAD', barberiaId: BARBERIA_ID };
    expect(destinoDeAviso(datos, true)).toBeNull();
    expect(destinoDeAviso(datos, false)).toBeNull();
    expect(presentacionIconoAviso('TRANSFERENCIA_PROPIEDAD', colores.claro).icono).toBe(
      'intercambio',
    );
  });

  it('un tipo desconocido no falla ni navega', () => {
    const datos = { tipo: 'TIPO_FUTURO_DESCONOCIDO', barberiaId: BARBERIA_ID };
    expect(destinoDeAviso(datos, true)).toBeNull();
    expect(destinoDeAviso(datos, false)).toBeNull();
    expect(presentacionIconoAviso('TIPO_FUTURO_DESCONOCIDO', colores.claro).icono).toBe('campana');
  });
});
