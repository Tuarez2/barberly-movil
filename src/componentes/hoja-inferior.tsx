import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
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

import { DesplazamientoDesvanecido } from './desplazamiento-desvanecido';

interface PropiedadesHojaInferior {
  visible: boolean;
  // Velo, botón atrás de Android y gesto de escape de VoiceOver.
  alCerrar: () => void;
  // Se avisa cuando la hoja ya terminó de bajar y se desmontó (no al pedir cerrarla).
  alCerrada?: () => void;
  // Lo que lee el lector de pantalla en el velo ("Mantener cita", "Cerrar").
  etiquetaCerrar: string;
  // Permite desplazar el contenido cuando la hoja tiene campos y el teclado reduce el alto útil.
  desplazable?: boolean;
  // D-144: queda fijo bajo el contenido, que entonces siempre se desplaza.
  pie?: ReactNode;
  children: ReactNode;
  testID?: string;
}

// docs/identidad-visual.md §2: colorVelo al 50 % bajo la hoja inferior.
const ALFA_VELO = 0.5;
// Asa de la hoja (72:682).
const ASA = { ancho: 40, alto: 5, radio: 3 } as const;
// D-142: arrastrar el asa hacia abajo cierra la hoja. Zona táctil de 44 puntos; se cierra al pasar
// de esta distancia o al soltar con impulso.
const ALTO_ZONA_ASA = 44;
const DISTANCIA_CIERRE = 100;
const DISTANCIA_CON_IMPULSO = 30;
const VELOCIDAD_CIERRE = 0.8;

