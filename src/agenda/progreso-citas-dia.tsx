import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

const RADIO = 13;
const TAMANO = 32;
const CENTRO = TAMANO / 2;
const PERIMETRO = 2 * Math.PI * RADIO;

export function ProgresoCitasDia({ hechas, total }: { hechas: number; total: number }) {
  const { colores } = useTema();
  const etiqueta = textos.agenda.premium.progreso(hechas, total);
  const fraccion = total > 0 ? Math.min(1, hechas / total) : 0;

  return (
    <View accessible accessibilityLabel={etiqueta} style={estilos.fila} testID="progreso-citas-dia">
      <Svg width={TAMANO} height={TAMANO} accessible={false}>
        <Circle
          cx={CENTRO}
          cy={CENTRO}
          r={RADIO}
          stroke={colores.colorBorde}
          strokeWidth={2}
          fill="none"
        />
        {fraccion > 0 ? (
          <Circle
            cx={CENTRO}
            cy={CENTRO}
            r={RADIO}
            stroke={colores.colorTinta}
            strokeWidth={2}
            fill="none"
            strokeLinecap="round"
            rotation={-90}
            originX={CENTRO}
            originY={CENTRO}
            strokeDasharray={[PERIMETRO, PERIMETRO]}
            strokeDashoffset={PERIMETRO * (1 - fraccion)}
          />
        ) : null}
      </Svg>
      <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
        {etiqueta}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacios.espacio2 },
});
