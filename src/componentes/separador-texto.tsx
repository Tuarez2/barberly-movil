// Separador con texto entre dos formas de acceso («o», «o con tu correo»). Decorativo: el lector de
// pantalla lo omite (D-116).
import { StyleSheet, Text, View } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';

export function SeparadorTexto({ texto, testID }: { texto: string; testID?: string }) {
  const { colores } = useTema();
  return (
    <View accessibilityElementsHidden style={estilos.separador} testID={testID}>
      <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
      <Text
        style={[tipografia.textoChicoMedio, estilos.texto, { color: colores.colorTextoSecundario }]}
      >
        {texto}
      </Text>
      <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
    </View>
  );
}

const estilos = StyleSheet.create({
  separador: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio1,
  },
  texto: { paddingHorizontal: espacios.espacio1 },
  linea: { flex: 1, height: 1 },
});
