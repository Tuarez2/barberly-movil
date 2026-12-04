import { Redirect, Stack } from 'expo-router';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';

// Rutas protegidas (AUT-08): sin sesión, a la Bienvenida; sin teléfono, a Completa tu perfil (D-40).
export default function LayoutCliente() {
  const { estado, perfil } = useSesion();
  if (estado === 'cargando') return <PantallaCarga />;
  if (estado !== 'con-sesion') return <Redirect href="/bienvenida" />;
  if (!perfil) return <PantallaCarga />;
  if (!perfil.perfilCompleto) return <Redirect href="/completar-perfil" />;
  if (!perfil.terminosVigentes) return <Redirect href="/aceptar-terminos" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
