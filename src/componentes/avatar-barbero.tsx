// Foto redonda de un barbero; sin foto (o si no carga), su inicial.
import { StyleSheet, Text, View } from 'react-native';

import { tipografia, useTema } from '@/tema';

import { FotoTarjeta } from './foto-tarjeta';

export const TAMANO_AVATAR_BARBERO = 48;

export function AvatarBarbero({
  nombre,
  urlFoto,
  testID,
}: {
  nombre: string;
  urlFoto: string | null;
  testID?: string;
}) {
  const { colores } = useTema();
  return (
    <FotoTarjeta
      urls={[urlFoto]}
      estilo={estilos.circulo}
      testID={testID}
      respaldo={
        <View style={[estilos.circulo, estilos.centro, { backgroundColor: colores.colorFondo }]}>
          <Text style={[tipografia.inicial, { color: colores.colorTinta }]}>
            {nombre.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      }
    />
  );
}

const estilos = StyleSheet.create({
  circulo: {
    aspectRatio: 1,
    borderRadius: TAMANO_AVATAR_BARBERO / 2,
    height: TAMANO_AVATAR_BARBERO,
    width: TAMANO_AVATAR_BARBERO,
  },
  centro: { alignItems: 'center', justifyContent: 'center' },
});
