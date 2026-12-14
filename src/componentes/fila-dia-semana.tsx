import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import type { MarcaCliente } from '@/api/contrato';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

import { FilaPresionable } from './fila-presionable';
import { Icono } from './icono';
import { MarcaClienteChip } from './marca-cliente';

// Medidas de la fila (77:1135): fecha de 36 px y barra de ocupación de 8 px.
const ANCHO_FECHA = 36;
const ALTO_BARRA = 8;
const BORDE = 1.5;
const TAMANO_FLECHA = 16;

interface PropiedadesFilaDiaSemana {
  diaSemana: string;
  dia: string;
  // Horario efectivo del barbero ese día (p. ej. "09:00–21:00"); null si no trabaja.
  horario?: string | null;
  // "6 citas", "Sin citas" o "Cerrado".
  texto: string;
  // 0 a 1; null si el día está cerrado.
  ocupacion: number | null;
  esHoy: boolean;
  etiqueta: string;
  pista: string;
  indice: number;
  // Marca de cliente más prioritaria del día (E4D.G, D-82); opcional.
  marcaDestacada?: MarcaCliente | null;
  alPresionar: () => void;
  testID?: string;
}

// Un día de Semana (App 2.0, 77:1135; AGE-02): fecha, horario y barra de ocupación, citas y flecha.
// Hoy va con borde y barra en rojo barbero. D-26: la barra crece desde cero en cascada.
export function FilaDiaSemana({
  diaSemana,
  dia,
  horario = null,
  texto,
  ocupacion,
  esHoy,
  etiqueta,
  pista,
  indice,
  marcaDestacada = null,
  alPresionar,
  testID,
}: PropiedadesFilaDiaSemana) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const progreso = useSharedValue(reducir ? (ocupacion ?? 0) : 0);
  const estiloBarra = useAnimatedStyle(() => ({ width: `${progreso.get() * 100}%` }));
  const cerrado = ocupacion === null;

  useEffect(() => {
    const destino = ocupacion ?? 0;
    progreso.set(
      reducir
        ? destino
        : withDelay(
            indice * movimiento.escalonado,
            withTiming(destino, {
              duration: movimiento.duracionLenta,
              easing: movimiento.curvaSalida,
            }),
          ),
    );
  }, [indice, ocupacion, progreso, reducir]);

  return (
    <FilaPresionable
      etiqueta={etiqueta}
      pista={pista}
      alPresionar={alPresionar}
      testID={testID}
      estilo={[
        estilos.fila,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: esHoy ? colores.colorPrimario : colores.colorSuperficie,
        },
      ]}
    >
      <View style={estilos.fecha}>
        <Text
          style={[
            tipografia.bloqueFecha,
            { color: esHoy ? colores.colorTextoPrimario : colores.colorTextoSecundario },
          ]}
        >
          {diaSemana}
        </Text>
        <Text
          style={[
            estilos.numero,
            { color: cerrado ? colores.colorTextoSecundario : colores.colorTinta },
          ]}
        >
          {dia}
        </Text>
      </View>
      <View style={estilos.centro}>
        {horario ? (
          <Text
            numberOfLines={1}
            style={[tipografia.ayuda, estilos.horario, { color: colores.colorTextoSecundario }]}
          >
            {horario}
          </Text>
        ) : null}
        <View style={[estilos.barra, { backgroundColor: colores.colorBorde }]}>
          <Animated.View
            style={[
              estilos.relleno,
              { backgroundColor: esHoy ? colores.colorPrimario : colores.colorAcento },
              estiloBarra,
            ]}
          />
        </View>
        {marcaDestacada ? (
          <MarcaClienteChip
            marca={marcaDestacada}
            testID={testID ? `marca-${testID}` : undefined}
          />
        ) : null}
      </View>
      <Text
        style={[
          tipografia.detalleFuerte,
          { color: cerrado ? colores.colorTextoSecundario : colores.colorTinta },
        ]}
      >
        {texto}
      </Text>
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: BORDE,
    flexDirection: 'row',
    gap: espacios.espacioOpcion,
    paddingHorizontal: espacios.espacioOpcion - BORDE,
    paddingVertical: espacios.espacioCompacto - BORDE,
  },
  fecha: { alignItems: 'center', width: ANCHO_FECHA },
  numero: { ...tipografia.tituloSeccion, fontVariant: ['tabular-nums'] },
  centro: { flex: 1, gap: espacios.espacio1 },
  horario: { fontVariant: ['tabular-nums'] },
  barra: { borderRadius: ALTO_BARRA / 2, height: ALTO_BARRA, overflow: 'hidden' },
  relleno: { borderRadius: ALTO_BARRA / 2, height: ALTO_BARRA },
});
