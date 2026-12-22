// Entrada según la sesión y la barbería o rol activo (AUT-08, AUT-09, HU-AUT-02, D-10). Antes pasa
// por Completa tu perfil solo si falta algo (D-116) y por "¿Cómo usarás Barlis?" una sola vez (D-53).
import { type Href, Redirect, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/componentes/boton';
import { useInicio } from '@/componentes/inicio/contexto-inicio';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import type { MembresiaActiva } from '@/sesion/barberia-activa';
import {
  consumirDestinoPendiente,
  esRutaBarberiaDeepLink,
  esRutaPerfilBarberoDeepLink,
  limpiarDestinoPendiente,
  verDestinoPendiente,
} from '@/sesion/destino-pendiente';
import { perfilNecesitaCompletar } from '@/sesion/perfil-requerido';
import { hayPilaAjena, rearmarPilaRaiz } from '@/sesion/pila-raiz';
import { useSesion } from '@/sesion/proveedor-sesion';
import { rutaInicial } from '@/sesion/rol';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';

export default function Inicio() {
  const { estado, perfil, activa, eleccionUsoPendiente, errorPerfil, reintentar, salir } =
    useSesion();
  const { colores } = useTema();
  const { splashActivo } = useInicio();

  if (estado === 'sin-sesion') return <Redirect href="/bienvenida" />;
  if (estado === 'con-sesion' && perfil && perfilNecesitaCompletar(perfil)) {
    return <Redirect href="/completar-perfil" />;
  }
  if (estado === 'con-sesion' && perfil && !perfil.terminosVigentes) {
    return <Redirect href="/aceptar-terminos" />;
  }
  if (estado === 'con-sesion' && perfil && eleccionUsoPendiente) {
    return <Redirect href="/como-usaras" />;
  }
  if (estado === 'con-sesion' && activa !== undefined) {
    return <EntrarAlDestino activa={activa} />;
  }

  const sinConexion = estado === 'sin-conexion';
  if (!sinConexion && !errorPerfil) {
    // Mientras el splash animado cubre el arranque, evitamos montar PantallaCarga debajo.
    if (splashActivo) {
      return <View style={[estilos.espera, { backgroundColor: colores.colorFondo }]} />;
    }
    return <PantallaCarga />;
  }

  return (
    <View style={[estilos.contenedor, { backgroundColor: colores.colorFondo }]}>
      <Text accessibilityRole="header" style={[tipografia.titulo, { color: colores.colorTinta }]}>
        {textos.sinConexion.titulo}
      </Text>
      <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
        {sinConexion ? textos.sinConexion.mensaje : mensajeDeError(errorPerfil)}
      </Text>
      <Boton etiqueta={textos.sinConexion.reintentar} alPresionar={reintentar} />
      {sinConexion ? null : (
        <Boton
          etiqueta={textos.perfil.cerrarSesion}
          tipo="texto"
          alPresionar={() => void salir()}
        />
      )}
    </View>
  );
}

// Última parada tras el acceso: abre el destino guardado o el inicio del rol.
// D-82, D-109: el enlace de perfil abre la vista de cliente aunque la cuenta sea de un barbero.
// D-115: si quien entra venía de explorar sin cuenta, la pila raíz aún trae sus pantallas (y la de
// acceso). En ese caso se rearma en una sola acción atómica: para un cliente, Explorar y encima el
// destino (atrás lleva a Explorar); para un barbero, su inicio. Sin pila ajena, un Redirect como hoy.
function EntrarAlDestino({ activa }: { activa: MembresiaActiva }) {
  const { colores } = useTema();
  const navegacion = useNavigation() as unknown as NavegadorConReset | undefined;
  const router = useRouter();
  // La decisión se toma una sola vez, al montar: consumir el destino dos veces lo perdería.
  const [{ destino, pilaAjena }] = useState(() => {
    const usaDestino = activa === null || esRutaPerfilBarberoDeepLink(verDestinoPendiente());
    const guardado = usaDestino ? consumirDestinoPendiente() : null;
    // Un destino que no se usa no se queda guardado para abrirse más tarde.
    if (!usaDestino) limpiarDestinoPendiente();
    return { destino: guardado, pilaAjena: hayPilaAjena(navegacion) };
  });
  // El enlace de perfil de barbero abre la vista de cliente aunque la cuenta sea de un barbero.
  const comoCliente = activa === null || destino !== null;

  useEffect(() => {
    if (!pilaAjena) return;
    const hijos = comoCliente
      ? [{ name: '(pestanas)' }, ...(destino ? [rutaDeDestino(destino)] : [])]
      : [{ name: 'agenda/(pestanas)' }];
    if (!rearmarPilaRaiz(navegacion, comoCliente ? '(cliente)' : '(barbero)', hijos)) {
      // Si el reset no se pudo hacer, se va al destino o al inicio del rol como un Redirect normal, en
      // vez de dejar la pantalla vacía.
      router.replace((destino ?? rutaInicial(activa)) as Href);
    }
    // Se ejecuta una sola vez: la decisión ya está tomada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!pilaAjena) {
    return <Redirect href={(destino ?? rutaInicial(activa)) as Href} />;
  }
  return <View style={[estilos.espera, { backgroundColor: colores.colorFondo }]} />;
}

// Nombre real de la ruta dentro del Stack de (cliente) para un destino guardado.
function rutaDeDestino(destino: string) {
  const partes = destino.split('/').filter(Boolean);
  if (esRutaBarberiaDeepLink(destino)) {
    return { name: 'barberias/[id]/index', params: { id: partes[1] } };
  }
  return {
    name: 'barberias/[id]/barberos/[perfilId]/index',
    params: { id: partes[1], perfilId: partes[3] },
  };
}

const estilos = StyleSheet.create({
  espera: { flex: 1 },
  contenedor: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    padding: espacios.espacio5,
  },
});
