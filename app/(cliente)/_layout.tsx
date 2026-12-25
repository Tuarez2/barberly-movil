import { Redirect, Stack, usePathname, useSegments } from 'expo-router';
import { useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import {
  consumirDestinoPendiente,
  esRutaPerfilBarberoDeepLink,
  guardarDestinoPendiente,
} from '@/sesion/destino-pendiente';
import { rutaPermitidaParaInvitado } from '@/sesion/modo-invitado';
import { perfilNecesitaCompletar } from '@/sesion/perfil-requerido';
import { ProveedorPedirCuenta } from '@/sesion/pedir-cuenta';
import { movimiento } from '@/tema';
import { useSesion } from '@/sesion/proveedor-sesion';

// Rutas protegidas (AUT-08): sin sesión, a la Bienvenida; si falta algo del perfil, a Completa tu perfil (D-40, D-116).
// D-82, D-109: guarda un destino válido cuando el acceso interrumpe un enlace directo.
export default function LayoutCliente() {
  const { estado, perfil, invitado, activa, eleccionUsoPendiente, errorPerfil } = useSesion();
  const rutaActual = usePathname();
  const segmentos: string[] = useSegments();
  const reducir = useReducedMotion();
  // D-116: quien entra con Google desde la hoja del invitado sigue viendo la barbería en que estaba
  // mientras carga su perfil. El Stack no se remonta: queda dentro del mismo proveedor.
  const [veniaDeInvitado, setVeniaDeInvitado] = useState(false);
  if (invitado && !veniaDeInvitado) setVeniaDeInvitado(true);
  const seQuedaEnLaBarberia =
    veniaDeInvitado &&
    estado === 'con-sesion' &&
    perfil !== undefined &&
    !perfilNecesitaCompletar(perfil) &&
    perfil.terminosVigentes &&
    activa === null &&
    !eleccionUsoPendiente;
  if (seQuedaEnLaBarberia) {
    // Cliente con todo en regla: ya está en la barbería, solo se limpia el destino guardado (es
    // idempotente, así que puede hacerse al renderizar).
    consumirDestinoPendiente();
    setVeniaDeInvitado(false);
  }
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
      : {
          headerShown: false,
          // D-142: el mismo movimiento de la reserva en todas, no el que trae cada teléfono.
          animation: reducir ? ('none' as const) : ('slide_from_right' as const),
          animationDuration: movimiento.duracionBase,
        };
  // D-115: sin cuenta solo se entra a Explorar, Ver todas, Detalle, Perfil del barbero y sus
  // trabajos; todo lo demás (incluida la reserva por enlace directo) vuelve a la Bienvenida.
  // usePathname() es global: con la hoja abierta sobre Registro o Inicio de sesión este layout sigue
  // montado, y esas rutas no son del invitado. Solo se evalúa cuando la ruta activa es de (cliente);
  // si no, el Stack se queda como está y al volver atrás la pantalla conserva su desplazamiento.
  const pila = (
    <ProveedorPedirCuenta activo={invitado}>
      <Stack screenOptions={opcionesPila} />
    </ProveedorPedirCuenta>
  );
  if (invitado) {
    if (segmentos[0] === '(cliente)' && !rutaPermitidaParaInvitado(rutaActual)) {
      guardarDestinoPendiente(rutaActual);
      return <Redirect href="/bienvenida" />;
    }
    return pila;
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
  if (!perfil) {
    // D-117: si el perfil no carga (p. ej. tras entrar con Google desde la hoja), «/» ya muestra el
    // error con «Reintentar» y se queda quieto hasta que la persona lo toque; el destino sigue
    // guardado (la hoja lo guardó antes de empezar) y, con el perfil, se abre con Explorar debajo.
    // Este layout se desmonta al ir a «/», así que no vuelve a redirigir en bucle.
    if (errorPerfil) {
      if (!veniaDeInvitado) guardarDestinoPendiente(rutaActual);
      return <Redirect href="/" />;
    }
    return veniaDeInvitado ? pila : <PantallaCarga />;
  }
  const faltaPerfil = perfilNecesitaCompletar(perfil);
  if (faltaPerfil || !perfil.terminosVigentes) {
    guardarDestinoPendiente(rutaActual);
    return <Redirect href={faltaPerfil ? '/completar-perfil' : '/aceptar-terminos'} />;
  }
  if (veniaDeInvitado) {
    // Esperando a saber el rol y si falta «¿Cómo usarás Barlis?».
    if (activa === undefined) return pila;
    // Un barbero o quien debe elegir su uso lo decide la entrada.
    if (activa !== null || eleccionUsoPendiente) return <Redirect href="/" />;
  }
  return pila;
}
