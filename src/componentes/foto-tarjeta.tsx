import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import { movimiento, radios, useTema } from '@/tema';

export function FotoTarjeta({
  urls,
  estilo,
  respaldo,
  testID,
}: {
  urls: readonly (string | null | undefined)[];
  estilo?: StyleProp<ViewStyle>;
  respaldo?: ReactNode;
  testID?: string;
}) {
  const reducir = useReducedMotion();
  const { colores } = useTema();
  const [fallidas, setFallidas] = useState<string[]>([]);
  const url = urls.find((candidata) => candidata && !fallidas.includes(candidata));
  if (!url) return respaldo ?? null;
  return (
    <View style={[estilos.marco, { backgroundColor: colores.colorFondo }, estilo]}>
      <Image
        accessible={false}
        source={{ uri: urlArchivo(url) }}
        cachePolicy="disk"
        contentFit="cover"
        transition={reducir ? 0 : movimiento.duracionBase}
        onError={() => setFallidas((actuales) => [...actuales, url])}
        style={StyleSheet.absoluteFill}
        testID={testID}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  marco: { aspectRatio: 2, borderRadius: radios.radioTarjeta, overflow: 'hidden' },
});
