import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { BarberoBarberia } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

interface PropiedadesFilaBarbero {
  barbero: BarberoBarberia;
  // Nombres de los servicios que ofrece, ya resueltos desde el catálogo.
  servicios: string[];
}

const TAMANO_FOTO = 44;

// Barbero de la barbería (Figma 10:228, BUS-07): foto opcional o su inicial, nombre y servicios.
export function FilaBarbero({ barbero, servicios }: PropiedadesFilaBarbero) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const lista = servicios.join(' · ');

  return (
    <View
      accessible
      accessibilityLabel={textos.detalleBarberia.etiquetaBarbero(barbero.nombreVisible, lista)}
      testID={`fila-barbero-${barbero.id}`}
      style={estilos.fila}
    >
      {barbero.urlFoto ? (
        <Image
          accessible={false}
          source={{ uri: barbero.urlFoto }}
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          style={[estilos.foto, { backgroundColor: colores.colorFondo }]}
          testID="foto-barbero"
        />
      ) : (
        <View
          testID="inicial-barbero"
          style={[estilos.foto, estilos.inicial, { borderColor: colores.colorBorde }]}
        >
          <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
            {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={estilos.datos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {barbero.nombreVisible}
        </Text>
        {lista ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {lista}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  foto: { borderRadius: radios.radioTotal, height: TAMANO_FOTO, width: TAMANO_FOTO },
  inicial: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  datos: { flex: 1, gap: espacios.espacio1 },
});
