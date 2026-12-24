// Indicador giratorio pequeño de un botón en espera (D-140). Con «reducir movimiento» queda quieto.
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { movimiento } from '@/tema';

export const TAMANO_INDICADOR = 16;
const GROSOR = 2;
const RADIO = (TAMANO_INDICADOR - GROSOR) / 2;
// Arco de unos tres cuartos de la vuelta.
const ARCO = 2 * Math.PI * RADIO * 0.7;

// El lector de pantalla oye el texto en curso una sola vez por espera.
export function useAnunciarEspera(cargando: boolean, texto: string) {
  const anunciado = useRef(false);
  useEffect(() => {
    if (!cargando) {
      anunciado.current = false;
      return;
    }
    if (anunciado.current) return;
    anunciado.current = true;
    AccessibilityInfo.announceForAccessibility(texto);
  }, [cargando, texto]);
}

export function IndicadorEnCurso({ color }: { color: string }) {
  const reducir = useReducedMotion();
  const giro = useSharedValue(0);

  useEffect(() => {
    if (reducir) return;
    giro.set(
      withRepeat(
        withTiming(360, { duration: movimiento.duracionGiro, easing: Easing.linear }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(giro);
  }, [giro, reducir]);

  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get()}deg` }] }));

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={estilo}
      testID="indicador-en-curso"
    >
      <Svg
        width={TAMANO_INDICADOR}
        height={TAMANO_INDICADOR}
        viewBox={`0 0 ${TAMANO_INDICADOR} ${TAMANO_INDICADOR}`}
      >
        <Circle
          cx={TAMANO_INDICADOR / 2}
          cy={TAMANO_INDICADOR / 2}
          r={RADIO}
          fill="none"
          stroke={color}
          strokeWidth={GROSOR}
          strokeLinecap="round"
          strokeDasharray={[ARCO, 2 * Math.PI * RADIO - ARCO]}
        />
      </Svg>
    </Animated.View>
  );
}
