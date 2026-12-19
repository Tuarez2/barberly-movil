import { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { ProveedorRegistrarCita } from '@/agenda/registrar-cita/estado-registrar-cita';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { movimiento, useTema } from '@/tema';

export default function LayoutRegistrarCita() {
  const { activa } = useSesion();
  const reducir = useReducedMotion();
  const { colores } = useTema();
  if (!activa?.barberoId) return <PantallaCarga />;

  return (
    <ProveedorRegistrarCita
      key={activa.id}
      barberiaId={activa.barberia.id}
      barberoId={activa.barberoId}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          animation: reducir ? 'none' : 'slide_from_right',
          animationDuration: movimiento.duracionBase,
          contentStyle: { backgroundColor: colores.colorFondo },
        }}
      />
    </ProveedorRegistrarCita>
  );
}
