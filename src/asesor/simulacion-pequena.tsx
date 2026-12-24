// La simulación en pequeño de «Dónde hacértelo» (D-135). Es una imagen en memoria (data URI), nunca
// una URL del almacén, y se dibuja sin caché de disco (RN-27, RN-IA-B).
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.asesor;
const ANCHO = 88;

export function SimulacionPequena({ uri }: { uri: string }) {
  const { colores } = useTema();

  return (
    <View
      accessible
      accessibilityLabel={`${t.asiTeQuedaria}. ${t.imagenSimulada}`}
      style={estilos.marco}
      testID="simulacion-donde-hacertelo"
    >
      <Image
        source={{ uri }}
        cachePolicy="none"
        contentFit="cover"
        style={[estilos.imagen, { borderColor: colores.colorBorde }]}
        testID="imagen-simulacion"
      />
      <Text style={[tipografia.ayudaFuerte, estilos.centrado, { color: colores.colorTinta }]}>
        {t.asiTeQuedaria}
      </Text>
      <Text style={[tipografia.ayuda, estilos.centrado, { color: colores.colorTextoSecundario }]}>
        {t.imagenSimulada}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  marco: { alignItems: 'center', gap: espacios.espacio1, width: ANCHO },
  imagen: { aspectRatio: 3 / 4, borderRadius: radios.radioHora, borderWidth: 1, width: ANCHO },
  centrado: { textAlign: 'center' },
});
