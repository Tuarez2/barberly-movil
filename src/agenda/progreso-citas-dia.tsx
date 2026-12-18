import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useCifraAnimada } from '@/componentes/resumen-cifras';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

const TAMANO = 104;
const CENTRO = TAMANO / 2;
const RADIO = 47;
const GROSOR = 4;
const PERIMETRO = 2 * Math.PI * RADIO;

export function ProgresoCitasDia({
  hechas,
  total,
  animar,
}: {
  hechas: number;
  total: number;
  animar: boolean;
}) {
  const { colores } = useTema();
  const t = textos.agenda.premium;
  const visibles = useCifraAnimada(hechas, animar);
  const fraccion = total > 0 ? Math.min(1, visibles / total) : 0;

  return (
    <View
      accessible
      accessibilityLabel={t.progreso(hechas, total)}
      style={estilos.anillo}
      testID="progreso-citas-dia"
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={TAMANO} height={TAMANO} accessible={false}>
          <Circle
            cx={CENTRO}
            cy={CENTRO}
            r={RADIO}
            stroke={colores.colorBorde}
            strokeWidth={GROSOR}
            fill="none"
          />
          {fraccion > 0 ? (
            <Circle
              cx={CENTRO}
              cy={CENTRO}
              r={RADIO}
              stroke={colores.colorAcentoTexto}
              strokeWidth={GROSOR}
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
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[tipografia.cifraAgenda, estilos.cifra, { color: colores.colorTinta }]}
      >
        {t.fraccionCitas(visibles, total)}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  cifra: { textAlign: 'center' },
  anillo: {
    width: TAMANO,
    height: TAMANO,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio3,
  },
});
