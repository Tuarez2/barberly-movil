// Avatar circular del usuario (75:745, 75:831; E4B.E, D-56).
// Cuando existe foto privada (URL temporal de 10 min) usa expo-image con cachePolicy="memory"
// (nunca en disco). Sin foto muestra las iniciales del nombre en Fraunces, neutras (D-138).
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import { textos } from '@/textos';
import { fuentes, movimiento, useTema } from '@/tema';

interface PropiedadesAvatarPerfil {
  nombre: string;
  urlFoto: string | null;
  tamano?: number;
  decorativo?: boolean;
  testID?: string;
}

export function inicialesDeNombre(nombre: string): string {
  const [primera, segunda] = nombre.trim().split(/\s+/).filter(Boolean);
  if (!primera) return 'B';
  if (!segunda) return primera.slice(0, 2).toUpperCase();
  return `${primera.charAt(0)}${segunda.charAt(0)}`.toUpperCase();
}

export function AvatarPerfil({
  nombre,
  urlFoto,
  tamano = 64,
  decorativo = false,
  testID = 'avatar-perfil',
}: PropiedadesAvatarPerfil) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const radio = tamano / 2;

  if (urlFoto) {
    return (
      <Image
        accessibilityLabel={decorativo ? undefined : textos.perfil.etiquetaAvatar(nombre)}
        source={{ uri: urlArchivo(urlFoto) }}
        contentFit="cover"
        cachePolicy="memory"
        transition={reducir ? 0 : movimiento.duracionBase}
        style={[
          estilos.base,
          {
            backgroundColor: colores.colorSuperficie,
            borderRadius: radio,
            height: tamano,
            width: tamano,
          },
        ]}
        testID={`${testID}-imagen`}
      />
    );
  }

  return (
    <View
      accessible={!decorativo}
      accessibilityLabel={decorativo ? undefined : textos.perfil.etiquetaAvatar(nombre)}
      accessibilityRole={decorativo ? undefined : 'image'}
      style={[
        estilos.base,
        estilos.iniciales,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: colores.colorBorde,
          borderRadius: radio,
          height: tamano,
          width: tamano,
        },
      ]}
      testID={`${testID}-iniciales`}
    >
      <Text
        accessible={false}
        accessibilityElementsHidden={!decorativo}
        importantForAccessibility={decorativo ? undefined : 'no-hide-descendants'}
        maxFontSizeMultiplier={1.4}
        style={[
          estilos.textoIniciales,
          {
            color: colores.colorTinta,
            fontSize: Math.round(tamano * 0.36),
          },
        ]}
      >
        {inicialesDeNombre(nombre)}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { overflow: 'hidden' },
  iniciales: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  textoIniciales: { fontFamily: fuentes.fraunces600 },
});
