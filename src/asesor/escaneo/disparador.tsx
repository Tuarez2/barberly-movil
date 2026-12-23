// Botón único de la cámara del asesor (D-127): blanco, con un anillo que se llena mientras la captura
// automática cuenta. El progreso llega en un valor compartido y se dibuja en el hilo de la interfaz:
// ni la pantalla ni la cámara se renderizan por cada lectura.
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { conAlfa, useTema } from '@/tema';
import { textos } from '@/textos';

import { ALTO_DISPARADOR } from './distribucion';

const t = textos.asesor;

const TAMANO_INTERIOR = 60;
const GROSOR_ANILLO = 4;
const RADIO = (ALTO_DISPARADOR - GROSOR_ANILLO) / 2;
export const CIRCUNFERENCIA_ANILLO = 2 * Math.PI * RADIO;
const ALFA_RIEL = 0.4;
const AnilloAnimado = Animated.createAnimatedComponent(Circle);

// Cuánto del anillo queda sin pintar para un avance de 0 a 1.
export function desfaseDelAnillo(progreso: number): number {
  'worklet';
  return CIRCUNFERENCIA_ANILLO * (1 - Math.min(1, Math.max(0, progreso)));
}

interface Props {
  progreso: SharedValue<number>;
  deshabilitado: boolean;
  alPresionar: () => void;
}

export function Disparador({ progreso, deshabilitado, alPresionar }: Props) {
  const { colores } = useTema();
  const propiedadesAnillo = useAnimatedProps(() => ({
    strokeDashoffset: desfaseDelAnillo(progreso.get()),
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.capturar}
      accessibilityHint={t.pistaCapturar}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={alPresionar}
      style={[estilos.boton, deshabilitado && estilos.inactivo]}
      testID="boton-capturar"
    >
      <View pointerEvents="none" style={estilos.anillo}>
        <Svg height={ALTO_DISPARADOR} width={ALTO_DISPARADOR}>
          <Circle
            cx={ALTO_DISPARADOR / 2}
            cy={ALTO_DISPARADOR / 2}
            fill="none"
            r={RADIO}
            stroke={conAlfa(colores.colorTinta, ALFA_RIEL)}
            strokeWidth={GROSOR_ANILLO}
          />
          <AnilloAnimado
            animatedProps={propiedadesAnillo}
            cx={ALTO_DISPARADOR / 2}
            cy={ALTO_DISPARADOR / 2}
            fill="none"
            r={RADIO}
            stroke={colores.colorExito}
            strokeDasharray={CIRCUNFERENCIA_ANILLO}
            strokeWidth={GROSOR_ANILLO}
            testID="anillo-disparador"
          />
        </Svg>
      </View>
      <View
        style={[estilos.interior, { backgroundColor: colores.colorTinta }]}
        testID="disparador-centro"
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    alignItems: 'center',
    height: ALTO_DISPARADOR,
    justifyContent: 'center',
    width: ALTO_DISPARADOR,
  },
  // El trazo empieza arriba y avanza como un reloj.
  anillo: { ...StyleSheet.absoluteFill, transform: [{ rotate: '-90deg' }] },
  interior: {
    borderRadius: TAMANO_INTERIOR / 2,
    height: TAMANO_INTERIOR,
    width: TAMANO_INTERIOR,
  },
  inactivo: { opacity: 0.5 },
});
