// Base común de NavFlotante y NavBarbero (App 2.0): barra de ancho fijo con espacios iguales
// estilo Material 3. Cada pestaña muestra siempre su ícono y una etiqueta corta debajo; la activa
// resalta el ícono con una píldora del color primario sin cambiar el tamaño de nada (D-26).
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

export interface Pestana<Seccion extends string> {
  seccion: Seccion;
  etiqueta: string;
  // Texto corto visible bajo el ícono cuando la etiqueta accesible es más larga (ej. "Bloquear").
  etiquetaCorta?: string;
  soloIcono?: boolean;
  icono: NombreIcono;
  // Una acción en lugar de una sección (Bloquear horario): nunca queda activa.
  esAccion?: boolean;
}

interface PropiedadesNavPestanas<Seccion extends string> {
  pestanas: readonly Pestana<Seccion>[];
  activa: Seccion;
  alElegir: (seccion: Seccion) => void;
  // Se dispara al volver a tocar la pestaña ya activa (por ejemplo, para subir al inicio).
  alReelegir?: (seccion: Seccion) => void;
  etiqueta: string;
  estiloBarra: ViewStyle;
  colorIconoActivo: string;
  colorTextoActivo: string;
  colorFondoActivo: string;
  colorInactivo: string;
  testID: string;
}

const TAMANO_ICONO = 20;
const ANCHO_PILDORA = 56;
const ALTO_PILDORA = 32;
const ALTO_MINIMO_PESTANA = 48;
const ESCALA_INACTIVA = 0.65;

interface PropiedadesItemPestana<Seccion extends string> {
  pestana: Pestana<Seccion>;
  esActiva: boolean;
  reducir: boolean;
  colorIconoActivo: string;
  colorTextoActivo: string;
  colorFondoActivo: string;
  colorInactivo: string;
  alElegir: (seccion: Seccion) => void;
  alReelegir?: (seccion: Seccion) => void;
}

function ItemPestana<Seccion extends string>({
  pestana,
  esActiva,
  reducir,
  colorIconoActivo,
  colorTextoActivo,
  colorFondoActivo,
  colorInactivo,
  alElegir,
  alReelegir,
}: PropiedadesItemPestana<Seccion>) {
  const progreso = useSharedValue(esActiva ? 1 : 0);

  useEffect(() => {
    const destino = esActiva ? 1 : 0;
    if (reducir) {
      progreso.set(destino);
      return;
    }
    progreso.set(withTiming(destino, { duration: movimiento.duracionRapida }));
  }, [esActiva, progreso, reducir]);

  const estiloPildora = useAnimatedStyle(() => {
    const valor = progreso.get();
    return {
      opacity: valor,
      transform: [{ scaleX: ESCALA_INACTIVA + (1 - ESCALA_INACTIVA) * valor }],
    };
  });

  return (
    <Pressable
      accessibilityRole={pestana.esAccion ? 'button' : 'tab'}
      accessibilityLabel={pestana.etiqueta}
      accessibilityState={pestana.esAccion ? undefined : { selected: esActiva }}
      testID={`pestana-${pestana.seccion}`}
      onPress={() => {
        if (esActiva) {
          alReelegir?.(pestana.seccion);
          return;
        }
        haptica.toque();
        alElegir(pestana.seccion);
      }}
      style={estilos.pestana}
    >
      <View style={estilos.contenedorIcono}>
        <Animated.View
          pointerEvents="none"
          testID={`pildora-${pestana.seccion}`}
          style={[
            StyleSheet.absoluteFill,
            estilos.pildora,
            { backgroundColor: colorFondoActivo },
            estiloPildora,
          ]}
        />
        <Icono
          nombre={pestana.icono}
          color={esActiva ? colorIconoActivo : colorInactivo}
          tamano={TAMANO_ICONO}
        />
      </View>
      {pestana.soloIcono ? null : (
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[
            esActiva ? tipografia.ayudaFuerte : tipografia.ayuda,
            estilos.etiqueta,
            { color: esActiva ? colorTextoActivo : colorInactivo },
          ]}
        >
          {pestana.etiquetaCorta ?? pestana.etiqueta}
        </Text>
      )}
    </Pressable>
  );
}

export function NavPestanas<Seccion extends string>({
  pestanas,
  activa,
  alElegir,
  alReelegir,
  etiqueta,
  estiloBarra,
  colorIconoActivo,
  colorTextoActivo,
  colorFondoActivo,
  colorInactivo,
  testID,
}: PropiedadesNavPestanas<Seccion>) {
  const reducir = Boolean(useReducedMotion());

  return (
    <View
      accessibilityLabel={etiqueta}
      accessibilityRole="tabbar"
      style={[estilos.barra, estiloBarra]}
      testID={testID}
    >
      {pestanas.map((pestana) => {
        const esActiva = !pestana.esAccion && pestana.seccion === activa;
        return (
          <ItemPestana
            key={pestana.seccion}
            pestana={pestana}
            esActiva={esActiva}
            reducir={reducir}
            colorIconoActivo={colorIconoActivo}
            colorTextoActivo={colorTextoActivo}
            colorFondoActivo={colorFondoActivo}
            colorInactivo={colorInactivo}
            alElegir={alElegir}
            alReelegir={alReelegir}
          />
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    alignItems: 'center',
    flexDirection: 'row',
    width: '100%',
  },
  pestana: {
    alignItems: 'center',
    flex: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_PESTANA,
    paddingHorizontal: espacios.espacio1,
  },
  contenedorIcono: {
    alignItems: 'center',
    height: ALTO_PILDORA,
    justifyContent: 'center',
    width: ANCHO_PILDORA,
  },
  pildora: {
    borderRadius: radios.radioTotal,
  },
  etiqueta: {
    textAlign: 'center',
  },
});
