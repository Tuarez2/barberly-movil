// Pantallas principales del barbero con su navegación (App 2.0, NavBarbero 77:1022): el contenido,
// un velo que lo desvanece abajo y NavBarbero encima.
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { textos } from '@/textos';
import { espacios, useTema } from '@/tema';

import { NavBarbero, type SeccionBarbero } from './nav-barbero';

const ALTO_VELO = 110;
const ALTO_NAV_BARBERO = 64;
// Espacio que el contenido deja libre abajo para no quedar tapado por la navegación.
export const MARGEN_NAV_BARBERO = ALTO_NAV_BARBERO + espacios.espacio5 * 2;

// Bloquear horario (78:1200) llega en su propia tarea: mientras tanto, se avisa.
export function abrirBloquearHorario() {
  Alert.alert(textos.navegacion.bloquear, textos.agenda.bloquearPronto);
}

// Hoy y Semana se reemplazan entre sí; Perfil se abre encima y vuelve con Atrás.
export function useIrASeccionBarbero() {
  const router = useRouter();
  return (seccion: SeccionBarbero) => {
    if (seccion === 'perfil') router.push('/(barbero)/perfil');
    else if (seccion === 'bloquear') abrirBloquearHorario();
    else router.replace(seccion === 'hoy' ? '/(barbero)/hoy' : '/(barbero)/semana');
  };
}

interface PropiedadesMarco {
  seccion: Exclude<SeccionBarbero, 'bloquear'>;
  children: ReactNode;
}

export function MarcoNavBarbero({ seccion, children }: PropiedadesMarco) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const irA = useIrASeccionBarbero();

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      {children}
      <View pointerEvents="none" style={estilos.velo}>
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
        <NavBarbero seccion={seccion} alElegir={irA} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  velo: { bottom: 0, height: ALTO_VELO, left: 0, position: 'absolute', right: 0 },
  nav: { left: espacios.espacio5, position: 'absolute', right: espacios.espacio5 },
});
