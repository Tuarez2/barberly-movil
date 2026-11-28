// Detalle de barbería (nodo 10:240, BUS-05). Provisional: la pantalla llega en T2.13.
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boton } from '@/componentes/boton';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

export default function DetalleBarberia() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();

  return (
    <View
      style={[
        estilos.contenedor,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio3 },
      ]}
    >
      <View style={estilos.volver}>
        <Boton etiqueta={textos.volver} tipo="texto" alPresionar={() => router.back()} />
      </View>
      <View style={estilos.centro}>
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {textos.detalleBarberia.pronto}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { flex: 1, paddingHorizontal: espacios.espacio4 },
  volver: { alignItems: 'flex-start', marginLeft: -espacios.espacio3 },
  centro: { alignItems: 'center', flex: 1, justifyContent: 'center' },
});
