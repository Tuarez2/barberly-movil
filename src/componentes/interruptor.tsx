// D-141: interruptor propio (52×32) en vez del de cada teléfono. `PistaInterruptor` es solo el
// dibujo, para filas que se tocan enteras; `Interruptor` es además su propia zona táctil.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { movimiento, radios, useTema } from '@/tema';

import { Icono } from './icono';
import { Presionable } from './presion';

export const MEDIDAS_INTERRUPTOR = {
  ancho: 52,
  alto: 32,
  circulo: 24,
  borde: 2,
  // Entre el círculo y el borde.
  aire: 2,
} as const;
const { ancho, alto, circulo, borde, aire } = MEDIDAS_INTERRUPTOR;
export const RECORRIDO_INTERRUPTOR = ancho - circulo - 2 * (borde + aire);
const TAMANO_MARCA = 14;
const ALTO_ZONA = 44;

interface PropiedadesPista {
  encendido: boolean;
  deshabilitado?: boolean;
  testID?: string;
}

export function PistaInterruptor({ encendido, deshabilitado = false, testID }: PropiedadesPista) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const destino = encendido ? RECORRIDO_INTERRUPTOR : 0;
  const posicion = useSharedValue(destino);

  useEffect(() => {
    posicion.set(reducir ? destino : withTiming(destino, { duration: movimiento.duracionRapida }));
  }, [destino, posicion, reducir]);

  const desplazamiento = useAnimatedStyle(() => ({
    transform: [{ translateX: posicion.get() }],
  }));

  const lleno = deshabilitado ? colores.colorBorde : colores.colorTinta;
  const linea = deshabilitado ? colores.colorBorde : colores.colorBordeSecundario;
  const apagado = deshabilitado ? colores.colorBorde : colores.colorTextoSecundario;

  return (
    <View
      style={[
        estilos.pista,
        {
          backgroundColor: encendido ? lleno : 'transparent',
          borderColor: encendido ? lleno : linea,
        },
      ]}
      testID={testID}
    >
      <Animated.View
        style={[
          estilos.circulo,
          { backgroundColor: encendido ? colores.colorFondo : apagado },
          desplazamiento,
        ]}
        testID={testID ? `${testID}-circulo` : undefined}
      >
        {encendido ? <Icono nombre="check" color={lleno} tamano={TAMANO_MARCA} /> : null}
      </Animated.View>
    </View>
  );
}

interface PropiedadesInterruptor {
  valor: boolean;
  alCambiar: (valor: boolean) => void;
  etiqueta: string;
  deshabilitado?: boolean;
  testID?: string;
}

export function Interruptor({
  valor,
  alCambiar,
  etiqueta,
  deshabilitado = false,
  testID,
}: PropiedadesInterruptor) {
  return (
    <Presionable
      accessibilityRole="switch"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: valor, disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={() => alCambiar(!valor)}
      estilo={estilos.zona}
      testID={testID}
    >
      <PistaInterruptor
        encendido={valor}
        deshabilitado={deshabilitado}
        testID={testID ? `${testID}-pista` : undefined}
      />
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  zona: { paddingVertical: (ALTO_ZONA - alto) / 2 },
  pista: {
    borderRadius: radios.radioTotal,
    borderWidth: borde,
    height: alto,
    justifyContent: 'center',
    paddingHorizontal: aire,
    width: ancho,
  },
  circulo: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    height: circulo,
    justifyContent: 'center',
    width: circulo,
  },
});
