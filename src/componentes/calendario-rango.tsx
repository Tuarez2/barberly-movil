// Selector mensual de rango de fechas sin librerías (D-113, T10.138):
// lunes a domingo, celdas ≥ 44×44 px, sin semanas pasadas, días pasados de la semana actual
// deshabilitados, vecinos del mes siguiente tocables, punto latón en días con citas, extremos con
// `coloresDeSeleccion` y banda intermedia suave (0,14 tinta en oscuro; 0,08 primario en claro).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { rangoMesCalendario, semanasCalendarioMes } from '@/agenda/bloqueos';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { coloresDeSeleccion, conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

export interface PropiedadesCalendarioRango {
  anio: number;
  mes: number; // 1..12
  hoy: string;
  hoyDeshabilitado: boolean;
  inicio: string | null;
  fin: string | null;
  citasPorFecha: ReadonlyMap<string, number>;
  fechasConDatos: ReadonlySet<string>;
  fechasSinJornada: ReadonlySet<string>;
  puedeMesAnterior: boolean;
  puedeMesSiguiente: boolean;
  alCambiarMes: (delta: -1 | 1) => void;
  alTocarDia: (fecha: string) => void;
  testID?: string;
}

const ALTO_CELDA = 44;
const TAMANO_FLECHA = 18;
const TAMANO_PUNTO = 5;

