import { type ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { conAlfa, espacios, movimiento, radios, sombras, useTema } from '@/tema';

interface PropiedadesHojaInferior {
  visible: boolean;
  // Velo, botón atrás de Android y gesto de escape de VoiceOver.
  alCerrar: () => void;
  // Lo que lee el lector de pantalla en el velo ("Mantener cita", "Cerrar").
  etiquetaCerrar: string;
  children: ReactNode;
  testID?: string;
}

// docs/identidad-visual.md §2: colorVelo al 50 % bajo la hoja inferior.
const ALFA_VELO = 0.5;
// Asa de la hoja (72:682).
const ASA = { ancho: 40, alto: 5, radio: 3 } as const;

// Hoja inferior de la App 2.0 (72:681, "¿Cancelar tu cita?"): velo, asa y contenido sobre el fondo con
// esquinas de 28 px. D-26: sube con resorteSuave y el velo se desvanece; al cerrar baja con
// duracionBase y recién entonces se desmonta. Con "reducir movimiento" solo se desvanece
// (duracionRapida).
export function HojaInferior({
  visible,
  alCerrar,
  etiquetaCerrar,
  children,
  testID = 'hoja-inferior',
}: PropiedadesHojaInferior) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
  const { height: altoVentana } = useWindowDimensions();
  // Sigue montada mientras dura la salida; se ajusta al renderizar, sin un efecto de más.
  const [montada, setMontada] = useState(visible);
  if (visible && !montada) setMontada(true);
  const progreso = useSharedValue(0);
  const alto = useSharedValue(altoVentana);

  useEffect(() => {
    if (visible) {
      progreso.set(
        reducir
          ? withTiming(1, { duration: movimiento.duracionRapida })
          : withSpring(1, movimiento.resorteSuave),
      );
      return;
    }
    progreso.set(
      withTiming(
        0,
        {
          duration: reducir ? movimiento.duracionRapida : movimiento.duracionBase,
          easing: movimiento.curvaSalida,
        },
        (terminado) => {
          if (terminado) scheduleOnRN(setMontada, false);
        },
      ),
    );
  }, [progreso, reducir, visible]);

  const estiloVelo = useAnimatedStyle(() => ({ opacity: Math.min(progreso.get(), 1) }));
  // El resorte pasa un poco de 1: se recorta para que la hoja no se despegue del borde.
  const estiloHoja = useAnimatedStyle(() =>
    reducir
      ? { opacity: Math.min(progreso.get(), 1) }
      : { transform: [{ translateY: Math.max(0, (1 - progreso.get()) * alto.get()) }] },
  );

  return (
    <Modal
      transparent
      animationType="none"
      navigationBarTranslucent
      statusBarTranslucent
      visible={visible || montada}
      onRequestClose={alCerrar}
      testID={testID}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={estilos.raiz}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: conAlfa(colores.colorVelo, ALFA_VELO) },
            estiloVelo,
          ]}
          testID={`${testID}-fondo-velo`}
        />
        {/* Transparente y aparte del fondo que se desvanece: tocar el velo cierra la hoja. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={etiquetaCerrar}
          disabled={!visible}
          onPress={alCerrar}
          style={StyleSheet.absoluteFill}
          testID={`${testID}-velo`}
        />
        {/* Sin accessibilityViewIsModal: el Modal ya aísla la pantalla de atrás y así el velo sigue
            al alcance de VoiceOver. */}
        <Animated.View
          onAccessibilityEscape={alCerrar}
          onLayout={(evento: LayoutChangeEvent) => alto.set(evento.nativeEvent.layout.height)}
          style={[
            estilos.hoja,
            {
              backgroundColor: colores.colorFondo,
              paddingBottom: margenes.bottom + espacios.espacio5 + espacios.espacio1,
            },
            estiloHoja,
          ]}
          testID={`${testID}-contenido`}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[estilos.asa, { backgroundColor: colores.colorBorde }]}
            testID={`${testID}-asa`}
          />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, justifyContent: 'flex-end' },
  hoja: {
    ...sombras.sombraHoja,
    borderTopLeftRadius: radios.radioHoja,
    borderTopRightRadius: radios.radioHoja,
    gap: espacios.espacioOpcion,
    paddingHorizontal: espacios.espacio5,
    paddingTop: espacios.espacio3,
  },
  asa: {
    alignSelf: 'center',
    borderRadius: ASA.radio,
    height: ASA.alto,
    width: ASA.ancho,
  },
});
