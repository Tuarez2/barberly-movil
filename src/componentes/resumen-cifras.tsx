import { type ReactNode, useEffect } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

export type TonoCifra = 'tinta' | 'exito' | 'acento';

export interface Cifra {
  clave: string;
  valor: string;
  texto: string;
  tono?: TonoCifra;
}

interface PropiedadesResumenCifras {
  cifras: readonly Cifra[];
  testID?: string;
  animar?: boolean;
  pie?: ReactNode;
}

// Resumen del día o de la semana del barbero (App 2.0, 60:157 y 77:1124): tres cifras en tarjetas
// iguales; cada una se lee como "8 citas".
const CifraNativa = Animated.createAnimatedComponent(TextInput);

function CifraAscendente({ valor, color }: { valor: string; color: string }) {
  const progreso = useSharedValue(0);
  const dinero = valor.startsWith('$');
  const destino = dinero ? Math.round(Number(valor.slice(1)) * 100) : Number(valor);

  useEffect(() => {
    progreso.set(withTiming(1, { duration: movimiento.duracionCifras }));
  }, [progreso]);

  const propiedades = useAnimatedProps<TextInputProps & { text: string }>(() => {
    const numero = Math.round(progreso.get() * destino);
    return { text: dinero ? `$${(numero / 100).toFixed(2)}` : String(numero) };
  });

  return (
    <CifraNativa
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      editable={false}
      defaultValue={dinero ? '$0.00' : '0'}
      underlineColorAndroid="transparent"
      animatedProps={propiedades}
      style={[tipografia.cifraAgenda, estilos.cifraEditable, { color }]}
      testID="cifra-ascendente"
    />
  );
}

export function ResumenCifras({ cifras, testID, animar = false, pie }: PropiedadesResumenCifras) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const color: Record<TonoCifra, string> = {
    tinta: colores.colorTinta,
    exito: colores.colorExito,
    acento: colores.colorAcentoTexto,
  };

  return (
    <View style={estilos.bloque} testID={testID}>
      <View style={estilos.fila}>
        {cifras.map((cifra) => (
          <View
            key={cifra.clave}
            accessible
            accessibilityLabel={textos.agenda.etiquetaResumen(cifra.valor, cifra.texto)}
            style={[
              estilos.tarjeta,
              animar && cifra.valor.startsWith('$') && estilos.tarjetaImporte,
              { backgroundColor: colores.colorSuperficie },
            ]}
            testID={testID ? `${testID}-${cifra.clave}` : undefined}
          >
            {animar && !reducir ? (
              <CifraAscendente valor={cifra.valor} color={color[cifra.tono ?? 'tinta']} />
            ) : (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  animar ? tipografia.cifraAgenda : estilos.valor,
                  { color: color[cifra.tono ?? 'tinta'] },
                ]}
              >
                {cifra.valor}
              </Text>
            )}
            <Text
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            >
              {cifra.texto}
            </Text>
          </View>
        ))}
      </View>
      {pie}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio2 },
  cifraEditable: { padding: 0, includeFontPadding: false },
  fila: { flexDirection: 'row', gap: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    flex: 1,
    paddingLeft: espacios.espacioOpcion,
    paddingRight: espacios.espacio2,
    paddingVertical: espacios.espacioCompacto,
  },
  tarjetaImporte: { flex: 1.55 },
  valor: { ...tipografia.titulo, fontVariant: ['tabular-nums'], letterSpacing: -0.24 },
});