export function CalendarioRango({
  anio,
  mes,
  hoy,
  hoyDeshabilitado,
  inicio,
  fin,
  citasPorFecha,
  fechasConDatos,
  fechasSinJornada,
  puedeMesAnterior,
  puedeMesSiguiente,
  alCambiarMes,
  alTocarDia,
  testID = 'calendario-rango',
}: PropiedadesCalendarioRango) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
  const tv = textos.bloqueos.variosDias;
  const { desde: primerDia } = rangoMesCalendario(anio, mes);
  const tituloMes = partesFecha(primerDia).mesAnio;
  const semanas = semanasCalendarioMes(anio, mes, hoy);
  const finEfectivo = fin ?? inicio;
  const tieneRangoMulti = Boolean(inicio && finEfectivo && finEfectivo > inicio);

  // D-113 (ajuste 6): banda suave desde tokens del tema, legible en ambos modos.
  const colorBandaIntermedia =
    modo === 'oscuro' ? conAlfa(colores.colorTinta, 0.14) : conAlfa(colores.colorPrimario, 0.08);
  const colorPuntoNormal = modo === 'oscuro' ? colores.colorAcento : colores.colorAcentoTexto;

  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID={testID}
    >
      <View style={estilos.cabecera}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tv.mesAnterior}
          accessibilityState={{ disabled: !puedeMesAnterior }}
          disabled={!puedeMesAnterior}
          onPress={() => {
            haptica.toque();
            alCambiarMes(-1);
          }}
          style={[estilos.flecha, !puedeMesAnterior && estilos.deshabilitado]}
          testID="calendario-mes-anterior"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_FLECHA} />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[tipografia.tituloTarjeta, estilos.tituloMes, { color: colores.colorTinta }]}
          testID="calendario-titulo-mes"
        >
          {tituloMes}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tv.mesSiguiente}
          accessibilityState={{ disabled: !puedeMesSiguiente }}
          disabled={!puedeMesSiguiente}
          onPress={() => {
            haptica.toque();
            alCambiarMes(1);
          }}
          style={[estilos.flecha, !puedeMesSiguiente && estilos.deshabilitado]}
          testID="calendario-mes-siguiente"
        >
          <Icono nombre="siguiente" color={colores.colorTinta} tamano={TAMANO_FLECHA} />
        </Pressable>
      </View>

      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={estilos.fila}
      >
        {tv.diasSemana.map((dia) => (
          <View key={dia} style={estilos.encabezadoDia}>
            <Text
              maxFontSizeMultiplier={1.15}
              style={[tipografia.bloqueFecha, { color: colores.colorTextoSecundario }]}
            >
              {dia}
            </Text>
          </View>
        ))}
      </View>

      <View style={estilos.grilla}>
        {semanas.map((semana, indiceSemana) => (
          <View key={indiceSemana} style={estilos.fila}>
            {semana.map((celda, indiceCol) => {
              if (!celda) {
                return <View key={`vacio-${indiceCol}`} style={estilos.celdaEnvoltura} />;
              }
              const { fecha, delMesActual } = celda;
              const esPasado = fecha < hoy;
              const deshabilitado = esPasado || (fecha === hoy && hoyDeshabilitado);
              const esInicio = !deshabilitado && inicio === fecha;
              const esFin = !deshabilitado && finEfectivo === fecha;
              const esExtremo = esInicio || esFin;
              const esIntermedio =
                !deshabilitado &&
                tieneRangoMulti &&
                inicio !== null &&
                finEfectivo !== null &&
                fecha > inicio &&
                fecha < finEfectivo;
              const tieneDatos = fechasConDatos.has(fecha);
              const citas = citasPorFecha.get(fecha) ?? 0;
              const sinJornada = fechasSinJornada.has(fecha);

              const rolRango = esExtremo
                ? esInicio && esFin
                  ? tv.unicoDia
                  : esInicio
                    ? tv.inicioRango
                    : tv.finRango
                : esIntermedio
                  ? tv.enRango
                  : null;
              const descripcionCitas = !tieneDatos
                ? null
                : citas > 0
                  ? textos.bloqueos.diaTira.citas(citas)
                  : tv.sinCitas;
              const etiquetaAccesible = [
                partesFecha(fecha).completa,
                descripcionCitas,
                rolRango,
                deshabilitado ? tv.noDisponible : null,
              ]
                .filter(Boolean)
                .join(', ');

              const colorNumero = esExtremo
                ? seleccion.texto
                : deshabilitado || sinJornada || !delMesActual
                  ? colores.colorTextoSecundario
                  : colores.colorTinta;
              const colorPunto = esExtremo ? seleccion.texto : colorPuntoNormal;
              const numeroDia = String(Number(fecha.slice(8, 10)));

              return (
                <View
                  key={fecha}
                  style={estilos.celdaEnvoltura}
                  testID={esIntermedio ? `calendario-intermedio-${fecha}` : undefined}
                >
                  {tieneRangoMulti && (esInicio || esFin || esIntermedio) ? (
                    <View
                      pointerEvents="none"
                      style={[
                        estilos.banda,
                        { backgroundColor: colorBandaIntermedia },
                        esInicio && estilos.bandaDerecha,
                        esFin && estilos.bandaIzquierda,
                      ]}
                      testID={esIntermedio ? `calendario-banda-${fecha}` : undefined}
                    />
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={etiquetaAccesible}
                    accessibilityState={{
                      selected: esExtremo || esIntermedio,
                      disabled: deshabilitado,
                    }}
                    disabled={deshabilitado}
                    onPress={() => {
                      if (deshabilitado) return;
                      haptica.toque();
                      alTocarDia(fecha);
                    }}
                    style={[
                      estilos.celda,
                      esExtremo && {
                        backgroundColor: seleccion.fondo,
                        borderColor: seleccion.borde,
                        borderWidth: 1,
                      },
                      deshabilitado && estilos.deshabilitado,
                    ]}
                    testID={`calendario-dia-${fecha}`}
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={[
                        esExtremo ? tipografia.textoChicoFuerte : tipografia.textoChicoMedio,
                        estilos.numero,
                        { color: colorNumero },
                      ]}
                    >
                      {numeroDia}
                    </Text>
                    <View style={estilos.espacioPunto}>
                      {citas > 0 && !deshabilitado ? (
                        <View
                          style={[estilos.punto, { backgroundColor: colorPunto }]}
                          testID={`calendario-punto-${fecha}`}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={estilos.pie}
      >
        <View style={estilos.leyendaItem}>
          <View style={[estilos.punto, { backgroundColor: colorPuntoNormal }]} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {tv.conCitas}
          </Text>
        </View>
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {tv.maximoSeguido}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio2,
    padding: espacios.espacio3,
  },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  flecha: {
    alignItems: 'center',
    height: ALTO_CELDA,
    justifyContent: 'center',
    width: ALTO_CELDA,
  },
  tituloMes: { flex: 1, textAlign: 'center' },
  fila: { flexDirection: 'row' },
  encabezadoDia: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: espacios.espacio1,
  },
  grilla: { gap: espacios.espacio1 },
  celdaEnvoltura: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: ALTO_CELDA,
    position: 'relative',
  },
  banda: {
    bottom: 2,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 2,
  },
  bandaDerecha: { left: '50%' },
  bandaIzquierda: { right: '50%' },
  celda: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    justifyContent: 'center',
    minHeight: ALTO_CELDA,
    paddingVertical: 4,
    width: '100%',
  },
  numero: { fontVariant: ['tabular-nums'] },
  espacioPunto: {
    alignItems: 'center',
    height: TAMANO_PUNTO + 2,
    justifyContent: 'center',
  },
  punto: {
    borderRadius: radios.radioTotal,
    height: TAMANO_PUNTO,
    width: TAMANO_PUNTO,
  },
  pie: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio1,
    paddingTop: espacios.espacio1,
  },
  leyendaItem: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  deshabilitado: { opacity: 0.35 },
});
