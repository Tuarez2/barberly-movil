import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { espacios } from '@/tema';

// D-143: DM Sans no trae cifras de ancho fijo (`tnum`; el «1» mide la mitad que el «0»), así que un
// contador cambia de ancho cada segundo y puede saltar de línea. Cada cifra va centrada en una celda
// del ancho de la más ancha.
const ANCHO_CIFRA_EM = 0.71; // El «0» de DM Sans mide 0,704 em en su peso más ancho (700).
const LARGO_MINIMO = '00:00'.length;
const MARCA = '\u0000';

export function TextoConReloj({
  frase,
  reloj,
  estilo,
  icono,
  contenedor,
  testID,
}: {
  // La frase completa, con el reloj dentro: «Te quedan 58:23 para pagar».
  frase: (reloj: string) => string;
  // `m:ss`, `mm:ss` o `h:mm:ss`.
  reloj: string;
  estilo: StyleProp<TextStyle>;
  icono?: ReactNode;
  contenedor?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const tamano = StyleSheet.flatten(estilo)?.fontSize ?? 14;
  const celda = {
    width: Math.ceil(tamano * ANCHO_CIFRA_EM * fontScale),
    textAlign: 'center' as const,
  };
  // La cuenta baja: se conserva el sitio del largo mayor (de 10:00 a 9:59 no se mueve nada).
  const [largo, setLargo] = useState(() => Math.max(LARGO_MINIMO, reloj.length));
  if (reloj.length > largo) setLargo(reloj.length);
  const huecos = largo - reloj.length;
  const [antes = '', despues = ''] = frase(MARCA)
    .split(MARCA)
    .map((parte) => parte.trim());

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={frase(reloj)}
      style={[estilos.frase, contenedor]}
      testID={testID}
    >
      {icono || antes ? (
        <View style={estilos.inicio}>
          {icono}
          {antes ? <Text style={[estilo, estilos.texto]}>{antes}</Text> : null}
        </View>
      ) : null}
      <View style={estilos.reloj}>
        {Array.from({ length: largo }, (_, i) => {
          // Contando desde la derecha, los dos puntos van en los lugares 2 y 5.
          const punto = (largo - 1 - i) % 3 === 2;
          const vacio = i < huecos;
          return (
            <Text
              key={largo - i}
              numberOfLines={1}
              ellipsizeMode="clip"
              style={[estilo, punto ? null : celda, vacio ? estilos.vacio : null]}
              testID={punto ? 'reloj-puntos' : 'reloj-cifra'}
            >
              {vacio ? (punto ? ':' : '0') : reloj[i - huecos]}
            </Text>
          );
        })}
      </View>
      {despues ? <Text style={[estilo, estilos.texto]}>{despues}</Text> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Todo lo que no es el reloj es fijo y el reloj mide siempre igual: si parte en dos líneas, parte
  // siempre por el mismo sitio.
  frase: {
    alignItems: 'center',
    columnGap: espacios.espacio1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  inicio: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: espacios.espacioIcono },
  reloj: { flexDirection: 'row' },
  texto: { flexShrink: 1 },
  vacio: { opacity: 0 },
});
