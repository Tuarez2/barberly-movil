// Pasos de la reserva (T3.7, D-26): cambiar de paso desliza con duracionBase; con "reducir
// movimiento" pasa a un desvanecido simple de duracionRapida. Al salir del flujo limpia la
// simulación de Pruébatelo que pudiera quedar en memoria (D-72).
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { descartarFotoPruebateloReserva } from '@/asesor/foto-pruebatelo-reserva';
import { movimiento, useTema } from '@/tema';

export default function LayoutReserva() {
  const reducir = useReducedMotion();
  const { colores } = useTema();

  useEffect(() => () => descartarFotoPruebateloReserva(), []);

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
