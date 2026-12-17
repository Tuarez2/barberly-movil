// Barra de pestañas real del cliente para Expo Router Tabs (App 2.0, Figma 70:842; T8.2):
// un velo que desvanece el contenido abajo y NavFlotante encima.
import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { espacios, useTema } from '@/tema';

import { ALTO_NAV_FLOTANTE, NavFlotante, type SeccionCliente } from './nav-flotante';

const MARGEN_INFERIOR = espacios.espacio3;
// Cada pestaña suma su área segura inferior a la altura del menú, sus márgenes y el velo.
export const MARGEN_NAV_FLOTANTE = ALTO_NAV_FLOTANTE + MARGEN_INFERIOR + espacios.espacio4;

const SECCIONES: readonly SeccionCliente[] = ['explorar', 'citas', 'asesor', 'perfil'];

function esSeccionCliente(nombre: string | undefined): nombre is SeccionCliente {
  return SECCIONES.includes(nombre as SeccionCliente);
}

export function BarraNavCliente({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const nombreActivo = state.routes[state.index]?.name;
  const seccion: SeccionCliente = esSeccionCliente(nombreActivo) ? nombreActivo : 'explorar';

  const alElegir = (destino: SeccionCliente) => {
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    const evento = emitter.emit({
      type: 'tabPress',
      target: ruta.key,
      canPreventDefault: true,
    });
    if (!evento.defaultPrevented) {
      navigateToTab(ruta.key);
    }
  };

  // Emitir tabPress en la pestaña activa permite que useScrollToTop suba su lista al inicio.
  const alReelegir = (destino: SeccionCliente) => {
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    emitter.emit({
      type: 'tabPress',
      target: ruta.key,
      canPreventDefault: true,
    });
  };

  const altoVelo = margenes.bottom + MARGEN_NAV_FLOTANTE;

  return (
    <View pointerEvents="box-none" style={[estilos.contenedor, { height: altoVelo }]}>
      <View pointerEvents="none" style={[estilos.velo, { height: altoVelo }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="velo" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
              <Stop offset="0.55" stopColor={colores.colorFondo} stopOpacity={0.92} />
              <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#velo)" />
        </Svg>
      </View>
      <View
        style={[
          estilos.nav,
          {
            bottom: margenes.bottom + MARGEN_INFERIOR,
            left: margenes.left + espacios.espacio5,
            right: margenes.right + espacios.espacio5,
          },
        ]}
      >
        <NavFlotante seccion={seccion} alElegir={alElegir} alReelegir={alReelegir} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  velo: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  nav: { position: 'absolute' },
});