// Hoja inferior de la App 2.0 (72:681, "¿Cancelar tu cita?"): velo, asa y contenido sobre el fondo con
// esquinas de 28 px. D-26: sube con resorteSuave y el velo se desvanece; al cerrar baja con
// duracionBase y recién entonces se desmonta. Con "reducir movimiento" cambia de estado al instante.
export function HojaInferior({
  visible,
  alCerrar,
  alCerrada,
  etiquetaCerrar,
  desplazable = false,
  pie,
  children,
  testID = 'hoja-inferior',
}: PropiedadesHojaInferior) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
  const { height: altoVentana } = useWindowDimensions();
  // Sigue montada mientras dura la salida; se ajusta al renderizar, sin un efecto de más.
  const [montada, setMontada] = useState(visible);
  if (!reducir && visible && !montada) setMontada(true);
  const progreso = useSharedValue(0);
  const alto = useSharedValue(altoVentana);
  // Siempre la última función: la animación no se reinicia si el padre pasa una nueva en cada render.
  const alCerradaActual = useRef(alCerrada);
  useEffect(() => {
    alCerradaActual.current = alCerrada;
  });
  const visibleAntes = useRef(visible);
  // D-142: la hoja sigue al dedo desde el asa. `soltadas` la devuelve a su sitio si sigue abierta.
  const arrastre = useSharedValue(0);
  const toque = useRef({ inicio: 0, y: 0, momento: 0, velocidad: 0 });
  const [soltadas, setSoltadas] = useState(0);
  const empezarArrastre = ({ nativeEvent }: GestureResponderEvent) => {
    const { pageY, timestamp } = nativeEvent;
    toque.current = { inicio: pageY, y: pageY, momento: timestamp, velocidad: 0 };
  };
  const arrastrar = ({ nativeEvent }: GestureResponderEvent) => {
    const { pageY, timestamp } = nativeEvent;
    const { inicio, y, momento, velocidad } = toque.current;
    toque.current = {
      inicio,
      y: pageY,
      momento: timestamp,
      velocidad: timestamp > momento ? (pageY - y) / (timestamp - momento) : velocidad,
    };
    arrastre.set(Math.max(0, pageY - inicio));
  };
  // `alCerrar` decide: mientras la hoja guarda no hace nada y la hoja vuelve a su sitio.
  const soltar = () => {
    const { inicio, y, velocidad } = toque.current;
    const distancia = y - inicio;
    const conImpulso = velocidad >= VELOCIDAD_CIERRE && distancia >= DISTANCIA_CON_IMPULSO;
    setSoltadas((veces) => veces + 1);
    // Pudo cerrarse sola a mitad del arrastre.
    if (visible && (distancia >= DISTANCIA_CIERRE || conImpulso)) alCerrar();
  };
  // Si tras soltar sigue abierta (no llegó o está guardando), y al abrirse, vuelve a su sitio.
  useEffect(() => {
    if (visible) arrastre.set(reducir ? 0 : withSpring(0, movimiento.resorteSuave));
  }, [arrastre, reducir, soltadas, visible]);
  const terminarSalida = useCallback(() => {
    setMontada(false);
    alCerradaActual.current?.();
  }, []);

  useEffect(() => {
    const seCerro = visibleAntes.current && !visible;
    visibleAntes.current = visible;
    if (reducir) {
      if (seCerro) alCerradaActual.current?.();
      return;
    }
    if (visible) {
      progreso.set(withSpring(1, movimiento.resorteSuave));
      return;
    }
    progreso.set(
      withTiming(
        0,
        {
          duration: movimiento.duracionBase,
          easing: movimiento.curvaSalida,
        },
        (terminado) => {
          if (terminado) scheduleOnRN(terminarSalida);
        },
      ),
    );
  }, [progreso, reducir, terminarSalida, visible]);

  const estiloVelo = useAnimatedStyle(() => ({
    opacity: reducir ? 1 : Math.min(progreso.get(), 1),
  }));
  // El resorte pasa un poco de 1: se recorta para que la hoja no se despegue del borde.
  const estiloHoja = useAnimatedStyle(() =>
    reducir
      ? { opacity: 1, transform: [{ translateY: Math.max(0, arrastre.get()) }] }
      : {
          transform: [
            { translateY: Math.max(0, (1 - progreso.get()) * alto.get() + arrastre.get()) },
          ],
        },
  );

  return (
    <Modal
      transparent
      animationType="none"
      navigationBarTranslucent
      statusBarTranslucent
      visible={reducir ? visible : visible || montada}
      onRequestClose={alCerrar}
      testID={testID}
    >
      {/* D-111: KeyboardAvoidingView de react-native-keyboard-controller recibe eventos del Modal
          vía ModalAttachedWatcher del KeyboardProvider raíz tanto en iOS como en Android. */}
      <KeyboardAvoidingView behavior="padding" style={estilos.raiz}>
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
          {/* El lector de pantalla cierra con el velo o con su gesto de escape. */}
          <View
            onStartShouldSetResponder={() => visible}
            onResponderTerminationRequest={() => false}
            onResponderGrant={empezarArrastre}
            onResponderMove={arrastrar}
            onResponderRelease={soltar}
            onResponderTerminate={() => setSoltadas((veces) => veces + 1)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={estilos.zonaAsa}
            testID={`${testID}-zona-asa`}
          >
            <View
              style={[estilos.asa, { backgroundColor: colores.colorBorde }]}
              testID={`${testID}-asa`}
            />
          </View>
          {pie ? (
            <>
              {/* Solo se encoge el desplazamiento: con poco contenido la hoja sigue baja. */}
              <DesplazamientoDesvanecido
                estiloContenedor={estilos.encogible}
                testIDDesvanecido={`${testID}-desvanecido`}
                bounces={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={estilos.contenidoDesplazable}
                testID={`${testID}-desplazable`}
              >
                {children}
              </DesplazamientoDesvanecido>
              <View testID={`${testID}-pie`}>{pie}</View>
            </>
          ) : desplazable ? (
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={estilos.contenidoDesplazable}
              testID={`${testID}-desplazable`}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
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
    maxHeight: '92%',
    paddingHorizontal: espacios.espacio5,
  },
  // A todo lo ancho; el contenido empieza justo debajo de los 44 puntos.
  zonaAsa: {
    height: ALTO_ZONA_ASA,
    marginBottom: -espacios.espacioOpcion,
    marginHorizontal: -espacios.espacio5,
    paddingTop: espacios.espacio3,
  },
  contenidoDesplazable: { gap: espacios.espacioOpcion },
  encogible: { flexShrink: 1 },
  asa: {
    alignSelf: 'center',
    borderRadius: ASA.radio,
    height: ASA.alto,
    width: ASA.ancho,
  },
});
