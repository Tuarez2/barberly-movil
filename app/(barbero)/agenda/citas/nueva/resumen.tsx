import { Redirect } from 'expo-router';

import { RUTAS_REGISTRAR_CITA } from '@/agenda/registrar-cita/estado-registrar-cita';

export default function RegistrarCitaResumen() {
  return <Redirect href={RUTAS_REGISTRAR_CITA.entrada} />;
}
