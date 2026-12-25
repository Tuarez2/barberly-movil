import { Redirect, Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { textos } from '@/textos';
import { perfilNecesitaCompletar } from '@/sesion/perfil-requerido';
import { useSesion } from '@/sesion/proveedor-sesion';

// Solo con una membresía BARBERO activa y elegida (AUT-08, AUT-09, SEG-03): quien no es barbero
// o eligió el rol cliente va a Explorar. Sin teléfono, antes pasa por Completa tu perfil (D-40).
export default function LayoutBarbero() {
  const { estado, perfil, activa } = useSesion();
  const reducir = useReducedMotion();
  if (estado === 'cargando') return <PantallaCarga mensaje={textos.cargaAgenda} />;
  if (estado !== 'con-sesion') return <Redirect href="/bienvenida" />;
  if (!perfil) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  if (perfilNecesitaCompletar(perfil)) return <Redirect href="/completar-perfil" />;
  if (!perfil.terminosVigentes) return <Redirect href="/aceptar-terminos" />;
  if (activa === undefined) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  if (!activa || !activa.barberoId) return <Redirect href="/explorar" />;
  return <Stack screenOptions={{ headerShown: false, animation: reducir ? 'none' : 'default' }} />;
}
