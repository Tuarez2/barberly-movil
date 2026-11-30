import { Redirect, Stack, useSegments } from 'expo-router';

import { useSesion } from '@/sesion/proveedor-sesion';

// Con sesión abierta no se vuelve a Bienvenida, Registro ni Inicio de sesión; solo queda Completa tu
// perfil, que se muestra antes de la pantalla del rol (D-40).
export default function LayoutAutenticacion() {
  const { estado } = useSesion();
  const segmentos: string[] = useSegments();
  if (estado === 'con-sesion' && segmentos.at(-1) !== 'completar-perfil') {
    return <Redirect href="/" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
