// Barra de pestañas real del barbero para Expo Router Tabs (App 2.0, NavBarbero 77:1022; T8.2):
// Hoy, Semana y Perfil son pestañas reales; Bloquear horario abre encima en el Stack sin la barra.
import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { rutaBloquear } from '@/agenda/bloqueos';
import { espacios, useTema } from '@/tema';

import { ALTO_NAV_BARBERO, NavBarbero, type SeccionBarbero } from './nav-barbero';

const ALTO_VELO_BASE = ALTO_NAV_BARBERO + espacios.espacio5 + espacios.espacio6;
// Espacio que el contenido deja libre abajo para no quedar tapado por la barra flotante ni su
// velo: alto de barra (68) + margen inferior (24) + holgura superior (48) = 140; cada pantalla
// suma margenes.bottom (zona segura).
export const MARGEN_NAV_BARBERO = ALTO_NAV_BARBERO + espacios.espacio5 + espacios.espacio7;

type PestanaBarbero = Exclude<SeccionBarbero, 'bloquear'>;
const SECCIONES: readonly PestanaBarbero[] = ['hoy', 'semana', 'perfil'];

function esPestanaBarbero(nombre: string | undefined): nombre is PestanaBarbero {
  return SECCIONES.includes(nombre as PestanaBarbero);
}

export function BarraNavBarbero({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const nombreActivo = state.routes[state.index]?.name;
  const seccion: PestanaBarbero = esPestanaBarbero(nombreActivo) ? nombreActivo : 'hoy';

  const alElegir = (destino: SeccionBarbero) => {
    if (destino === 'bloquear') {
      router.push(rutaBloquear());
      return;
    }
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
  const alReelegir = (destino: SeccionBarbero) => {
    if (destino === 'bloquear') return;
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    emitter.emit({
      type: 'tabPress',
      target: ruta.key,
      canPreventDefault: true,
    });
  };

  const altoVelo = margenes.bottom + ALTO_VELO_BASE;

  return (
    <View pointerEvents="box-none" style={[estilos.contenedor, { height: altoVelo }]}>
      <View pointerEvents="none" style={[estilos.velo, { height: altoVelo }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="velo-barbero" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colores.colorFondo} stopOpacity={0.95} />
              <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#velo-barbero)" />
        </Svg>
      </View>
      <View style={[estilos.nav, { bottom: margenes.bottom + espacios.espacio5 }]}>
        <NavBarbero seccion={seccion} alElegir={alElegir} alReelegir={alReelegir} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  velo: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  nav: { left: espacios.espacio5, position: 'absolute', right: espacios.espacio5 },
});
