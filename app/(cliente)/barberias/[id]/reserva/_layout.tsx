// Pasos de la reserva (T3.7, D-26): cambiar de paso desliza con duracionBase. Al desmontar el
// Stack de la reserva se limpia el borrador en memoria (notas, foto y clave de idempotencia).
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { limpiarBorradorReserva } from '@/reserva/borrador-reserva';
import { movimiento, useTema } from '@/tema';

export default function LayoutReserva() {
  const reducir = useReducedMotion();
  const { colores } = useTema();
  useEffect(() => () => limpiarBorradorReserva(), []);
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reducir ? 'none' : 'slide_from_right',
        animationDuration: movimiento.duracionBase,
        contentStyle: { backgroundColor: colores.colorFondo },
      }}
    >
      {/* La cita ya existe: sin gesto para volver al resumen (exito.tsx maneja atrás). */}
      <Stack.Screen name="exito" options={{ gestureEnabled: false, animation: 'none' }} />
    </Stack>
  );
}
