// Franja horizontal de un día (D-113, T10.136): barra decorativa con tramos tipados sobre un eje
// de minutos [inicio, fin]. Se oculta al lector de pantalla porque la fila que la contiene lleva
// la descripción accesible.
import { StyleSheet, View } from 'react-native';

import { posicionarTramos, type TipoTramoFranja, type TramoFranja } from '@/agenda/franja-dia';
import { conAlfa, useTema } from '@/tema';

export type AltoFranjaDia = 8 | 10 | 16;

interface PropiedadesFranjaDia {
  tramos: readonly TramoFranja[];
  inicio: number;
  fin: number;
  alto?: AltoFranjaDia;
  // Minutos desde medianoche para dibujar la marca vertical «ahora» (solo hoy).
  ahora?: number | null;
  testID?: string;
}

const ANCHO_AHORA = 2;
const EXCESO_AHORA = 4;

export function FranjaDia({
  tramos,
  inicio,
  fin,
  alto = 10,
  ahora = null,
  testID,
}: PropiedadesFranjaDia) {
  const { colores, modo } = useTema();
  const posicionados = posicionarTramos(tramos, { inicio, fin });

  const colorPorTipo: Record<TipoTramoFranja, string> = {
    cita: colores.colorAcentoTexto,
    bloqueoNuevo: colores.colorPrimario,
    horario: colores.colorTinta,
    noDisponible: conAlfa(colores.colorTextoSecundario, modo === 'oscuro' ? 0.4 : 0.33),
    citaPasada: conAlfa(colores.colorTextoSecundario, modo === 'oscuro' ? 0.7 : 0.53),
  };

  const total = fin - inicio;
  const mostrarAhora = ahora !== null && total > 0 && ahora >= inicio && ahora <= fin;
  const izquierdaAhora = mostrarAhora
    ? Math.max(0, Math.min(((ahora - inicio) / total) * 100, 100))
    : 0;

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[estilos.envoltura, { height: alto }]}
      testID={testID}
    >
      <View
        style={[
          estilos.pista,
          {
            backgroundColor: colores.colorFondo,
            borderColor: colores.colorBorde,
            borderRadius: alto / 2,
            height: alto,
          },
        ]}
      >
        {posicionados.map((tramo, indice) => (
          <View
            key={`${tramo.tipo}-${tramo.inicio}-${tramo.fin}-${indice}`}
            style={[
              estilos.tramo,
              {
                backgroundColor: colorPorTipo[tramo.tipo],
                left: `${tramo.izquierdaPct}%`,
                width: `${tramo.anchoPct}%`,
              },
            ]}
            testID={testID ? `${testID}-tramo-${tramo.tipo}-${indice}` : undefined}
          />
        ))}
      </View>
      {mostrarAhora ? (
        <View
          style={[
            estilos.ahora,
            {
              backgroundColor: colores.colorPrimario,
              height: alto + EXCESO_AHORA,
              left: `${izquierdaAhora}%`,
              top: -EXCESO_AHORA / 2,
            },
          ]}
          testID={testID ? `${testID}-ahora` : undefined}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envoltura: { position: 'relative', width: '100%' },
  pista: { borderWidth: 1, overflow: 'hidden', position: 'relative', width: '100%' },
  tramo: { bottom: 0, position: 'absolute', top: 0 },
  ahora: {
    borderRadius: ANCHO_AHORA / 2,
    marginLeft: -ANCHO_AHORA / 2,
    position: 'absolute',
    width: ANCHO_AHORA,
  },
});
