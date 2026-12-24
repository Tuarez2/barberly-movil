import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { espacios, radios, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Presionable, TonoPresion, usePresion } from './presion';

type RellenoTarjeta = 'normal' | 'compacto' | 'ninguno';

interface PropiedadesTarjeta {
  children: ReactNode;
  relleno?: RellenoTarjeta;
  alPresionar?: () => void;
  etiquetaAccesible?: string;
  pistaAccesible?: string;
  estilo?: StyleProp<ViewStyle>;
  testID?: string;
}

const RELLENOS: Record<RellenoTarjeta, number> = {
  normal: espacios.espacio4,
  compacto: espacios.espacio3,
  ninguno: 0,
};

// Tarjeta base (docs/identidad-visual.md §4): superficie sobre fondo con borde de 1 px y sin sombra.
export function Tarjeta({
  children,
  relleno = 'normal',
  alPresionar,
  etiquetaAccesible,
  pistaAccesible,
  estilo,
  testID,
}: PropiedadesTarjeta) {
  const { colores } = useTema();
  const presion = usePresion();
  const base: ViewStyle = {
    backgroundColor: colores.colorSuperficie,
    borderColor: colores.colorBorde,
    padding: RELLENOS[relleno],
  };

  if (alPresionar) {
    return (
      <Presionable
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesible}
        accessibilityHint={pistaAccesible}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        onPressIn={presion.alEntrar}
        onPressOut={presion.alSalir}
        estilo={[estilos.tarjeta, base, estilo]}
        estiloPresion={presion.estilo}
        testID={testID}
      >
        {children}
        <TonoPresion presion={presion} radio={radios.radioTarjeta} />
      </Presionable>
    );
  }

  return (
    <View style={[estilos.tarjeta, base, estilo]} testID={testID}>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
