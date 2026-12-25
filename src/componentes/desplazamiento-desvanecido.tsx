// Desplazamiento vertical que se desvanece abajo mientras quede contenido por ver (D-143, D-144). Lo
// usan la lista de servicios del barbero y la hoja inferior con pie.
import { type ReactNode, useRef, useState } from 'react';
import {
  ScrollView,
  type ScrollViewProps,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTema } from '@/tema';

const ALTO_DESVANECIDO = 40;
const TOLERANCIA = 1;

interface PropiedadesDesplazamientoDesvanecido extends Omit<
  ScrollViewProps,
  'onScroll' | 'onLayout' | 'onContentSizeChange'
> {
  children: ReactNode;
  testIDDesvanecido: string;
  estiloContenedor?: StyleProp<ViewStyle>;
}

export function DesplazamientoDesvanecido({
  children,
  testIDDesvanecido,
  estiloContenedor,
  ...propiedades
}: PropiedadesDesplazamientoDesvanecido) {
  const { colores } = useTema();
  // Las medidas van en una ref: solo se vuelve a pintar cuando cambia si queda contenido por ver.
  const medidas = useRef({ visible: 0, contenido: 0, desplazado: 0 });
  const [hayMas, setHayMas] = useState(false);
  const medir = (nuevas: Partial<typeof medidas.current>) => {
    medidas.current = { ...medidas.current, ...nuevas };
    const { visible, contenido, desplazado } = medidas.current;
    setHayMas(contenido - visible - desplazado > TOLERANCIA);
  };

  return (
    <View style={estiloContenedor}>
      <ScrollView
        {...propiedades}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => medir({ desplazado: nativeEvent.contentOffset.y })}
        onLayout={({ nativeEvent }) => medir({ visible: nativeEvent.layout.height })}
        onContentSizeChange={(_ancho, contenido) => medir({ contenido })}
      >
        {children}
      </ScrollView>
      {hayMas ? (
        <View pointerEvents="none" style={estilos.desvanecido} testID={testIDDesvanecido}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="desvanecido-inferior" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
                <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#desvanecido-inferior)" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  desvanecido: { bottom: 0, height: ALTO_DESVANECIDO, left: 0, position: 'absolute', right: 0 },
});
