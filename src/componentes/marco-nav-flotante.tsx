import type { BottomTabBarProps } from 'expo-router/tabs';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { espacios, ForzarModo, useTema } from '@/tema';

import { ALTO_MINIMO_NAV, NavPestanas, type Pestana } from './nav-pestanas';

const MARGEN_INFERIOR = espacios.espacio3;
const ContextoAlturaNav = createContext<{ alto: number; fijarAlto?: (alto: number) => void }>({
  alto: ALTO_MINIMO_NAV,
});

// La cámara del Asesor es la única etapa oscura del flujo: su pantalla avisa y el menú la acompaña
// (D-100).
const ContextoAvisarCamara = createContext<((visible: boolean) => void) | undefined>(undefined);
const ContextoCamaraVisible = createContext(false);

export function ProveedorAlturaNav({ children }: { children: ReactNode }) {
  const [alto, fijarAlto] = useState(ALTO_MINIMO_NAV);
  const [camaraVisible, fijarCamaraVisible] = useState(false);
  const valor = useMemo(() => ({ alto, fijarAlto }), [alto]);
  return (
    <ContextoAlturaNav.Provider value={valor}>
      <ContextoAvisarCamara.Provider value={fijarCamaraVisible}>
        <ContextoCamaraVisible.Provider value={camaraVisible}>
          {children}
        </ContextoCamaraVisible.Provider>
      </ContextoAvisarCamara.Provider>
    </ContextoAlturaNav.Provider>
  );
}

// En useLayoutEffect para que la barra cambie de color en el mismo cuadro que la pantalla.
export function useAvisarCamaraVisible(visible: boolean): void {
  const avisar = useContext(ContextoAvisarCamara);
  useLayoutEffect(() => {
    if (!visible) return undefined;
    avisar?.(true);
    return () => avisar?.(false);
  }, [avisar, visible]);
}

export function useMargenNavFlotante(): number {
  const { alto } = useContext(ContextoAlturaNav);
  const { bottom } = useSafeAreaInsets();
  return alto + bottom + MARGEN_INFERIOR + espacios.espacio4;
}

interface PropiedadesMarco<Seccion extends string> extends BottomTabBarProps {
  pestanas: readonly Pestana<Seccion>[];
  alAccionar?: () => void;
  // D-115: el modo invitado intercepta pestañas que piden cuenta; true = ya se atendió el toque.
  alIntentar?: (seccion: Seccion) => boolean;
}

export function MarcoNavFlotante<Seccion extends string>({
  state,
  emitter,
  navigateToTab,
  pestanas,
  alAccionar,
  alIntentar,
}: PropiedadesMarco<Seccion>) {
  const { modo } = useTema();
  const camaraVisible = useContext(ContextoCamaraVisible);
  const nombreActivo = state.routes[state.index]?.name;
  const activa = pestanas.find((pestana) => pestana.seccion === nombreActivo)?.seccion;

  const alElegir = (destino: Seccion) => {
    if (alIntentar?.(destino)) return;
    if (pestanas.some((pestana) => pestana.seccion === destino && pestana.esAccion)) {
      alAccionar?.();
      return;
    }
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    const evento = emitter.emit({ type: 'tabPress', target: ruta.key, canPreventDefault: true });
    // La pestaña activa igual emite tabPress para que useScrollToTop pueda subir su lista.
    if (destino !== activa && !evento.defaultPrevented) navigateToTab(ruta.key);
  };

  // ForzarModo se monta siempre: así cambiar de color no vuelve a montar la barra ni corta la
  // animación de la píldora.
  return (
    <ForzarModo modo={activa === 'asesor' && camaraVisible ? 'oscuro' : modo}>
      <VeloYBarra pestanas={pestanas} activa={activa} alElegir={alElegir} />
    </ForzarModo>
  );
}

interface PropiedadesVeloYBarra<Seccion extends string> {
  pestanas: readonly Pestana<Seccion>[];
  activa?: Seccion;
  alElegir: (seccion: Seccion) => void;
}

function VeloYBarra<Seccion extends string>({
  pestanas,
  activa,
  alElegir,
}: PropiedadesVeloYBarra<Seccion>) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { fijarAlto } = useContext(ContextoAlturaNav);
  const altoVelo = useMargenNavFlotante();

  return (
    <View pointerEvents="box-none" style={[estilos.contenedor, { height: altoVelo }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="velo-nav-flotante" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
              <Stop offset="0.55" stopColor={colores.colorFondo} stopOpacity={0.92} />
              <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#velo-nav-flotante)" />
        </Svg>
      </View>
      <View
        onLayout={(evento) => fijarAlto?.(evento.nativeEvent.layout.height)}
        style={[
          estilos.nav,
          {
            bottom: margenes.bottom + MARGEN_INFERIOR,
            left: margenes.left + espacios.espacio5,
            right: margenes.right + espacios.espacio5,
          },
        ]}
        testID="medida-nav-flotante"
      >
        <NavPestanas
          pestanas={pestanas}
          activa={activa}
          alElegir={alElegir}
          alReelegir={alElegir}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  nav: { position: 'absolute' },
});
