// Menú flotante de cliente y barbero (70:842, 77:1022, D-100).
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, sombras, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

export interface Pestana<Seccion extends string> {
  seccion: Seccion;
  etiqueta: string;
  // Lo que anuncia el lector de pantalla además de la etiqueta (p. ej. qué abre una acción).
  pista?: string;
  icono: NombreIcono;
  // Una acción en lugar de una sección (Bloquear horario): nunca queda activa.
  esAccion?: boolean;
}

interface PropiedadesNavPestanas<Seccion extends string> {
  pestanas: readonly Pestana<Seccion>[];
  activa?: Seccion;
  alElegir: (seccion: Seccion) => void;
  // Se dispara al volver a tocar la pestaña ya activa (por ejemplo, para subir al inicio).
  alReelegir?: (seccion: Seccion) => void;
}

export const ALTO_MINIMO_NAV = 68;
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
      accessibilityHint={pestana.pista}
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
      <Text
        style={[
          esActiva ? tipografia.ayudaFuerte : tipografia.ayuda,
          estilos.etiqueta,
          { color: esActiva ? colorTextoActivo : colorInactivo },
        ]}
      >
        {pestana.etiqueta}
      </Text>
    </Pressable>
  );
}

export function NavPestanas<Seccion extends string>({
  pestanas,
  activa,
  alElegir,
  alReelegir,
}: PropiedadesNavPestanas<Seccion>) {
  const { modo, colores } = useTema();
  const reducir = Boolean(useReducedMotion());
  const claro = modo === 'claro';

  return (
    <View
      accessibilityLabel={textos.navegacion.etiqueta}
      accessibilityRole="tabbar"
      style={[
        estilos.barra,
        claro ? sombras.sombraNavClara : sombras.sombraNav,
        {
          backgroundColor: claro ? colores.colorSuperficie : colores.colorFondo,
          borderColor: colores.colorBorde,
          shadowColor: claro ? colores.colorTinta : colores.colorVelo,
        },
      ]}
      testID="nav-flotante"
    >
      {pestanas.map((pestana) => {
        const esActiva = !pestana.esAccion && pestana.seccion === activa;
        return (
          <ItemPestana
            key={pestana.seccion}
            pestana={pestana}
            esActiva={esActiva}
            reducir={reducir}
            colorIconoActivo={colores.colorSobrePrimario}
            colorTextoActivo={claro ? colores.colorTinta : colores.colorTextoPrimario}
            colorFondoActivo={colores.colorPrimario}
            colorInactivo={colores.colorTextoSecundario}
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
    alignItems: 'stretch',
    borderRadius: radios.radioNav,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: ALTO_MINIMO_NAV,
    paddingHorizontal: espacios.espacio2,
    width: '100%',
  },
  pestana: {
    alignItems: 'center',
    flex: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_PESTANA,
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio1,
  },
  contenedorIcono: {
    alignItems: 'center',
    height: ALTO_PILDORA,
    justifyContent: 'center',
    maxWidth: '100%',
    width: ANCHO_PILDORA,
  },
  pildora: {
    borderRadius: radios.radioTotal,
  },
  etiqueta: {
    alignSelf: 'stretch',
    textAlign: 'center',
  },
});
