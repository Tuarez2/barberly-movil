// Asesor de estilo desde el detalle de una barbería (D-48): recomienda servicios activos de esa
// barbería con reserva en un toque (IA-05, RES-13).
import { useLocalSearchParams } from 'expo-router';

import { useBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { PantallaAsesor } from '@/asesor/pantalla-asesor';

export default function AsesorBarberia() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const barberia = useBarberia(id);
  const noEncontrada =
    barberia.error instanceof ErrorApi && barberia.error.codigo === 'NO_ENCONTRADO';

  return (
    <PantallaAsesor
      barberiaId={id}
      nombreBarberia={barberia.data?.nombre}
      noEncontrada={noEncontrada}
    />
  );
}
