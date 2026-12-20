import { Redirect, Stack, usePathname } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { esRutaPerfilBarberoDeepLink, guardarDestinoPendiente } from '@/sesion/destino-pendiente';
import { useSesion } from '@/sesion/proveedor-sesion';

// Rutas protegidas (AUT-08): sin sesión, a la Bienvenida; sin teléfono, a Completa tu perfil (D-40).
// D-82, D-109: guarda un destino válido cuando el acceso interrumpe un enlace directo.
export default function LayoutCliente() {
  const { estado, perfil } = useSesion();
  const rutaActual = usePathname();
  const reducir = useReducedMotion();
  if (estado === 'cargando') return <PantallaCarga />;
  if (estado === 'sin-conexion' && esRutaPerfilBarberoDeepLink(rutaActual)) {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href="/" />;
  }
  if (estado !== 'con-sesion') {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href="/bienvenida" />;
  }
  if (!perfil) return <PantallaCarga />;
  if (!perfil.perfilCompleto || !perfil.terminosVigentes) {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href={perfil.perfilCompleto ? '/aceptar-terminos' : '/completar-perfil'} />;
  }
  return (
    <Stack
      screenOptions={({ route }) =>
        route.name === 'barberias/[id]/index'
          ? {
              headerShown: false,
              animation: 'none',
              // La escena anterior sigue visible durante el fundido del detalle.
              presentation: 'transparentModal',
              gestureEnabled: false,
              contentStyle: { backgroundColor: 'transparent' },
            }
          : { headerShown: false, animation: reducir ? 'none' : 'default' }
      }
    />
  );
}
