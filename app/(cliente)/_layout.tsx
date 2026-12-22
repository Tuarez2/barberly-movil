import { Redirect, Stack, usePathname, useSegments } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { esRutaPerfilBarberoDeepLink, guardarDestinoPendiente } from '@/sesion/destino-pendiente';
import { rutaPermitidaParaInvitado } from '@/sesion/modo-invitado';
import { perfilNecesitaCompletar } from '@/sesion/perfil-requerido';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { useSesion } from '@/sesion/proveedor-sesion';

// Rutas protegidas (AUT-08): sin sesión, a la Bienvenida; si falta algo del perfil, a Completa tu perfil (D-40, D-116).
// D-82, D-109: guarda un destino válido cuando el acceso interrumpe un enlace directo.
export default function LayoutCliente() {
  const { estado, perfil, invitado } = useSesion();
  const rutaActual = usePathname();
  const segmentos: string[] = useSegments();
  const reducir = useReducedMotion();
  const opcionesPila = ({ route }: { route: { name: string } }) =>
    route.name === 'barberias/[id]/index'
      ? {
          headerShown: false,
          animation: 'none' as const,
          // La escena anterior sigue visible durante el fundido del detalle.
          presentation: 'transparentModal' as const,
          gestureEnabled: false,
          contentStyle: { backgroundColor: 'transparent' },
        }
      : { headerShown: false, animation: reducir ? ('none' as const) : ('default' as const) };
  // D-115: sin cuenta solo se entra a Explorar, Ver todas, Detalle, Perfil del barbero y sus
  // trabajos; todo lo demás (incluida la reserva por enlace directo) vuelve a la Bienvenida.
  // usePathname() es global: con la hoja abierta sobre Registro o Inicio de sesión este layout sigue
  // montado, y esas rutas no son del invitado. Solo se evalúa cuando la ruta activa es de (cliente);
  // si no, el Stack se queda como está y al volver atrás la pantalla conserva su desplazamiento.
  if (invitado) {
    if (segmentos[0] === '(cliente)' && !rutaPermitidaParaInvitado(rutaActual)) {
      guardarDestinoPendiente(rutaActual);
      return <Redirect href="/bienvenida" />;
    }
    return (
      <ProveedorPedirCuenta>
        <Stack screenOptions={opcionesPila} />
      </ProveedorPedirCuenta>
    );
  }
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
  const faltaPerfil = perfilNecesitaCompletar(perfil);
  if (faltaPerfil || !perfil.terminosVigentes) {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href={faltaPerfil ? '/completar-perfil' : '/aceptar-terminos'} />;
  }
  return <Stack screenOptions={opcionesPila} />;
}
