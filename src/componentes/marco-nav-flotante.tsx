import type { BottomTabBarProps } from 'expo-router/tabs';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { espacios, useTema } from '@/tema';

import { ALTO_MINIMO_NAV, NavPestanas, type Pestana } from './nav-pestanas';

const MARGEN_INFERIOR = espacios.espacio3;
const ContextoAlturaNav = createContext<{ alto: number; fijarAlto?: (alto: number) => void }>({
  alto: ALTO_MINIMO_NAV,
});

// D-127: la cámara del Asesor y «Revisa tus fotos» usan toda la pantalla: avisan y el menú se oculta.
const ContextoAvisarOculto = createContext<((oculto: boolean) => void) | undefined>(undefined);
const ContextoMenuOculto = createContext(false);

// La pestaña en la que estaba antes de entrar al Asesor, para volver a ella al cerrarlo. El navegador
// de pestañas no la guarda (su historial solo recuerda la inicial y la actual).
interface MemoriaPestana {
  recordar: (seccion: string) => void;
  previa: () => string | null;
}

function crearMemoriaPestana(): MemoriaPestana {
  let ultima: string | null = null;
  return {
    recordar: (seccion) => {
      ultima = seccion;
    },
    previa: () => ultima,
  };
}

const ContextoPestanaPrevia = createContext<MemoriaPestana | undefined>(undefined);

export function ProveedorAlturaNav({ children }: { children: ReactNode }) {
  const [alto, fijarAlto] = useState(ALTO_MINIMO_NAV);
  const [menuOculto, fijarMenuOculto] = useState(false);
  const [memoria] = useState(crearMemoriaPestana);
  const valor = useMemo(() => ({ alto, fijarAlto }), [alto]);
  return (
    <ContextoAlturaNav.Provider value={valor}>
      <ContextoAvisarOculto.Provider value={fijarMenuOculto}>
        <ContextoMenuOculto.Provider value={menuOculto}>
          <ContextoPestanaPrevia.Provider value={memoria}>
            {children}
          </ContextoPestanaPrevia.Provider>
        </ContextoMenuOculto.Provider>
      </ContextoAvisarOculto.Provider>
    </ContextoAlturaNav.Provider>
  );
}

// En useLayoutEffect para que el menú se oculte en el mismo cuadro que se pinta la pantalla.
export function useOcultarMenu(oculto: boolean): void {
  const avisar = useContext(ContextoAvisarOculto);
  useLayoutEffect(() => {
    if (!oculto) return undefined;
    avisar?.(true);
    return () => avisar?.(false);
  }, [avisar, oculto]);
}

// Devuelve la función que dice a qué pestaña volver (null si no se sabe).
export function usePestanaPrevia(): () => string | null {
  const memoria = useContext(ContextoPestanaPrevia);
  return () => memoria?.previa() ?? null;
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
  const menuOculto = useContext(ContextoMenuOculto);
  const memoria = useContext(ContextoPestanaPrevia);
  const nombreActivo = state.routes[state.index]?.name;
  const activa = pestanas.find((pestana) => pestana.seccion === nombreActivo)?.seccion;

  useEffect(() => {
    if (activa && activa !== 'asesor') memoria?.recordar(activa);
  }, [activa, memoria]);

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

  return (
    <VeloYBarra
      pestanas={pestanas}
      activa={activa}
      alElegir={alElegir}
      oculto={activa === 'asesor' && menuOculto}
    />
  );
}

interface PropiedadesVeloYBarra<Seccion extends string> {
  pestanas: readonly Pestana<Seccion>[];
  activa?: Seccion;
  alElegir: (seccion: Seccion) => void;
  oculto: boolean;
}

function VeloYBarra<Seccion extends string>({
  pestanas,
  activa,
  alElegir,
  oculto,
}: PropiedadesVeloYBarra<Seccion>) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { fijarAlto } = useContext(ContextoAlturaNav);
  const altoVelo = useMargenNavFlotante();

  return (
    // Oculto no se desmonta: no se ve, no recibe toques y el lector de pantalla no lo enfoca.
    <View
      accessibilityElementsHidden={oculto}
      importantForAccessibility={oculto ? 'no-hide-descendants' : 'auto'}
      pointerEvents={oculto ? 'none' : 'box-none'}
      style={[estilos.contenedor, { height: altoVelo }, oculto && estilos.oculto]}
      testID="menu-flotante"
    >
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
        // Oculto mide 0: se conserva el último alto para que nada salte al volver.
        onLayout={(evento) => {
          const { height } = evento.nativeEvent.layout;
          if (height > 0) fijarAlto?.(height);
        }}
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
  oculto: { display: 'none' },
});
