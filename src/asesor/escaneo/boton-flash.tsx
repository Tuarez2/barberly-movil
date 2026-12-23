// Botón del flash sobre la vista previa (D-76, D-127): solo el ícono (tachado, rayo, o rayo con «A» en
// automático); la etiqueta accesible dice el estado.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icono } from '@/componentes/icono';
import { conAlfa, espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

const t = textos.asesor;

// Objetivo táctil mínimo (expo-pantallas: ≥ 44 pt).
const TAMANO = 44;
const ALFA_FONDO = 0.55;

export type ModoFlash = 'off' | 'on' | 'auto';

interface Props {
  modo: ModoFlash;
  pista: string;
  alPresionar: () => void;
}

export function BotonFlash({ modo, pista, alPresionar }: Props) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.flashEtiqueta(t.flash[modo])}
      accessibilityHint={pista}
      onPress={alPresionar}
      style={[estilos.boton, { backgroundColor: conAlfa(colores.colorFondo, ALFA_FONDO) }]}
      testID="boton-flash"
    >
      <View style={estilos.icono} testID={`flash-icono-${modo}`}>
        <Icono
          nombre={modo === 'off' ? 'flashApagado' : 'flash'}
          color={colores.colorTinta}
          tamano={20}
        />
        {modo === 'auto' ? (
          <Text
            maxFontSizeMultiplier={1}
            style={[tipografia.ayudaFuerte, estilos.letra, { color: colores.colorTinta }]}
            testID="flash-auto"
          >
            {t.flashLetraAuto}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    alignItems: 'center',
    borderRadius: TAMANO / 2,
    height: TAMANO,
    justifyContent: 'center',
    position: 'absolute',
    right: espacios.espacio3,
    top: espacios.espacio3,
    width: TAMANO,
  },
  icono: { alignItems: 'flex-end', flexDirection: 'row' },
  letra: { marginLeft: -espacios.espacio1 },
});
