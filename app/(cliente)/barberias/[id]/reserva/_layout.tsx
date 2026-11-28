// Pasos de la reserva (T3.7, D-26): cambiar de paso desliza con duracionBase; con "reducir
// movimiento" pasa a un desvanecido simple de duracionRapida.
import { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { movimiento, useTema } from '@/tema';

export default function LayoutReserva() {
  const reducir = useReducedMotion();
  const { colores } = useTema();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reducir ? 'fade' : 'slide_from_right',
        animationDuration: reducir ? movimiento.duracionRapida : movimiento.duracionBase,
        contentStyle: { backgroundColor: colores.colorFondo },
      }}
    >
      {/* La cita ya existe: sin gesto para volver al resumen (exito.tsx maneja atrás). */}
      <Stack.Screen name="exito" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
