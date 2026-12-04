import { Redirect, Stack, useSegments } from 'expo-router';

import { useSesion } from '@/sesion/proveedor-sesion';

// Con sesión abierta no se vuelve a Bienvenida, Registro ni Inicio de sesión; solo quedan Completa
// tu perfil (D-40), Aceptar términos y ¿Cómo usarás Barberly? (D-53).
const PERMITIDAS_CON_SESION = new Set(['completar-perfil', 'aceptar-terminos', 'como-usaras']);

export default function LayoutAutenticacion() {
  const { estado } = useSesion();
  const segmentos: string[] = useSegments();
  const actual = segmentos.at(-1) ?? '';
  if (estado === 'con-sesion' && !PERMITIDAS_CON_SESION.has(actual)) {
    return <Redirect href="/" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
