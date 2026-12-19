import { Redirect } from 'expo-router';

import { RUTAS_REGISTRAR_CITA } from '@/agenda/registrar-cita/estado-registrar-cita';

// La entrada continúa en el formulario vigente hasta integrar Cliente y Resumen (T10.105).
export default function RegistrarCitaCliente() {
  return <Redirect href={RUTAS_REGISTRAR_CITA.entrada} />;
}
