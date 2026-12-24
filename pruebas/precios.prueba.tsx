// D-135: «$18» si es exacto y «$18.50» si no en toda la app; dos decimales solo en sumas de pago.
import { filasPago } from '@/reserva/pago-ticket';
import { textoPrecioDesde } from '@/explorar/tarjeta';
import { textos } from '@/textos';

const t = textos.detalleBarberia;

describe('D-135: precios', () => {
  it('sin decimales si es exacto y con dos si no', () => {
    expect(t.precio('18.00')).toBe('$18');
    expect(t.precio('18.50')).toBe('$18.50');
    expect(t.precio('18.5')).toBe('$18.50');
    expect(t.precio('0.75')).toBe('$0.75');
    expect(textoPrecioDesde('5.00')).toBe('desde $5');
  });

  it('las sumas de pago llevan siempre dos decimales', () => {
    expect(t.precioExacto('18')).toBe('$18.00');
    expect(
      filasPago({ estado: 'CONFIRMADA', precioReserva: '18.00', anticipoPagado: '3.00' }).map(
        (fila) => fila.valor,
      ),
    ).toEqual(['$3.00', '$15.00']);
  });

  it('el total que lee el lector de pantalla sigue la misma regla', () => {
    expect(textos.reserva.resumen.etiquetaTotal('18.00', false)).toBe('Total: 18 dólares');
    expect(textos.reserva.resumen.etiquetaTotal('18.00', true)).toBe('Total: 18,00 dólares');
  });
});
