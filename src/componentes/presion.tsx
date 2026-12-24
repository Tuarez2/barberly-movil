import type { ReactNode } from 'react';
import {
  Pressable,
  type PressableProps,
  type PressableStateCallbackType,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { movimiento, useTema } from '@/tema';

// Nombre de la capa visual de todo `Presionable`, para las pruebas de estilo.
export const CAPA_VISUAL = 'capa-visual';

type ConEstado<T> = T | ((estado: PressableStateCallbackType) => T);

type PropiedadesPresionable = Omit<PressableProps, 'style' | 'children'> & {
  // Solo para colocar la zona táctil dentro de su padre (flex, alignSelf, ancho). Nunca escala.
  estiloZona?: StyleProp<ViewStyle>;
  // Lo que se ve: fondo, borde, relleno y la disposición del contenido.
  estilo?: ConEstado<StyleProp<ViewStyle>>;
  // Estilo animado de la respuesta al tacto (usePresion, useEscalaResorte o uno propio).
  estiloPresion?: ReturnType<typeof useAnimatedStyle<ViewStyle>>;
  children?: ConEstado<ReactNode>;
};

// E4D.BG (D-140): la zona táctil es fija y cubre todo el botón; solo se anima lo que se ve. Ni el
// elemento que recibe el toque ni ninguno que lo contenga se transforma al presionar.
// La capa visual no crece sola: con `flexGrow` llenaría el alto libre de una pantalla sin
// desplazamiento. El componente que necesite llenar su zona lo declara en su `estilo`, y va en la
// lista de `pruebas/capa-visual.prueba.tsx`.
export function Presionable({
  estiloZona,
  estilo,
  estiloPresion,
  children,
  ...propiedades
}: PropiedadesPresionable) {
  return (
    <Pressable {...propiedades} style={estiloZona}>
      {(estado) => (
        <Animated.View
          style={[typeof estilo === 'function' ? estilo(estado) : estilo, estiloPresion]}
          testID={CAPA_VISUAL}
        >
          {typeof children === 'function' ? children(estado) : children}
        </Animated.View>
      )}
    </Pressable>
  );
}

export function usePresion() {
  const reducir = useReducedMotion();
  const progreso = useSharedValue(0);

  const estilo = useAnimatedStyle(() => ({
    transform: [{ scale: reducir ? 1 : 1 - (1 - movimiento.escalaPresionado) * progreso.get() }],
  }));
  const tono = useAnimatedStyle(() => ({
    opacity: movimiento.opacidadPresionado * progreso.get(),
  }));
  const actualizar = (destino: number) => {
    progreso.set(reducir ? destino : withTiming(destino, { duration: movimiento.duracionRapida }));
  };

  return { estilo, tono, alEntrar: () => actualizar(1), alSalir: () => actualizar(0) };
}

// Respuesta al tacto de las tarjetas con foto: se encogen con resorte (D-26).
export function useEscalaResorte() {
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return {
    estilo,
    alEntrar: () => animarA(movimiento.escalaPresionado),
    alSalir: () => animarA(1),
  };
}

export function TonoPresion({
  presion,
  inverso = false,
  color,
  radio = 0,
}: {
  presion: ReturnType<typeof usePresion>;
  inverso?: boolean;
  // Tono propio cuando ni la tinta ni el velo se distinguen del fondo del botón (Boton `tinta`).
  color?: string;
  radio?: number;
}) {
  const { colores } = useTema();
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radio,
          backgroundColor: color ?? (inverso ? colores.colorVelo : colores.colorTinta),
        },
        presion.tono,
      ]}
    />
  );
}
