// Entrada según la sesión y la barbería o rol activo (AUT-08, AUT-09, HU-AUT-02, D-10). Una cuenta
// sin teléfono pasa antes por Completa tu perfil (D-40) y un primer registro que no eligió en
// "¿Cómo usarás Barlis?" vuelve a esa pantalla (D-53).
import { type Href, Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/componentes/boton';
import { useInicio } from '@/componentes/inicio/contexto-inicio';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import {
  consumirDestinoPendiente,
  esRutaPerfilBarberoDeepLink,
  verDestinoPendiente,
} from '@/sesion/destino-pendiente';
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
  if (estado === 'con-sesion' && perfil && !perfil.perfilCompleto) {
    return <Redirect href="/completar-perfil" />;
  }
  if (estado === 'con-sesion' && perfil && !perfil.terminosVigentes) {
    return <Redirect href="/aceptar-terminos" />;
  }
  if (estado === 'con-sesion' && perfil && eleccionUsoPendiente) {
    return <Redirect href="/como-usaras" />;
  }
  if (estado === 'con-sesion' && activa !== undefined) {
    // D-82, D-109: el enlace de perfil abre la vista de cliente aunque la cuenta sea de un barbero.
    if (activa === null || esRutaPerfilBarberoDeepLink(verDestinoPendiente())) {
      const pendiente = consumirDestinoPendiente();
      if (pendiente) return <Redirect href={pendiente as Href} />;
    }
    return <Redirect href={rutaInicial(activa)} />;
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

const estilos = StyleSheet.create({
  espera: { flex: 1 },
  contenedor: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    padding: espacios.espacio5,
  },
});
