// Resumen de la pestaña Reseñas (D-125): siempre el de toda la barbería, con la distribución por
// estrellas cuando hay reseñas suficientes para que se lea.
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { DistribucionResenas } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { Tarjeta } from '@/componentes/tarjeta';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

// Con menos reseñas que esto las barras no dicen nada: solo el promedio y el total.
export const MINIMO_RESENAS_DISTRIBUCION = 3;
// Con letra más grande que esto las barras bajan debajo del promedio.
const ESCALA_BARRAS_DEBAJO = 1.3;
const ALTO_BARRA = 6;
const ANCHO_NUMERO = 12;
const ESTRELLAS_DE_MAYOR_A_MENOR = [5, 4, 3, 2, 1] as const;

interface PropiedadesResumenResenas {
  promedio: string;
  total: number;
  distribucion: DistribucionResenas | undefined;
  // Donde vuelve el foco del lector de pantalla tras eliminar una reseña.
  refPromedio?: Ref<ComponentRef<typeof Text>>;
}

export function ResumenResenas({
  promedio,
  total,
  distribucion,
  refPromedio,
}: PropiedadesResumenResenas) {
  const { colores } = useTema();
  const { fontScale } = useWindowDimensions();
  const t = textos.detalleBarberia;
  const nota = textos.resenasDetalle;
  const conBarras = total >= MINIMO_RESENAS_DISTRIBUCION && distribucion !== undefined;
  const barrasDebajo = fontScale > ESCALA_BARRAS_DEBAJO;

  return (
    <View style={estilos.contenedor}>
      <Tarjeta relleno="ninguno" testID="resumen-resenas">
        <View style={[estilos.contenido, barrasDebajo && estilos.contenidoApilado]}>
          <View style={estilos.promedio}>
            <Icono
              nombre="estrella"
              color={colores.colorAcentoTexto}
              relleno={colores.colorAcentoTexto}
              tamano={18}
            />
            <Text
              ref={refPromedio}
              style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTinta }]}
              testID="promedio-resenas"
            >
              {t.resumenResenas(promedio, total)}
            </Text>
          </View>
          {conBarras ? (
            <View style={estilos.distribucion} testID="distribucion-resenas">
              {ESTRELLAS_DE_MAYOR_A_MENOR.map((estrellas) => {
                const cantidad = distribucion[String(estrellas) as keyof DistribucionResenas];
                const proporcion = total > 0 ? Math.min(1, cantidad / total) : 0;
                return (
                  <View
                    accessible
                    accessibilityLabel={nota.filaDistribucion(estrellas, cantidad)}
                    key={estrellas}
                    style={estilos.filaDistribucion}
                    testID={`distribucion-resenas-${estrellas}`}
                  >
                    <Text
                      style={[
                        tipografia.ayudaFuerte,
                        estilos.cifra,
                        estilos.numero,
                        { color: colores.colorTextoSecundario },
                      ]}
                    >
                      {estrellas}
                    </Text>
                    <View
                      style={[estilos.pista, { backgroundColor: colores.colorBorde }]}
                      testID={`pista-resenas-${estrellas}`}
                    >
                      <View
                        style={[
                          estilos.relleno,
                          {
                            backgroundColor: colores.colorAcentoTexto,
                            width: `${Math.round(proporcion * 100)}%`,
                          },
                        ]}
                        testID={`barra-resenas-${estrellas}`}
                      />
                    </View>
                    <Text
                      style={[
                        tipografia.ayudaFuerte,
                        estilos.cifra,
                        estilos.cantidad,
                        { color: colores.colorTextoSecundario },
                      ]}
                    >
                      {cantidad}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </Tarjeta>
      <View style={estilos.verificadas} testID="resenas-verificadas">
        <Icono nombre="check" color={colores.colorTextoSecundario} tamano={16} />
        <Text
          style={[
            tipografia.textoChico,
            estilos.textoVerificadas,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {nota.verificadas}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacio2 },
  contenido: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio4,
    justifyContent: 'space-between',
    padding: espacios.espacio4,
  },
  contenidoApilado: { alignItems: 'stretch', flexDirection: 'column' },
  promedio: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: espacios.espacio2 },
  distribucion: {
    flexGrow: 1,
    flexShrink: 1,
    gap: espacios.espacio1,
    maxWidth: 220,
    minWidth: 140,
  },
  filaDistribucion: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  numero: { textAlign: 'right', width: ANCHO_NUMERO },
  cantidad: { minWidth: 20, textAlign: 'right' },
  pista: { borderRadius: radios.radioTotal, flex: 1, height: ALTO_BARRA, overflow: 'hidden' },
  relleno: { borderRadius: radios.radioTotal, height: ALTO_BARRA },
  verificadas: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  textoVerificadas: { flexShrink: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
