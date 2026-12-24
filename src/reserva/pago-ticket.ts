import type { CitaEnCache } from '@/api/citas';
import { centavos, textoDeCentavos } from '@/api/citas';
import { textos } from '@/textos';

const t = textos.detalleCita;

export interface FilaPago {
  etiqueta: string;
  // null: la fila es solo el texto («Pagado con tu anticipo»).
  valor: string | null;
}

// Filas de pago del ticket del detalle (D-119). Solo una cita CONFIRMADA habla de lo que se paga en la
// barbería; en cualquier otro estado queda «Precio». `anticipoPagado` ausente (la respuesta de cancelar
// o de cambiar servicio no lo trae) no es lo mismo que null (sin anticipo): sin el dato, «Precio».
// Las cuentas van en centavos enteros, nunca en flotantes.
export function filasPago(
  cita: Pick<CitaEnCache, 'estado' | 'precioReserva' | 'anticipoPagado'>,
): FilaPago[] {
  const precio = textos.detalleBarberia.precioExacto(cita.precioReserva);
  const soloPrecio = [{ etiqueta: t.precio, valor: precio }];
  if (cita.estado !== 'CONFIRMADA' || cita.anticipoPagado === undefined) return soloPrecio;

  const anticipo = cita.anticipoPagado === null ? 0 : centavos(cita.anticipoPagado);
  if (anticipo <= 0) return [{ etiqueta: t.pagasEnBarberia, valor: precio }];

  const resto = centavos(cita.precioReserva) - anticipo;
  const pagado = {
    etiqueta: t.anticipoPagado,
    valor: textos.detalleBarberia.precioExacto(textoDeCentavos(anticipo)),
  };
  if (resto <= 0) return [pagado, { etiqueta: t.pagadoConAnticipo, valor: null }];
  return [
    pagado,
    {
      etiqueta: t.pagasEnBarberia,
      valor: textos.detalleBarberia.precioExacto(textoDeCentavos(resto)),
    },
  ];
}

export function textoFilasPago(filas: FilaPago[]): string {
  return filas
    .map((fila) => (fila.valor ? `${fila.etiqueta} ${fila.valor}` : fila.etiqueta))
    .join(', ');
}
