import { Redirect, Stack, usePathname } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { guardarDestinoPendiente } from '@/sesion/destino-pendiente';
import { useSesion } from '@/sesion/proveedor-sesion';

// Rutas protegidas (AUT-08): sin sesión, a la Bienvenida; sin teléfono, a Completa tu perfil (D-40).
// D-82: si llega por deep link (barlis://barberias/:id) sin sesión, guarda el destino en memoria
// para retomarlo al completar el acceso.
export default function LayoutCliente() {
  const { estado, perfil } = useSesion();
  const rutaActual = usePathname();
  const reducir = useReducedMotion();
  if (estado === 'cargando') return <PantallaCarga />;
  if (estado !== 'con-sesion') {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href="/bienvenida" />;
  }
  if (!perfil) return <PantallaCarga />;
  if (!perfil.perfilCompleto) return <Redirect href="/completar-perfil" />;
  if (!perfil.terminosVigentes) return <Redirect href="/aceptar-terminos" />;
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
