import { StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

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
}

// Resumen del día o de la semana del barbero (App 2.0, 60:157 y 77:1124): tres cifras en tarjetas
// iguales; cada una se lee como "8 citas".
export function ResumenCifras({ cifras, testID }: PropiedadesResumenCifras) {
  const { colores } = useTema();
  const color: Record<TonoCifra, string> = {
    tinta: colores.colorTinta,
    exito: colores.colorExito,
    acento: colores.colorAcentoTexto,
  };

  return (
    <View style={estilos.fila} testID={testID}>
      {cifras.map((cifra) => (
        <View
          key={cifra.clave}
          accessible
          accessibilityLabel={textos.agenda.etiquetaResumen(cifra.valor, cifra.texto)}
          style={[estilos.tarjeta, { backgroundColor: colores.colorSuperficie }]}
          testID={testID ? `${testID}-${cifra.clave}` : undefined}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[estilos.valor, { color: color[cifra.tono ?? 'tinta'] }]}
          >
            {cifra.valor}
          </Text>
          <Text
            numberOfLines={1}
            style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          >
            {cifra.texto}
          </Text>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    flex: 1,
    paddingLeft: espacios.espacioOpcion,
    paddingRight: espacios.espacio2,
    paddingVertical: espacios.espacioCompacto,
  },
  valor: { ...tipografia.titulo, fontVariant: ['tabular-nums'], letterSpacing: -0.24 },
});
