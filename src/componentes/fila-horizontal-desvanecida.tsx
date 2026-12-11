// Fila con desplazamiento horizontal y un degradado en el borde derecho mientras quede contenido
// por ver (T8.30, chips de Explorar). El degradado va de colorFondo en el borde a transparente con
// los tokens del tema (claro y oscuro) y no recibe toques (pointerEvents="none").
import { type ReactNode, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTema } from '@/tema';

const ANCHO_DEGRADADO = 40;
// Margen para no mostrar el degradado por medio píxel de redondeo al llegar al final.
const TOLERANCIA = 2;

interface PropiedadesFilaHorizontalDesvanecida {
  accessibilityLabel?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}

export function FilaHorizontalDesvanecida({
  accessibilityLabel,
  contentContainerStyle,
  children,
  testID,
}: PropiedadesFilaHorizontalDesvanecida) {
  const { colores } = useTema();
  const [medidas, setMedidas] = useState({ visible: 0, contenido: 0, desplazado: 0 });
  const hayMas = medidas.contenido - (medidas.desplazado + medidas.visible) > TOLERANCIA;

  const alDesplazar = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = evento.nativeEvent;
    setMedidas({
      visible: layoutMeasurement.width,
      contenido: contentSize.width,
      desplazado: contentOffset.x,
    });
  };

  return (
    <View>
      <ScrollView
        horizontal
        accessibilityLabel={accessibilityLabel}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={16}
        onScroll={alDesplazar}
        onLayout={(evento) => {
          const ancho = evento.nativeEvent.layout.width;
          setMedidas((actual) => ({ ...actual, visible: ancho }));
        }}
        onContentSizeChange={(ancho) => setMedidas((actual) => ({ ...actual, contenido: ancho }))}
        testID={testID}
      >
        {children}
      </ScrollView>
      {hayMas ? (
        <View
          pointerEvents="none"
          style={estilos.degradado}
          testID={testID ? `${testID}-degradado` : undefined}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="desvanecido-derecho" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
                <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#desvanecido-derecho)" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  degradado: { bottom: 0, position: 'absolute', right: 0, top: 0, width: ANCHO_DEGRADADO },
});
