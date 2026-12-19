import { Redirect, useLocalSearchParams } from 'expo-router';

import { RUTAS_REGISTRAR_CITA } from '@/agenda/registrar-cita/estado-registrar-cita';

export default function RegistrarCita() {
  const { fecha, hora } = useLocalSearchParams<{ fecha?: string; hora?: string }>();
  return <Redirect href={{ pathname: RUTAS_REGISTRAR_CITA.servicio, params: { fecha, hora } }} />;
}
