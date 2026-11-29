// Pantallas principales del cliente con la navegación flotante (App 2.0, Figma 70:842): el
// contenido, un velo que lo desvanece abajo y NavFlotante encima.
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { espacios, useTema } from '@/tema';

import { ALTO_NAV_FLOTANTE, NavFlotante, type SeccionCliente } from './nav-flotante';

const ALTO_VELO = 130;
// Espacio que el contenido deja libre abajo para no quedar tapado por la navegación.
export const MARGEN_NAV_FLOTANTE = ALTO_NAV_FLOTANTE + espacios.espacio5 * 2;

const RUTAS = {
  explorar: '/(cliente)/explorar',
  citas: '/(cliente)/citas',
  asesor: '/(cliente)/asesor',
} as const;

// Explorar, Mis citas y Asesor se reemplazan entre sí; Perfil se abre encima y vuelve con Atrás.
export function useIrASeccionCliente() {
  const router = useRouter();
  return (seccion: SeccionCliente) => {
    if (seccion === 'perfil') router.push('/(cliente)/perfil');
    else router.replace(RUTAS[seccion]);
  };
}

interface PropiedadesMarco {
  seccion: SeccionCliente;
  children: ReactNode;
}

export function MarcoNavCliente({ seccion, children }: PropiedadesMarco) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const irA = useIrASeccionCliente();

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      {children}
      <View pointerEvents="none" style={estilos.velo}>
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
      <View style={[estilos.nav, { bottom: margenes.bottom + espacios.espacio5 }]}>
        <NavFlotante seccion={seccion} alElegir={irA} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  velo: { bottom: 0, height: ALTO_VELO, left: 0, position: 'absolute', right: 0 },
  nav: { left: espacios.espacio5, position: 'absolute', right: espacios.espacio5 },
});
