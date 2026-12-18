import { StyleSheet, Text, View } from 'react-native';

import { CifraAscendente, useCifraAnimada } from '@/componentes/resumen-cifras';
import { Tarjeta } from '@/componentes/tarjeta';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import type { ResumenDia } from './agenda';
import { ProgresoCitasDia } from './progreso-citas-dia';

const t = textos.agenda;

export function ResumenDiaBarbero({
  resumen,
  ingresos,
  animar,
}: {
  resumen: ResumenDia;
  ingresos: string;
  animar: boolean;
}) {
  const { colores } = useTema();
  const porAtender = useCifraAnimada(resumen.porAtender, animar);
  const importe = t.semana.ingresosValor(ingresos);
  const secundario = { color: colores.colorTextoSecundario };

  return (
    <Tarjeta estilo={estilos.tarjeta} testID="resumen-dia">
      <ProgresoCitasDia hechas={resumen.hechas} total={resumen.citas} animar={animar} />
      <View style={estilos.datos}>
        <View accessible accessibilityLabel={t.etiquetaResumen(importe, t.semana.ingresosEtiqueta)}>
          <CifraAscendente valor={importe} color={colores.colorTinta} animar={animar} />
          <Text style={[tipografia.ayuda, secundario]}>{t.semana.ingresosEtiqueta}</Text>
        </View>
        <Text
          accessibilityLabel={t.resumen.citasPorAtender(resumen.porAtender)}
          style={[tipografia.textoChicoFuerte, secundario]}
        >
          {t.resumen.citasPorAtender(porAtender)}
        </Text>
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { flexDirection: 'row', alignItems: 'center', gap: espacios.espacio4 },
  datos: { flex: 1, gap: espacios.espacio2 },
});
