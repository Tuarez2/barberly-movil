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
  ausentes,
  ocupacion,
  testID = 'resumen-dia',
}: {
  resumen: ResumenDia;
  ingresos: string;
  animar: boolean;
  // En el cierre del día (D-104) y semanas pasadas (D-113) la línea cuenta ausentes en vez de por atender.
  ausentes?: number;
  // En Semana (D-113) se añade la línea de ocupación; omitido en Hoy y Cierre del día.
  ocupacion?: number | null;
  testID?: string;
}) {
  const { colores } = useTema();
  const porAtender = useCifraAnimada(resumen.porAtender, animar);
  const ausentesVisibles = useCifraAnimada(ausentes ?? 0, animar);
  const mostrarOcupacion = typeof ocupacion === 'number';
  const porcentajeObjetivo = Math.round((ocupacion ?? 0) * 100);
  const ocupacionVisible = useCifraAnimada(porcentajeObjetivo, mostrarOcupacion && animar);
  const importe = t.semana.ingresosValor(ingresos);
  const secundario = { color: colores.colorTextoSecundario };

  return (
    <Tarjeta estilo={estilos.tarjeta} testID={testID}>
      <ProgresoCitasDia hechas={resumen.hechas} total={resumen.citas} animar={animar} />
      <View style={estilos.datos}>
        <View accessible accessibilityLabel={t.etiquetaResumen(importe, t.semana.ingresosEtiqueta)}>
          <CifraAscendente valor={importe} color={colores.colorTinta} animar={animar} />
          <Text style={[tipografia.ayuda, secundario]}>{t.semana.ingresosEtiqueta}</Text>
        </View>
        {ausentes === undefined ? (
          <Text
            accessibilityLabel={t.resumen.citasPorAtender(resumen.porAtender)}
            style={[tipografia.textoChicoFuerte, secundario]}
          >
            {t.resumen.citasPorAtender(porAtender)}
          </Text>
        ) : (
          <Text
            accessibilityLabel={t.cierre.ausentes(ausentes)}
            style={[tipografia.textoChicoFuerte, secundario]}
            testID="cierre-ausentes"
          >
            {t.cierre.ausentes(ausentesVisibles)}
          </Text>
        )}
        {mostrarOcupacion ? (
          <Text
            accessibilityLabel={t.semana.ocupacionResumen(ocupacion)}
            style={[tipografia.textoChico, secundario]}
            testID="resumen-ocupacion"
          >
            {t.semana.ocupacionResumen(ocupacionVisible / 100)}
          </Text>
        ) : null}
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { flexDirection: 'row', alignItems: 'center', gap: espacios.espacio4 },
  datos: { flex: 1, gap: espacios.espacio2 },
});
