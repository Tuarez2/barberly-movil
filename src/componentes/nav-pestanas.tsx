// Base común de NavFlotante y NavBarbero (App 2.0): la pestaña activa se expande con su nombre.
// D-26: la píldora cambia de tamaño con LinearTransition, el nombre entra con un fundido y cada
// cambio de pestaña da un toque háptico.
import { Pressable, StyleSheet, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { FadeIn, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { movimiento } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';

export interface Pestana<Seccion extends string> {
  seccion: Seccion;
  etiqueta: string;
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
  estiloPestana: ViewStyle;
  estiloPestanaActiva: ViewStyle;
  estiloTexto: TextStyle;
  colorActivo: string;
  colorFondoActivo: string;
  colorInactivo: string;
  testID: string;
}

const TAMANO_ICONO = 22;

export function NavPestanas<Seccion extends string>({
  pestanas,
  activa,
  alElegir,
  alReelegir,
  etiqueta,
  estiloBarra,
  estiloPestana,
  estiloPestanaActiva,
  estiloTexto,
  colorActivo,
  colorFondoActivo,
  colorInactivo,
  testID,
}: PropiedadesNavPestanas<Seccion>) {
  const reducir = useReducedMotion();
  const transicion = reducir ? undefined : LinearTransition.duration(movimiento.duracionBase);

  return (
    <View
      accessibilityLabel={etiqueta}
      accessibilityRole="tabbar"
      style={estiloBarra}
      testID={testID}
    >
      {pestanas.map((pestana) => {
        const esActiva = !pestana.esAccion && pestana.seccion === activa;
        return (
          <Animated.View key={pestana.seccion} layout={transicion}>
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
              style={[
                estilos.pestana,
                estiloPestana,
                esActiva && [estiloPestanaActiva, { backgroundColor: colorFondoActivo }],
              ]}
            >
              <Icono
                nombre={pestana.icono}
                color={esActiva ? colorActivo : colorInactivo}
                tamano={TAMANO_ICONO}
              />
              {esActiva ? (
                <Animated.Text
                  entering={reducir ? undefined : FadeIn.duration(movimiento.duracionBase)}
                  numberOfLines={1}
                  style={[estiloTexto, { color: colorActivo }]}
                >
                  {pestana.etiqueta}
                </Animated.Text>
              ) : null}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  pestana: { alignItems: 'center', flexDirection: 'row', minHeight: 44 },
});
