import { StyleSheet, View } from 'react-native';

import { useTema } from '@/tema';

// Medidas de la ilustración del poste de barbero (App 2.0, 71:665): círculo de fondo, el poste con
// sus rayas a 30° y las dos tapas.
export const LADO_POSTE_BARBERO = 200;
const CIRCULO = { lado: 168, margen: 16 } as const;
const POSTE = { ancho: 36, alto: 120, borde: 3, izquierda: 82, arriba: 40 } as const;
const TAPA = { ancho: 48, alto: 12, izquierda: 76, arriba: [30, 156] } as const;
const RAYA = { ancho: 80, alto: 9, izquierda: -26, arriba: -64, paso: 24, giro: '-30deg' } as const;
const RAYAS = [0, 1, 2, 3, 4, 5, 6, 7];

// Ilustración del estado vacío de Mis citas ("Aún no tienes citas"). Es decorativa: el lector de
// pantalla la salta. Estática, así que no depende de "reducir movimiento".
export function PosteBarbero() {
  const { colores } = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.ilustracion}
      testID="poste-barbero"
    >
      <View
        style={[
          estilos.circulo,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      />
      <View
        style={[
          estilos.poste,
          { backgroundColor: colores.colorFondo, borderColor: colores.colorTinta },
        ]}
      >
        {RAYAS.map((indice) => (
          <View
            key={indice}
            style={[
              estilos.raya,
              { backgroundColor: colores.colorPrimario, top: RAYA.arriba + RAYA.paso * indice },
            ]}
          />
        ))}
      </View>
      {TAPA.arriba.map((arriba) => (
        <View
          key={arriba}
          style={[estilos.tapa, { backgroundColor: colores.colorTinta, top: arriba }]}
        />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  ilustracion: { height: LADO_POSTE_BARBERO, width: LADO_POSTE_BARBERO },
  circulo: {
    borderRadius: CIRCULO.lado / 2,
    borderWidth: 1,
    height: CIRCULO.lado,
    left: CIRCULO.margen,
    position: 'absolute',
    top: CIRCULO.margen,
    width: CIRCULO.lado,
  },
  poste: {
    borderRadius: POSTE.ancho / 2,
    borderWidth: POSTE.borde,
    height: POSTE.alto,
    left: POSTE.izquierda,
    overflow: 'hidden',
    position: 'absolute',
    top: POSTE.arriba,
    width: POSTE.ancho,
  },
  raya: {
    height: RAYA.alto,
    left: RAYA.izquierda,
    position: 'absolute',
    transform: [{ rotate: RAYA.giro }],
    width: RAYA.ancho,
  },
  tapa: {
    borderRadius: TAPA.alto / 2,
    height: TAPA.alto,
    left: TAPA.izquierda,
    position: 'absolute',
    width: TAPA.ancho,
  },
});
